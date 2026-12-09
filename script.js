(function () {
  'use strict';

  // ---- Configuration -------------------------------------------------------
  const ITERATIONS = 2000;
  const KEY_WORDS = 256 / 32;   // AES-256 key = 8 x 32-bit words
  const SALT_BYTES = 16;
  const IV_BYTES = 16;

  // Three-layer password rules
  const RE_LAYER1 = /^\d{6}$/;                              // 6 digits
  const RE_LAYER2 = /^[A-Za-z0-9]{8}$/;                     // 8 letters or numbers
  const RE_LAYER3 = /^[!@#$%^&*()\-_=+[\]{};:,.?\/~]{4}$/;  // 4 symbols

  // ---- Helpers -------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  function showStatus(el, message, type) {
    el.textContent = message;
    el.className = 'status' + (type ? ' ' + type : '');
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('hide'), 1600);
    setTimeout(() => toast.remove(), 2000);
  }

  // ---- Password handling ---------------------------------------------------
  function getPassphrase(prefix) {
    const l1 = $(prefix + '-p1').value;
    const l2 = $(prefix + '-p2').value;
    const l3 = $(prefix + '-p3').value;

    if (!RE_LAYER1.test(l1)) throw new Error('Layer 1 must be exactly 6 digits.');
    if (!RE_LAYER2.test(l2)) throw new Error('Layer 2 must be exactly 8 letters or numbers.');
    if (!RE_LAYER3.test(l3)) throw new Error('Layer 3 must be exactly 4 symbols.');

    return l1 + l2 + l3;
  }

  function deriveKey(passphrase, salt) {
    return CryptoJS.PBKDF2(passphrase, salt, {
      keySize: KEY_WORDS,
      iterations: ITERATIONS,
      hasher: CryptoJS.algo.SHA256
    });
  }

  // ---- Crypto --------------------------------------------------------------
  // Output format: salt:iv:ciphertext (all Base64)
  function encryptMessage(plainText, passphrase) {
    const salt = CryptoJS.lib.WordArray.random(SALT_BYTES);
    const iv = CryptoJS.lib.WordArray.random(IV_BYTES);
    const key = deriveKey(passphrase, salt);

    const encrypted = CryptoJS.AES.encrypt(plainText, key, {
      iv: iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
    });

    return [salt, iv, encrypted.ciphertext]
      .map((word) => word.toString(CryptoJS.enc.Base64))
      .join(':');
  }

  function decryptMessage(payload, passphrase) {
    const parts = payload.trim().split(':');
    if (parts.length !== 3) {
      throw new Error('Encrypted data must use the salt:iv:ciphertext format.');
    }

    const salt = CryptoJS.enc.Base64.parse(parts[0]);
    const iv = CryptoJS.enc.Base64.parse(parts[1]);
    const ciphertext = CryptoJS.enc.Base64.parse(parts[2]);

    if (salt.sigBytes !== SALT_BYTES || iv.sigBytes !== IV_BYTES || ciphertext.sigBytes === 0) {
      throw new Error('Encrypted data is malformed.');
    }

    const key = deriveKey(passphrase, salt);
    let text = '';

    try {
      const decrypted = CryptoJS.AES.decrypt(
        CryptoJS.lib.CipherParams.create({ ciphertext: ciphertext }),
        key,
        {
          iv: iv,
          mode: CryptoJS.mode.CBC,
          padding: CryptoJS.pad.Pkcs7
        }
      );
      text = decrypted.toString(CryptoJS.enc.Utf8);
    } catch (err) {
      text = '';
    }

    if (!text) {
      throw new Error('Decryption failed. Check the password layers and the encrypted data.');
    }
    return text;
  }

  // ---- Tabs ----------------------------------------------------------------
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const tabList = document.querySelector('[role="tablist"]');
  const indicator = document.querySelector('.tab-indicator');
  const panels = {
    encrypt: $('panel-encrypt'),
    decrypt: $('panel-decrypt')
  };

  function moveIndicator(tab) {
    indicator.style.width = tab.offsetWidth + 'px';
    indicator.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
  }

  function activateTab(tab) {
    tabs.forEach((t) => {
      const selected = t === tab;
      t.classList.toggle('active', selected);
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
    });

    const mode = tab.dataset.mode;
    Object.keys(panels).forEach((key) => {
      panels[key].hidden = key !== mode;
    });

    moveIndicator(tab);
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => activateTab(tab));
  });

  tabList.addEventListener('keydown', (e) => {
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const step = e.key === 'ArrowRight' ? 1 : tabs.length - 1;
      const next = tabs[(idx + step) % tabs.length];
      next.focus();
      activateTab(next);
    }
  });

  // ---- Password visibility toggles ----------------------------------------
  document.querySelectorAll('.toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.target);
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
      btn.setAttribute('aria-pressed', String(!showing));
    });
  });

  // ---- Copy to clipboard ---------------------------------------------------
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }

    // Fallback for non-secure contexts
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) {
        resolve();
      } else {
        reject(new Error('Copy failed'));
      }
    });
  }

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const original = btn.textContent;
    btn.addEventListener('click', () => {
      const output = $(btn.dataset.copy);
      if (!output.value) {
        showToast('Nothing to copy yet');
        return;
      }
      copyText(output.value)
        .then(() => {
          btn.textContent = 'Copied!';
          btn.classList.add('copied');
          showToast('Copied to clipboard');
          setTimeout(() => {
            btn.textContent = original;
            btn.classList.remove('copied');
          }, 1600);
        })
        .catch(() => showToast('Copy failed. Select the text and copy manually.'));
    });
  });

  // ---- Actions -------------------------------------------------------------
  function runAction(btn, statusEl, outputEl, work) {
    try {
      outputEl.value = work();
      showStatus(statusEl, 'Done.', 'success');
    } catch (err) {
      outputEl.value = '';
      showStatus(statusEl, err.message, 'error');
      btn.classList.remove('shake');
      void btn.offsetWidth; // restart animation
      btn.classList.add('shake');
    }
  }

  $('enc-btn').addEventListener('click', (e) => {
    runAction(e.currentTarget, $('enc-status'), $('enc-output'), () => {
      const message = $('enc-message').value;
      if (!message.trim()) {
        throw new Error('Enter a message to encrypt.');
      }
      const passphrase = getPassphrase('enc');
      return encryptMessage(message, passphrase);
    });
  });

  $('dec-btn').addEventListener('click', (e) => {
    runAction(e.currentTarget, $('dec-status'), $('dec-output'), () => {
      const payload = $('dec-input').value;
      if (!payload.trim()) {
        throw new Error('Paste the encrypted data to decrypt.');
      }
      const passphrase = getPassphrase('dec');
      return decryptMessage(payload, passphrase);
    });
  });

  // ---- Init ----------------------------------------------------------------
  window.addEventListener('resize', () => {
    const active = tabs.find((t) => t.classList.contains('active'));
    if (active) moveIndicator(active);
  });

  window.addEventListener('load', () => {
    const active = tabs.find((t) => t.classList.contains('active'));
    if (active) moveIndicator(active);
  });

  activateTab(tabs.find((t) => t.classList.contains('active')));
})();
