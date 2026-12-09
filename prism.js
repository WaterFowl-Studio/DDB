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

    currentX += (targetX - currentX) * 0.16;
    currentY += (targetY - currentY) * 0.16;

    const normalizedX = (currentX - 50) / 50;
    const normalizedY = (currentY - 45) / 55;

    root.style.setProperty('--prism-x', currentX.toFixed(2) + '%');
    root.style.setProperty('--prism-y', currentY.toFixed(2) + '%');
    root.style.setProperty('--prism-tilt-x', (-normalizedY * 2.8).toFixed(2) + 'deg');
    root.style.setProperty('--prism-tilt-y', (normalizedX * 3.2).toFixed(2) + 'deg');

    if (Math.abs(targetX - currentX) > 0.03 || Math.abs(targetY - currentY) > 0.03) {
      frame = window.requestAnimationFrame(render);
    }
  }

  function queueRender() {
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  function onPointerMove(event) {
    if (reducedMotion.matches || coarsePointer.matches) return;

    targetX = Math.max(0, Math.min(100, (event.clientX / window.innerWidth) * 100));
    targetY = Math.max(0, Math.min(100, (event.clientY / window.innerHeight) * 100));
    queueRender();
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', function () {
    targetX = 50;
    targetY = 45;
    queueRender();
  });

  render();
}());
