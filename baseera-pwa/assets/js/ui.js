/* ui.js — أدوات الواجهة: بناء العناصر، التنبيهات، النوافذ السفلية، التنسيق */

/** ينشئ عنصر HTML من نص */
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** يهرّب النص قبل وضعه داخل HTML */
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** أيقونة SVG من المكتبة المدمجة */
export function icon(name, cls = 'icon') {
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

/** أرقام عربية-هندية للزينة (أرقام الآيات) */
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
export function ar(n) {
  return String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);
}

/** رقم بمنزلتين */
export const pad2 = (n) => String(n).padStart(2, '0');

/** صياغة وقت 12 ساعة بالعربية */
export function fmtTime(d) {
  const hh = d.getHours();
  const mm = d.getMinutes();
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const suffix = hh < 12 ? 'ص' : 'م';
  return `${h12}:${pad2(mm)} ${suffix}`;
}

/** مدة بالدقائق إلى نص عربي */
export function fmtDuration(mins) {
  mins = Math.max(0, Math.round(mins));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h} س ${m} د`;
  if (h) return `${h} ساعة`;
  return `${m} دقيقة`;
}

let toastTimer = null;
/** تنبيه قصير أسفل الشاشة */
export function toast(msg, ms = 2200) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.innerHTML = '';
  const item = h(`<div class="toast-item">${esc(msg)}</div>`);
  box.appendChild(item);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    item.style.transition = 'opacity .3s, transform .3s';
    item.style.opacity = '0';
    item.style.transform = 'translateY(6px)';
    setTimeout(() => item.remove(), 320);
  }, ms);
}

let openSheetEl = null;
/**
 * نافذة سفلية (bottom sheet)
 * @param {string} title
 * @param {string|Node} body
 * @param {{onClose?:Function, actions?:string}} [opts]
 */
export function sheet(title, body, opts = {}) {
  closeSheet();
  const back = h(`
    <div class="sheet-backdrop" role="dialog" aria-modal="true">
      <div class="sheet">
        <div class="sheet-handle"></div>
        <div class="row between" style="margin-bottom:10px">
          <h3 style="margin:0">${esc(title)}</h3>
          <button class="icon-btn" data-close aria-label="إغلاق">${icon('x', 'icon icon-sm')}</button>
        </div>
        <div class="sheet-body"></div>
      </div>
    </div>`);
  const bodyEl = back.querySelector('.sheet-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);
  document.body.appendChild(back);
  openSheetEl = back;
  requestAnimationFrame(() => back.classList.add('open'));
  const close = () => {
    back.classList.remove('open');
    setTimeout(() => back.remove(), 240);
    openSheetEl = null;
    if (opts.onClose) opts.onClose();
  };
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) close();
  });
  back.close = close;
  return { el: back, body: bodyEl, close };
}

export function closeSheet() {
  if (openSheetEl && openSheetEl.close) openSheetEl.close();
  openSheetEl = null;
}

/** تحويل بسيط للنص إلى HTML آمن مع تنسيق خفيف */
export function richText(text) {
  let s = esc(text);
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/﴿([^﴾]+)﴾/g, '<span class="ayah-line">﴿$1﴾</span>');
  return s;
}

/** نسخ نص إلى الحافظة */
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    return !!ok;
  }
}

/** تنزيل ملف من blob */
export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** هزاز خفيف على الموبايل */
export function buzz(ms = 12) {
  if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch { /* تجاهل */ }
  }
}

/** شبكة أيقونات للتبويبات */
export function segmented(items, activeId, onPick) {
  const wrap = h('<div class="row wrap-gap" style="gap:6px"></div>');
  items.forEach((it) => {
    const b = h(`<button class="chip ${it.id === activeId ? 'on' : ''}">${esc(it.label)}</button>`);
    b.addEventListener('click', () => onPick(it.id));
    wrap.appendChild(b);
  });
  return wrap;
}
