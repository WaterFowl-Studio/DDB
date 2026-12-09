document.addEventListener('DOMContentLoaded', function() {
    // Initialize particles.js
    particlesJS('particles-js', {
        "particles": {
            "number": {
                "value": 80,
                "density": {
                    "enable": true,
                    "value_area": 800
                }
            },
            "color": {
                "value": ["#4a6bff", "#ff6b6b", "#28a745", "#17a2b8"]
            },
            "shape": {
                "type": "circle",
                "stroke": {
                    "width": 0,
                    "color": "#000000"
                }
            },
            "opacity": {
                "value": 0.5,
                "random": false,
                "anim": {
                    "enable": false
                }
            },
            "size": {
                "value": 4,
                "random": true,
                "anim": {
                    "enable": false
                }
            },
            "line_linked": {
                "enable": true,
                "distance": 150,
                "color": "#4a6bff",
                "opacity": 0.4,
                "width": 1
            },
            "move": {
                "enable": true,
                "speed": 2,
                "direction": "none",
                "random": false,
                "straight": false,
                "out_mode": "out",
                "bounce": false
            }
        },
        "interactivity": {
            "detect_on": "canvas",
            "events": {
                "onhover": {
                    "enable": true,
                    "mode": "grab"
                },
                "onclick": {
                    "enable": true,
                    "mode": "push"
                },
                "resize": true
            },
            "modes": {
                "grab": {
                    "distance": 140,
                    "line_linked": {
                        "opacity": 1
                    }
                },
                "bubble": {
                    "distance": 400,
                    "size": 40,
                    "duration": 2,
                    "opacity": 8,
                    "speed": 3
                },
                "repulse": {
                    "distance": 200,
                    "duration": 0.4
                },
                "push": {
                    "particles_nb": 4
                },
                "remove": {
                    "particles_nb": 2
                }
            }
        },
        "retina_detect": true
    });

    // Tab switching
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetTab = button.getAttribute('data-tab');

            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(content => content.classList.remove('active'));

            button.classList.add('active');
            document.getElementById(targetTab).classList.add('active');
        });
    });

    // Copy to clipboard functionality
    function setupCopyButton(buttonId, outputId) {
        const copyBtn = document.getElementById(buttonId);
        const output = document.getElementById(outputId);

        copyBtn.addEventListener('click', () => {
            if (output.value) {
                output.select();
                document.execCommand('copy');

                // Show temporary success message
                const originalText = copyBtn.innerHTML;
                copyBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                copyBtn.style.background = 'var(--success)';

                setTimeout(() => {
                    copyBtn.innerHTML = originalText;
                    copyBtn.style.background = 'var(--primary)';
                }, 2000);
            }
        });
    }

    setupCopyButton('copy-encrypt', 'encrypted-output');
    setupCopyButton('copy-decrypt', 'decrypted-output');

    // Encryption/Decryption functions
    document.getElementById('encrypt-btn').addEventListener('click', encryptMessage);
    document.getElementById('decrypt-btn').addEventListener('click', decryptMessage);

    function encryptMessage() {
        const message = document.getElementById('encrypt-message').value;
        const layer1 = document.getElementById('layer1').value;
        const layer2 = document.getElementById('layer2').value;
        const layer3 = document.getElementById('layer3').value;

        if (!message || !layer1 || !layer2 || !layer3) {
            showNotification('Please fill in all password layers and the message to encrypt', 'danger');
            return;
        }

        if (layer1.length !== 6 || !/^\d+$/.test(layer1)) {
            showNotification('Layer 1 must be a 6-digit number', 'danger');
            return;
        }

        if (layer2.length !== 8 || !/^[a-zA-Z0-9]+$/.test(layer2)) {
            showNotification('Layer 2 must be 8 alphanumeric characters', 'danger');
            return;
        }

        if (layer3.length !== 4 || !/^[^a-zA-Z0-9]+$/.test(layer3)) {
            showNotification('Layer 3 must be 4 special characters', 'danger');
            return;
        }

        // Combine all layers to create a strong key
        const combinedKey = layer1 + layer2 + layer3;

        // Simple encryption (in a real app, use a proper crypto library)
        const encrypted = btoa(encodeURIComponent(message + '|||' + combinedKey));

        document.getElementById('encrypted-output').value = encrypted;
        showNotification('Message encrypted successfully!', 'success');
    }

    function decryptMessage() {
        const encrypted = document.getElementById('decrypt-message').value;
        const layer1 = document.getElementById('decrypt-layer1').value;
        const layer2 = document.getElementById('decrypt-layer2').value;
        const layer3 = document.getElementById('decrypt-layer3').value;

        if (!encrypted || !layer1 || !layer2 || !layer3) {
            showNotification('Please fill in all password layers and the encrypted message', 'danger');
            return;
        }

        if (layer1.length !== 6 || !/^\d+$/.test(layer1)) {
            showNotification('Layer 1 must be a 6-digit number', 'danger');
            return;
        }

        if (layer2.length !== 8 || !/^[a-zA-Z0-9]+$/.test(layer2)) {
            showNotification('Layer 2 must be 8 alphanumeric characters', 'danger');
            return;
        }

        if (layer3.length !== 4 || !/^[^a-zA-Z0-9]+$/.test(layer3)) {
            showNotification('Layer 3 must be 4 special characters', 'danger');
            return;
        }

        try {
            // Simple decryption (in a real app, use a proper crypto library)
            const decrypted = decodeURIComponent(atob(encrypted));
            const parts = decrypted.split('|||');

            if (parts.length !== 2) {
                throw new Error('Invalid encrypted format');
            }

            const message = parts[0];
            const key = parts[1];

            if (key !== layer1 + layer2 + layer3) {
                throw new Error('Incorrect password layers');
            }

            document.getElementById('decrypted-output').value = message;
            showNotification('Message decrypted successfully!', 'success');
        } catch (e) {
            showNotification('Decryption failed: ' + e.message, 'danger');
        }
    }

    function showNotification(message, type) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        notification.style.position = 'fixed';
        notification.style.top = '20px';
        notification.style.right = '20px';
        notification.style.padding = '15px 25px';
        notification.style.borderRadius = '10px';
        notification.style.color = 'white';
        notification.style.fontWeight = '500';
        notification.style.boxShadow = '0 4px 15px rgba(0,0,0,0.2)';
        notification.style.zIndex = '1000';
        notification.style.animation = 'fadeInRight 0.3s ease';

        if (type === 'success') {
            notification.style.background = 'var(--success)';
        } else if (type === 'danger') {
            notification.style.background = 'var(--danger)';
        } else {
            notification.style.background = 'var(--warning)';
        }

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'fadeOutRight 0.3s ease';
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 3000);
    }

    // Add animations to CSS dynamically
    const style = document.createElement('style');
    style.textContent = `
        @keyframes fadeInRight {
            from {
                opacity: 0;
                transform: translateX(30px);
            }
            to {
                opacity: 1;
                transform: translateX(0);
            }
        }

        @keyframes fadeOutRight {
            from {
                opacity: 1;
                transform: translateX(0);
            }
            to {
                opacity: 0;
                transform: translateX(30px);
            }
        }
    `;
    document.head.appendChild(style);
});
