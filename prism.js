(function () {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let targetX = 50;
  let targetY = 45;
  let currentX = targetX;
  let currentY = targetY;

  function render() {
    frame = 0;
    currentX += (targetX - currentX) * 0.12;
    currentY += (targetY - currentY) * 0.12;
    root.style.setProperty('--prism-x', currentX.toFixed(2) + '%');
    root.style.setProperty('--prism-y', currentY.toFixed(2) + '%');

    if (Math.abs(targetX - currentX) > 0.04 || Math.abs(targetY - currentY) > 0.04) {
      frame = window.requestAnimationFrame(render);
    }
  }

  function onPointerMove(event) {
    if (reducedMotion.matches || event.pointerType === 'touch') return;
    targetX = Math.max(0, Math.min(100, (event.clientX / window.innerWidth) * 100));
    targetY = Math.max(0, Math.min(100, (event.clientY / window.innerHeight) * 100));
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });

  if (!reducedMotion.matches) {
    root.style.setProperty('--prism-x', targetX + '%');
    root.style.setProperty('--prism-y', targetY + '%');
  }
}());
