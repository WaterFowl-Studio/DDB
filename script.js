(function () {
  'use strict';

  const ITERATIONS = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const tablist = document.querySelector('[role="tablist"]');
  const panels = {
    encrypt: document.getElementById('encrypt-panel'),
    decrypt: document.getElementById('decrypt-panel')
  };
  const toast = document.getElementById('toast');
  let toastTimer;

  function setActiveTab(name, moveFocus) {
    const isEncrypt = name === 'encrypt';
    const tab = document.getElementById(isEncrypt ? 'encrypt-tab' : 'decrypt-tab');

    tabs.forEach(function (item) {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });

    panels.encrypt.hidden = !isEncrypt;
    panels.decrypt.hidden = isEncrypt;
    tablist.dataset.active = name;

    if (moveFocus) {
      tab.focus();
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      setActiveTab(tab.id === 'encrypt-tab' ? 'encrypt' : 'decrypt', false);
    });
  });

  tablist.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }

    event.preventDefault();
    const currentIndex = tabs.indexOf(document.activeElement);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (currentIndex + direction + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab.id === 'encrypt-tab' ? 'encrypt' : 'decrypt', true);
  });

  document.querySelectorAll('.visibility-toggle').forEach(function (button) {
    button.addEventListener('click', function () {
      const input = document.getElementById(button.dataset.target);
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      button.textContent = showing ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(showing));
      const layerLabel = input.closest('.password-field').querySelector('.field-label').textContent;
      button.setAttribute(
        'aria-label',
        (showing ? 'Hide ' : 'Show ') + layerLabel.split(' ·')[0] + ' password'
      );
    });
  });

  // Validate each layer before concatenating the passphrase.
  function getPassphrase(prefix) {
    const layer1 = document.getElementById(prefix + '-layer-1').value;
    const layer2 = document.getElementById(prefix + '-layer-2').value;
    const layer3 = document.getElementById(prefix + '-layer-3').value;

    if (!/^[0-9]{6}$/.test(layer1)) {
      throw new Error('Layer 1 must contain exactly 6 digits.');
    }
    if (!/^[A-Za-z0-9]{8}$/.test(layer2)) {
      throw new Error('Layer 2 must contain exactly 8 letters or numbers.');
    }
    if (layer3.length !== 4 || Array.from(layer3).some(function (character) {
      return !SYMBOLS.includes(character);
    })) {
      throw new Error('Layer 3 must contain exactly 4 allowed symbols.');
    }

    return layer1 + layer2 + layer3;
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToBytes(value) {
    if (!value || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
      throw new Error('Invalid data.');
    }

    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    // Reject alternate or non-canonical Base64 encodings.
    if (bytesToBase64(bytes) !== value) {
      throw new Error('Invalid data.');
    }
    return bytes;
  }

  async function deriveKey(passphrase, salt, usage) {
    const encoder = new TextEncoder();
    const material = await crypto.subtle.importKey(
      'raw',
      encoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: ITERATIONS,
        hash: 'SHA-256'
      },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  // AES-GCM appends its authentication tag to the returned ciphertext.
  async function encryptMessage(message, passphrase) {
    const encoder = new TextEncoder();
    const plaintext = encoder.encode(message);
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt');
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      plaintext
    );

    return [
      bytesToBase64(salt),
      bytesToBase64(iv),
      bytesToBase64(new Uint8Array(ciphertext))
    ].join(':');
  }

  // Parsing, length checks, authentication, and fatal decoding are handled before output.
  async function decryptMessage(encoded, passphrase) {
    try {
      const parts = encoded.trim().split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid data.');
      }

      const salt = base64ToBytes(parts[0]);
      const iv = base64ToBytes(parts[1]);
      const ciphertext = base64ToBytes(parts[2]);

      if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) {
        throw new Error('Invalid data.');
      }

      const key = await deriveKey(passphrase, salt, 'decrypt');
      const plaintext = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv },
        key,
        ciphertext
      );

      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } catch (_) {
      // Keep malformed input, tampering, and password failures indistinguishable.
      throw new Error('Decryption failed. Check the data and password.');
    }
  }

  function setStatus(element, message, kind) {
    element.textContent = message;
    element.classList.remove('success', 'error');
    if (kind) {
      element.classList.add(kind);
    }
  }

  function shake(button) {
    button.classList.remove('shake');
    void button.offsetWidth;
    button.classList.add('shake');
    button.addEventListener('animationend', function () {
      button.classList.remove('shake');
    }, { once: true });
  }

  document.getElementById('encrypt-form').addEventListener('submit', async function (event) {
    event.preventDefault();

    const button = event.currentTarget.querySelector('.action-button');
    const status = document.getElementById('encrypt-status');
    button.disabled = true;
    setStatus(status, '', '');

    try {
      if (!window.crypto || !crypto.subtle) {
        throw new Error('Web Crypto is unavailable. Use HTTPS or localhost.');
      }

      const message = document.getElementById('encrypt-message').value;
      if (!message.length) {
        throw new Error('Enter a message to encrypt.');
      }

      const passphrase = getPassphrase('encrypt');
      const result = await encryptMessage(message, passphrase);
      document.getElementById('encrypt-output').value = result;
      setStatus(status, 'Message encrypted successfully.', 'success');
    } catch (error) {
      setStatus(status, error.message || 'Encryption failed.', 'error');
      shake(button);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('decrypt-form').addEventListener('submit', async function (event) {
    event.preventDefault();

    const button = event.currentTarget.querySelector('.action-button');
    const status = document.getElementById('decrypt-status');
    button.disabled = true;
    setStatus(status, '', '');

    try {
      if (!window.crypto || !crypto.subtle) {
        throw new Error('Web Crypto is unavailable. Use HTTPS or localhost.');
      }

      const encoded = document.getElementById('decrypt-data').value;
      if (!encoded.trim()) {
        throw new Error('Paste encrypted data to decrypt.');
      }

      const passphrase = getPassphrase('decrypt');
      const result = await decryptMessage(encoded, passphrase);
      document.getElementById('decrypt-output').value = result;
      setStatus(status, 'Message decrypted successfully.', 'success');
    } catch (error) {
      const isLayerMessage = /^Layer /.test(error.message);
      setStatus(
        status,
        isLayerMessage ? error.message : (error.message || 'Decryption failed.'),
        'error'
      );
      shake(button);
    } finally {
      button.disabled = false;
    }
  });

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
    if (!copied) {
      throw new Error('Clipboard copy failed.');
    }
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('show');
    }, 2200);
  }

  document.querySelectorAll('.copy-button').forEach(function (button) {
    button.addEventListener('click', async function () {
      const textarea = document.getElementById(button.dataset.copy);
      if (!textarea.value) {
        showToast('Nothing to copy yet.');
        return;
      }

      try {
        await copyText(textarea);
        const originalText = button.dataset.originalText || button.textContent;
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
