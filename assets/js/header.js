/* header.js — ترويسة الرئيسية: سماء ليلية مرسومة بالكامل (نجوم + هلال + مسجد + كثبان) */

function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawScene(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);

  // السماء
  const sky = ctx.createLinearGradient(0, 0, w * 0.3, h);
  sky.addColorStop(0, '#04120f');
  sky.addColorStop(0.45, '#07251d');
  sky.addColorStop(0.75, '#0b3d2e');
  sky.addColorStop(1, '#062019');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // توهج خفيف أسفل الهلال
  const gl = ctx.createRadialGradient(w * 0.2, h * 0.24, 2, w * 0.2, h * 0.24, h * 1.2);
  gl.addColorStop(0, 'rgba(230,201,136,0.20)');
  gl.addColorStop(1, 'rgba(230,201,136,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, w, h);

  // نجوم
  const r = rnd(20260918);
  const count = Math.round((w * h) / 2600);
  for (let i = 0; i < count; i += 1) {
    const x = r() * w;
    const y = r() * h * 0.78;
    const size = 0.5 + r() * 1.5;
    const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7));
    ctx.globalAlpha = 0.25 + tw * 0.7;
    ctx.fillStyle = i % 11 === 0 ? '#ffe9b8' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // الهلال
  const mx = w * 0.14;
  const my = h * 0.4;
  const mr = Math.min(w, h) * 0.072;
  ctx.save();
  ctx.fillStyle = '#f4e4bb';
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(mx - mr * 0.44, my - mr * 0.34, mr * 0.94, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // كثبان
  const dune = (base, color, amp, seed) => {
    const rr = rnd(seed);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, base);
    let x = 0;
    while (x < w) {
      const seg = w * (0.18 + rr() * 0.22);
      const hh = amp * (0.45 + rr());
      ctx.quadraticCurveTo(x + seg / 2, base - hh, x + seg, base - hh * 0.22);
      x += seg;
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
  dune(h * 0.93, 'rgba(9,38,30,0.7)', h * 0.055, 7);
  dune(h * 1.02, 'rgba(4,22,17,0.9)', h * 0.04, 13);

  // أفق مدينة: قباب ومآذن منخفضة
  const cx = w * 0.5;
  const base = h * 0.99;
  const s = Math.min(w, h) / 340;
  ctx.save();
  ctx.fillStyle = 'rgba(3,16,12,0.95)';
  ctx.fillRect(cx - 52 * s, base - 26 * s, 104 * s, 30 * s);
  ctx.beginPath();
  ctx.arc(cx, base - 26 * s, 30 * s, Math.PI, 0);
  ctx.fill();
  [-34, 34].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(cx + dx * s, base - 20 * s, 13 * s, Math.PI, 0);
    ctx.fill();
  });
  [-58, 58].forEach((dx) => {
    const mx2 = cx + dx * s;
    ctx.fillRect(mx2 - 4.5 * s, base - 62 * s, 9 * s, 66 * s);
    ctx.beginPath();
    ctx.arc(mx2, base - 62 * s, 5.5 * s, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(mx2, base - 74 * s);
    ctx.lineTo(mx2 - 2.2 * s, base - 66 * s);
    ctx.lineTo(mx2 + 2.2 * s, base - 66 * s);
    ctx.closePath();
    ctx.fill();
  });
  // قباب صغيرة على الجانبين
  [-96, 96].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(cx + dx * s, base - 10 * s, 15 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx + dx * s - 15 * s, base - 10 * s, 30 * s, 14 * s);
  });
  // نوافذ مضاءة
  ctx.fillStyle = 'rgba(230,201,136,0.45)';
  [-22, 0, 22].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(cx + dx * s, base - 5 * s, 2.4 * s, Math.PI, 0);
    ctx.fill();
  });
  ctx.restore();
}

/**
 * يركّب الترويسة على canvas ويعيد دالة إيقاف
 * @param {HTMLCanvasElement} canvas
 */
export function mountHero(canvas) {
  if (!canvas) return () => {};
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let last = 0;
  let t0 = performance.now();

  function paint(t) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 190;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, w, h, t);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    if (now - last < 70) return; // ~14 إطاراً في الثانية، يكفي للوميض
    last = now;
    paint((now - t0) / 1000);
  }

  paint(0);
  if (!reduce) raf = requestAnimationFrame(loop);

  const onResize = () => paint((performance.now() - t0) / 1000);
  window.addEventListener('resize', onResize);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
  };
}
