/* art-extra.js — خلفيات إضافية مرسومة بالكامل داخل التطبيق (بلا أي صور خارجية) */

export const EW = 1080;
export const EH = 1920;

function sky(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, EH);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, EW, EH);
}

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, EW, EH);
}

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

function stars(ctx, seed, count, alpha = 0.9, t = 0) {
  const r = rnd(seed);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = r() * EW;
    const y = r() * EH * 0.72;
    const s = 1 + r() * 2.6;
    const tw = 0.55 + 0.45 * Math.sin(t * 1.1 + i);
    ctx.globalAlpha = alpha * tw;
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function crescent(ctx, x, y, r, color = '#f3e2b6', glowColor = 'rgba(240,220,160,0.35)') {
  glow(ctx, x, y, r * 5, glowColor);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(x - r * 0.42, y - r * 0.3, r * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function dunes(ctx, base, color, amp, seed) {
  const r = rnd(seed);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, EH);
  ctx.lineTo(0, base);
  let x = 0;
  while (x < EW) {
    const w = 200 + r() * 260;
    const h = amp * (0.5 + r());
    ctx.quadraticCurveTo(x + w / 2, base - h, x + w, base - h * 0.25);
    x += w;
  }
  ctx.lineTo(EW, EH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function mosque(ctx, y, color, scale = 1, windows = 'rgba(240,214,150,0.5)') {
  const cx = EW / 2;
  ctx.save();
  ctx.fillStyle = color;
  // القاعدة
  ctx.fillRect(cx - 300 * scale, y - 60 * scale, 600 * scale, 320 * scale);
  // القبة الرئيسية
  ctx.beginPath();
  ctx.arc(cx, y - 60 * scale, 165 * scale, Math.PI, 0);
  ctx.fill();
  // قباب جانبية
  [-215, 215].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(cx + dx * scale, y - 40 * scale, 78 * scale, Math.PI, 0);
    ctx.fill();
  });
  // مآذن
  [-330, 330].forEach((dx) => {
    const mx = cx + dx * scale;
    ctx.fillRect(mx - 26 * scale, y - 330 * scale, 52 * scale, 590 * scale);
    ctx.beginPath();
    ctx.arc(mx, y - 330 * scale, 30 * scale, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(mx, y - 400 * scale);
    ctx.lineTo(mx - 12 * scale, y - 360 * scale);
    ctx.lineTo(mx + 12 * scale, y - 360 * scale);
    ctx.closePath();
    ctx.fill();
  });
  // نوافذ مضاءة
  ctx.fillStyle = windows;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + i * 70 * scale, y + 110 * scale, 20 * scale, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}

function lanterns(ctx, t) {
  const r = rnd(99);
  for (let i = 0; i < 9; i += 1) {
    const x = 90 + r() * (EW - 180);
    const y = 180 + r() * 900;
    const s = 0.6 + r() * 0.9;
    const sway = Math.sin(t * 0.6 + i) * 8;
    ctx.save();
    ctx.translate(x + sway, y);
    glow(ctx, 0, 0, 150 * s, 'rgba(255,190,110,0.22)');
    ctx.strokeStyle = 'rgba(240,205,140,0.75)';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(0, -120 * s);
    ctx.lineTo(0, -60 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,196,120,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34 * s, 48 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,205,0.95)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function arabesque(ctx, color, step = 160, width = 2) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let y = -step; y < EH + step; y += step) {
    for (let x = -step; x < EW + step; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, step / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - step / 2, y);
      ctx.lineTo(x, y - step / 2);
      ctx.lineTo(x + step / 2, y);
      ctx.lineTo(x, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paperTexture(ctx, seed) {
  const r = rnd(seed);
  ctx.save();
  for (let i = 0; i < 2600; i += 1) {
    ctx.globalAlpha = 0.03 + r() * 0.05;
    ctx.fillStyle = r() > 0.5 ? '#3a2a16' : '#fff2d0';
    ctx.fillRect(r() * EW, r() * EH, 2 + r() * 3, 2 + r() * 3);
  }
  ctx.restore();
}

export const EXTRA_BACKGROUNDS = [
  { id: 'fajr_minaret', name: 'فجر ومآذن' },
  { id: 'desert_night', name: 'صحراء ليلاً' },
  { id: 'lanterns', name: 'فوانيس' },
  { id: 'geo_emerald', name: 'زخرفة زمردية' },
  { id: 'gold_arabesque', name: 'أرابيسك ذهبي' },
  { id: 'mist', name: 'ضباب' },
  { id: 'sunrise_dunes', name: 'شروق على الكثبان' },
  { id: 'starry_mosque', name: 'مسجد تحت النجوم' },
  { id: 'teal_calm', name: 'زمردي هادئ' },
  { id: 'old_paper', name: 'ورق قديم' },
  { id: 'night_horizon', name: 'أفق ليلي' },
  { id: 'crescent_glow', name: 'هلال متوهج' },
];

export function drawExtra(ctx, id, t = 0) {
  switch (id) {
    case 'fajr_minaret':
      sky(ctx, [[0, '#101a33'], [0.35, '#3a3355'], [0.6, '#a4636a'], [0.78, '#e9a271'], [1, '#3a2419']]);
      glow(ctx, EW * 0.5, EH * 0.72, 620, 'rgba(255,205,140,0.55)');
      mosque(ctx, EH * 0.83, 'rgba(24,18,24,0.92)', 0.95, 'rgba(255,214,150,0.65)');
      dunes(ctx, EH * 0.92, 'rgba(28,18,14,0.85)', 90, 7);
      break;
    case 'desert_night':
      sky(ctx, [[0, '#050a17'], [0.5, '#0b1a30'], [0.8, '#14273d'], [1, '#060a12']]);
      stars(ctx, 11, 220, 0.9, t);
      crescent(ctx, EW * 0.72, EH * 0.18, 84);
      dunes(ctx, EH * 0.66, 'rgba(26,34,48,0.95)', 140, 3);
      dunes(ctx, EH * 0.78, 'rgba(16,22,32,0.95)', 100, 5);
      break;
    case 'lanterns':
      sky(ctx, [[0, '#1a1024'], [0.45, '#2b1730'], [1, '#0d0710']]);
      arabesque(ctx, 'rgba(230,185,110,0.10)', 180, 2);
      lanterns(ctx, t);
      dunes(ctx, EH * 0.9, 'rgba(14,8,14,0.95)', 70, 9);
      break;
    case 'geo_emerald':
      sky(ctx, [[0, '#06291f'], [0.55, '#0a3a2a'], [1, '#04180f']]);
      arabesque(ctx, 'rgba(120,210,170,0.16)', 150, 3);
      glow(ctx, EW * 0.5, EH * 0.35, 700, 'rgba(90,220,170,0.14)');
      break;
    case 'gold_arabesque':
      sky(ctx, [[0, '#1a1206'], [0.5, '#2a1c09'], [1, '#100b04']]);
      arabesque(ctx, 'rgba(226,187,104,0.22)', 130, 2.5);
      glow(ctx, EW * 0.5, EH * 0.5, 800, 'rgba(226,187,104,0.12)');
      break;
    case 'mist':
      sky(ctx, [[0, '#1b2b2b'], [0.5, '#2f4a45'], [1, '#101c1a']]);
      for (let i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.globalAlpha = 0.10 + i * 0.02;
        ctx.fillStyle = '#dfeee8';
        ctx.beginPath();
        ctx.ellipse(EW * (0.2 + (i % 3) * 0.3), EH * (0.3 + i * 0.11), 620, 130, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      dunes(ctx, EH * 0.82, 'rgba(20,32,30,0.9)', 90, 21);
      break;
    case 'sunrise_dunes':
      sky(ctx, [[0, '#2a2038'], [0.3, '#7b4a52'], [0.55, '#d98a5a'], [0.7, '#f3c07a'], [1, '#402518']]);
      glow(ctx, EW * 0.5, EH * 0.66, 560, 'rgba(255,225,160,0.75)');
      dunes(ctx, EH * 0.74, 'rgba(120,66,36,0.85)', 120, 13);
      dunes(ctx, EH * 0.86, 'rgba(70,38,22,0.95)', 90, 17);
      break;
    case 'starry_mosque':
      sky(ctx, [[0, '#04101c'], [0.55, '#0a2436'], [1, '#04121b']]);
      stars(ctx, 33, 180, 0.85, t * 0.8);
      crescent(ctx, EW * 0.22, EH * 0.15, 70);
      mosque(ctx, EH * 0.8, 'rgba(4,12,18,0.95)', 1.05, 'rgba(255,206,130,0.6)');
      break;
    case 'teal_calm':
      sky(ctx, [[0, '#0a3a2c'], [0.5, '#0f4d39'], [1, '#062a1f']]);
      glow(ctx, EW * 0.5, EH * 0.3, 900, 'rgba(120,230,180,0.10)');
      break;
    case 'old_paper':
      sky(ctx, [[0, '#efe0c2'], [0.5, '#e6d3ad'], [1, '#cdb488']]);
      paperTexture(ctx, 5);
      ctx.save();
      ctx.strokeStyle = 'rgba(120,86,40,0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(60, 60, EW - 120, EH - 120);
      ctx.strokeStyle = 'rgba(120,86,40,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(84, 84, EW - 168, EH - 168);
      ctx.restore();
      break;
    case 'night_horizon':
      sky(ctx, [[0, '#060d1c'], [0.45, '#0d2038'], [0.62, '#1b3a52'], [0.63, '#0a1a26'], [1, '#050b12']]);
      stars(ctx, 41, 200, 0.85, t);
      ctx.save();
      ctx.fillStyle = 'rgba(3,10,16,0.95)';
      for (let i = 0; i < 26; i += 1) {
        const w = 30 + (i % 5) * 14;
        const h = 60 + ((i * 37) % 150);
        ctx.fillRect(20 + i * 40, EH * 0.62 - h, w, h + 40);
      }
      ctx.restore();
      glow(ctx, EW * 0.5, EH * 0.6, 520, 'rgba(240,200,130,0.16)');
      break;
    case 'crescent_glow':
      sky(ctx, [[0, '#071a16'], [0.5, '#0c2a22'], [1, '#04120e']]);
      stars(ctx, 77, 140, 0.7, t);
      crescent(ctx, EW * 0.5, EH * 0.34, 150, '#f7e7bd', 'rgba(240,220,160,0.32)');
      break;
    default:
      sky(ctx, [[0, '#062b21'], [1, '#041a14']]);
  }
}
