(function () {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  let frame = 0;
  let targetX = 50;
  let currentX = 50;

  function render() {
    frame = 0;
    currentX += (targetX - currentX) * 0.12;

    root.style.setProperty('--prism-x', currentX.toFixed(2) + '%');
    root.style.setProperty('--wire-yaw', ((currentX - 50) * 0.018).toFixed(2) + 'deg');
    root.style.setProperty('--wire-drift-x', ((currentX - 50) * 0.12).toFixed(2) + 'px');

    if (Math.abs(targetX - currentX) > 0.05) {
      frame = window.requestAnimationFrame(render);
    }
  }

  window.addEventListener('pointermove', function (event) {
    if (reducedMotion.matches || coarsePointer.matches || event.pointerType === 'touch') return;
    targetX = Math.max(0, Math.min(100, (event.clientX / window.innerWidth) * 100));
    if (!frame) frame = window.requestAnimationFrame(render);
  }, { passive: true });

  window.addEventListener('pointerleave', function () {
    targetX = 50;
    if (!frame) frame = window.requestAnimationFrame(render);
  }, { passive: true });
}());
