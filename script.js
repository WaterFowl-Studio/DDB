(function () {
  'use strict';

  const ITERATIONS = 600000;
  const LEGACY_ITERATIONS = 600000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
  const DIGITS = '0123456789';
  const MIXED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' + SYMBOLS;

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

  tabs.forEach(function (tab) { tab.addEventListener('click', function () { setActiveTab(tab.id.replace('-tab', ''), false); }); });
  tablist.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = tabs.indexOf(document.activeElement);
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    setActiveTab(tabs[(index + direction + tabs.length) % tabs.length].id.replace('-tab', ''), true);
  });

  document.addEventListener('click', function (event) {
    const toggle = event.target.closest('.toggle-password');
    if (!toggle) return;
    const input = toggle.closest('.password-control').querySelector('input');
    const showing = input.type === 'password';
    input.type = showing ? 'text' : 'password';
    toggle.textContent = showing ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(showing));
  });

  function getPassphrase(prefix) {
    const one = document.getElementById(prefix + '-layer-1').value;
    const two = document.getElementById(prefix + '-layer-2').value;
    const three = document.getElementById(prefix + '-layer-3').value;
    if (!/^[0-9]{9}$/.test(one)) throw new Error('Part 1 must contain exactly 9 digits.');
    if (Array.from(two).length !== 9 || Array.from(two).some(function (char) { return !SYMBOLS.includes(char); })) throw new Error('Part 2 must contain exactly 9 symbols.');
    if (Array.from(three).length !== 9 || Array.from(three).some(function (char) { return !MIXED.includes(char); })) throw new Error('Part 3 must contain exactly 9 letters, digits, or symbols.');
    return one + two + three;
  }

  function randomCharacter(alphabet) {
    const buffer = new Uint32Array(1);
    const range = 0x100000000;
    const limit = range - (range % alphabet.length);
    do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
    return alphabet[buffer[0] % alphabet.length];
  }
  function randomString(alphabet, length) {
    let value = '';
    for (let index = 0; index < length; index += 1) value += randomCharacter(alphabet);
    return value;
  }

  document.querySelectorAll('.generate-password').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!window.crypto || typeof crypto.getRandomValues !== 'function') { showToast('Secure randomness is unavailable. Use HTTPS or localhost.'); return; }
      const prefix = button.dataset.prefix;
      document.getElementById(prefix + '-layer-1').value = randomString(DIGITS, 9);
      document.getElementById(prefix + '-layer-2').value = randomString(SYMBOLS, 9);
      document.getElementById(prefix + '-layer-3').value = randomString(MIXED, 9);
      showToast('Three-part random password generated. Save it before leaving this page.');
    });
  });

  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(value); return; }
    const temporary = document.createElement('textarea');
    temporary.value = value;
    temporary.style.position = 'fixed';
    temporary.style.opacity = '0';
    document.body.appendChild(temporary);
    temporary.select();
    const copied = document.execCommand('copy');
    temporary.remove();
    if (!copied) throw new Error('Clipboard copy failed.');
  }

  document.querySelectorAll('.copy-password').forEach(function (button) {
    button.addEventListener('click', async function () {
      const input = document.getElementById(button.dataset.copyTarget);
      if (!input || !input.value) { showToast('Nothing to copy yet.'); return; }
      try {
        await copyText(input.value);
        const original = button.textContent;
        button.textContent = 'Copied';
        button.classList.add('is-copied');
        showToast('Password part copied.');
        window.setTimeout(function () { button.textContent = original; button.classList.remove('is-copied'); }, 1400);
      } catch (_) { showToast('Could not copy.'); }
    });
  });

  document.querySelectorAll('.copy-all-keys').forEach(function (button) {
    button.addEventListener('click', async function () {
      const prefix = button.dataset.copyKeys;
      const parts = [1, 2, 3].map(function (number) {
        return document.getElementById(prefix + '-layer-' + number).value;
      });
      if (parts.some(function (part) { return !part; })) { showToast('Generate or enter all three keys first.'); return; }
      const formatted = parts.map(function (code, index) {
        const keyNumber = index + 1;
        return 'Key ' + keyNumber + '\nKey' + keyNumber + 'Code: ' + code;
      }).join('\n\n');
      try {
        await copyText(formatted);
        const original = button.textContent;
        button.textContent = 'All keys copied!';
        button.classList.add('is-copied');
        showToast('All three keys copied to clipboard.');
        window.setTimeout(function () { button.textContent = original; button.classList.remove('is-copied'); }, 1600);
      } catch (_) { showToast('Could not copy keys.'); }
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
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
  }

  async function encryptMessage(message, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(passphrase, salt, 'encrypt', ITERATIONS);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, tagLength: 128 }, key, new TextEncoder().encode(message));
    return ['v3', bytesToBase64(salt), bytesToBase64(iv), bytesToBase64(new Uint8Array(ciphertext))].join(':');
  }

  function getLegacyPassphrase() {
    const one = document.getElementById('legacy-layer-1').value;
    const two = document.getElementById('legacy-layer-2').value;
    const three = document.getElementById('legacy-layer-3').value;
    if (!/^[0-9]{6}$/.test(one)) throw new Error('Enter older Layer 1 (6 digits).');
    if (!/^[A-Za-z0-9]{8}$/.test(two)) throw new Error('Enter older Layer 2 (8 letters/digits).');
    if (Array.from(three).length !== 4 || Array.from(three).some(function (char) { return !SYMBOLS.includes(char); })) throw new Error('Enter older Layer 3 (4 symbols).');
    return one + two + three;
  }

  async function decryptMessage(encoded, passphrase, iterations) {
    try {
      const parts = encoded.trim().split(':');
      let saltText, ivText, ciphertextText;
      if (parts.length === 4 && parts[0] === 'v3') { saltText = parts[1]; ivText = parts[2]; ciphertextText = parts[3]; }
      else if (parts.length === 3) { saltText = parts[0]; ivText = parts[1]; ciphertextText = parts[2]; }
      else throw new Error('Malformed ciphertext.');
      const salt = base64ToBytes(saltText);
      const iv = base64ToBytes(ivText);
      const ciphertext = base64ToBytes(ciphertextText);
      if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) throw new Error('Malformed ciphertext.');
      const key = await deriveKey(passphrase, salt, 'decrypt', iterations);
      const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv, tagLength: 128 }, key, ciphertext);
      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } catch (_) { throw new Error('Decryption failed. Check the encrypted data and password.'); }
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
    } finally { button.disabled = false; }
  }
  document.getElementById('encrypt-form').addEventListener('submit', function (event) { handleSubmit(event, 'encrypt'); });
  document.getElementById('decrypt-form').addEventListener('submit', function (event) { handleSubmit(event, 'decrypt'); });

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = window.setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }
  document.querySelectorAll('.copy-button').forEach(function (button) {
    button.addEventListener('click', async function () {
      const target = document.getElementById(button.dataset.copyTarget || button.dataset.copy);
      if (!target || !target.value) { showToast('Nothing to copy yet.'); return; }
      try {
        await copyText(target.value);
        const original = button.dataset.originalText || button.textContent.trim();
        button.dataset.originalText = original;
        button.textContent = 'Copied!';
        button.classList.add('is-copied');
        showToast('Copied to clipboard!');
        window.setTimeout(function () { button.textContent = original; button.classList.remove('is-copied'); }, 1600);
      } catch (_) { showToast('Could not copy. Please select and copy the text.'); }
    });
  });

  setActiveTab('encrypt', false);
}());
