(function () {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  let frame = 0;
  let targetX = 0;
  let currentX = 0;

  function render() {
    frame = 0;
    currentX += (targetX - currentX) * 0.18;
    root.style.setProperty('--wire-tilt', ((currentX / window.innerWidth) * 10).toFixed(2) + 'deg');
    root.style.setProperty('--prism-x', ((currentX / window.innerWidth) * 100).toFixed(2) + '%');

    if (Math.abs(targetX - currentX) > 0.5) {
      frame = window.requestAnimationFrame(render);
    }
  }

  window.addEventListener('pointermove', function (event) {
    if (reducedMotion.matches || coarsePointer.matches || event.pointerType === 'touch') return;
    targetX = event.clientX;
    if (!frame) frame = window.requestAnimationFrame(render);
  }, { passive: true });

  window.addEventListener('pointerleave', function () {
    targetX = window.innerWidth * 0.5;
    if (!frame && !reducedMotion.matches && !coarsePointer.matches) {
      frame = window.requestAnimationFrame(render);
    }
  }, { passive: true });

  targetX = window.innerWidth * 0.5;
  root.style.setProperty('--prism-x', '50%');
}());
