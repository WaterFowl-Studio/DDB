(function () {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  let frame = 0;
  let targetX = 50;
  let targetY = 45;
  let currentX = targetX;
  let currentY = targetY;

  function render() {
    frame = 0;
    currentX += (targetX - currentX) * 0.13;
    currentY += (targetY - currentY) * 0.13;

    const tiltY = ((currentX - 50) / 50) * 7;
    const gridShift = ((currentY - 45) / 55) * 24;
    root.style.setProperty('--prism-x', currentX.toFixed(2) + '%');
    root.style.setProperty('--prism-y', currentY.toFixed(2) + '%');
    root.style.setProperty('--prism-rotate-y', tiltY.toFixed(2) + 'deg');
    root.style.setProperty('--grid-shift', gridShift.toFixed(1) + 'px');

    if (Math.abs(targetX - currentX) > 0.04 || Math.abs(targetY - currentY) > 0.04) {
      frame = window.requestAnimationFrame(render);
    }
  }

  function onPointerMove(event) {
    if (reducedMotion.matches || coarsePointer.matches || event.pointerType === 'touch') return;
    targetX = Math.max(0, Math.min(100, (event.clientX / window.innerWidth) * 100));
    targetY = Math.max(0, Math.min(100, (event.clientY / window.innerHeight) * 100));
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', function () {
    targetX = 50;
    targetY = 45;
    if (!frame) frame = window.requestAnimationFrame(render);
  }, { passive: true });

  render();
}());
