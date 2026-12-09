(function () {
  const canvas = document.getElementById("motes");
  if (!canvas) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const s = sprite.getContext("2d");
  const g = s.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(235,252,255,1)");
  g.addColorStop(0.25, "rgba(190,240,245,0.55)");
  g.addColorStop(1, "rgba(190,240,245,0)");
  s.fillStyle = g;
  s.fillRect(0, 0, 32, 32);
  let w = 0, h = 0, motes = [], last = 0;
  function resize() {
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(18, Math.min(60, Math.round((w * h) / 22000)));
    motes = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 3 + Math.random() * 9,
      vy: 4 + Math.random() * 10, ph: Math.random() * 6.28, sp: 0.3 + Math.random() * 0.7, a: 0.25 + Math.random() * 0.55,
    }));
  }
  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    for (const m of motes) {
      ctx.globalAlpha = m.a * (reduced ? 0.8 : 0.6 + 0.4 * Math.sin(t * 0.001 * m.sp + m.ph));
      ctx.drawImage(sprite, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    ctx.globalAlpha = 1;
  }
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (!reduced) {
      for (const m of motes) {
        m.y -= m.vy * dt; m.x += Math.sin(t * 0.0004 * m.sp + m.ph) * 6 * dt;
        if (m.y < -20) { m.y = h + 20; m.x = Math.random() * w; }
      }
    }
    draw(t);
    if (!reduced) requestAnimationFrame(frame);
  }
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
})();
