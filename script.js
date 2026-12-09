document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');
    const encryptBtn = document.getElementById('encrypt-btn');
    const decryptBtn = document.getElementById('decrypt-btn');
    const copyButtons = document.querySelectorAll('.copy-btn');

    // Initialize
    setupTabs();
    setupCopyButtons();

    // Tab functionality
    function setupTabs() {
        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                const tabId = button.getAttribute('data-tab');

                // Update buttons
                tabButtons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');

                // Update content
                tabContents.forEach(content => {
                    content.classList.remove('active');
                    if (content.id === tabId) {
                        content.classList.add('active');
                    }
                });
            });
        });
    }

    // Copy to clipboard functionality
    function setupCopyButtons() {
        copyButtons.forEach(button => {
            button.addEventListener('click', () => {
                const targetId = button.getAttribute('data-clipboard-target');
                const targetElement = document.getElementById(targetId);

                if (targetElement) {
                    targetElement.select();
                    document.execCommand('copy');

                    // Visual feedback
                    button.innerHTML = '<i class="fas fa-check"></i>';
                    setTimeout(() => {
                        button.innerHTML = '<i class="far fa-copy"></i>';
                    }, 2000);
                }
            });
        });
    }

    // Password validation
    function validatePasswords(layer1, layer2, layer3) {
        const layer1Regex = /^\d{6}$/;
        const layer2Regex = /^[a-zA-Z0-9]{8}$/;
        const layer3Regex = /^[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{4}$/;

        return {
            layer1: layer1Regex.test(layer1),
            layer2: layer2Regex.test(layer2),
            layer3: layer3Regex.test(layer3)
        };
    }

    // Encryption/Decryption functions (simplified for demo)
    function encryptMessage(message, layer1, layer2, layer3) {
        // In a real implementation, this would use AES-256
        // For demo purposes, we'll just combine the passwords with the message
        const combinedKey = layer1 + layer2 + layer3;
        return btoa(combinedKey + '||' + message);
    }

    function decryptMessage(encrypted, layer1, layer2, layer3) {
        try {
            // In a real implementation, this would use AES-256 decryption
            const combinedKey = layer1 + layer2 + layer3;
            const decoded = atob(encrypted);
            const parts = decoded.split('||');

            if (parts[0] === combinedKey) {
                return parts[1];
            } else {
                throw new Error('Invalid password combination');
            }
        } catch (e) {
            return null;
        }
    }

    // Event listeners for buttons
    encryptBtn.addEventListener('click', () => {
        const message = document.getElementById('message-input').value;
        const layer1 = document.getElementById('layer1').value;
        const layer2 = document.getElementById('layer2').value;
        const layer3 = document.getElementById('layer3').value;

        const validation = validatePasswords(layer1, layer2, layer3);

        if (!message) {
            alert('Please enter a message to encrypt');
            return;
        }

        if (!validation.layer1 || !validation.layer2 || !validation.layer3) {
            alert('Please enter valid passwords for all layers:\n\n' +
                  '- Layer 1: 6-digit number\n' +
                  '- Layer 2: 8-character alphanumeric\n' +
                  '- Layer 3: 4-character symbol mix');
            return;
        }

        const encrypted = encryptMessage(message, layer1, layer2, layer3);
        document.getElementById('encrypted-output').value = encrypted;
    });

    decryptBtn.addEventListener('click', () => {
        const encrypted = document.getElementById('encrypted-input').value;
        const layer1 = document.getElementById('decrypt-layer1').value;
        const layer2 = document.getElementById('decrypt-layer2').value;
        const layer3 = document.getElementById('decrypt-layer3').value;

        const validation = validatePasswords(layer1, layer2, layer3);

        if (!encrypted) {
            alert('Please enter an encrypted message to decrypt');
            return;
        }

        if (!validation.layer1 || !validation.layer2 || !validation.layer3) {
            alert('Please enter valid passwords for all layers:\n\n' +
                  '- Layer 1: 6-digit number\n' +
                  '- Layer 2: 8-character alphanumeric\n' +
                  '- Layer 3: 4-character symbol mix');
            return;
        }

        const decrypted = decryptMessage(encrypted, layer1, layer2, layer3);

        if (decrypted) {
            document.getElementById('decrypted-output').value = decrypted;
        } else {
            alert('Decryption failed. Please check your passwords and try again.');
        }
    });
});
