/* offline-ui.js — شاشة تنزيل التلاوة للاستماع بدون إنترنت */

import { state } from './store.js';
import { getIndex, reciterName, audioUrlSync } from './quran.js';
import { esc, icon, ar, toast, h, sheet } from './ui.js';
import {
  downloadSurah, deleteSurah, downloadedSurahs, savedCount, storageInfo, askPersist, warmSurah, forgetSurah, humanSize,
} from './offline-audio.js';

export async function openOfflineSheet(currentSurah = 0) {
  const reciter = state.settings.reciter;
  const idx = await getIndex();
  const ctrl = { flag: false, cancelled() { return this.flag; } };
  let busy = false;

  const body = h(`<div class="col" style="gap:12px">
    <div class="card pad" style="background:var(--brand-soft);border-color:var(--brand-soft)">
      <div class="row" style="gap:10px;align-items:flex-start">
        <span class="sr-ic" style="background:var(--surface);color:var(--brand)">${icon('download', 'icon icon-sm')}</span>
        <div class="grow">
          <div class="strong">نزّل التلاوة مرة واحدة، واسمعها بعد كده بدون نت</div>
          <p class="tiny muted" style="margin-top:4px">الصوت بيتحفظ على جهازك للقارئ المختار: ${esc(reciterName(reciter))}.</p>
        </div>
      </div>
    </div>

    <div class="col" style="gap:8px" data-here></div>
    <div class="col" style="gap:8px" data-saved></div>
    <p class="tiny muted" data-storage></p>
    <p class="tiny muted">ملاحظة: التحميل يخص القارئ الحالي فقط. لو غيّرت القارئ من الإعدادات، نزّل السورة تاني بالصوت الجديد.</p>
  </div>`);

  const hereEl = body.querySelector('[data-here]');
  const savedEl = body.querySelector('[data-saved]');
  const stEl = body.querySelector('[data-storage]');
  const sh = sheet('التلاوة بدون إنترنت', body);

  function sizeHint(count) {
    // تقدير تقريبي: ٨٠ كيلوبايت للآية في المتوسط بصوت ١٢٨ كيلوبت
    return humanSize(count * 80 * 1024);
  }

  async function draw() {
    const saved = await downloadedSurahs(reciter);
    const map = new Map(saved.map((x) => [x.s, x]));

    if (currentSurah) {
      const meta = idx.find((s) => s.n === currentSurah);
      const rec = map.get(currentSurah);
      const full = rec && rec.count >= (meta ? meta.count : 0);
      hereEl.innerHTML = `
        <div class="ed-card ${full ? 'on' : ''}" style="cursor:default">
          <span class="ed-thumb" style="display:grid;place-items:center;background:var(--surface-2);color:var(--brand)">${icon('book', 'icon')}</span>
          <span class="grow col" style="gap:3px;min-width:0">
            <span class="ed-name">سورة ${esc(meta ? meta.name : '')}</span>
            <span class="ed-sub" data-status>${full ? `محفوظة كاملة — ${humanSize(rec.bytes)}` : rec ? `${ar(rec.count)} من ${ar(meta ? meta.count : 0)} آية محفوظة` : `الحجم التقريبي ${sizeHint(meta ? meta.count : 0)}`}</span>
          </span>
          <button class="btn btn-${full ? 'ghost' : 'primary'} btn-sm" data-go="${currentSurah}">${full ? 'حذف' : rec ? 'إكمال' : 'تنزيل'}</button>
        </div>
        <div class="progress-line" data-prog hidden><span></span></div>`;
    } else {
      hereEl.innerHTML = '';
    }

    const rows = saved.map((r) => {
      const meta = idx.find((x) => x.n === r.s);
      return `<div class="ed-card" style="cursor:default">
        <span class="ed-thumb" style="display:grid;place-items:center;background:var(--surface-2);color:var(--gold)">${icon('check', 'icon')}</span>
        <span class="grow col" style="gap:3px;min-width:0">
          <span class="ed-name">سورة ${esc(meta ? meta.name : r.s)}</span>
          <span class="ed-sub">${ar(r.count)} ${r.count === 1 ? 'آية' : 'آيات'} — ${humanSize(r.bytes)}</span>
        </span>
        <button class="btn btn-ghost btn-sm" data-del="${r.s}">حذف</button>
      </div>`;
    }).join('');
    savedEl.innerHTML = saved.length
      ? `<div class="section-head" style="margin:4px 0 0"><span class="section-title" style="font-size:13px">المحفوظ على الجهاز</span></div>${rows}`
      : '<p class="small muted">لسه مفيش سور محفوظة.</p>';

    hereEl.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => run(Number(b.dataset.go))));
    savedEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const s = Number(b.dataset.del);
      b.disabled = true;
      await deleteSurah(reciter, s);
      forgetSurah(reciter, s);
      toast('تم حذف التلاوة من الجهاز');
      draw();
    }));

    const info = await storageInfo();
    stEl.textContent = info.quota
      ? `المستخدم على جهازك: ${humanSize(info.usage)} من ${humanSize(info.quota)} متاحة للتطبيق.`
      : '';

  }

  async function run(s) {
    if (busy) return;
    const meta = idx.find((x) => x.n === s);
    const rec = (await downloadedSurahs(reciter)).find((x) => x.s === s);
    if (rec && meta && rec.count >= meta.count) {
      await deleteSurah(reciter, s);
      forgetSurah(reciter, s);
      toast('تم حذف التلاوة من الجهاز');
      draw();
      return;
    }
    busy = true;
    ctrl.flag = false;
    const prog = hereEl.querySelector('[data-prog]');
    const bar = prog ? prog.querySelector('span') : null;
    if (prog) prog.hidden = false;
    askPersist();
    const res = await downloadSurah(reciter, s, audioUrlSync, (done, total, bytes) => {
      const pct = Math.round((done / total) * 100);
      if (bar) bar.style.width = `${pct}%`;
      const status = hereEl.querySelector('[data-status]');
      if (status) status.textContent = `بننزّل… ${ar(done)} من ${ar(total)} — ${humanSize(bytes)}`;
    }, ctrl);
    busy = false;
    await warmSurah(reciter, s);
    if (res.cancelled) toast('تم إيقاف التنزيل');
    else if (res.done >= res.total) toast(`تم تنزيل تلاوة السورة — ${humanSize(res.bytes)}`);
    else toast(`تم تنزيل ${ar(res.done)} من ${ar(res.total)} آية`);
    draw();
  }

  draw();
  return sh;
}
