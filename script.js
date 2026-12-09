/* ---------- Helper: derive key from three layers ---------- */
function deriveKey(l1, l2, l3) {
    // Concatenate layers (you can change the mixing strategy if you wish)
    const passphrase = `${l1}${l2}${l3}`;
    // PBKDF2 with 2000 iterations, 256‑bit key
    return CryptoJS.PBKDF2(passphrase, CryptoJS.lib.WordArray.random(128/8), {
        keySize: 256/32,
        iterations: 2000
    });
}

/* ---------- Encryption ---------- */
function encryptMessage(plain, l1, l2, l3) {
    const key = deriveKey(l1, l2, l3);
    const iv  = CryptoJS.lib.WordArray.random(128/8);
    const salt = CryptoJS.lib.WordArray.random(128/8);
    const encrypted = CryptoJS.AES.encrypt(plain, key, { iv: iv });

    // Output: salt:iv:ciphertext (all Base64)
    return [
        CryptoJS.enc.Base64.stringify(salt),
        CryptoJS.enc.Base64.stringify(iv),
        encrypted.ciphertext.toString(CryptoJS.enc.Base64)
    ].join(':');
}

/* ---------- Decryption ---------- */
function decryptMessage(cipherStr, l1, l2, l3) {
    const parts = cipherStr.split(':');
    if (parts.length !== 3) throw new Error('Invalid format – expected salt:iv:ciphertext');

    const [saltB64, ivB64, ctB64] = parts;
    const key = deriveKey(l1, l2, l3);
    const iv  = CryptoJS.enc.Base64.parse(ivB64);
    const ct  = CryptoJS.enc.Base64.parse(ctB64);

    const decrypted = CryptoJS.AES.decrypt(
        { ciphertext: ct },
        key,
        { iv: iv }
    );
    return decrypted.toString(CryptoJS.enc.Utf8);
}

/* ---------- UI interactions ---------- */
document.addEventListener('DOMContentLoaded', () => {
    // Tab handling
    const tabs = document.querySelectorAll('.tab');
    const indicator = document.querySelector('.indicator');
    const panels = { encrypt: document.getElementById('encrypt'), decrypt: document.getElementById('decrypt') };

    function updateIndicator(activeTab) {
        const rect = activeTab.getBoundingClientRect();
        const parentRect = activeTab.parentElement.getBoundingClientRect();
        indicator.style.left = `${activeTab.offsetLeft}px`;
        indicator.style.width = `${rect.width}px`;
    }

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            updateIndicator(tab);

            // Show correct panel
            Object.values(panels).forEach(p => p.classList.add('hidden'));
            panels[tab.dataset.target].classList.remove('hidden');
        });
    });
    // Initialise indicator
    updateIndicator(document.querySelector('.tab.active'));

    // Password visibility toggles
    document.querySelectorAll('.toggle-pw').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.target);
            target.type = target.type === 'password' ? 'text' : 'password';
            btn.textContent = target.type === 'password' ? '👁️' : '🙈';
        });
    });

    // Encryption button
    document.getElementById('encBtn').addEventListener('click', () => {
        try {
            const plain = document.getElementById('plainText').value;
            const l1 = document.getElementById('layer1').value.trim();
            const l2 = document.getElementById('layer2').value.trim();
            const l3 = document.getElementById('layer3').value.trim();

            if (!plain) throw new Error('Message cannot be empty');
            if (!/^\d{6}$/.test(l1)) throw new Error('Layer 1 must be 6 digits');
            if (!/^[A-Za-z0-9]{8}$/.test(l2)) throw new Error('Layer 2 must be 8 alphanumeric characters');
            if (!/^[!@#$%^&*]{4}$/.test(l3)) throw new Error('Layer 3 must be 4 symbols');

            const cipher = encryptMessage(plain, l1, l2, l3);
            document.getElementById('cipherText').value = cipher;
        } catch (e) {
            alert(e.message);
        }
    });

    // Decryption button
    document.getElementById('decBtn').addEventListener('click', () => {
        try {
            const cipher = document.getElementById('cipherInput').value.trim();
            const l1 = document.getElementById('dLayer1').value.trim();
            const l2 = document.getElementById('dLayer2').value.trim();
            const l3 = document.getElementById('dLayer3').value.trim();

            if (!cipher) throw new Error('Ciphertext cannot be empty');
            if (!/^\d{6}$/.test(l1)) throw new Error('Layer 1 must be 6 digits');
            if (!/^[A-Za-z0-9]{8}$/.test(l2)) throw new Error('Layer 2 must be 8 alphanumeric characters');
            if (!/^[!@#$%^&*]{4}$/.test(l3)) throw new Error('Layer 3 must be 4 symbols');

            const plain = decryptMessage(cipher, l1, l2, l3);
            document.getElementById('plainOutput').value = plain;
        } catch (e) {
            alert(e.message);
        }
    });

    // Copy‑to‑clipboard buttons
    function showToast(msg) {
        const toast = document.createElement('div');
        toast.className = 'toast show';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 1500);
    }

    document.querySelectorAll('.copyBtn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.target);
            target.select();
            navigator.clipboard.writeText(target.value).then(() => {
                showToast('Copied to clipboard!');
            }).catch(() => {
                alert('Copy failed');
            });
        });
    });
});
