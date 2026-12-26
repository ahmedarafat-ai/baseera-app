/* studio-scene.js — رسم مشاهد المقطع على canvas (خلفيات مرسومة + نص الآية) */

export const W = 1080;
export const H = 1920;

/* ---------- أدوات ---------- */
const rand = (seed) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

function rtl(ctx) {
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

/** لفّ النص العربي إلى أسطر حسب العرض المتاح */
export function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/* ---------- الخلفيات ---------- */
const stars = (() => {
  const r = rand(4242);
  return Array.from({ length: 150 }, () => ({
    x: r() * W,
    y: r() * H * 0.62,
    r: 0.8 + r() * 2.2,
    p: r() * Math.PI * 2,
  }));
})();

function vignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function scrim(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.35, 'rgba(0,0,0,0.18)');
  g.addColorStop(0.62, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function skyGradient(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function starsLayer(ctx, t) {
  stars.forEach((s) => {
    const a = 0.35 + 0.55 * Math.abs(Math.sin(s.p + t * 0.9));
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function crescent(ctx, x, y, r) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.1);
  g.addColorStop(0, 'rgba(255,242,206,0.98)');
  g.addColorStop(0.7, 'rgba(255,232,180,0.75)');
  g.addColorStop(1, 'rgba(255,232,180,0.12)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.42, Math.PI * 1.58, false);
  ctx.arc(x - r * 0.42, y, r * 0.92, Math.PI * 1.5, Math.PI * 0.5, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function dunes(ctx, t) {
  const layers = [
    { y: H * 0.72, amp: 60, c: '#3b2a1c', ph: 0 },
    { y: H * 0.79, amp: 46, c: '#2a1d13', ph: 1.2 },
    { y: H * 0.86, amp: 34, c: '#1a1109', ph: 2.4 },
  ];
  layers.forEach((l) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 12) {
      const y = l.y + Math.sin(x / 240 + l.ph + t * 0.12) * l.amp + Math.sin(x / 90 + l.ph) * 10;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = l.c;
    ctx.fill();
  });
}

function mosqueSilhouette(ctx, color, baseY, scale = 1) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(W / 2, baseY);
  ctx.scale(scale, scale);
  // قباب
  [[-260, 0, 120], [0, 0, 150], [260, 0, 120]].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.2, r, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x - r, y - r * 0.2, r * 2, H);
  });
  // مآذن
  [[-420, 40], [420, 40]].forEach(([x, w]) => {
    ctx.fillRect(x - w / 2, -260, w, H);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, -260);
    ctx.lineTo(x, -380);
    ctx.lineTo(x + w / 2, -260);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

function sea(ctx, t) {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const y = H * 0.58 + i * 58;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const yy = y + Math.sin(x / 120 + t * 1.1 + i) * (10 + i * 2);
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = `rgba(180,230,255,${0.05 + i * 0.02})`;
    ctx.lineWidth = 3 + i;
    ctx.stroke();
  }
  ctx.restore();
}

function pattern(ctx, t) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(t * 0.03);
  ctx.strokeStyle = 'rgba(226,187,104,0.28)';
  ctx.lineWidth = 2.5;
  const R = 520;
  for (let k = 0; k < 12; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (k * Math.PI) / 6;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.arc(0, 0, 140 + k * 70, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}


function rain(ctx, t) {
  const r = rand(777);
  ctx.save();
  ctx.strokeStyle = 'rgba(190,225,255,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = ((r() * H) + t * 520) % H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 14, y + 46);
    ctx.stroke();
  }
  ctx.restore();
}

function galaxy(ctx, t) {
  const g = ctx.createRadialGradient(W * 0.35, H * 0.3, 40, W * 0.5, H * 0.45, H * 0.85);
  g.addColorStop(0, '#2b1f4d');
  g.addColorStop(0.45, '#141033');
  g.addColorStop(1, '#05040f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = rand(99);
  for (let i = 0; i < 260; i++) {
    const x = r() * W;
    const y = r() * H * 0.8;
    const a = 0.25 + 0.6 * Math.abs(Math.sin(r() * 6 + t * 0.8));
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.6 + r() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function goldPattern(ctx, t) {
  skyGradient(ctx, [[0, '#f7f1e1'], [0.5, '#efe4c9'], [1, '#e2d3ad']]);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-t * 0.02);
  ctx.strokeStyle = 'rgba(169,127,34,0.35)';
  ctx.lineWidth = 3;
  const R = 460;
  for (let k = 0; k < 8; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (k * Math.PI) / 4;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let k = 1; k <= 4; k++) {
    ctx.beginPath();
    ctx.arc(0, 0, 110 * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function dawnSea(ctx, t) {
  skyGradient(ctx, [[0, '#1a2140'], [0.32, '#7b4a5a'], [0.5, '#e08a5a'], [0.54, '#ffcf8a'], [0.56, '#0d3a4a'], [1, '#04141d']]);
  ctx.save();
  const sun = ctx.createRadialGradient(W / 2, H * 0.53, 20, W / 2, H * 0.53, 420);
  sun.addColorStop(0, 'rgba(255,225,160,0.9)');
  sun.addColorStop(1, 'rgba(255,225,160,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  sea(ctx, t);
}

import { EXTRA_BACKGROUNDS, drawExtra } from './art-extra.js';

const BASE_BACKGROUNDS = [
  { id: 'night', name: 'ليل ونجوم' },
  { id: 'kaaba', name: 'الحرم' },
  { id: 'madinah', name: 'المدينة' },
  { id: 'sea', name: 'بحر' },
  { id: 'dawn', name: 'فجر' },
  { id: 'pattern', name: 'زخرفة' },
  { id: 'sand', name: 'صحراء' },
  { id: 'emerald', name: 'زمردي' },
  { id: 'galaxy', name: 'مجرّة' },
  { id: 'rain', name: 'مطر' },
  { id: 'dawnsea', name: 'فجر على البحر' },
  { id: 'goldpattern', name: 'زخرفة ذهبية' },
];

export const BACKGROUNDS = [...BASE_BACKGROUNDS, ...EXTRA_BACKGROUNDS];

/**
 * يرسم الخلفية
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} id
 * @param {number} t الزمن بالثواني
 * @param {HTMLImageElement|null} userImage
 */
export function drawBackground(ctx, id, t, userImage) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);

  if (id === 'user' && userImage) {
    const scale = Math.max(W / userImage.width, H / userImage.height);
    const dw = userImage.width * scale;
    const dh = userImage.height * scale;
    const zoom = 1 + Math.sin(t * 0.12) * 0.015;
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.drawImage(userImage, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    ctx.save();
    scrim(ctx);
    vignette(ctx);
    ctx.restore();
    return;
  }

  if (EXTRA_BACKGROUNDS.some((b) => b.id === id)) {
    drawExtra(ctx, id, t);
    scrim(ctx);
    vignette(ctx);
    ctx.restore();
    return;
  }

  switch (id) {
    case 'kaaba':
      skyGradient(ctx, [[0, '#0a1a2a'], [0.45, '#123449'], [0.75, '#2b4a55'], [1, '#0a1418']]);
      starsLayer(ctx, t);
      ctx.save();
      ctx.globalAlpha = 0.5;
      const glow = ctx.createRadialGradient(W / 2, H * 0.78, 40, W / 2, H * 0.78, 640);
      glow.addColorStop(0, 'rgba(255,214,140,0.55)');
      glow.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      mosqueSilhouette(ctx, 'rgba(6,18,24,0.92)', H * 0.88, 0.9);
      ctx.fillStyle = 'rgba(8,14,18,0.95)';
      ctx.fillRect(W / 2 - 190, H * 0.74, 380, H * 0.16);
      ctx.fillStyle = 'rgba(214,175,88,0.85)';
      ctx.fillRect(W / 2 - 190, H * 0.755, 380, 16);
      break;
    case 'madinah':
      skyGradient(ctx, [[0, '#1b2a44'], [0.4, '#3d4f63'], [0.7, '#7a6a5c'], [1, '#2a2118']]);
      starsLayer(ctx, t * 0.6);
      ctx.save();
      const sun = ctx.createRadialGradient(W * 0.72, H * 0.5, 20, W * 0.72, H * 0.5, 460);
      sun.addColorStop(0, 'rgba(255,190,120,0.5)');
      sun.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      mosqueSilhouette(ctx, 'rgba(12,16,18,0.9)', H * 0.9, 1);
      break;
    case 'sea':
      skyGradient(ctx, [[0, '#04121f'], [0.42, '#0d3550'], [0.58, '#1b5f7a'], [0.6, '#0a2b3c'], [1, '#04141d']]);
      starsLayer(ctx, t * 0.7);
      crescent(ctx, W * 0.78, H * 0.2, 78, t);
      sea(ctx, t);
      break;
    case 'dawn':
      skyGradient(ctx, [[0, '#1c1e3a'], [0.35, '#5b3a52'], [0.58, '#c97a56'], [0.72, '#f0b26b'], [1, '#2a1d18']]);
      ctx.save();
      const g2 = ctx.createRadialGradient(W / 2, H * 0.62, 30, W / 2, H * 0.62, 520);
      g2.addColorStop(0, 'rgba(255,226,160,0.85)');
      g2.addColorStop(1, 'rgba(255,226,160,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      dunes(ctx, t);
      break;
    case 'pattern':
      skyGradient(ctx, [[0, '#062b21'], [0.5, '#0a3d2e'], [1, '#041a14']]);
      pattern(ctx, t);
      break;
    case 'sand':
      skyGradient(ctx, [[0, '#2a1a12'], [0.4, '#6b4226'], [0.66, '#c08a4e'], [0.75, '#8a5a32'], [1, '#1d1108']]);
      dunes(ctx, t);
      break;
    case 'galaxy':
      galaxy(ctx, t);
      break;
    case 'rain':
      skyGradient(ctx, [[0, '#0a1622'], [0.5, '#10283a'], [1, '#040c12']]);
      rain(ctx, t);
      break;
    case 'dawnsea':
      dawnSea(ctx, t);
      break;
    case 'goldpattern':
      goldPattern(ctx, t);
      break;
    case 'emerald':
      skyGradient(ctx, [[0, '#08301f'], [0.5, '#0d4a33'], [1, '#051c14']]);
      ctx.save();
      const g3 = ctx.createRadialGradient(W * 0.5, H * 0.3, 20, W * 0.5, H * 0.3, 700);
      g3.addColorStop(0, 'rgba(70,200,150,0.16)');
      g3.addColorStop(1, 'rgba(70,200,150,0)');
      ctx.fillStyle = g3;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      break;
    case 'night':
    default:
      skyGradient(ctx, [[0, '#050a18'], [0.45, '#0b1b34'], [0.7, '#122b45'], [1, '#04070f']]);
      starsLayer(ctx, t);
      crescent(ctx, W * 0.24, H * 0.16, 92, t);
      dunes(ctx, t);
      break;
  }
  scrim(ctx);
  vignette(ctx);
  ctx.restore();
}

/* ---------- النص ---------- */
function fitFont(ctx, text, fontFamily, maxWidth, maxHeight, startSize, minSize, weight = '700') {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    const lines = wrapLines(ctx, text, maxWidth);
    const lh = size * 1.85;
    if (lines.length * lh <= maxHeight) return { size, lines, lh };
    size -= 4;
  }
  ctx.font = `${weight} ${minSize}px ${fontFamily}`;
  return { size: minSize, lines: wrapLines(ctx, text, maxWidth), lh: minSize * 1.85 };
}

/**
 * يرسم الإطار الكامل للمقطع
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o
 */
export function drawFrame(ctx, o) {
  const {
    t = 0, bg = 'night', userImage = null, ayah = null, surahName = '', rangeLabel = '',
    reciterName = '', showBrand = true, accent = '#e2bb68',
  } = o;

  ctx.save();
  rtl(ctx);
  drawBackground(ctx, bg, t, userImage);

  // شريط علوي
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.font = '500 40px Cairo, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText(`سورة ${surahName}`, W / 2, 150);
  if (rangeLabel) {
    ctx.font = '600 32px Cairo, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(rangeLabel, W / 2, 210);
  }
  ctx.restore();

  // فاصل زخرفي
  ctx.save();
  ctx.strokeStyle = 'rgba(226,187,104,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 90, 250);
  ctx.lineTo(W / 2 + 90, 250);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, 250, 7, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.restore();

  // نص الآية
  if (ayah) {
    const maxW = W - 200;
    const maxH = 880;
    const fit = fitFont(ctx, ayah.t, 'Amiri, serif', maxW, maxH, 86, 46, '700');
    const totalH = fit.lines.length * fit.lh;
    let y = H / 2 - totalH / 2 + fit.lh / 2 - 40;
    ctx.save();
    ctx.font = `700 ${fit.size}px Amiri, serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 4;
    fit.lines.forEach((line) => {
      ctx.fillText(line, W / 2, y);
      y += fit.lh;
    });
    ctx.restore();

    // رقم الآية داخل زخرفة
    ctx.save();
    const cy = y + 46;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W / 2, cy, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 38px Cairo, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(String(ayah.n), W / 2, cy + 2);
    ctx.restore();
  }

  // التذييل
  ctx.save();
  if (reciterName) {
    ctx.font = '500 34px Cairo, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillText(`تلاوة: ${reciterName}`, W / 2, H - 190);
  }
  if (showBrand) {
    ctx.font = '800 40px Cairo, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('بصيرة', W / 2, H - 120);
    ctx.font = '500 26px Cairo, sans-serif';
    ctx.fillStyle = 'rgba(226,187,104,0.85)';
    ctx.fillText('تدبّر • تلاوة • أذكار', W / 2, H - 78);
  }
  ctx.restore();
  ctx.restore();
}
