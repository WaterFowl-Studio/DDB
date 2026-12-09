(function () {
  'use strict';

  const ITERATIONS = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';
  const ALPHANUMERIC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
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
    input.type = showing ? 'text' : 'password';
    button.textContent = showing ? 'Hide' : 'Show';
    button.setAttribute('aria-pressed', String(showing));
    button.setAttribute('aria-controls', input.id);
    button.setAttribute('aria-label', (showing ? 'Hide ' : 'Show ') + input.getAttribute('aria-label'));
  });

  // Validate all password layers before concatenating the exact 18-character passphrase.
  function getPassphrase(prefix) {
    const one = document.getElementById(prefix + '-layer-1').value;
    const two = document.getElementById(prefix + '-layer-2').value;
    const three = document.getElementById(prefix + '-layer-3').value;
    if (!/^[0-9]{6}$/.test(one)) throw new Error('Layer 1 must contain exactly 6 digits.');
    if (!/^[A-Za-z0-9]{8}$/.test(two)) throw new Error('Layer 2 must contain exactly 8 letters or digits.');
    if (Array.from(three).length !== 4 || Array.from(three).some(function (char) { return !SYMBOLS.includes(char); })) {
      throw new Error('Layer 3 must contain exactly 4 allowed symbols.');
    }
    return one + two + three;
  }

  // Rejection sampling produces unbiased password characters from the browser CSPRNG.
  function randomCharacter(alphabet) {
    const limit = Math.floor(256 / alphabet.length) * alphabet.length;
    const values = new Uint8Array(32);
    let byte;
    do {
      crypto.getRandomValues(values);
      for (let index = 0; index < values.length; index += 1) {
        if (values[index] < limit) return alphabet[values[index] % alphabet.length];
      }
      byte = 255;
    } while (byte >= limit);
    return alphabet[0];
  }

  function randomLayer(alphabet, length) {
    let value = '';
    for (let index = 0; index < length; index += 1) value += randomCharacter(alphabet);
    return value;
  }

  document.querySelectorAll('.generate-password').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!window.crypto || typeof crypto.getRandomValues !== 'function') {
        showToast('Secure randomness is unavailable. Use HTTPS or localhost.');
        return;
      }
      const prefix = button.dataset.prefix;
      document.getElementById(prefix + '-layer-1').value = randomLayer(DIGITS, 6);
      document.getElementById(prefix + '-layer-2').value = randomLayer(ALPHANUMERIC, 8);
      document.getElementById(prefix + '-layer-3').value = randomLayer(SYMBOLS, 4);
      showToast('Random password generated. Save it before leaving this page.');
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

  async function deriveKey(passphrase, salt, usage) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  // Web Crypto AES-GCM appends its authentication tag to the encrypted bytes.
  async function encryptMessage(message, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt');
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(message)
    );
    return [bytesToBase64(salt), bytesToBase64(iv), bytesToBase64(new Uint8Array(ciphertext))].join(':');
  }

  // Generic decryption failure avoids distinguishing malformed data from wrong passwords or tampering.
  async function decryptMessage(encoded, passphrase) {
    try {
      const parts = encoded.trim().split(':');
      if (parts.length !== 3) throw new Error('Malformed ciphertext.');
      const salt = base64ToBytes(parts[0]);
      const iv = base64ToBytes(parts[1]);
      const ciphertext = base64ToBytes(parts[2]);
      if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) throw new Error('Malformed ciphertext.');
      const key = await deriveKey(passphrase, salt, 'decrypt');
      const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ciphertext);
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
        setStatus(status, 'Message encrypted successfully.', 'success');
      } else {
        const encoded = document.getElementById('decrypt-data').value;
        if (!encoded.trim()) throw new Error('Paste encrypted data to decrypt.');
        const decrypted = await decryptMessage(encoded, getPassphrase('decrypt'));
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
