(function () {
  'use strict';

  const canvas = document.getElementById('wireframe-canvas');
  if (!canvas) return;

  const context = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let frameId = 0;

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function project(x, z, horizon, spread, drift) {
    const depth = z / 30;
    const perspective = 1 / (1 + depth * 0.055);
    return {
      x: width * 0.5 + (x + drift) * spread * perspective,
      y: horizon + z * 9.2 * perspective
    };
  }

  function draw(time) {
    context.clearRect(0, 0, width, height);

    const horizon = height * 0.58;
    const drift = reducedMotion.matches ? 0 : Math.sin(time * 000035) * 12;
    const cursorShift = (mouseX - 0.5) * 90;

    context.save();
    context.lineWidth = 1;

    // Side-to-side vertical lines converge toward the horizon.
    for (let x = -900; x <= 900; x += 64) {
      const near = project(x, 30, horizon, 1.15, cursorShift);
      const far = project(x * 0.18, 0, horizon, 1.15, cursorShift);
      context.beginPath();
      context.moveTo(far.x, far.y);
      context.lineTo(near.x, near.y);
      context.strokeStyle = 'rgba(92, 223, 255, 0.42)';
      context.stroke();
    }

    // Moving depth rows create a clear 3D floor grid.
    for (let z = 0; z <= 30; z += 2) {
      const travel = reducedMotion.matches ? z : (z + (time * 0.008)) % 32;
      const left = project(-900, travel, horizon, 1.15, cursorShift);
      const right = project(900, travel, horizon, 1.15, cursorShift);
      context.beginPath();
      context.moveTo(left.x, left.y);
      context.lineTo(right.x, right.y);
      context.strokeStyle = 'rgba(145, 231, 255, 0.38)';
      context.stroke();
    }

    // A few pink/cyan diagonal facets make the grid feel dimensional.
    context.setLineDash([7, 12]);
    for (let offset = -700; offset <= 700; offset += 180) {
      const start = project(offset, 0, horizon, 1.15, cursorShift);
      const end = project(offset + 260, 30, horizon, 1.15, cursorShift);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      context.strokeStyle = 'rgba(255, 84, 168, 0.24)';
      context.stroke();
    }

    context.restore();

    if (!reducedMotion.matches) frameId = window.requestAnimationFrame(draw);
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', function (event) {
    mouseX = event.clientX / Math.max(window.innerWidth, 1);
    mouseY = event.clientY / Math.max(window.innerHeight, 1);
  }, { passive: true });

  resize();
  if (frameId) window.cancelAnimationFrame(frameId);
  frameId = window.requestAnimationFrame(draw);
}());
