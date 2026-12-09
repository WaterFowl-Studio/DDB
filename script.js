(function () {
  'use strict';

  // V2 increases PBKDF2 work; the previous 600,000-iteration format remains decryptable.
  const ITERATIONS_V2 = 1200000;
  const ITERATIONS_LEGACY = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';
  const ALPHANUMERIC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const DIGITS = '0123456789';

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const tablist = document.querySelector('[role="tablist"]');
  const panels = {
    encrypt: document.getElementById('encrypt-panel'),
    decrypt: document.getElementById('decrypt-panel')
  };
  const toast = document.getElementById('toast');
  let toastTimer;

  function setActiveTab(name, moveFocus) {
    const encryptActive = name === 'encrypt';
    const activeTab = document.getElementById(encryptActive ? 'encrypt-tab' : 'decrypt-tab');
    tabs.forEach(function (tab) {
      const active = tab === activeTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.encrypt.hidden = !encryptActive;
    panels.decrypt.hidden = encryptActive;
    tablist.dataset.active = name;
    if (moveFocus) activeTab.focus();
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      setActiveTab(tab.id === 'encrypt-tab' ? 'encrypt' : 'decrypt', false);
    });
  });
  tablist.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const activeIndex = tabs.indexOf(document.activeElement);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextTab = tabs[(activeIndex + direction + tabs.length) % tabs.length];
    setActiveTab(nextTab.id === 'encrypt-tab' ? 'encrypt' : 'decrypt', true);
  });

  document.querySelectorAll('.toggle-password').forEach(function (button) {
    button.addEventListener('click', function () {
      const input = button.closest('.password-control').querySelector('input');
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      button.textContent = showing ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(showing));
      const label = input.closest('.field').querySelector('label').textContent;
      const layerNumber = label.match(/Layer\s+(\d+)/i);
      button.setAttribute('aria-label', (showing ? 'Hide ' : 'Show ') + 'layer ' + layerNumber[1] + ' password');
    });
  });

  // Rejection sampling avoids modulo bias when generating each random password layer.
  function randomCharacter(alphabet) {
    const range = 0x100000000;
    const limit = Math.floor(range / alphabet.length) * alphabet.length;
    const sample = new Uint32Array(1);
    do {
      crypto.getRandomValues(sample);
    } while (sample[0] >= limit);
    return alphabet[sample[0] % alphabet.length];
  }

  function randomLayer(alphabet, length) {
    let value = '';
    for (let index = 0; index < length; index += 1) value += randomCharacter(alphabet);
    return value;
  }

  document.querySelectorAll('.generate-password').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!window.crypto || !crypto.getRandomValues) {
        showToast('Secure randomness is unavailable. Use HTTPS or localhost.');
        return;
      }
      const prefix = button.dataset.prefix;
      document.getElementById(prefix + '-layer-1').value = randomLayer(DIGITS, 6);
      document.getElementById(prefix + '-layer-2').value = randomLayer(ALPHANUMERIC, 8);
      document.getElementById(prefix + '-layer-3').value = randomLayer(SYMBOLS, 4);
      showToast('Random password created. Save it securely before continuing.');
    });
  });

  // Validate all password layers before concatenating the fixed 18-character passphrase.
  function getPassphrase(prefix) {
    const layer1 = document.getElementById(prefix + '-layer-1').value;
    const layer2 = document.getElementById(prefix + '-layer-2').value;
    const layer3 = document.getElementById(prefix + '-layer-3').value;
    if (!/^[0-9]{6}$/.test(layer1)) throw new Error('Layer 1 must contain exactly 6 digits.');
    if (!/^[A-Za-z0-9]{8}$/.test(layer2)) throw new Error('Layer 2 must contain exactly 8 letters or digits.');
    const symbols = Array.from(layer3);
    if (symbols.length !== 4 || symbols.some(function (character) { return !SYMBOLS.includes(character); })) {
      throw new Error('Layer 3 must contain exactly 4 allowed symbols.');
    }
    return layer1 + layer2 + layer3;
  }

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
    const keyMaterial = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  // Every encryption uses fresh salt and IV; AES-GCM includes its authentication tag in the output bytes.
  async function encryptMessage(message, passphrase) {
    const plaintext = new TextEncoder().encode(message);
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt', ITERATIONS_V2);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plaintext);
    return ['v2', bytesToBase64(salt), bytesToBase64(iv), bytesToBase64(new Uint8Array(encrypted))].join(':');
  }

  // Keep parse, authentication, and UTF-8 failures indistinguishable to the user.
  async function decryptMessage(encoded, passphrase) {
    try {
      const parts = encoded.trim().split(':');
      let saltPart;
      let ivPart;
      let ciphertextPart;
      let iterations;
      if (parts.length === 4 && parts[0] === 'v2') {
        saltPart = parts[1]; ivPart = parts[2]; ciphertextPart = parts[3]; iterations = ITERATIONS_V2;
      } else if (parts.length === 3) {
        saltPart = parts[0]; ivPart = parts[1]; ciphertextPart = parts[2]; iterations = ITERATIONS_LEGACY;
      } else {
        throw new Error('Invalid data.');
      }

      const salt = base64ToBytes(saltPart);
      const iv = base64ToBytes(ivPart);
      const ciphertext = base64ToBytes(ciphertextPart);
      if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) {
        throw new Error('Invalid data.');
      }

      const key = await deriveKey(passphrase, salt, 'decrypt', iterations);
      const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ciphertext);
      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } catch (_) {
      throw new Error('Decryption failed. Check the data and password.');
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
    const originalButtonText = mode === 'encrypt' ? 'Encrypt message' : 'Decrypt message';
    const output = document.getElementById(mode + '-output');

    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    button.textContent = mode === 'encrypt' ? 'Encrypting…' : 'Decrypting…';
    setStatus(status, mode === 'encrypt' ? 'Deriving key and encrypting' : 'Deriving key and decrypting', 'processing');

    try {
      if (!window.crypto || !crypto.subtle) throw new Error('Web Crypto is unavailable. Use HTTPS or localhost.');
      const passphrase = getPassphrase(mode);
      let result;
      if (mode === 'encrypt') {
        const message = document.getElementById('encrypt-message').value;
        if (!message.length) throw new Error('Enter a message to encrypt.');
        result = await encryptMessage(message, passphrase);
        setStatus(status, 'Message encrypted successfully.', 'success');
      } else {
        const encoded = document.getElementById('decrypt-data').value;
        if (!encoded.trim()) throw new Error('Paste encrypted data to decrypt.');
        result = await decryptMessage(encoded, passphrase);
        setStatus(status, 'Message decrypted successfully.', 'success');
      }
      output.value = result;
    } catch (error) {
      setStatus(status, error.message || (mode === 'encrypt' ? 'Encryption failed.' : 'Decryption failed.'), 'error');
      shake(button);
    } finally {
      button.disabled = false;
      button.textContent = originalButtonText;
      form.removeAttribute('aria-busy');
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
    toast.classList.add('is-visible');
    toastTimer = window.setTimeout(function () { toast.classList.remove('is-visible'); }, 2200);
  }

  document.querySelectorAll('.copy-button').forEach(function (button) {
    button.addEventListener('click', async function () {
      const textarea = document.getElementById(button.dataset.copyTarget);
      if (!textarea.value) { showToast('Nothing to copy yet.'); return; }
      try {
        await copyText(textarea);
        const originalText = button.dataset.originalText || button.textContent.trim();
        button.dataset.originalText = originalText;
        button.textContent = 'Copied!';
        button.classList.add('is-copied');
        showToast('Copied to clipboard!');
        window.setTimeout(function () {
          button.textContent = originalText;
          button.classList.remove('is-copied');
        }, 1600);
      } catch (_) {
        showToast('Could not copy. Please select and copy the text.');
      }
    });
  });

  setActiveTab('encrypt', false);
}());
