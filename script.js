/* -------------------------------------------------------------
   DDB Vault – Full JavaScript
   • Tab handling
   • Password visibility toggles
   • Copy‑to‑clipboard with feedback
   • Three‑layer password validation
   • AES‑256 encryption/decryption (CryptoJS)
   ------------------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
    /* ---------- TAB SWITCHING ---------- */
    const tabs = document.querySelectorAll('.tab');
    const panels = document.querySelectorAll('.tab-content');

    tabs.forEach(t => t.addEventListener('click', () => {
        tabs.forEach(b => b.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));

        t.classList.add('active');
        document.getElementById(t.dataset.tab).classList.add('active');
    }));

    /* ---------- COPY TO CLIPBOARD ---------- */
    window.copyToClipboard = (elemId) => {
        const el = document.getElementById(elemId);
        el.select();
        document.execCommand('copy');

        const btn = el.nextElementSibling;
        btn.innerHTML = '<i class="fas fa-check"></i>';
        setTimeout(() => btn.innerHTML = '<i class="far fa-copy"></i>', 2000);
    };

    /* ---------- PASSWORD VISIBILITY TOGGLE ---------- */
    window.togglePassword = (fieldId) => {
        const field = document.getElementById(fieldId);
        const icon  = field.nextElementSibling.querySelector('i');

        if (field.type === 'password') {
            field.type = 'text';
            icon.classList.replace('fa-eye-slash', 'fa-eye');
        } else {
            field.type = 'password';
            icon.classList.replace('fa-eye', 'fa-eye-slash');
        }
    };

    /* ---------- VALIDATION ---------- */
    const validatePasswords = (l1, l2, l3) => {
        const p1 = /^\d{6}$/.test(l1);                                   // 6 digits
        const p2 = /^[a-zA-Z0-9]{8}$/.test(l2);                          // 8 alphanumeric
        const p3 = /^[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{4}$/.test(l3); // 4 symbols
        return { valid: p1 && p2 && p3, p1, p2, p3 };
    };

    /* ---------- AES‑256 ENCRYPTION ---------- */
    const encryptMessage = (msg, l1, l2, l3) => {
        try {
            const baseKey = l1 + l2 + l3;                       // 18‑char composite
            const salt = CryptoJS.lib.WordArray.random(128/8); // 16‑byte random salt

            // Derive 384‑bit material: 32‑byte AES key + 16‑byte IV
            const derived = CryptoJS.PBKDF2(baseKey, salt, {
                keySize: 48/4,   // 48 bytes = 384 bits
                iterations: 2000
            });

            const iv = CryptoJS.lib.WordArray.create(derived.words.slice(0, 4));   // 16 bytes
            const aesKey = CryptoJS.lib.WordArray.create(derived.words.slice(4)); // 32 bytes

            const encrypted = CryptoJS.AES.encrypt(msg, aesKey, {
                iv: iv,
                mode: CryptoJS.mode.CBC,
                padding: CryptoJS.pad.Pkcs7
            });

            // Encode as Base64 strings separated by ':'
            return `${salt.toString(CryptoJS.enc.Base64)}:` +
                   `${iv.toString(CryptoJS.enc.Base64)}:` +
                   `${encrypted.toString()}`;
        } catch (e) {
            console.error('Encryption error:', e);
            return null;
        }
    };

    /* ---------- AES‑256 DECRYPTION ---------- */
    const decryptMessage = (payload, l1, l2, l3) => {
        try {
            const [b64Salt, b64Iv, b64Cipher] = payload.split(':');
            if (!b64Salt || !b64Iv || !b64Cipher) throw new Error('Invalid payload');

            const salt = CryptoJS.enc.Base64.parse(b64Salt);
            const iv   = CryptoJS.enc.Base64.parse(b64Iv);
            const cipher = CryptoJS.enc.Base64.parse(b64Cipher);

            const baseKey = l1 + l2 + l3;
            const derived = CryptoJS.PBKDF2(baseKey, salt, {
                keySize: 48/4,
                iterations: 2000
            });
            const aesKey = CryptoJS.lib.WordArray.create(derived.words.slice(4));

            const decrypted = CryptoJS.AES.decrypt({ ciphertext: cipher }, aesKey, {
                iv: iv,
                mode: CryptoJS.mode.CBC,
                padding: CryptoJS.pad.Pkcs7
            });

            const plaintext = decrypted.toString(CryptoJS.enc.Utf8);
            return plaintext || null;    // null → wrong password or corrupted data
        } catch (e) {
            console.error('Decryption error:', e);
            return null;
        }
    };

    /* ---------- BUTTON LISTENERS ---------- */
    document.getElementById('encrypt-btn').addEventListener('click', () => {
        const msg = document.getElementById('message-input').value.trim();
        const l1  = document.getElementById('layer1').value.trim();
        const l2  = document.getElementById('layer2').value.trim();
        const l3  = document.getElementById('layer3').value.trim();

        const val = validatePasswords(l1, l2, l3);
        if (!msg) { alert('Enter a message to encrypt.'); return; }
        if (!val.valid) {
            alert('Passwords must match:\n' +
                  '- Layer 1: exactly 6 digits\n' +
                  '- Layer 2: exactly 8 alphanumeric characters\n' +
                  '- Layer 3: exactly 4 symbols');
            return;
        }

        const enc = encryptMessage(msg, l1, l2, l3);
        if (enc) {
            document.getElementById('encrypted-output').value = enc;
        } else {
            alert('Encryption failed – see console for details.');
        }
    });

    document.getElementById('decrypt-btn').addEventListener('click', () => {
        const payload = document.getElementById('encrypted-input').value.trim();
        const l1 = document.getElementById('decrypt-layer1').value.trim();
        const l2 = document.getElementById('decrypt-layer2').value.trim();
        const l3 = document.getElementById('decrypt-layer3').value.trim();

        const val = validatePasswords(l1, l2, l3);
        if (!payload) { alert('Paste an encrypted message to decrypt.'); return; }
        if (!val.valid) {
            alert('Passwords must match the same pattern used for encryption.');
            return;
        }

        const dec = decryptMessage(payload, l1, l2, l3);
        if (dec !== null) {
            document.getElementById('decrypted-output').value = dec;
        } else {
            alert('Decryption failed – check the ciphertext and passwords.');
        }
    });
});
