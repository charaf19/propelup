export {};

const overlay = document.querySelector<HTMLElement>('.cursor-system');
const point = overlay?.querySelector<HTMLElement>('.cursor-point');
const canvas = overlay?.querySelector<HTMLCanvasElement>('canvas');
const context = canvas?.getContext('2d');
const mouseOnly = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const root = document.documentElement;

interface Spark {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  age: number;
  lifetime: number;
  radius: number;
}

if (overlay && point && canvas && context && navigator.maxTouchPoints === 0) {
  const sparks: Spark[] = [];
  const limit = 16;
  let frame = 0;
  let lastFrame = 0;
  let scale = 0;
  let previous: { x: number; y: number; time: number } | undefined;

  const render = (time: number) => {
    const elapsed = lastFrame ? Math.min(time - lastFrame, 40) : 16;
    lastFrame = time;
    context.clearRect(0, 0, innerWidth, innerHeight);

    for (let index = sparks.length - 1; index >= 0; index--) {
      const spark = sparks[index];
      spark.age += elapsed;
      if (spark.age >= spark.lifetime) {
        sparks.splice(index, 1);
        continue;
      }

      const damping = Math.exp(-elapsed / 125);
      spark.x += spark.velocityX * elapsed;
      spark.y += spark.velocityY * elapsed;
      spark.velocityX *= damping;
      spark.velocityY *= damping;
      const remaining = 1 - spark.age / spark.lifetime;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.radius * (.5 + remaining / 2), 0, Math.PI * 2);
      context.fillStyle = `rgba(255, 130, 105, ${.53 * remaining ** 1.8})`;
      context.fill();
    }

    frame = sparks.length ? requestAnimationFrame(render) : 0;
    if (!frame) lastFrame = 0;
  };

  const hide = () => {
    delete root.dataset.cursorActive;
    delete overlay.dataset.down;
    previous = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastFrame = 0;
    sparks.length = 0;
    if (scale) context.clearRect(0, 0, innerWidth, innerHeight);
  };

  const sizeCanvas = () => {
    scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * scale);
    canvas.height = Math.round(innerHeight * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
  };

  document.addEventListener('pointermove', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!mouseOnly.matches || root.dataset.motion === 'off' || event.pointerType !== 'mouse' ||
        target?.closest('input, textarea, select, label, [contenteditable], iframe')) {
      if (root.dataset.cursorActive) hide();
      return;
    }

    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (!scale) sizeCanvas();
    root.dataset.cursorActive = 'true';
    const mode = target?.closest('.project-card a') ? 'project'
      : target?.closest('a[href], button:not(:disabled), [data-cursor]') && !target?.closest('img') ? 'action'
      : target?.closest('img, video') ? 'image' : 'point';
    overlay.dataset.mode = mode;
    point.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    if (!previous) {
      previous = { x, y, time };
      return;
    }
    const dx = x - previous.x;
    const dy = y - previous.y;
    const duration = time - previous.time;
    const distance = Math.hypot(dx, dy);
    if (distance < 13 || duration < 22) return;

    const speed = Math.min(distance / duration, 2);
    const velocity = speed * .065;
    if (sparks.length === limit) sparks.shift();
    sparks.push({
      x: x - dx * .26, y: y - dy * .26,
      velocityX: dx / distance * velocity, velocityY: dy / distance * velocity,
      age: 0, lifetime: 280 + speed * 94, radius: 1.25 + speed * .32,
    });
    previous = { x, y, time };
    if (!frame) frame = requestAnimationFrame(render);
  }, { passive: true });

  document.addEventListener('pointerdown', () => { if (root.dataset.cursorActive) overlay.dataset.down = 'true'; });
  window.addEventListener('pointerup', () => { delete overlay.dataset.down; });
  window.addEventListener('pointercancel', hide);
  window.addEventListener('resize', () => { if (scale) { hide(); sizeCanvas(); } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('pagehide', hide);
  window.addEventListener('propelup:motion', hide);
  mouseOnly.addEventListener('change', hide);
  document.addEventListener('keydown', (event) => { if (event.key === 'Tab') hide(); });
}
