/* tasmee3.js — التسميع: تقرأ الآية بصوتك والتطبيق يقارنها بنص المصحف */

import { go } from './router.js';
import { esc, icon, ar, toast, h, sheet } from './ui.js';
import { state, award, bumpStat, save } from './store.js';
import { getIndex, getSurah, getReciters, audioUrlSync, altAudioUrl, reciterName, preloadAudioMeta } from './quran.js';
import { align, verdict, continuationOf } from './tasmee3-compare.js';
import { speak, cancelVoice } from './tasmee3-voice.js';
import { G } from './gender.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

let recog = null;
let listening = false;
let userStopped = false;
let player = null;

/** التصحيح بالصوت مفعّل إلا لو المستخدم قفله */
function voiceOn() {
  return state.settings.tasmee3Voice !== false;
}

/** القارئ المختار في التسميع، ويرجع لقارئ التطبيق العام لو مش محدد */
function tasmeeReciter() {
  return state.settings.tasmee3Reciter || state.settings.reciter || 'Alafasy_128kbps';
}

function stopAudio() {
  if (player) {
    try { player.pause(); } catch { /* تجاهل */ }
    player = null;
  }
}

function stopRecognition() {
  if (recog) {
    try { recog.stop(); } catch { /* تجاهل */ }
  }
  if (listening) userStopped = true;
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
        <div class="row" style="gap:8px;margin-top:10px;align-items:center">
          <select class="input" data-reciter style="height:38px;font-size:12.5px;flex:1;min-width:0" title="القارئ اللي يصحح لك"></select>
          <button class="chip ${voiceOn() ? 'on' : ''}" data-voice-toggle>${icon('volume', 'icon icon-sm')} التصحيح بالصوت</button>
        </div>
        <p class="tiny muted" data-voice-note style="margin-top:6px;line-height:1.8">${voiceOn() ? 'لما تسكت أو تغلط، بيشغّل الآية بصوت القارئ ده عشان تسمعها صح — والصوت بيبدأ من أول الآية مش من الكلمة الغلط.' : 'التصحيح بالصوت مقفول — هتشوف التصحيح مكتوب بس.'}</p>
      </div>

      <div data-stage></div>

      <div class="card pad" style="margin-top:16px">
        <div class="row" style="gap:8px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('info', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">إيه اللي بيقدر يحكم فيه وإيه لأ</div>
            <div class="sr-sub" style="line-height:1.9">
              التسميع بيحوّل صوتك لنص عن طريق <b>التعرف على الصوت في المتصفح</b>، وبعدها يقارن الكلمات اللي سمعها بالآية كلمة بكلمة.
              بيتسامح في التشكيل والهمزات والمدود، ومش بيحاسبك على كلمة زيادة قلتها.
              بيسامح كمان لو بدأت متأخر أو كررت كلمة، لأن المحاذاة بتدور على أقرب مكان للكلمة مش بالترتيب الجامد.<br>
              <b>لو حددت أكتر من آية</b> (خانة «إلى» أكبر من «من»)، اقرأهم كلهم مرة واحدة وهو يحسب كل آية لوحدها.<br>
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
  preloadAudioMeta().catch(() => {});
  getReciters().then((recs) => {
    const sel = el.querySelector('[data-reciter]');
    if (!sel) return;
    sel.innerHTML = (recs.reciters || [])
      .map((r) => `<option value="${r.id}" ${r.id === tasmeeReciter() ? 'selected' : ''}>${esc(r.name)}</option>`)
      .join('');
    sel.addEventListener('change', () => {
      state.settings.tasmee3Reciter = sel.value;
      save();
      stopAudio();
    });
  }).catch(() => {});
  const fromEl = el.querySelector('[data-from]');
  const toEl = el.querySelector('[data-to]');
  el.querySelector('[data-back]').addEventListener('click', () => { stopRecognition(); cancelVoice(); stopAudio(); go('#/more'); });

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

  el.querySelector('[data-voice-toggle]').addEventListener('click', (ev) => {
    state.settings.tasmee3Voice = !voiceOn();
    save();
    const btn = ev.currentTarget;
    btn.classList.toggle('on', voiceOn());
    const note = el.querySelector('[data-voice-note]');
    if (note) {
      note.textContent = voiceOn()
        ? 'لما تسكت أو تغلط، بيشغّل الآية بصوت القارئ ده عشان تسمعها صح — والصوت بيبدأ من أول الآية مش من الكلمة الغلط.'
        : 'التصحيح بالصوت مقفول — هتشوف التصحيح مكتوب بس.';
    }
    if (!voiceOn()) { cancelVoice(); stopAudio(); }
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
    lastResult = { result: align(expectedText(), manual), heard: manual, manual: true };
    drawStage();
  });

  /** النص المتوقع: آية واحدة، أو كل آيات النطاق المحدد */
  function expectedText() {
    if (to > from) return surah.ayahs.slice(from - 1, to).map((a) => a.t);
    return surah.ayahs[current - 1]?.t || '';
  }

  function drawStage() {
    const ayah = surah.ayahs[current - 1];
    if (!ayah) { stage.innerHTML = ''; return; }
    const rangeMode = to > from;
    const total = to - from + 1;
    const pos = current - from + 1;
    const head = rangeMode
      ? `<span class="chip on">آيات ${ar(from)}–${ar(to)} (${ar(total)})</span>`
      : `<span class="chip on">${ar(pos)} من ${ar(total)}</span>`;
    const body = rangeMode
      ? surah.ayahs.slice(from - 1, to).map((a) => `${esc(a.t)}<span class="t3-num">${ar(a.n)}</span>`).join(' ')
      : esc(ayah.t);
    const caption = rangeMode
      ? `سورة ${esc(surah.name)} — من الآية ${ar(from)} إلى ${ar(to)}`
      : `سورة ${esc(surah.name)} — الآية ${ar(ayah.n)}`;
    const hint = listening
      ? (rangeMode ? 'بسمعك… اقرأ النطاق كله' : 'بسمعك… اقرأ الآية')
      : (rangeMode ? 'اضغط واقرأ الآيات من أولها لآخرها' : 'اضغط واقرأ بصوت واضح');
    stage.innerHTML = `
      <div class="card pad" style="margin-top:14px">
        <div class="row between" style="margin-bottom:10px">
          ${head}
          <button class="chip" data-reveal>${revealed ? 'إخفاء الآية' : 'أظهر الآية'}</button>
        </div>
        <p class="ayah-line tasmee3-ayah" data-ayah style="font-size:${state.settings.quranSize || 27}px;line-height:2.2;filter:${revealed ? 'none' : 'blur(7px)'};transition:filter .2s">${body}</p>
        <p class="tiny muted center" style="margin-top:4px">${caption}</p>

        ${SR ? `
        <div class="center" style="margin-top:14px">
          <button class="mic-btn ${listening ? 'on' : ''}" data-mic aria-label="${listening ? 'بسمعك دلوقتي' : 'ابدأ التسميع'}">
            ${icon(listening ? 'pause' : 'mic', 'icon icon-lg')}
          </button>
          <p class="small muted" style="margin-top:8px" data-mic-hint>${hint}</p>
        </div>
        ${listening ? `<button class="btn btn-primary btn-block" style="margin-top:12px" data-stop>${icon('check', 'icon icon-sm')} إنهاء التسميع</button>` : ''}
        <p class="small" data-live style="min-height:22px;text-align:center;color:var(--text-2);margin-top:6px"></p>
        ` : ''}

        ${rangeMode ? '' : `<div class="row" style="gap:8px;margin-top:12px;${current < to ? '' : 'display:none'}">
          <button class="btn btn-primary grow" data-next>${icon('chevron-left', 'icon icon-sm')} الآية التالية</button>
        </div>
        <div class="row" style="gap:8px;margin-top:12px;${current > from ? '' : 'display:none'}">
          <button class="btn btn-ghost grow" data-prev>${icon('chevron-right', 'icon icon-sm')} السابقة</button>
        </div>`}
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
    stage.querySelector('[data-stop]')?.addEventListener('click', () => {
      stopRecognition();
      drawStage();
    });
    if (lastResult) showResult(lastResult);
  }

  function startListening() {
    if (!SR) return;
    stopRecognition();
    cancelVoice();
    stopAudio();
    finalText = '';
    interimText = '';
    userStopped = false;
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
      if (heard) { userStopped = false; evaluate(heard); return; }
      const stopped = userStopped;
      userStopped = false;
      drawStage();
      if (stopped) toast('مسمعتش حاجة — دوس المايك واقرأ بصوت واضح');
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
    const result = align(expectedText(), heard);
    lastResult = { result, heard, manual: false };
    if (result.score >= 90) {
      const key = to > from ? `tasmee3:${surahNum}:${from}-${to}` : `tasmee3:${surahNum}:${current}`;
      award(key, 5, { once: 'day' });
      bumpStat('tasmee3');
      save();
    }
    drawStage();
  }

  function showResult(entry) {
    const { result, heard, manual } = entry;
    const box = stage.querySelector('[data-result]');
    if (!box) return;
    const v = verdict(result.score, result.total);
    const color = v.tone === 'good' ? 'var(--ok)' : v.tone === 'bad' ? 'var(--bad)' : 'var(--gold)';
    const chips = result.items.map((it) => {
      if (it.status === 'ok') return `<span class="tw ok">${esc(it.word)}</span>`;
      if (it.status === 'missing') return `<span class="tw miss" title="الكلمة دي مش مسموعة">${esc(it.word)}</span>`;
      if (it.status === 'close') return `<span class="tw close" title="قريبة من: ${esc(it.heard || '')}">${esc(it.word)}<span class="tw-heard">${esc(it.heard || '')}</span></span>`;
      return `<span class="tw wrong" title="سمعنا: ${esc(it.heard || '')}">${esc(it.word)}<span class="tw-heard">${esc(it.heard || '')}</span></span>`;
    }).join(' ');

    const segRow = result.segments && result.segments.length > 1
      ? `<div class="row wrap-gap" style="gap:6px;margin-top:10px">${result.segments.map((s, i) => `<span class="chip ${s.score >= 90 ? 'on' : ''}" style="font-size:12px">آية ${ar(from + i)}: ${ar(s.score)}٪</span>`).join('')}</div>`
      : '';

    const extrasRow = result.extraCount
      ? `<div class="row wrap-gap" style="gap:6px;margin-top:10px;align-items:center">
          <span class="tiny muted">سمعنا زيادة (مش محسوبة):</span>
          ${result.extras.map((w) => `<span class="tw extra">${esc(w)}</span>`).join(' ')}
        </div>
        ${!result.segments && to === from && result.extraCount >= 2
          ? `<p class="tiny muted" style="margin-top:6px;line-height:1.8">لو إنت قريت أكتر من آية، خلي خانة «إلى» = رقم آخر آية، والتطبيق هيحسب النطاق كله مرة واحدة.</p>`
          : ''}`
      : '';

    const cont = continuationOf(result);
    const qs = state.settings.quranSize || 27;
    const baseAyahNum = to > from ? from : current;
    let promptHtml = '';
    let spokenText = '';
    let promptAyahNum = 0;
    let nextAyah = null;

    if (cont) {
      const segAyah = surah.ayahs[baseAyahNum - 1 + cont.seg];
      spokenText = cont.text;
      promptAyahNum = segAyah?.n || baseAyahNum;
      promptHtml = `
      <div class="card pad t3-prompt" style="margin-top:12px">
        <div class="row between" style="margin-bottom:8px">
          <span class="strong" style="font-size:14px">${icon('volume', 'icon icon-sm')} كمّل من هنا</span>
          <button class="chip" data-say>${icon('play', 'icon icon-sm')} اسمعها</button>
        </div>
        <p class="ayah-line" style="font-family:var(--font-quran);font-size:${qs}px;line-height:2.1;text-align:center">
          ${cont.said ? `<span class="t3-said">${esc(cont.said)}</span> ` : ''}<span class="t3-rest">${esc(cont.rest)}</span>
        </p>
        <p class="tiny muted center">سورة ${esc(surah.name)} — الآية ${ar(segAyah?.n || 0)}</p>
        <p class="tiny muted" data-voice-note2 style="margin-top:6px;line-height:1.8">${voiceOn() ? `هيسمعك الآية بصوت ${esc(reciterName(tasmeeReciter()))} من أولها — مفيش توقيت لكل كلمة جوه التسجيل.` : 'التصحيح بالصوت مقفول.'}</p>
      </div>`;
    } else {
      const after = surah.ayahs[to > from ? to : current];
      if (after) {
        nextAyah = after;
        spokenText = after.t;
        promptAyahNum = after.n;
        promptHtml = `
      <div class="card pad t3-prompt" style="margin-top:12px">
        <div class="row between" style="margin-bottom:8px">
          <span class="strong" style="font-size:14px">${icon('check', 'icon icon-sm')} تمم — اللي بعدها</span>
          <button class="chip" data-say>${icon('play', 'icon icon-sm')} اسمعها</button>
        </div>
        <p class="ayah-line" style="font-family:var(--font-quran);font-size:${qs}px;line-height:2.1;text-align:center"><span class="t3-rest">${esc(after.t)}</span></p>
        <p class="tiny muted center">سورة ${esc(surah.name)} — الآية ${ar(after.n)}</p>
        <button class="btn btn-ghost btn-block" style="margin-top:10px" data-next-ayah>${icon('mic', 'icon icon-sm')} سمّع الآية دي</button>
      </div>`;
      }
    }

    box.innerHTML = `
      <div class="card pad" style="margin-top:12px">
        <div class="row between" style="margin-bottom:10px">
          <span class="strong" style="color:${color}">${esc(v.text)}</span>
          <span class="chip on" style="font-size:14px">${ar(result.score)}٪</span>
        </div>
        <div class="tasmee3-diff">${chips}</div>
        ${segRow}
        ${extrasRow}
        <div class="row wrap-gap" style="gap:8px;margin-top:12px;align-items:center">
          <span class="tiny muted">المفتاح:</span>
          <span class="tw ok" style="font-size:12px;font-family:var(--font-ui)">صح</span>
          <span class="tw close" style="font-size:12px;font-family:var(--font-ui)">قريبة</span>
          <span class="tw wrong" style="font-size:12px;font-family:var(--font-ui)">مختلفة</span>
          <span class="tw miss" style="font-size:12px;font-family:var(--font-ui)">ناقصة</span>
          <span class="tiny muted">• صح ${ar(result.matches)}${result.closes ? ` • قريبة ${ar(result.closes)}` : ''}${result.wrongs ? ` • مختلفة ${ar(result.wrongs)}` : ''}${result.missing ? ` • ناقصة ${ar(result.missing)}` : ''} من ${ar(result.total)}</span>
        </div>
        <details style="margin-top:12px">
          <summary class="small muted">النص اللي سمعه التطبيق — اضغط لعرضه</summary>
          <p class="small" style="margin-top:8px;line-height:1.9;color:var(--text-2)">${esc(heard || '—')}</p>
        </details>
        ${manual ? '' : `<button class="btn btn-ghost btn-block" style="margin-top:12px" data-again>${icon('refresh', 'icon icon-sm')} أعد التسميع</button>`}
      </div>
      ${promptHtml}`;
    box.querySelector('[data-again]')?.addEventListener('click', () => startListening());
    box.querySelector('[data-say]')?.addEventListener('click', () => {
      playCorrection(promptAyahNum, spokenText);
    });
    box.querySelector('[data-next-ayah]')?.addEventListener('click', () => {
      if (!nextAyah) return;
      from = nextAyah.n;
      to = nextAyah.n;
      current = nextAyah.n;
      lastResult = null;
      revealed = false;
      syncInputs();
      drawStage();
    });
    if (cont && voiceOn() && !entry.spoken) {
      entry.spoken = true;
      playCorrection(promptAyahNum, spokenText);
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /** يشغّل الآية بصوت القارئ المختار؛ ولو الصوت فشل يرجع للتوجيه الآلي، ولو مفيش صوت عربي يفضل المكتوب */
  function playCorrection(ayahNum, fallbackText) {
    if (!ayahNum) { speakFallback(fallbackText); return; }
    stopAudio();
    const rec = tasmeeReciter();
    const urls = [audioUrlSync(rec, surahNum, ayahNum), altAudioUrl(rec, surahNum, ayahNum)].filter(Boolean);
    let i = 0;
    const nextSource = () => {
      if (i >= urls.length) { speakFallback(fallbackText); return; }
      const au = new Audio(urls[i]);
      i += 1;
      au.preload = 'auto';
      player = au;
      let handled = false;
      const fail = () => {
        if (handled) return;
        handled = true;
        nextSource();
      };
      au.addEventListener('error', fail);
      au.play().catch((err) => {
        if (err && err.name === 'NotAllowedError') {
          const n = el.querySelector('[data-voice-note2]');
          if (n) n.textContent = 'المتصفح منع التشغيل التلقائي — دوس «اسمعها» عشان تسمع الآية.';
          return;
        }
        fail();
      });
    };
    nextSource();
  }

  function speakFallback(text) {
    speak(text).then((st) => {
      if (st !== 'novoice') return;
      const n = el.querySelector('[data-voice-note2]');
      if (n) n.textContent = 'تعذر تشغيل صوت القارئ، ومفيش صوت عربي على الجهاز — التصحيح مكتوب فوق.';
    });
  }

  syncInputs();
  drawStage();

}
