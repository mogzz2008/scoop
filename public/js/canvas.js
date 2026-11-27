export function createBackdrop(canvas, getPrefs) {
  const ctx = canvas.getContext("2d", { alpha: true });
  const motes = Array.from({ length: 42 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.6 + (i % 5) * 0.35,
    s: 0.04 + (i % 7) * 0.01,
    p: Math.random() * Math.PI * 2,
    a: 0.08 + (i % 4) * 0.04,
  }));
  let running = false;
  let frame = 0;
  let raf = 0;

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function paint(time) {
    const { w, h } = size();
    const prefs = getPrefs();
    const high = prefs.contrast === "high";
    ctx.clearRect(0, 0, w, h);

    const paper = high ? "#ffffff" : "#f7ead4";
    const wash = ctx.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, paper);
    wash.addColorStop(0.55, high ? "#f3f3f3" : "#f3d9b0");
    wash.addColorStop(1, high ? "#ececec" : "#e8c48a");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    const glowX = w * 0.86;
    const glowY = h * 0.12;
    const pulse = prefs.reduceMotion ? 0.78 : 0.7 + Math.sin(time / 900) * 0.08;
    const lamp = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, Math.max(w, h) * 0.55);
    lamp.addColorStop(0, `rgba(255, 176, 64, ${0.42 * pulse})`);
    lamp.addColorStop(0.28, `rgba(232, 130, 40, ${0.16 * pulse})`);
    lamp.addColorStop(1, "rgba(232, 130, 40, 0)");
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h);

    if (!prefs.reduceMotion) {
      for (const mote of motes) {
        const x = ((mote.x + Math.sin(time / 1800 + mote.p) * 0.03) % 1) * w;
        const y = ((mote.y - (time / 1000) * mote.s) % 1 + 1) % 1 * h;
        ctx.beginPath();
        ctx.fillStyle = `rgba(196, 92, 18, ${mote.a})`;
        ctx.arc(x, y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    frame += 1;
  }

  function loop(now) {
    if (!running) return;
    paint(now || performance.now());
    raf = requestAnimationFrame(loop);
  }

  function start() {
    running = true;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (document.hidden) stop();
    else start();
  }

  window.addEventListener("resize", () => paint(performance.now()));
  document.addEventListener("visibilitychange", sync);
  start();
  return { start, stop, paint, get frame() { return frame; } };
}
