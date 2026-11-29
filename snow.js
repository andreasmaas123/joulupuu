// Peen lumesadu taustaks: väikesed, aeglased, poolläbipaistvad helbed kolmel "sügavusel".
// Ei sega kasutamist (pointer-events: none) ja jääb ära, kui opsüsteemis on "vähenda liikumist".
(function () {
  const canvas = document.getElementById('snow');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, flakes = [];

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(90, (w * h) / 16000));
    flakes = Array.from({ length: count }, () => {
      const depth = Math.random(); // 0 = kaugel, 1 = lähedal
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + depth * 1.6,
        a: 0.15 + depth * 0.45,
        v: 0.15 + depth * 0.5,
        d: Math.random() * Math.PI * 2,
      };
    });
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      f.y += f.v;
      f.d += 0.008;
      f.x += Math.sin(f.d) * 0.25;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', resize);
  resize();
  tick();
})();
