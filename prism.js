(function () {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  let frame = 0;
  let targetX = window.innerWidth * 0.5;
  let targetY = window.innerHeight * 0.45;
  let currentX = targetX;
  let currentY = targetY;

  function render() {
    frame = 0;
    currentX += (targetX - currentX) * 0.14;
    currentY += (targetY - currentY) * 0.14;

    root.style.setProperty('--prism-x', currentX.toFixed(1) + 'px');
    root.style.setProperty('--prism-y', currentY.toFixed(1) + 'px');
    root.style.setProperty('--prism-x-soft', (currentX * 0.72 + window.innerWidth * 0.14).toFixed(1) + 'px');
    root.style.setProperty('--prism-y-soft', (currentY * 0.72 + window.innerHeight * 0.14).toFixed(1) + 'px');

    if (Math.abs(targetX - currentX) > 0.5 || Math.abs(targetY - currentY) > 0.5) {
      frame = window.requestAnimationFrame(render);
    }
  }

  function queueRender() {
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  function onPointerMove(event) {
    if (reducedMotion.matches || coarsePointer.matches) return;
    targetX = event.clientX;
    targetY = event.clientY;
    queueRender();
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('resize', function () {
    targetX = Math.min(targetX, window.innerWidth);
    targetY = Math.min(targetY, window.innerHeight);
    queueRender();
  }, { passive: true });

  if (!reducedMotion.matches && !coarsePointer.matches) queueRender();
}());
