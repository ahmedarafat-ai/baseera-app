/* chat.js — المساعد الذكي: محرّك محلي يعمل بدون إنترنت + إمكانية ربط خدمة خارجية */

import { state, setSetting, touchStreak } from './store.js';
import { getSurah, searchQuran, normQuery, bare } from './quran.js';
import { searchAdhkar } from './adhkar.js';
import { esc, icon, richText, copy, toast, h, sheet } from './ui.js';
import { go } from './router.js';
import { t, G } from './gender.js';
import { bestTopic, searchItems, tokenize } from './kb-match.js';

const ROOT = new URL('../../', import.meta.url);
const CHAT_KEY = 'baseera.chat.v1';

let kb = null;
async function loadKB() {
  if (!kb) kb = await fetch(new URL('data/kb.json', ROOT)).then((r) => r.json());
  return kb;
}

/* ---------- حفظ المحادثة ---------- */
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(CHAT_KEY) || '[]');
  } catch {
    return [];
  }
}
function saveHistory(list) {
  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify(list.slice(-40)));
  } catch { /* تجاهل */ }
}

/* ---------- محرك الإجابة المحلي ---------- */
async function localAnswer(query) {
  const text = query.trim();
  const tokens = normQuery(text);
  const kbData = await loadKB();

  // ١) مطابقة موضوعية في قاعدة المعرفة (بتتسامح في التشكيل والصيغة الدارجة)
  const hit = bestTopic(kbData.topics, text);
  if (hit) {
    const best = hit.topic;
    const ayahs = [];
    for (const [s2, a] of (best.ayahs || []).slice(0, 3)) {
      const surah = await getSurah(s2);
      const ay = surah.ayahs.find((x) => x.n === a);
      if (ay) ayahs.push({ s: s2, a, name: surah.name, text: ay.t, taf: ay.f });
    }
    return { kind: 'topic', title: best.title, ayahs, advice: best.advice, source: 'محلي' };
  }

  // ٢) بحث لغوي في المصحف
  if (tokens.length) {
    const hits = await searchQuran(text, 4);
    if (hits.length) {
      const ayahs = [];
      for (const hit of hits.slice(0, 3)) {
        const surah = await getSurah(hit.s);
        const ay = surah.ayahs.find((x) => x.n === hit.a);
        if (ay) ayahs.push({ s: hit.s, a: hit.a, name: surah.name, text: ay.t, taf: ay.f });
      }
      if (ayahs.length) return { kind: 'search', ayahs, source: 'محلي' };
    }
  }

  // ٣) بحث في الأذكار
  const adh = await searchAdhkar(text);
  if (adh.length) return { kind: 'adhkar', items: adh, source: 'محلي' };

  // ٤) بحث في المكتبة (الكتب الصغيرة المحمّلة + أي كتاب محفوظ على الجهاز)
  const found = await searchLibrary(text);
  if (found.length) return { kind: 'hadith', items: found, source: 'المكتبة' };

  // ٥) لا نتيجة
  return { kind: 'fallback', source: 'محلي' };
}

/* ---------- بحث في المكتبة ---------- */
let libCache = null;

async function libraryItems() {
  if (libCache) return libCache;
  const out = [];
  try {
    const idx = await fetch(new URL('data/library/index.json', ROOT)).then((r) => r.json());
    const bundled = (idx.entries || []).filter((e) => e.file);
    for (const e of bundled) {
      const book = await fetch(new URL(e.file, ROOT)).then((r) => r.json());
      (book.items || []).forEach((it) => out.push({ book: e.title, bookId: e.id, n: it.n, text: it.text }));
    }
    // أي كتاب كبير محفوظ على الجهاز من قراءته السابقة
    if ('caches' in window) {
      const cache = await caches.open('baseera-library-v1');
      const remote = (idx.entries || []).filter((e) => e.remote);
      for (const e of remote) {
        const hit = await cache.match(e.remote);
        if (!hit) continue;
        try {
          const book = await hit.json();
          (book.items || []).forEach((it) => out.push({ book: e.title, bookId: e.id, n: it.n, text: it.text }));
        } catch { /* تجاهل */ }
      }
    }
  } catch { /* تجاهل */ }
  libCache = out;
  return out;
}

async function searchLibrary(query) {
  const items = await libraryItems();
  if (!items.length) return [];
  return searchItems(items, query, 3);
}

/* ---------- خدمة خارجية (اختيارية) ---------- */
async function remoteAnswer(query, history) {
  const endpoint = (state.settings.assistantEndpoint || '').trim();
  if (!endpoint) return null;
  const headers = { 'Content-Type': 'application/json' };
  if (state.settings.assistantToken) headers.Authorization = `Bearer ${state.settings.assistantToken}`;
  const system = 'أنت مساعد إسلامي لطيف يجيب بالعربية الفصحى المبسّطة، ويستشهد بالآيات بأرقامها، ويتجنب الفتاوى الشخصية ويحيل إلى أهل العلم في المسائل الخاصة.';
  const messages = [
    { role: 'system', content: system },
    ...history.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
    { role: 'user', content: query },
  ];
  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ messages, message: query, query }) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const reply = data.reply
    || data.answer
    || data.text
    || data?.choices?.[0]?.message?.content
    || data?.output_text
    || '';
  if (!reply) throw new Error('رد فارغ');
  return String(reply);
}

/* ---------- عرض الرسائل ---------- */
function answerToHTML(ans) {
  if (ans.kind === 'topic') {
    return `<div><b>${esc(ans.title)}</b></div>
      ${ans.ayahs.map((a) => `<div style="margin:8px 0">
        <span class="ayah-line">﴿ ${esc(a.text)} ﴾</span>
        <span class="src-line">${esc(a.name)} • ${a.a}</span>
      </div>`).join('')}
      <div style="margin-top:8px">💡 ${esc(ans.advice)}</div>`;
  }
  if (ans.kind === 'search') {
    return `<div>وجدت هذه الآيات المتعلقة بما كتبت:</div>
      ${ans.ayahs.map((a) => `<div style="margin:8px 0">
        <span class="ayah-line">﴿ ${esc(a.text)} ﴾</span>
        <span class="src-line">${esc(a.name)} • الآية ${a.a}</span>
        <div class="small muted" style="margin-top:4px">${esc((a.taf || '').slice(0, 180))}${(a.taf || '').length > 180 ? '…' : ''}</div>
      </div>`).join('')}`;
  }
  if (ans.kind === 'adhkar') {
    return `<div>من الأذكار القريبة من سؤالك:</div>
      ${ans.items.map((i) => `<div style="margin:8px 0">
        <span class="ayah-line">${esc(i.text)}</span>
        <span class="src-line">${esc(i.cat)}</span>
      </div>`).join('')}`;
  }
  if (ans.kind === 'hadith') {
    return `<div>لقيت ده في المكتبة:</div>
      ${ans.items.map((i) => `<div style="margin:10px 0">
        <div class="small" style="line-height:1.9">${esc(i.text.slice(0, 420))}${i.text.length > 420 ? '…' : ''}</div>
        <span class="src-line">${esc(i.book)} • حديث ${ar(i.n)}</span>
      </div>`).join('')}
      <div class="small muted" style="margin-top:6px">للقراءة كاملة: المكتبة ← ${esc(ans.items[0].book)}</div>`;
  }
  if (ans.kind === 'remote') {
    return richText(ans.text);
  }
  return `<div>مفيش نص قريب من كلامك في المصحف ولا الأذكار ولا المكتبة.</div>
    <div style="margin-top:8px" class="small">${t('جرّب', 'جرّبي')} تكتب الموضوع بكلمة واحدة أوضح، زي:</div>
    <div style="margin-top:6px">• الصبر • الرزق • القلق • الغضب • التوبة • بر الوالدين • الامتحان • الشفاء</div>
    <div style="margin-top:8px" class="small muted">ولو سؤالك شخصي («إزاي أتعامل مع كذا») ده محتاج مساعد بيفهم كلام حر — وده هيشتغل لما السيرفر يرجع.</div>`;
}

export async function renderChat(el) {
  touchStreak();
  let history = loadHistory();
  const remoteOn = !!(state.settings.assistantEndpoint || '').trim();

  el.innerHTML = `
    <div class="wrap chat-wrap">
      <div class="row between" style="padding:10px 0 6px;gap:8px">
        <div class="col" style="gap:0">
          <div class="strong">المساعد الذكي</div>
          <div class="small muted">${remoteOn ? 'متصل بخدمتك الخارجية + محرك محلي احتياطي' : 'يعمل محلياً بدون إنترنت'}</div>
        </div>
        <div class="row" style="gap:4px">
          <button class="icon-btn" data-settings title="إعدادات المساعد">${icon('settings')}</button>
          <button class="icon-btn" data-clear title="مسح المحادثة">${icon('trash')}</button>
        </div>
      </div>
      <div class="chat-scroll" data-scroll></div>
      <div class="suggests" data-suggests></div>
      <div class="chat-input">
        <textarea rows="1" data-input placeholder="${t('اكتب', 'اكتبي')} ما تشعر به أو ما تبحث عنه…" aria-label="رسالتك"></textarea>
        <button class="send-btn" data-send aria-label="إرسال">${icon('chevron-left')}</button>
      </div>
    </div>`;

  const scroll = el.querySelector('[data-scroll]');
  const input = el.querySelector('[data-input]');
  const sugg = el.querySelector('[data-suggests]');

  const SUGGESTIONS = [
    'أشعر بالقلق والضيق',
    'آيات عن الرزق',
    'أريد التوبة',
    'آيات تشجع على العلم',
    'دعاء الهم والحزن',
    'بر الوالدين',
  ];
  SUGGESTIONS.forEach((s) => {
    const b = h(`<button class="chip">${esc(s)}</button>`);
    b.addEventListener('click', () => { input.value = s; send(); });
    sugg.appendChild(b);
  });

  function bubble(role, html) {
    const div = document.createElement('div');
    div.className = `msg ${role === 'user' ? 'user' : 'bot'}`;
    if (role === 'user') div.textContent = html;
    else div.innerHTML = html;
    scroll.appendChild(div);
    scroll.scrollTop = scroll.scrollHeight;
    return div;
  }

  if (!history.length) {
    bubble('bot', `<div>السلام عليكم ورحمة الله 🌿</div><div style="margin-top:4px">أنا مساعدك في <b>بصيرة</b>. ${t('اكتب', 'اكتبي')} ما تشعر به أو الموضوع الذي تبحث عنه، وسأرشدك إلى الآيات والتفسير المناسب — كل هذا يعمل على جهازك بدون إنترنت.</div>`);
  } else {
    history.forEach((m) => {
      if (m.role === 'user') bubble('user', m.text);
      else if (m.html) bubble('bot', m.html);
    });
  }

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.style.height = 'auto';
    bubble('user', text);
    history.push({ role: 'user', text });
    saveHistory(history);

    const typing = bubble('bot', `<span class="typing"><i></i><i></i><i></i></span>`);
    let ans = null;
    try {
      if (remoteOn) {
        const reply = await remoteAnswer(text, history);
        ans = { kind: 'remote', text: reply, source: 'خدمة' };
      }
    } catch (e) {
      console.warn('تعذر الاتصال بالخدمة الخارجية', e);
    }
    if (!ans) {
      try {
        ans = await localAnswer(text);
      } catch (e) {
        ans = { kind: 'fallback' };
      }
    }
    typing.remove();
    const html = answerToHTML(ans);
    bubble('bot', html);
    history.push({ role: 'bot', html });
    saveHistory(history);
  }

  el.querySelector('[data-send]').addEventListener('click', send);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(120, input.scrollHeight) + 'px';
  });
  el.querySelector('[data-clear]').addEventListener('click', () => {
    history = [];
    saveHistory(history);
    scroll.innerHTML = '';
    bubble('bot', '<div>بدأنا محادثة جديدة. كيف أساعدك؟</div>');
    toast('تم مسح المحادثة');
  });
  el.querySelector('[data-settings]').addEventListener('click', () => {
    const body = h(`<div class="col" style="gap:14px">
      <div class="field">
        <label>رابط خدمة المساعد (اختياري)</label>
        <input class="input" dir="ltr" placeholder="https://example.com/api/chat" data-ep value="${esc(state.settings.assistantEndpoint || '')}">
        <span class="tiny muted">يُستدعى بـ POST ويُرسل <code>{"messages":[...]}</code>. يدعم الردود بصيغة <code>reply</code> أو <code>choices[0].message.content</code>. اتركه فارغاً للعمل بالمحرك المحلي.</span>
      </div>
      <div class="field">
        <label>رمز الوصول (اختياري)</label>
        <input class="input" dir="ltr" type="password" placeholder="يُحفظ على جهازك فقط" data-tk value="${esc(state.settings.assistantToken || '')}">
        <span class="tiny muted">لا يوجد أي مفتاح داخل كود التطبيق. ما تكتبه هنا يبقى في تخزين جهازك ولا يُرسل إلا لهذا الرابط.</span>
      </div>
      <button class="btn btn-primary btn-block" data-save>حفظ</button>
    </div>`);
    const sh = sheet('إعدادات المساعد', body);
    body.querySelector('[data-save]').addEventListener('click', () => {
      setSetting('assistantEndpoint', body.querySelector('[data-ep]').value.trim());
      setSetting('assistantToken', body.querySelector('[data-tk]').value.trim());
      sh.close();
      toast('تم الحفظ');
      renderChat(el);
    });
  });

  setTimeout(() => { scroll.scrollTop = scroll.scrollHeight; }, 60);
}
