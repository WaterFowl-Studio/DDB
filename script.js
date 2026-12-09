(function () {
  'use strict';

  const ITERATIONS = 600000;
  const LEGACY_ITERATIONS = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';
  const DIGITS = '0123456789';

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const tablist = document.querySelector('[role="tablist"]');
  const panels = { encrypt: document.getElementById('encrypt-panel'), decrypt: document.getElementById('decrypt-panel') };
  const toast = document.getElementById('toast');
  let toastTimer;

  function setActiveTab(name, moveFocus) {
    const activeTab = document.getElementById(name + '-tab');
    tabs.forEach(function (tab) {
      const active = tab === activeTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.encrypt.hidden = name !== 'encrypt';
    panels.decrypt.hidden = name !== 'decrypt';
    tablist.dataset.active = name;
    if (moveFocus) activeTab.focus();
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { setActiveTab(tab.id.replace('-tab', ''), false); });
  });
  tablist.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = tabs.indexOf(document.activeElement);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + direction + tabs.length) % tabs.length];
    setActiveTab(next.id.replace('-tab', ''), true);
  });

  document.addEventListener('click', function (event) {
    const button = event.target.closest('.toggle-password, .visibility-toggle');
    if (!button) return;
    const input = button.dataset.target
      ? document.getElementById(button.dataset.target)
      : button.closest('.password-control, .password-input-wrap')?.querySelector('input');
    if (!input) return;
    const showing = input.type === 'password';
    const value = input.value;
    input.type = showing ? 'text' : 'password';
    input.value = value;
    button.textContent = showing ? 'Hide' : 'Show';
    button.setAttribute('aria-pressed', String(showing));
    button.setAttribute('aria-controls', input.id);
    const part = input.id.match(/layer-(\d+)$/);
    const label = part ? 'password part ' + part[1] : 'password';
    button.setAttribute('aria-label', (showing ? 'Hide ' : 'Show ') + label);
  });

  function getPassphrase(prefix) {
    const values = [];
    for (let part = 1; part <= 3; part += 1) {
      const value = document.getElementById(prefix + '-layer-' + part).value;
      if (!/^[0-9]{9}$/.test(value)) {
        throw new Error('Password part ' + part + ' must contain exactly 9 digits.');
      }
      values.push(value);
    }
    return values.join('');
  }

  // Uniform cryptographic digit sampling, including leading zeroes.
  function generateNineDigits() {
    let result = '';
    const buffer = new Uint8Array(32);
    while (result.length < 9) {
      crypto.getRandomValues(buffer);
      for (let index = 0; index < buffer.length && result.length < 9; index += 1) {
        if (buffer[index] < 250) result += String(buffer[index] % 10);
      }
    }
    return result;
  }

  document.querySelectorAll('.generate-password').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!window.crypto || typeof crypto.getRandomValues !== 'function') {
        showToast('Secure randomness is unavailable. Use HTTPS or localhost.');
        return;
      }
      const prefix = button.dataset.prefix;
      for (let part = 1; part <= 3; part += 1) {
        document.getElementById(prefix + '-layer-' + part).value = generateNineDigits();
      }
      showToast('Three-part random password generated. Save it before leaving this page.');
    });
  });

  function bytesToBase64(bytes) {
    let binary = '';
    for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const validBase64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    if (!value || !validBase64.test(value)) throw new Error('Invalid data.');
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    if (bytesToBase64(bytes) !== value) throw new Error('Invalid data.');
    return bytes;
  }

  async function deriveKey(passphrase, salt, usage, iterations) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  // Current records use three 9-digit parts, fresh salt and IV, and AES-GCM's appended auth tag.
  async function encryptMessage(message, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt', ITERATIONS);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv, tagLength: 128 }, key, new TextEncoder().encode(message)
    );
    return ['v3', bytesToBase64(salt), bytesToBase64(iv), bytesToBase64(new Uint8Array(ciphertext))].join(':');
  }

  function getLegacyPassphrase() {
    const one = document.getElementById('legacy-layer-1').value;
    const two = document.getElementById('legacy-layer-2').value;
    const three = document.getElementById('legacy-layer-3').value;
    if (!/^[0-9]{6}$/.test(one)) throw new Error('Enter the older Layer 1 password (6 digits).');
    if (!/^[A-Za-z0-9]{8}$/.test(two)) throw new Error('Enter the older Layer 2 password (8 letters or digits).');
    if (Array.from(three).length !== 4 || Array.from(three).some(function (char) { return !SYMBOLS.includes(char); })) {
      throw new Error('Enter the older Layer 3 password (4 allowed symbols).');
    }
    return one + two + three;
  }

  async function decryptMessage(encoded, passphrase, iterations) {
    try {
      const parts = encoded.trim().split(':');
      let saltText;
      let ivText;
      let ciphertextText;
      if (parts.length === 4 && parts[0] === 'v3') {
        saltText = parts[1]; ivText = parts[2]; ciphertextText = parts[3];
      } else if (parts.length === 3) {
        saltText = parts[0]; ivText = parts[1]; ciphertextText = parts[2];
      } else {
        throw new Error('Malformed ciphertext.');
      }
      const salt = base64ToBytes(saltText);
      const iv = base64ToBytes(ivText);
      const ciphertext = base64ToBytes(ciphertextText);
      if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) throw new Error('Malformed ciphertext.');
      const key = await deriveKey(passphrase, salt, 'decrypt', iterations);
      const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv, tagLength: 128 }, key, ciphertext);
      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } catch (_) {
      throw new Error('Decryption failed. Check the encrypted data and password.');
    }
  }

  function setStatus(element, message, kind) {
    element.textContent = message;
    element.classList.remove('success', 'error', 'processing');
    if (kind) element.classList.add(kind);
  }

  function shake(button) {
    button.classList.remove('shake');
    void button.offsetWidth;
    button.classList.add('shake');
    button.addEventListener('animationend', function () { button.classList.remove('shake'); }, { once: true });
  }

  async function handleSubmit(event, mode) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('.action-button');
    const status = document.getElementById(mode + '-status');
    button.disabled = true;
    setStatus(status, '', '');
    try {
      if (!window.crypto || !crypto.subtle) throw new Error('Web Crypto is unavailable. Use HTTPS or localhost.');
      if (mode === 'encrypt') {
        const message = document.getElementById('encrypt-message').value;
        if (!message.length) throw new Error('Enter a message to encrypt.');
        const encrypted = await encryptMessage(message, getPassphrase('encrypt'));
        document.getElementById('encrypt-output').value = encrypted;
        setStatus(status, 'Encrypted with PBKDF2-SHA-256 and AES-256-GCM.', 'success');
      } else {
        const encoded = document.getElementById('decrypt-data').value;
        if (!encoded.trim()) throw new Error('Paste encrypted data to decrypt.');
        const isCurrent = encoded.trim().startsWith('v3:');
        const passphrase = isCurrent ? getPassphrase('decrypt') : getLegacyPassphrase();
        const decrypted = await decryptMessage(encoded, passphrase, isCurrent ? ITERATIONS : LEGACY_ITERATIONS);
        document.getElementById('decrypt-output').value = decrypted;
        setStatus(status, 'Message decrypted successfully.', 'success');
      }
    } catch (error) {
      setStatus(status, error.message || (mode === 'encrypt' ? 'Encryption failed.' : 'Decryption failed.'), 'error');
      shake(button);
    } finally {
      button.disabled = false;
    }
  }

  document.getElementById('encrypt-form').addEventListener('submit', function (event) { handleSubmit(event, 'encrypt'); });
  document.getElementById('decrypt-form').addEventListener('submit', function (event) { handleSubmit(event, 'decrypt'); });

  async function copyText(textarea) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(textarea.value);
      return;
    }
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    textarea.setSelectionRange(0, 0);
    if (!copied) throw new Error('Clipboard copy failed.');
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = window.setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }

  document.querySelectorAll('.copy-button').forEach(function (button) {
    button.addEventListener('click', async function () {
      const textarea = document.getElementById(button.dataset.copyTarget || button.dataset.copy);
      if (!textarea || !textarea.value) { showToast('Nothing to copy yet.'); return; }
      try {
        await copyText(textarea);
        const original = button.dataset.originalText || button.textContent.trim();
        button.dataset.originalText = original;
        button.textContent = 'Copied!';
        button.classList.add('is-copied');
        showToast('Copied to clipboard!');
        window.setTimeout(function () {
          button.textContent = original;
          button.classList.remove('is-copied');
        }, 1600);
      } catch (_) {
        showToast('Could not copy. Please select and copy the text.');
      }
    });
  });

  setActiveTab('encrypt', false);
}());
