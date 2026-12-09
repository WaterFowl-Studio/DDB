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
    const encryptActive = name === 'encrypt';
    const activeTab = document.getElementById(
      encryptActive ? 'encrypt-tab' : 'decrypt-tab'
    );

    tabs.forEach(function (tab) {
      const active = tab === activeTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });

    panels.encrypt.hidden = !encryptActive;
    panels.decrypt.hidden = encryptActive;
    tablist.dataset.active = name;

    if (moveFocus) {
      activeTab.focus();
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
    const activeIndex = tabs.indexOf(document.activeElement);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (activeIndex + direction + tabs.length) % tabs.length;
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

      const fieldLabel = input.closest('.password-field').querySelector('.field-label');
      const layerName = fieldLabel.textContent.split(' ')[0];
      button.setAttribute(
        'aria-label',
        (showing ? 'Hide ' : 'Show ') + layerName + ' password'
      );
    });
  });

  // Validate each password layer before combining the 18-character passphrase.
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

    if (
      Array.from(layer3).length !== 4 ||
      Array.from(layer3).some(function (character) {
        return !SYMBOLS.includes(character);
      })
    ) {
      throw new Error('Layer 3 must contain exactly 4 allowed symbols.');
    }

    return layer1 + layer2 + layer3;
  }

  function bytesToBase64(bytes) {
    let binary = '';

    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]);
    }

    return btoa(binary);
  }

  function base64ToBytes(value) {
    const validBase64 =
      /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

    if (!value || !validBase64.test(value)) {
      throw new Error('Invalid data.');
    }

    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);

    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    if (bytesToBase64(bytes) !== value) {
      throw new Error('Invalid data.');
    }

    return bytes;
  }

  async function deriveKey(passphrase, salt, usage) {
    const passphraseBytes = new TextEncoder().encode(passphrase);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passphraseBytes,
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
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  // Web Crypto AES-GCM appends its authentication tag to the ciphertext bytes.
  async function encryptMessage(message, passphrase) {
    const plaintext = new TextEncoder().encode(message);
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt');

    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      plaintext
    );

    return [
      bytesToBase64(salt),
      bytesToBase64(iv),
      bytesToBase64(new Uint8Array(encrypted))
    ].join(':');
  }

  // Malformed input, tampering, and incorrect passwords share one decryption error.
  async function decryptMessage(encoded, passphrase) {
    try {
      const parts = encoded.trim().split(':');

      if (parts.length !== 3) {
        throw new Error('Invalid data.');
      }

      const salt = base64ToBytes(parts[0]);
      const iv = base64ToBytes(parts[1]);
      const ciphertext = base64ToBytes(parts[2]);

      if (
        salt.length !== SALT_BYTES ||
        iv.length !== IV_BYTES ||
        ciphertext.length < 16
      ) {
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

    const form = event.currentTarget;
    const button = form.querySelector('.action-button');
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
      const encrypted = await encryptMessage(message, passphrase);

      document.getElementById('encrypt-output').value = encrypted;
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

    const form = event.currentTarget;
    const button = form.querySelector('.action-button');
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
      const decrypted = await decryptMessage(encoded, passphrase);

      document.getElementById('decrypt-output').value = decrypted;
      setStatus(status, 'Message decrypted successfully.', 'success');
    } catch (error) {
      const isLayerValidationError = /^Layer /.test(error.message);

      setStatus(
        status,
        isLayerValidationError ? error.message : (error.message || 'Decryption failed.'),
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

        const originalText = button.dataset.originalText || button.textContent.trim();
        button.dataset.originalText = originalText;
        button.textContent = 'Copied!';
        button.classList.add('is-copied');
        showToast('Copied to clipboard!');

        window.setTimeout(function () {
          button.innerHTML = '<span aria-hidden="true">▢</span> ' + originalText;
          button.classList.remove('is-copied');
        }, 1600);
      } catch (_) {
        showToast('Could not copy. Please select and copy the text.');
      }
    });
  });

  setActiveTab('encrypt', false);
}());
