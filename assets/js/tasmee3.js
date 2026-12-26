/* tasmee3.js — التسميع: تقرأ الآية بصوتك والتطبيق يقارنها بنص المصحف */

import { go } from './router.js';
import { esc, icon, ar, toast, h, sheet } from './ui.js';
import { state, award, bumpStat, save } from './store.js';
import { getIndex, getSurah } from './quran.js';
import { align, verdict, normalizeArabic } from './tasmee3-compare.js';
import { G } from './gender.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

let recog = null;
let listening = false;

function stopRecognition() {
  if (recog) {
    try { recog.stop(); } catch { /* تجاهل */ }
  }
  listening = false;
}

export async function renderTasmee3(el, params = {}) {
  const idx = await getIndex();
  let surahNum = Number(params.get?.('surah') || state.lastRead?.surah || 1) || 1;
  let surah = await getSurah(surahNum);
  let from = Number(params.get?.('ayah') || 1) || 1;
  let to = from;
  let current = from;
  let revealed = false;
  let lastResult = null;
  let finalText = '';
  let interimText = '';

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">التسميع</span>
          <span class="tiny muted">اقرأ بصوتك، ونقارنها بنص المصحف</span>
        </div>
      </div>

      <div class="card pad" style="margin-top:14px">
        <div class="row between" style="gap:10px">
          <button class="btn btn-ghost btn-sm grow" data-surah>${icon('book', 'icon icon-sm')} <span data-surah-name></span></button>
          <div class="row" style="gap:6px">
            <input class="input" data-from type="number" min="1" style="width:74px;height:38px" title="من الآية">
            <span class="small muted">إلى</span>
            <input class="input" data-to type="number" min="1" style="width:74px;height:38px" title="إلى الآية">
          </div>
        </div>
        <div class="row" style="gap:8px;margin-top:12px">
          <button class="btn btn-primary grow" data-begin>${icon('play', 'icon icon-sm')} ابدأ التسميع</button>
          <button class="btn btn-ghost" data-random title="آية عشوائية من السورة">${icon('refresh', 'icon icon-sm')}</button>
        </div>
      </div>

      <div data-stage></div>

      <div class="card pad" style="margin-top:16px">
        <div class="row" style="gap:8px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('info', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">إيه اللي بيقدر يحكم فيه وإيه لأ</div>
            <div class="sr-sub" style="line-height:1.9">
              التسميع بيحوّل صوتك لنص عن طريق <b>التعرف على الصوت في المتصفح</b>، وبعدها يقارن الكلمات اللي سمعها بالآية كلمة بكلمة.
              بيتسامح في التشكيل والهمزات والمدود، ومش بيحاسبك على كلمة زيادة قلتها.<br>
              <b>مش بيحكم على التجويد ولا على الترتيب بين الآيات</b>، وممكن يغلط في كلمة هي صح — خصوصاً لو قرأت بسرعة أو في مكان فيه صوت.
              لو النتيجة ظلمتك، جرّب تاني في مكان هادي.
            </div>
          </div>
        </div>
        ${SR ? `<p class="tiny muted" style="margin-top:10px;line-height:1.8">ملاحظة: في Chrome الصوت بيتبعت لخدمة التحويل أونلاين، فالميزة دي محتاجة إنترنت. في المتصفحات اللي مش بتدعمها فيه الوضع اليدوي تحت.</p>`
    : `<p class="tiny muted" style="margin-top:10px;line-height:1.8">متصفحك مش بيدعم التعرف على الصوت. استخدم Chrome أو Edge (على أندرويد أو الكمبيوتر) للوضع الصوتي، أو استخدم <b>الوضع اليدوي</b> تحت.</p>`}
      </div>

      <div class="card pad" style="margin-top:14px">
        <div class="row between" style="margin-bottom:8px">
          <span class="strong" style="font-size:14px">الوضع اليدوي</span>
          <span class="tiny muted">اكتب أو الصق ما قرأته</span>
        </div>
        <textarea class="input" data-manual rows="3" style="height:auto;padding:10px;line-height:1.9" placeholder="اكتب هنا الكلمات اللي قرأتها…"></textarea>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-compare>قارن</button>
      </div>
    </div>`;

  const stage = el.querySelector('[data-stage]');
  const fromEl = el.querySelector('[data-from]');
  const toEl = el.querySelector('[data-to]');
  el.querySelector('[data-back]').addEventListener('click', () => { stopRecognition(); go('#/more'); });

  function syncInputs() {
    fromEl.max = surah.ayahs.length;
    toEl.max = surah.ayahs.length;
    fromEl.value = from;
    toEl.value = to;
    el.querySelector('[data-surah-name]').textContent = `سورة ${surah.name} (${ar(surah.ayahs.length)} آية)`;
  }

  el.querySelector('[data-surah]').addEventListener('click', () => {
    const body = h(`<div class="col" style="gap:10px">
      <div class="search-box"><svg class="icon"><use href="#i-search"/></svg>
        <input class="input" data-q placeholder="ابحث عن سورة…"></div>
      <div class="col" data-list style="gap:6px;max-height:52vh;overflow:auto"></div>
    </div>`);
    const sh = sheet('اختر السورة', body);
    const list = body.querySelector('[data-list]');
    const draw = (term = '') => {
      const items = idx.filter((s) => !term || s.name.includes(term) || String(s.n) === term);
      list.innerHTML = items.map((s) => `<button class="cat-card" data-n="${s.n}" style="margin-bottom:6px">
        <span class="cat-ic">${ar(s.n)}</span>
        <span class="grow strong" style="font-size:13.5px">سورة ${esc(s.name)}</span>
        <span class="tiny muted">${ar(s.count)} آية</span>
      </button>`).join('') || '<p class="small muted center">لا نتائج</p>';
      list.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', async () => {
        surahNum = Number(b.dataset.n);
        surah = await getSurah(surahNum);
        from = 1; to = 1; current = 1; lastResult = null;
        syncInputs(); drawStage();
        sh.close();
      }));
    };
    body.querySelector('[data-q]').addEventListener('input', (e) => draw(e.target.value.trim()));
    draw('');
  });

  el.querySelector('[data-begin]').addEventListener('click', () => {
    from = Math.max(1, Math.min(surah.ayahs.length, Number(fromEl.value) || 1));
    to = Math.max(from, Math.min(surah.ayahs.length, Number(toEl.value) || from));
    current = from;
    lastResult = null;
    drawStage();
  });

  el.querySelector('[data-random]').addEventListener('click', () => {
    from = to = current = 1 + Math.floor(Math.random() * surah.ayahs.length);
    lastResult = null;
    syncInputs();
    drawStage();
  });

  el.querySelector('[data-compare]').addEventListener('click', () => {
    const manual = el.querySelector('[data-manual]').value.trim();
    if (!manual) { toast('اكتب اللي قرأته الأول'); return; }
    const ayah = surah.ayahs[current - 1];
    showResult(align(ayah.t, manual), manual, true);
  });

  function ayahText(n) {
    return surah.ayahs[n - 1]?.t || '';
  }

  function drawStage() {
    const ayah = surah.ayahs[current - 1];
    if (!ayah) { stage.innerHTML = ''; return; }
    const total = to - from + 1;
    const pos = current - from + 1;
    stage.innerHTML = `
      <div class="card pad" style="margin-top:14px">
        <div class="row between" style="margin-bottom:10px">
          <span class="chip on">${ar(pos)} من ${ar(total)}</span>
          <button class="chip" data-reveal>${revealed ? 'إخفاء الآية' : 'أظهر الآية'}</button>
        </div>
        <p class="ayah-line tasmee3-ayah" data-ayah style="font-size:${state.settings.quranSize || 27}px;line-height:2.2;filter:${revealed ? 'none' : 'blur(7px)'};transition:filter .2s">${esc(ayah.t)}</p>
        <p class="tiny muted center" style="margin-top:4px">سورة ${esc(surah.name)} — الآية ${ar(ayah.n)}</p>

        ${SR ? `
        <div class="center" style="margin-top:14px">
          <button class="mic-btn ${listening ? 'on' : ''}" data-mic aria-label="ابدأ التسميع">
            ${icon(listening ? 'pause' : 'mic', 'icon icon-lg')}
          </button>
          <p class="small muted" style="margin-top:8px" data-mic-hint>${listening ? 'بسمعك… اقرأ الآية' : 'اضغط واقرأ بصوت واضح'}</p>
        </div>
        <p class="small" data-live style="min-height:22px;text-align:center;color:var(--text-2);margin-top:6px"></p>
        ` : ''}

        <div class="row" style="gap:8px;margin-top:12px;${current < to ? '' : 'display:none'}">
          <button class="btn btn-primary grow" data-next>${icon('chevron-left', 'icon icon-sm')} الآية التالية</button>
        </div>
        <div class="row" style="gap:8px;margin-top:12px;${current > from ? '' : 'display:none'}">
          <button class="btn btn-ghost grow" data-prev>${icon('chevron-right', 'icon icon-sm')} السابقة</button>
        </div>
      </div>
      <div data-result></div>`;

    stage.querySelector('[data-reveal]').addEventListener('click', () => {
      revealed = !revealed;
      drawStage();
    });
    stage.querySelector('[data-next]')?.addEventListener('click', () => {
      stopRecognition();
      if (current < to) { current += 1; lastResult = null; revealed = false; drawStage(); }
    });
    stage.querySelector('[data-prev]')?.addEventListener('click', () => {
      stopRecognition();
      if (current > from) { current -= 1; lastResult = null; revealed = false; drawStage(); }
    });

    const mic = stage.querySelector('[data-mic]');
    if (mic) {
      mic.addEventListener('click', () => {
        if (listening) { stopRecognition(); drawStage(); return; }
        startListening();
      });
    }
    if (lastResult) showResult(lastResult.result, lastResult.heard, lastResult.manual);
  }

  function startListening() {
    if (!SR) return;
    stopRecognition();
    finalText = '';
    interimText = '';
    listening = true;
    drawStage();

    recog = new SR();
    recog.lang = 'ar-SA';
    recog.continuous = true;
    recog.interimResults = true;
    recog.maxAlternatives = 1;

    recog.onresult = (ev) => {
      interimText = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const chunk = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += ` ${chunk}`;
        else interimText += ` ${chunk}`;
      }
      const live = stage.querySelector('[data-live]');
      if (live) live.textContent = (finalText + ' ' + interimText).trim().slice(-140);
    };
    recog.onerror = (ev) => {
      listening = false;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        toast('لازم تسمح للميكروفون من إعدادات المتصفح', 5000);
      } else if (ev.error === 'no-speech') {
        toast('مسمعتش صوت — جرّب تاني بصوت أعلى');
      } else if (ev.error === 'network') {
        toast('التعرف على الصوت محتاج إنترنت', 5000);
      }
      drawStage();
    };
    recog.onend = () => {
      listening = false;
      const heard = (finalText || interimText).trim();
      if (heard) evaluate(heard);
      else drawStage();
    };

    try {
      recog.start();
    } catch {
      listening = false;
      toast('تعذر تشغيل الميكروفون');
      drawStage();
    }
  }

  function evaluate(heard) {
    const ayah = surah.ayahs[current - 1];
    const result = align(ayah.t, heard);
    lastResult = { result, heard, manual: false };
    if (result.score >= 90) {
      award(`tasmee3:${surahNum}:${current}`, 5, { once: 'day' });
      bumpStat('tasmee3');
      save();
    }
    drawStage();
  }

  function showResult(result, heard, manual) {
    const box = stage.querySelector('[data-result]');
    if (!box) return;
    const v = verdict(result.score, result.total);
    const color = v.tone === 'good' ? 'var(--ok)' : v.tone === 'bad' ? 'var(--bad)' : 'var(--gold)';
    const chips = result.items.map((it) => {
      if (it.status === 'ok') return `<span class="tw ok">${esc(it.word)}</span>`;
      if (it.status === 'missing') return `<span class="tw miss" title="الكلمة دي مش مسموعة">${esc(it.word)}</span>`;
      return `<span class="tw wrong" title="سمعنا: ${esc(it.heard || '')}">${esc(it.word)}<span class="tw-heard">${esc(it.heard || '')}</span></span>`;
    }).join(' ');

    box.innerHTML = `
      <div class="card pad" style="margin-top:12px">
        <div class="row between" style="margin-bottom:10px">
          <span class="strong" style="color:${color}">${esc(v.text)}</span>
          <span class="chip on" style="font-size:14px">${ar(result.score)}٪</span>
        </div>
        <div class="tasmee3-diff">${chips}</div>
        <div class="row wrap-gap" style="gap:8px;margin-top:12px;align-items:center">
          <span class="tiny muted">المفتاح:</span>
          <span class="tw ok" style="font-size:12px;font-family:var(--font-ui)">صح</span>
          <span class="tw miss" style="font-size:12px;font-family:var(--font-ui)">ناقصة</span>
          <span class="tw wrong" style="font-size:12px;font-family:var(--font-ui)">مختلفة</span>
          <span class="tiny muted">• ${ar(result.matches)} من ${ar(result.total)} كلمة صحيحة</span>
        </div>
        <details style="margin-top:12px">
          <summary class="small muted">النص اللي سمعه التطبيق</summary>
          <p class="small" style="margin-top:8px;line-height:1.9;color:var(--text-2)">${esc(heard || '—')}</p>
        </details>
        ${manual ? '' : `<button class="btn btn-ghost btn-block" style="margin-top:12px" data-again>${icon('refresh', 'icon icon-sm')} أعد التسميع</button>`}
      </div>`;
    box.querySelector('[data-again]')?.addEventListener('click', () => startListening());
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  syncInputs();
  drawStage();

}
