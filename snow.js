// Õrn lumesadu taustaks. Ei sega kasutamist (pointer-events: none) ja jääb ära,
// kui kasutaja on opsüsteemis vähendatud liikumise valiku sisse lülitanud.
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
    const count = Math.round(Math.min(70, (w * h) / 20000));
    // Pehmed ümarad lumehelbed (Canva näidise stiilis, mõni suurem)
    flakes = Array.from({ length: count }, () => {
      const big = Math.random() < 0.28;
      const r = big ? 4 + Math.random() * 5 : 1 + Math.random() * 2.4;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r,
        squash: 0.7 + Math.random() * 0.3, // veidi ovaalne
        a: big ? 0.55 + Math.random() * 0.25 : 0.4 + Math.random() * 0.35,
        v: 0.2 + (big ? 0.35 : 0.6) * Math.random(),   // kukkumiskiirus
        d: Math.random() * Math.PI * 2,  // kõikumise faas
      };
    });
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.v;
      f.d += 0.01;
      f.x += Math.sin(f.d) * 0.3;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * f.squash, f.d, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(238, 243, 248, ${f.a})`;
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', resize);
  resize();
  tick();
})();
