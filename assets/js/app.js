/* app.js — الهيكل والموجّه والصفحة الرئيسية */

import { state, save, setSetting, subscribe, touchStreak, todayKey, addPoints } from './store.js';
import { route, setRenderer, go, refresh } from './router.js';
import { esc, icon, ar, toast, h, sheet, fmtTime, fmtDuration, download, buzz } from './ui.js';
import { getIndex, getSurah, audioUrl, audioUrlSync, preloadAudioMeta, reciterName, posToGlobal } from './quran.js';
import { cityById, methodById, nextPrayer, hijriDate, weekdayAr, PRAYERS } from './prayer.js';
import * as reader from './reader.js';
import * as mushaf from './mushaf.js';
import { mountSplash } from './splash.js';
import { isNative, pushSchedule } from './native.js';
import * as games from './games.js';
import * as adhkar from './adhkar.js';
import * as settingsScreens from './settings.js';
import { renderChat } from './chat.js';
import { G, isFemale, t as gt } from './gender.js';
import { renderTracker, renderKhatma } from './worship.js';
import { renderNames } from './names.js';
import { renderGallery } from './gallery.js';
import { renderHijri } from './hijri.js';
import { renderMosques } from './mosques.js';
import { renderProfile } from './profile.js';
import { renderCards } from './cards.js';
import { renderLibrary } from './library.js';
import { mountHero } from './header.js';
import { ringFajr, alarmEnabled, alarmRinging, alarmDayOk, chime } from './alarm.js';
import { schedulePush, isSignedIn } from './sync.js';
import { renderTasmee3 } from './tasmee3.js';
import { renderFasting } from './fasting.js';
import { renderTeachList, renderTeachTopic } from './teach.js';
import { adhkarCfg } from './settings.js';
import { renderPermissions } from './permissions.js';
import { showAdhanScreen, renderAdhanRoute, adhanScreenOpen } from './adhan-screen.js';

let heroStop = null;

/* ====================== المظهر ====================== */
function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme || 'auto';
  const dark = state.settings.theme === 'dark'
    || (state.settings.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const btn = document.getElementById('btn-theme');
  if (btn) btn.innerHTML = `<svg class="icon"><use href="#i-${dark ? 'sun' : 'moon'}"/></svg>`;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#08120f' : '#0b3d2e');
  document.documentElement.style.setProperty('--quran-size', (state.settings.quranSize || 27) + 'px');
  document.documentElement.style.setProperty('--mp-size', (state.settings.pageSize || 24) + 'px');
}

function trackerStreak() {
  const t = state.tracker || {};
  let n = 0;
  const d = new Date();
  const key = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  if (!(t[key(d)] && t[key(d)].p && t[key(d)].p.filter(Boolean).length === 5)) d.setDate(d.getDate() - 1);
  for (;;) {
    const rec = t[key(d)];
    if (rec && rec.p && rec.p.filter(Boolean).length === 5) { n += 1; d.setDate(d.getDate() - 1); }
    else break;
  }
  return n;
}

function khatmaPct() {
  const k = state.khatma || { juz: [] };
  return Math.round(((k.juz || []).length / 30) * 100);
}

/* ====================== الرئيسية ====================== */
const DAY_MS = 86400000;

function dayIndex() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
}

async function ayahOfDay() {
  const idx = await getIndex();
  const total = 6236;
  const seed = (dayIndex() * 7919) % total + 1;
  let off = 1;
  for (const s of idx) {
    if (seed < off + s.count) {
      const surah = await getSurah(s.n);
      const ay = surah.ayahs[seed - off];
      return { s: s.n, a: ay.n, name: surah.name, text: ay.t, taf: ay.f };
    }
    off += s.count;
  }
  return null;
}

async function renderHome(el) {
  touchStreak();
  const city = cityById(state.settings.city);
  const method = methodById(state.settings.method);
  const now = new Date();
  const np = nextPrayer(now, city, method);
  const pName = PRAYERS.find((p) => p.id === np.id)?.name || '';
  const minsLeft = Math.max(0, (np.time - now) / 60000);
  const lr = state.lastRead;
  const idx = await getIndex();
  const lrMeta = idx.find((s) => s.n === lr.surah);
  const ayah = await ayahOfDay();
  const hour = now.getHours();
  const greet = hour < 12 ? 'صباح الخير' : hour < 18 ? 'مساء الخير' : 'مساء النور';

  el.innerHTML = `
    <div class="wrap fade-in">
      <section class="hero">
        <canvas class="hero-art" data-hero aria-hidden="true"></canvas>
        <div class="hero-top">
          <div>
            <div class="hero-salam">${greet}${state.name ? '،' : ''}</div>
            <div class="hero-name">${state.name ? G.welcomeName(esc(state.name)) : G.welcome()}</div>
            <div class="hero-date">${esc(weekdayAr(now))} • ${esc(hijriDate(now))}</div>
          </div>
          <button class="hero-badge" data-prayer style="border:0">
            ${icon('prayer')} ${esc(city.name)}
          </button>
        </div>

        <div class="hero-badges">
          <span class="hero-badge">${icon('star')} ${ar(state.points)} نقطة</span>
          <span class="hero-badge flame">${icon('flame')} ${ar(state.streak.count)} يوم متواصل</span>
        </div>

        <div class="hero-prayer">
          <span class="p-icon">${icon('prayer', 'icon icon-lg')}</span>
          <div class="grow col" style="gap:0">
            <span class="p-name">${esc(pName)}${np.isTomorrow ? ' • غداً' : ''}</span>
            <span class="p-left">${minsLeft > 0 ? `بعد ${fmtDuration(minsLeft)}` : 'حان الآن'}</span>
          </div>
          <span class="p-time">${fmtTime(np.time)}</span>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <span class="section-title">${icon('book-open', 'icon')} تابع القراءة</span>
          <a class="link-more" href="#/quran">كل السور ${icon('chevron-left', 'icon icon-sm')}</a>
        </div>
        <button class="continue-card" data-resume style="width:100%;text-align:start">
          <span class="cc-ring" style="--p:${Math.max(6, Math.round((lr.surah / 114) * 100))}%"><span>${ar(lr.surah)}</span></span>
          <span class="grow col" style="gap:0">
            <span class="strong">سورة ${esc(lrMeta ? lrMeta.name : 'الفاتحة')}</span>
            <span class="small muted">الآية ${ar(lr.ayah)} • ${lrMeta ? lrMeta.type : ''}</span>
          </span>
          ${icon('chevron-left', 'icon')}
        </button>
      </section>

      <section class="section">
        <div class="section-head"><span class="section-title">${icon('sparkles', 'icon')} ابدأ من هنا</span></div>
        <div class="grid-2">
          <button class="quick" data-to="#/studio">
            <span class="q-ic gold">${icon('film', 'icon')}</span>
            <span class="q-title">استوديو المقطع</span>
            <span class="q-sub">آية + تلاوة + خلفية = فيديو</span>
          </button>
          <button class="quick" data-to="#/quran">
            <span class="q-ic">${icon('book', 'icon')}</span>
            <span class="q-title">المصحف</span>
            <span class="q-sub">١١٤ سورة وتفسيرها</span>
          </button>
          <button class="quick" data-to="#/adhkar">
            <span class="q-ic gold">${icon('heart', 'icon')}</span>
            <span class="q-title">أذكار اليوم</span>
            <span class="q-sub">صباح ومساء ونوم</span>
          </button>
          <button class="quick" data-to="#/chat">
            <span class="q-ic">${icon('chat', 'icon')}</span>
            <span class="q-title">المساعد الذكي</span>
            <span class="q-sub">اسأل عن أي موضوع</span>
          </button>
          <button class="quick" data-to="#/cards">
            <span class="q-ic gold">${icon('image', 'icon')}</span>
            <span class="q-title">كروت التهنئة</span>
            <span class="q-sub">حالة واتساب جاهزة للنشر</span>
          </button>
          <button class="quick" data-to="#/hijri">
            <span class="q-ic">${icon('calendar', 'icon')}</span>
            <span class="q-title">التقويم الهجري</span>
            <span class="q-sub">الشهر والمناسبات</span>
          </button>
          <button class="quick" data-to="#/tasmee3">
            <span class="q-ic">${icon('volume', 'icon')}</span>
            <span class="q-title">التسميع</span>
            <span class="q-sub">اقرأ بصوتك ونصحّح لك</span>
          </button>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><span class="section-title">${icon('check', 'icon')} وردك وتقدّمك</span></div>
        <div class="grid-2">
          <button class="quick" data-to="#/tracker">
            <span class="q-ic">${icon('check', 'icon')}</span>
            <span class="q-title">الصلاة والصيام</span>
            <span class="q-sub">سلسلة صلاة ${ar(trackerStreak())} يوم</span>
          </button>
          <button class="quick" data-to="#/khatma">
            <span class="q-ic gold">${icon('book', 'icon')}</span>
            <span class="q-title">الختمة</span>
            <span class="q-sub">${ar(khatmaPct())}٪ من المصحف</span>
          </button>
          <button class="quick" data-to="#/names">
            <span class="q-ic">${icon('sparkles', 'icon')}</span>
            <span class="q-title">أسماء الله الحسنى</span>
            <span class="q-sub">٩٩ اسماً بمعانيها</span>
          </button>
          <button class="quick" data-to="#/gallery">
            <span class="q-ic gold">${icon('image', 'icon')}</span>
            <span class="q-title">خلفيات إسلامية</span>
            <span class="q-sub">حمّلها أو استخدمها في المقطع</span>
          </button>
        </div>
      </section>

      ${ayah ? `
      <section class="section">
        <div class="section-head">
          <span class="section-title">${icon('eye', 'icon')} آية اليوم</span>
          <a class="link-more" href="#/surah/${ayah.s}/${ayah.a}">اقرأ في السورة ${icon('chevron-left', 'icon icon-sm')}</a>
        </div>
        <div class="ayah-of-day">
          <p class="txt">﴿ ${esc(ayah.text)} ﴾</p>
          <p class="src">سورة ${esc(ayah.name)} • الآية ${ar(ayah.a)}</p>
          <p class="taf">${esc(ayah.taf.slice(0, 190))}${ayah.taf.length > 190 ? '…' : ''}</p>
          <div class="row" style="gap:8px;margin-top:12px;justify-content:center">
            <button class="btn btn-soft btn-sm" data-listen>${icon('volume', 'icon icon-sm')} استمع</button>
            <button class="btn btn-ghost btn-sm" data-share>${icon('share', 'icon icon-sm')} شارك</button>
          </div>
        </div>
      </section>` : ''}

      <section class="section">
        <button class="card pad" data-salawat style="width:100%;text-align:start;border-color:var(--gold-soft);background:linear-gradient(150deg,var(--surface),var(--gold-soft))">
          <div class="row between" style="gap:10px">
            <div class="col" style="gap:0">
              <span class="strong">اللهم صلِّ على نبينا محمد ﷺ</span>
            </div>
            <span class="btn btn-gold btn-sm">صلِّ الآن</span>
          </div>
        </button>
      </section>

      <section class="section">
        <div class="grid-2">
          <button class="quick" data-to="#/games">
            <span class="q-ic">${icon('gamepad', 'icon')}</span>
            <span class="q-title">الألعاب</span>
            <span class="q-sub">${ar(state.quiz.played)} جولة</span>
          </button>
          <button class="quick" data-to="#/prayer">
            <span class="q-ic gold">${icon('clock', 'icon')}</span>
            <span class="q-title">مواقيت الصلاة</span>
            <span class="q-sub">${esc(city.name)}</span>
          </button>
          <button class="quick" data-to="#/qibla">
            <span class="q-ic">${icon('compass', 'icon')}</span>
            <span class="q-title">القبلة</span>
            <span class="q-sub">اتجاه الكعبة</span>
          </button>
          <button class="quick" data-to="#/tasbih">
            <span class="q-ic gold">${icon('beads', 'icon')}</span>
            <span class="q-title">السبحة</span>
            <span class="q-sub">${ar(state.tasbih.total || 0)} تسبيحة</span>
          </button>
        </div>
      </section>

      ${isNative() ? '' : `<section class="section">
        <div class="card pad" style="border-color:var(--brand-soft);background:linear-gradient(150deg,var(--surface),var(--brand-soft))">
          <div class="row" style="gap:12px;align-items:flex-start">
            <span class="sr-ic" style="background:var(--surface);color:var(--brand)">${icon('download', 'icon icon-sm')}</span>
            <div class="grow">
              <div class="strong">تطبيق أندرويد — الأذان يشتغل والتطبيق مقفول</div>
              <p class="small muted" style="margin-top:6px;line-height:1.7">نفس بصيرة كتطبيق مثبّت، مع أذان في الخلفية وإشعار بالوقت المتبقي. ٦.٣ ميجا، ويعمل بدون إنترنت.</p>
              <a class="btn btn-primary btn-sm" href="download/baseera.apk" download style="margin-top:10px">${icon('download', 'icon icon-sm')} حمّل الـAPK</a>
            </div>
          </div>
        </div>
      </section>`}

      <div id="install-slot" style="margin-top:18px"></div>
      <p class="tiny center" style="margin:0 0 10px">تصميم وتطوير: <a href="https://github.com/ahmedarafat-ai" target="_blank" rel="noopener" style="font-weight:700">أحمد عرفات ممدوح</a></p>
    </div>`;

  el.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', () => go(b.dataset.to)));
  el.querySelector('[data-resume]').addEventListener('click', () => go(`#/surah/${lr.surah}/${lr.ayah}`));
  el.querySelector('[data-prayer]').addEventListener('click', () => go('#/prayer'));
  el.querySelector('[data-salawat]').addEventListener('click', () => {
    state.settings.salawatCount = (state.settings.salawatCount || 0) + 1;
    state.settings.salawatLast = Date.now();
    save();
    addPoints(1);
    buzz(8);
    const sub = el.querySelector('[data-salawat] .small');
    if (sub) sub.textContent = `أرسلت ${state.settings.salawatCount} مرة${state.settings.salawatOn ? ` • كل ${state.settings.salawatEvery} دقيقة` : ' • التذكير متوقف'}`;
  });

  if (ayah) {
    el.querySelector('[data-listen]').addEventListener('click', async () => {
      const url = await audioUrl(state.settings.reciter, ayah.s, ayah.a);
      const a = document.getElementById('audio');
      a.src = url;
      a.play().catch(() => toast('تعذر التشغيل'));
    });
    el.querySelector('[data-share]').addEventListener('click', async () => {
      const text = `﴿ ${ayah.text} ﴾\n[سورة ${ayah.name}: ${ayah.a}]`;
      if (navigator.share) {
        try { await navigator.share({ title: 'آية اليوم', text }); } catch { /* أُلغي */ }
      } else {
        try { await navigator.clipboard.writeText(text); toast('تم نسخ الآية'); } catch { toast('تعذر النسخ'); }
      }
    });
  }

  renderInstallSlot(el.querySelector('#install-slot'));
}

/* ====================== شاشة الترحيب ====================== */
function showOnboarding() {
  let gender = state.gender || '';
  const back = h(`<div class="sheet-backdrop open" id="onboarding" style="align-items:center;z-index:200">
    <div class="sheet" style="max-width:430px;border-radius:26px">
      <div class="center" style="padding:6px 0 4px">
        <span class="brand-mark" style="width:62px;height:62px;border-radius:20px;margin:0 auto 12px">
          <svg viewBox="0 0 24 24" fill="none" stroke="#e6c988" stroke-width="1.6"><path d="M3 12c3-4 6-6 9-6s6 2 9 6c-3 4-6 6-9 6s-6-2-9-6z"/><circle cx="12" cy="12" r="2.4" fill="#e6c988" stroke="none"/></svg>
        </span>
        <h2 style="font-size:22px;font-weight:800">أهلاً بك في بصيرة</h2>
        <p class="small muted" style="margin-top:4px">رفيقك في تدبّر القرآن — يعمل بدون إنترنت</p>
      </div>

      <div class="field" style="margin-top:16px">
        <label>ما اسمك؟ (اختياري)</label>
        <input class="input" data-name value="${esc(state.name || '')}" placeholder="مثال: أحمد" autocomplete="given-name">
      </div>

      <div class="field" style="margin-top:12px">
        <label>لتخاطبك بصيغة مناسبة</label>
        <div class="row" style="gap:8px">
          <button class="chip ${gender === 'm' ? 'on' : ''}" data-g="m" style="flex:1;justify-content:center">ذكر</button>
          <button class="chip ${gender === 'f' ? 'on' : ''}" data-g="f" style="flex:1;justify-content:center">أنثى</button>
        </div>
      </div>

      <button class="btn btn-primary btn-block" style="margin-top:18px" data-start>ابدأ</button>
      <button class="btn btn-ghost btn-block" style="margin-top:8px" data-skip>تخطّى الآن</button>
      <p class="tiny muted center" style="margin-top:12px">اسمك يبقى على جهازك فقط — لا حساب ولا سيرفر.</p>
    </div></div>`);
  document.body.appendChild(back);

  const close = () => { back.remove(); };
  back.querySelectorAll('[data-g]').forEach((b) => {
    b.addEventListener('click', () => {
      gender = b.dataset.g;
      back.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', x === b));
    });
  });
  back.querySelector('[data-start]').addEventListener('click', () => {
    state.name = back.querySelector('[data-name]').value.trim().slice(0, 40);
    state.gender = gender;
    state.onboarded = true;
    save();
    close();
    refresh();
  });
  back.querySelector('[data-skip]').addEventListener('click', () => {
    state.onboarded = true;
    save();
    close();
    refresh();
  });
}

/* ====================== التثبيت ====================== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const slot = document.getElementById('install-slot');
  if (slot) renderInstallSlot(slot);
});

function renderInstallSlot(slot) {
  if (!slot) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || !deferredPrompt) {
    if (!standalone && state.onboarded) {
      slot.innerHTML = `<div class="card pad">
        <div class="row" style="gap:10px">
          <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('download', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">ثبّت بصيرة على جهازك</div>
          <div class="sr-sub">من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية»</div></div>
        </div></div>`;
    }
    return;
  }
  slot.innerHTML = `<div class="card pad" style="border-color:var(--brand)">
    <div class="row" style="gap:10px">
      <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('download', 'icon icon-sm')}</span>
      <div class="sr-body"><div class="sr-title">ثبّت بصيرة كتطبيق</div>
      <div class="sr-sub">أيقونة على الشاشة الرئيسية وتشغيل بدون إنترنت</div></div>
      <button class="btn btn-primary btn-sm" data-install>تثبيت</button>
    </div></div>`;
  slot.querySelector('[data-install]').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch { /* تجاهل */ }
    deferredPrompt = null;
    renderInstallSlot(slot);
  });
}

/* ====================== التوجيه ====================== */
const NAV_MAP = {
  home: 'home', quran: 'quran', surah: 'quran', search: 'quran', mushaf: 'quran',
  studio: 'studio', games: 'games', chat: 'chat', more: 'more',
  prayer: 'more', qibla: 'more', tasbih: 'more', adhkar: 'more',
  bookmarks: 'more', settings: 'more', about: 'more',
  tracker: 'more', khatma: 'more', names: 'more', gallery: 'more', fasting: 'more',
};

function setActiveTab(name) {
  const target = NAV_MAP[name] || 'home';
  document.querySelectorAll('.tabbar a').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === target);
  });
}

let renderToken = 0;

async function render() {
  const r = route();
  const view = document.getElementById('view');
  const token = ++renderToken;
  setActiveTab(r.name);
  try { mountDhikrBubble(); } catch { /* تجاهل */ }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

  try {
    switch (r.name) {
      case 'home':
        await renderHome(view);
        if (heroStop) { heroStop(); heroStop = null; }
        heroStop = mountHero(view.querySelector('[data-hero]'));
        break;
      case 'quran':
        await reader.renderQuranList(view);
        break;
      case 'surah':
        await reader.renderReader(view, r.parts[0], r.parts[1]);
        break;
      case 'mushaf':
        await mushaf.renderMushaf(view, r.parts[0]);
        break;
      case 'permissions':
        await renderPermissions(view);
        break;
      case 'teach':
        if (r.parts[0]) await renderTeachTopic(view, r.parts[0]);
        else await renderTeachList(view);
        break;
      case 'adhan':
        await renderAdhanRoute(view, r.params);
        break;
      case 'search':
        await reader.renderSearch(view, r.params.get('q') || '');
        break;
      case 'bookmarks':
        await reader.renderBookmarks(view);
        break;
      case 'games':
        if (!r.parts[0]) await games.renderGames(view);
        else if (r.parts[0] === 'quiz') await games.renderQuiz(view, r.parts.slice(1));
        else if (r.parts[0] === 'order') await games.renderOrder(view);
        else if (r.parts[0] === 'complete') await games.renderComplete(view);
        else if (r.parts[0] === 'tafsir') await games.renderTafsir(view);
        else await games.renderGames(view);
        break;
      case 'adhkar':
        if (r.parts[0]) await adhkar.renderAdhkarCategory(view, r.parts[0]);
        else await adhkar.renderAdhkarList(view);
        break;
      case 'chat':
        await renderChat(view);
        break;
      case 'studio': {
        const mod = await import('./studio.js');
        await mod.renderStudio(view, r.params);
        break;
      }
      case 'prayer':
        await settingsScreens.renderPrayer(view);
        break;
      case 'qibla':
        settingsScreens.renderQibla(view);
        break;
      case 'tasbih':
        settingsScreens.renderTasbih(view);
        break;
      case 'more':
        settingsScreens.renderMore(view);
        break;
      case 'settings':
        await settingsScreens.renderSettings(view);
        break;
      case 'tracker':
        renderTracker(view);
        break;
      case 'khatma':
        renderKhatma(view);
        break;
      case 'names':
        await renderNames(view);
        break;
      case 'gallery':
        await renderGallery(view);
        break;
      case 'about':
        settingsScreens.renderAbout(view);
        break;
      case 'hijri':
        renderHijri(view);
        break;
      case 'fasting':
        await renderFasting(view);
        break;
      case 'tasmee3':
        await renderTasmee3(view, { get: (k, d = '') => r.params.get(k) || d });
        break;
      case 'mosques':
        renderMosques(view);
        break;
      case 'profile':
        renderProfile(view);
        break;
      case 'cards':
        renderCards(view, { get: (k, d = '') => r.params.get(k) || d });
        break;
      case 'library':
        await renderLibrary(view);
        break;
      default:
        await renderHome(view);
    }
  } catch (e) {
    console.error(e);
    if (token === renderToken) {
      view.innerHTML = `<div class="wrap"><div class="empty">${icon('info', 'icon')}
        <p>حدث خطأ أثناء تحميل الصفحة.</p>
        <p class="tiny">${esc(e.message || '')}</p>
        <button class="btn btn-ghost btn-sm" onclick="location.hash='#/home';location.reload()">إعادة المحاولة</button></div></div>`;
    }
  }
  if (token === renderToken) document.body.classList.toggle('no-tabbar', r.name === 'chat');
}

/* ====================== التنبيهات والأذان ====================== */
let lastAdhanKey = '';
let lastIqamaKey = '';
let lastPreKey = '';
let lastAlarmKey = '';
let lastReminderDay = '';
let lastSalawatAt = 0;

async function tickNotifications() {
  const now = new Date();
  try { tickAdhkar(now); } catch { /* تجاهل */ }
  const city = cityById(state.settings.city);
  const method = methodById(state.settings.method);

  if (state.settings.adhanOn) {
    const today = new Date(now);
    const order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    for (const id of order) {
      if (!state.settings.adhanPrayers.includes(id)) continue;
      const t = nextPrayer(new Date(now.getTime() - 86400000 / 2), city, method).today[id];
      if (!t) continue;
      const key = `${todayKey(now)}-${id}`;
      const diff = now - t;
      if (diff >= 0 && diff < 60000 && key !== lastAdhanKey) {
        lastAdhanKey = key;
        playAdhanNow(id);
      }
    }
  }

  // تنبيه قبل الأذان
  {
    const today = nextPrayer(new Date(now.getTime() - 86400000 / 2), city, method).today;
    for (const id of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const t = today[id];
      if (!t) continue;
      const cfg = settingsScreens.adhanFor(id);
      if (!cfg.preOn) continue;
      const warnAt = new Date(t.getTime() - cfg.preMinutes * 60000);
      const key = `${todayKey(now)}-pre-${id}`;
      const diff = now - warnAt;
      if (diff >= 0 && diff < 60000 && key !== lastPreKey) {
        lastPreKey = key;
        const p = PRAYERS.find((x) => x.id === id);
        toast(`اقتربت صلاة ${p ? p.name : ''} — بعد ${cfg.preMinutes} دقيقة`, 5000);
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('بصيرة', { body: `اقتربت صلاة ${p ? p.name : ''}`, icon: 'assets/icons/icon-192.png' }); } catch { /* تجاهل */ }
        }
      }
    }
  }

  // منبه الفجر
  if (alarmEnabled() && alarmDayOk(new Date().getDay()) && !alarmRinging()) {
    const today = state.settings ? nextPrayer(new Date(now.getTime() - 86400000 / 2), city, method).today : null;
    const t = today && today.fajr;
    if (t) {
      const key = `${todayKey(now)}-fajralarm`;
      const diff = now - t;
      if (diff >= 0 && diff < 20 * 60000 && key !== lastAlarmKey) {
        lastAlarmKey = key;
        ringFajr();
      }
    }
  }

  // الإقامة بعد الأذان
  if (state.settings.iqamaOn) {
    const mins = Number(state.settings.iqamaMinutes) || 0;
    const today = nextPrayer(new Date(now.getTime() - 86400000 / 2), city, method).today;
    for (const id of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const t = today[id];
      if (!t) continue;
      const iq = new Date(t.getTime() + mins * 60000);
      const key = `${todayKey(now)}-iq-${id}`;
      const diff = now - iq;
      if (diff >= 0 && diff < 60000 && key !== lastIqamaKey) {
        lastIqamaKey = key;
        settingsScreens.playIqama(id);
      }
    }
  }

  // الصلاة على النبي
  if (state.settings.salawatOn) {
    const every = Math.max(1, Number(state.settings.salawatEvery) || 5) * 60000;
    const last = Number(state.settings.salawatLast) || 0;
    if (now.getTime() - last >= every) {
      setSetting('salawatLast', now.getTime());
      toast('صلّ على النبي ﷺ', 4000);
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification('بصيرة — الصلاة على النبي', { body: 'اللهم صلِّ وسلم على نبينا محمد ﷺ', icon: 'assets/icons/icon-192.png' }); } catch { /* تجاهل */ }
      }
    }
  }

  if (state.settings.reminderOn && state.settings.reminderTime) {
    const [hh, mm] = state.settings.reminderTime.split(':').map(Number);
    const target = new Date(now);
    target.setHours(hh, mm, 0, 0);
    const key = todayKey(now);
    if (now >= target && now - target < 600000 && lastReminderDay !== key) {
      lastReminderDay = key;
      const ayah = await ayahOfDay();
      if (ayah) notifyDaily(ayah);
    }
  }
}

/* ---------- أذكار: تنبيهات يومية وأذكار عائمة ---------- */
const FLOAT_DHIKR = [
  'سُبْحَانَ اللهِ وَبِحَمْدِهِ، سُبْحَانَ اللهِ الْعَظِيم',
  'لَا إِلَهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ',
  'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّد',
  'أَسْتَغْفِرُ اللهَ وَأَتُوبُ إِلَيْهِ',
  'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللهِ',
  'سُبْحَانَ اللهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَهَ إِلَّا اللهُ وَاللهُ أَكْبَر',
  'حَسْبِيَ اللهُ وَنِعْمَ الْوَكِيل',
];
const FLOAT_EVERY = { high: 30, mid: 60, low: 120, rare: 240 };
let lastAdhkarKey = {};
let lastFloatAt = 0;

let bubbleEl = null;
let bubbleIdx = 0;
let bubbleTimer = 0;

/** الفقاعة العائمة: تظهر داخل التطبيق، تذكّرك بالذكر، والضغط عليها يفتح الأذكار */
function mountDhikrBubble() {
  const cfg = adhkarCfg();
  if (!cfg.float) {
    if (bubbleEl) { bubbleEl.remove(); bubbleEl = null; }
    clearInterval(bubbleTimer);
    return;
  }
  if (bubbleEl) return;
  bubbleEl = document.createElement('div');
  bubbleEl.className = 'dhikr-bubble';
  bubbleEl.innerHTML = `<span class="db-text" data-db-text></span><span class="db-dot" data-db-dot></span>`;
  document.body.appendChild(bubbleEl);
  const paint = () => {
    const t = bubbleEl.querySelector('[data-db-text]');
    if (t) t.textContent = FLOAT_DHIKR[bubbleIdx % FLOAT_DHIKR.length];
  };
  bubbleIdx = Math.floor(Math.random() * FLOAT_DHIKR.length);
  paint();
  const every = (FLOAT_EVERY[cfg.rate] || 120) * 60000;
  clearInterval(bubbleTimer);
  bubbleTimer = setInterval(() => { bubbleIdx += 1; paint(); }, every);
  bubbleEl.addEventListener('click', () => {
    buzz(8);
    go('#/adhkar');
  });
  // سحب الفقاعة بين الحافتين
  let side = localStorage.getItem('baseera.bubbleSide') || 'right';
  bubbleEl.classList.add(side === 'left' ? 'side-left' : 'side-right');
  bubbleEl.addEventListener('dblclick', () => {
    side = side === 'right' ? 'left' : 'right';
    localStorage.setItem('baseera.bubbleSide', side);
    bubbleEl.classList.toggle('side-left', side === 'left');
    bubbleEl.classList.toggle('side-right', side === 'right');
  });
}

function refreshBubble() { mountDhikrBubble(); }

function tickAdhkar(now) {
  const cfg = adhkarCfg();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const key = todayKey(now);
  const labels = { morning: 'أذكار الصباح', evening: 'أذكار المساء', sleep: 'أذكار النوم' };
  [['morning', 'أذكار الصباح'], ['evening', 'أذكار المساء'], ['sleep', 'أذكار النوم']].forEach(([k, label]) => {
    const c = cfg[k];
    if (!c || !c.on) return;
    if (c.time !== hhmm) return;
    if (lastAdhkarKey[k] === key) return;
    lastAdhkarKey[k] = key;
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('بصيرة — ' + label, { body: 'حان وقت ' + label, icon: 'assets/icons/icon-192.png' }); } catch { /* تجاهل */ }
    } else {
      toast('حان وقت ' + label, 5000);
    }
    if (bubbleEl) {
      const t = bubbleEl.querySelector('[data-db-text]');
      if (t) t.textContent = 'حان وقت ' + label + ' — اضغط';
      bubbleEl.classList.add('pulse');
      setTimeout(() => bubbleEl && bubbleEl.classList.remove('pulse'), 12000);
    }
    if (cfg.sound) { try { chime(); } catch { /* تجاهل */ } }
    if (cfg.screen) go('#/adhkar');
  });
}

function playAdhanNow(prayerId) {
  if (isNative()) return; // تطبيق أندرويد يشغّل الأذان بنفسه
  const p = PRAYERS.find((x) => x.id === prayerId);
  settingsScreens.playAdhan(prayerId);
  showAdhanScreen({
    name: p ? p.name : 'الصلاة',
    timeText: fmtTime(new Date()),
    iqamaMinutes: settingsScreens.adhanFor(prayerId).iqama || 0,
    onStop: () => { try { document.getElementById('audio').pause(); } catch { /* تجاهل */ } },
  });
  toast(`حان وقت صلاة ${p ? p.name : ''} 🕌`, 4000);
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(`بصيرة — حان وقت ${p ? p.name : 'الصلاة'}`, { body: 'حيّ على الصلاة، حيّ على الفلاح', icon: 'assets/icons/icon-192.png' });
    } catch { /* تجاهل */ }
  }
}

async function notifyDaily(ayah) {
  const text = `﴿ ${ayah.text} ﴾ — ${ayah.name}: ${ayah.a}`;
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('آية اليوم', { body: text, icon: 'assets/icons/icon-192.png' }); } catch { /* تجاهل */ }
  } else {
    toast(text, 5000);
  }
}

/* ====================== التهيئة ====================== */
function initChrome() {
  document.getElementById('btn-theme').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    const i = order.indexOf(state.settings.theme || 'auto');
    setSetting('theme', order[(i + 1) % 3]);
    applyTheme();
    toast(state.settings.theme === 'auto' ? 'المظهر: تلقائي' : state.settings.theme === 'dark' ? 'الوضع الليلي' : 'الوضع الفاتح');
  });
  document.getElementById('btn-streak').addEventListener('click', () => {
    const s = state.streak;
    const body = h(`<div class="col" style="gap:12px">
      <div class="row" style="gap:10px">
        <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('flame', 'icon icon-sm')}</span>
        <div class="sr-body"><div class="sr-title">سلسلة ${ar(s.count)} يوم</div>
        <div class="sr-sub">أفضل سلسلة: ${ar(s.best || s.count)} يوم</div></div>
      </div>
      <div class="row" style="gap:10px">
        <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('star', 'icon icon-sm')}</span>
        <div class="sr-body"><div class="sr-title">${ar(state.points)} نقطة</div>
        <div class="sr-sub">اجمع النقاط من الألعاب والأذكار</div></div>
      </div>
      <p class="small muted">السلسلة تزيد كل يوم تفتح فيه التطبيق أو تلعب لعبة أو تقرأ ورداً.</p>
      <button class="btn btn-primary btn-block" data-games>اذهب للألعاب</button>
    </div>`);
    const sh = sheet('سلسلتك اليومية', body);
    body.querySelector('[data-games]').addEventListener('click', () => { sh.close(); go('#/games'); });
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
}

function registerSW() {
  if (isNative()) return;
  if (!('serviceWorker' in navigator)) return;
  const swUrl = new URL('sw.js', document.baseURI).href;
  navigator.serviceWorker.register(swUrl).catch((e) => console.warn('تعذر تسجيل عامل الخدمة', e));
}

function unlockAudio() {
  const a = document.getElementById('audio');
  if (!a || a.dataset.unlocked) return;
  a.dataset.unlocked = '1';
  try {
    a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';
    const p = a.play();
    if (p && p.then) p.then(() => { a.pause(); a.removeAttribute('src'); }).catch(() => {});
  } catch { /* تجاهل */ }
}

function init() {
  mountSplash();
  applyTheme();
  initChrome();
  document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  preloadAudioMeta().catch(() => {});
  setRenderer(render);
  window.addEventListener('hashchange', render);
  subscribe(() => {
    /* الحالة تُقرأ عند الرسم، والمزامنة بتحصل في الخلفية لو فيه حساب */
    try { schedulePush(); } catch { /* تجاهل */ }
    try { pushSchedule(); } catch { /* تجاهل */ }
  });
  render();
  registerSW();
  pushSchedule();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pushSchedule(); });
  setInterval(pushSchedule, 6 * 60 * 60 * 1000);
  setInterval(tickNotifications, 30000);
  setTimeout(tickNotifications, 3000);

  // أول تشغيل: شاشة ترحيب
  if (!state.onboarded) {
    setTimeout(showOnboarding, 400);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
