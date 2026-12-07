// Jõulutuled ülaservas: traat ripub kaartena, igal kaarel 3 pirni (punane, kuldne, roheline, soe valge).
// Ehitatakse ekraani laiuse järgi uuesti. Pirnid vilguvad CSS-iga (style.css #lights).
(function () {
  const box = document.getElementById('lights');
  if (!box) return;
  const COLORS = ['#e0483f', '#f2c94c', '#4caa59', '#fff1c9'];
  function build() {
    const w = window.innerWidth;
    const span = w <= 760 ? 95 : 140, sag = w <= 760 ? 9 : 12, top = 3;
    const n = Math.ceil(w / span);
    let d = `M0 ${top}`, bulbs = '', i = 0;
    for (let s = 0; s < n; s++) {
      const x0 = s * span;
      d += ` Q${x0 + span / 2} ${top + sag * 2} ${x0 + span} ${top}`;
      for (const t of [0.22, 0.5, 0.78]) {
        const x = x0 + span * t, y = top + 4 * sag * t * (1 - t);   // ruutkõvera punkt
        const tilt = ((0.5 - t) * 4 * sag / span) * -57;           // pirn ripub traadiga risti
        const c = COLORS[i % COLORS.length];
        const delay = ((i * 0.77) % 3.2).toFixed(2);
        bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})">`
          + `<rect x="-2.2" y="0" width="4.4" height="4" rx="1" fill="#2b3a30"/>`
          + `<ellipse class="bulb" style="--c:${c};animation-delay:-${delay}s" cx="0" cy="9" rx="3.6" ry="5.6" fill="${c}"/></g>`;
        i++;
      }
    }
    box.innerHTML = `<svg viewBox="0 0 ${w} 60" preserveAspectRatio="none"><path class="wire" d="${d}"/>${bulbs}</svg>`;
  }
  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(build, 150); });
  build();
})();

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
    const count = Math.round(Math.min(170, (w * h) / 8000)); // 7.12: rohkem lund
    flakes = Array.from({ length: count }, () => {
      const depth = Math.random(); // 0 = kaugel, 1 = lähedal
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + depth * 1.6,
        a: 0.2 + depth * 0.5,
        v: 0.15 + depth * 0.5,
        d: Math.random() * Math.PI * 2,
      };
    });
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    for (const f of flakes) {
      f.y += f.v;
      f.d += 0.008;
      f.x += Math.sin(f.d) * 0.25;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.globalAlpha = f.a;
      if (f.r > 1.9) {
        // Lähimad helbed on lumehelbe kujuga (kuus haru)
        const len = f.r * 2.4;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = f.d + (k * Math.PI) / 3;
          ctx.moveTo(f.x - Math.cos(a) * len, f.y - Math.sin(a) * len);
          ctx.lineTo(f.x + Math.cos(a) * len, f.y + Math.sin(a) * len);
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', resize);
  resize();
  tick();
})();
