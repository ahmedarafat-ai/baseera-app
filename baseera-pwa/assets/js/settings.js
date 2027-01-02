/* settings.js — الصلاة والقبلة والسبحة والإعدادات وصفحة المزيد */

import { state, setSetting, save, resetAll, addPoints, touchStreak } from './store.js';
import { speak } from './tasmee3-voice.js';
import { chime, alarmCfg, setAlarm, toneList, previewTone, stopTone, ringFajr, ALARM_DAYS } from './alarm.js';
import { openAccountSheet, isSignedIn, account } from './sync.js';
import { t } from './gender.js';
import { CITIES, METHODS, PRAYERS, cityById, methodById, prayerTimes, nextPrayer, hijriDate, weekdayAr, qiblaBearing, distanceToKaaba } from './prayer.js';
import { getReciters, currentRiwaya, riwayaName } from './quran.js';
import { openMushafSettings } from './mushaf.js';
import { openOfflineSheet } from './offline-ui.js';
import { isNative, nativeStatus, testAdhan, testPre, testFajr, openExactSettings, openNotificationSettings, setNativePrefs, pushAlarmCfg, canFullScreen, openFullScreenSettings, canOverlay, openOverlaySettings, setNativeOverlay, overlayTimes } from './native.js';
import { FLOAT_DHIKR, FLOAT_EVERY } from './dhikr.js';
import { ADHAN_LOOKS, adhanLook, showAdhanScreen } from './adhan-screen.js';
import { go, refresh } from './router.js';
import { esc, icon, ar, toast, h, sheet, fmtTime, fmtDuration, buzz } from './ui.js';

const audio = () => document.getElementById('audio');

/** وصف قصير للطبعة المختارة يظهر في صف الإعدادات */
function editionLabel() {
  const id = currentRiwaya();
  return `${riwayaName(id)} — ${id === 'hafs' ? 'مصحف المدينة ٦٠٤ صفحة' : 'عرض آية آية'}`;
}

/** إعدادات الأذكار — قيم افتراضية محفوظة */
export function adhkarCfg() {
  const c = state.settings.adhkarCfg || {};
  return {
    screen: c.screen !== false,
    auto: !!c.auto,
    sound: c.sound !== false,
    float: !!c.float,
    rate: c.rate || 'low',
    morning: { on: c.morning ? c.morning.on !== false : true, time: (c.morning && c.morning.time) || '09:00' },
    evening: { on: c.evening ? c.evening.on !== false : true, time: (c.evening && c.evening.time) || '19:00' },
    sleep: { on: !!(c.sleep && c.sleep.on), time: (c.sleep && c.sleep.time) || '22:30' },
  };
}

export function setAdhkar(patch) {
  state.settings.adhkarCfg = { ...adhkarCfg(), ...patch };
  save();
}

/* ---------- مكتبة الأذان ---------- */
let adhanList = null;
export async function loadAdhanList() {
  if (!adhanList) {
    try {
      const res = await fetch(new URL('data/adhan.json', document.baseURI).href);
      adhanList = res.ok ? (await res.json()).adhan || [] : [];
    } catch {
      adhanList = [];
    }
  }
  return adhanList;
}

/** إعدادات الأذان لصلاة معيّنة، مع الرجوع للافتراضي عند عدم التخصيص */
export function adhanFor(prayerId) {
  const per = (state.settings.adhanPer || {})[prayerId] || {};
  return {
    adhanId: per.adhanId || state.settings.adhanId,
    iqamaMinutes: per.iqamaMinutes != null ? per.iqamaMinutes : state.settings.iqamaMinutes,
    iqamaText: per.iqamaText || state.settings.iqamaText,
    iqamaUrl: per.iqamaUrl || state.settings.iqamaUrl,
    preOn: per.preOn != null ? per.preOn : true,
    preMinutes: per.preMinutes != null ? per.preMinutes : (state.settings.preAdhanMinutes || 10),
    adhanMode: per.adhanMode || 'full',
    muteAdhan: !!per.muteAdhan,
    duaOn: per.duaOn != null ? per.duaOn : !!state.settings.duaAfterAdhan,
    duaVoice: per.duaVoice || 'text',
    iqamaSound: per.iqamaSound || 'chime',
    custom: !!per.adhanId,
  };
}

export function setAdhanFor(prayerId, patch) {
  const per = { ...(state.settings.adhanPer || {}) };
  per[prayerId] = { ...(per[prayerId] || {}), ...patch };
  setSetting('adhanPer', per);
}

/** رابط الأذان لصلاة (ملف المستخدم أولاً ثم مكتبة المؤذنين) */
export async function currentAdhanUrl(prayerId) {
  const cfg = adhanFor(prayerId);
  if (cfg.iqamaUrl && false) return cfg.iqamaUrl;
  if (state.settings.adhanUrl) return state.settings.adhanUrl;
  const list = await loadAdhanList();
  const found = list.find((x) => x.id === cfg.adhanId);
  return found ? found.url : '';
}

/** دعاء بعد الأذان */
export const DUA_AFTER_ADHAN = 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ';

/** إقامة الصلاة لنص مختار */
export function iqamaLinesFor(prayerId) {
  const id = adhanFor(prayerId).iqamaText;
  const found = IQAMA_TEXTS.find((x) => x.id === id) || IQAMA_TEXTS[1];
  return found.lines;
}


/* ---------- نصوص الإقامة ---------- */
export const IQAMA_TEXTS = [
  { id: 'short', name: 'حي على الصلاة حي على الفلاح', lines: ['حيّ على الصلاة', 'حيّ على الفلاح'] },
  { id: 'qadqamat', name: 'قد قامت الصلاة', lines: ['قد قامت الصلاة', 'قد قامت الصلاة'] },
  { id: 'full', name: 'الإقامة كاملة', lines: ['الله أكبر، الله أكبر', 'أشهد أن لا إله إلا الله', 'أشهد أن محمداً رسول الله', 'حيّ على الصلاة', 'حيّ على الفلاح', 'قد قامت الصلاة، قد قامت الصلاة', 'الله أكبر، الله أكبر', 'لا إله إلا الله'] },
];

export function iqamaLines() {
  const t = IQAMA_TEXTS.find((x) => x.id === state.settings.iqamaText) || IQAMA_TEXTS[1];
  return t.lines;
}

/* ====================== مواقيت الصلاة ====================== */
export async function renderPrayer(el) {
  const city = cityById(state.settings.city);
  const method = methodById(state.settings.method);
  let timer = null;
  let activeIqamaPrayer = 'fajr';

  function draw() {
    const now = new Date();
    const np = nextPrayer(now, city, method);
    const times = np.today;
    const minsLeft = (np.time - now) / 60000;
    const pName = PRAYERS.find((p) => p.id === np.id)?.name || '';
    const order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const currentIdx = order.indexOf(np.id);

    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0">
            <span class="strong">مواقيت الصلاة</span>
            <span class="tiny muted">${esc(city.name)} • ${esc(method.name)}</span>
          </div>
          <button class="icon-btn" data-city>${icon('pin')}</button>
          <button class="icon-btn" data-method>${icon('settings')}</button>
        </div>

        <div class="next-prayer" style="margin-top:14px">
          <div class="np-label">${np.isTomorrow ? 'صلاة الفجر (غداً)' : 'الصلاة القادمة'}</div>
          <div class="np-name">${esc(pName)}</div>
          <div class="np-time">${fmtTime(np.time)}</div>
          <div class="np-left">${minsLeft > 0 ? `بعد ${fmtDuration(minsLeft)}` : 'الآن'}</div>
        </div>

        ${duaCard(now, times)}

        ${iqamaBanner(now, times, np)}

        <div class="card" style="margin-top:14px;overflow:hidden">
          ${PRAYERS.map((p) => {
            const t = times[p.id];
            if (!t) return '';
            const isNext = p.id === np.id && !np.isTomorrow;
            return `<div class="prayer-row ${isNext ? 'next' : ''}">
              <span style="color:var(--gold)">${icon(p.icon, 'icon icon-sm')}</span>
              <span class="pr-name">${p.name}</span>
              <span class="pr-time">${fmtTime(t)}</span>
            </div>`;
          }).join('')}
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong">أذان تلقائي</span>
              <span class="small muted">${state.settings.adhanOn ? 'مُفعّل — يعمل والتطبيق مفتوح' : 'متوقف'}</span>
            </div>
            <button class="switch ${state.settings.adhanOn ? 'on' : ''}" data-adhan></button>
          </div>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" data-adhan-settings>${icon('volume', 'icon icon-sm')} الأذان والإقامة لكل صلاة</button>
            <button class="btn btn-ghost btn-sm" data-test>تجربة الصوت</button>
          </div>
          <p class="tiny muted" style="margin-top:10px;line-height:1.7">
            المتصفح لا يسمح بتشغيل صوت في الخلفية بدون سيرفر، لذلك يعمل الأذان عندما يكون التطبيق مفتوحاً أو مثبتاً على الشاشة.
          </p>
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong">مظاهر الأذان</span>
              <span class="small muted" data-look-name>المظهر الحالي (${esc(adhanLook().name)})</span>
            </div>
            <span class="look-swatch" data-look-dot style="width:64px;height:44px;border-radius:12px;background:linear-gradient(160deg, ${adhanLook().sky[0]}, ${adhanLook().sky[1]})">
              <span style="color:${adhanLook().accent};font-size:13px">بصيرة</span>
            </span>
          </div>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" data-look-preview>${icon('eye', 'icon icon-sm')} عرض</button>
            <button class="btn btn-ghost btn-sm" data-look-change>${icon('image', 'icon icon-sm')} تغيير</button>
          </div>
          <p class="tiny muted" style="margin-top:10px;line-height:1.7">
            شاشة كاملة تظهر عند الأذان: اسم الصلاة ووقتها، والدعاء، وعدّاد الإقامة.
          </p>
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong">الأذكار</span>
              <span class="small muted">شاشة التنبيه والتنبيهات اليومية</span>
            </div>
            <span style="color:var(--gold)">${icon('heart', 'icon icon-sm')}</span>
          </div>
          ${(() => { const c = adhkarCfg(); return `
          <div class="row between" style="margin-top:12px">
            <span class="small">عرض شاشة الأذكار أثناء التنبيه</span>
            <button class="switch ${c.screen ? 'on' : ''}" data-adh="screen"></button>
          </div>
          <div class="row between" style="margin-top:10px">
            <span class="small">التشغيل التلقائي للأذكار الصوتية</span>
            <button class="switch ${c.auto ? 'on' : ''}" data-adh="auto"></button>
          </div>
          <div class="row between" style="margin-top:10px">
            <span class="small">تفعيل التنبيه الصوتي</span>
            <button class="switch ${c.sound ? 'on' : ''}" data-adh="sound"></button>
          </div>
          <div class="hr" style="margin:14px 0 10px"></div>
          ${[['morning', 'أذكار الصباح'], ['evening', 'أذكار المساء'], ['sleep', 'أذكار النوم']].map(([k, label]) => `
            <div class="row between" style="margin-top:8px;gap:8px">
              <span class="small grow">${label}</span>
              <input class="input" type="time" style="width:104px" data-adh-time="${k}" value="${c[k].time}">
              <button class="switch ${c[k].on ? 'on' : ''}" data-adh-on="${k}"></button>
            </div>`).join('')}
          <div class="row between" style="margin-top:14px">
            <span class="small">تفعيل الأذكار العائمة</span>
            <button class="switch ${c.float ? 'on' : ''}" data-adh="float"></button>
          </div>
          <div class="field" style="margin-top:10px">
            <label>معدل ظهور الأذكار العائمة</label>
            <div class="row wrap-gap" style="gap:6px">
              ${[['high', 'عالي — كل ٣٠ دقيقة'], ['mid', 'متوسط — كل ساعة'], ['low', 'منخفض — كل ساعتين'], ['rare', 'نادر — كل ٤ ساعات']].map(([k, l]) => `<button class="chip ${c.rate === k ? 'on' : ''}" data-adh-rate="${k}">${l}</button>`).join('')}
            </div>
          </div>
          <p class="tiny muted" style="margin-top:10px;line-height:1.7">
            ${isNative() ? 'الذكر العائم شريط صغير فوق أي تطبيق على الجهاز — مش ثابت على طول: يظهر ٣ دقايق ويختفي لوحده، ويرجع تاني حسب المعدل اللي تحت، وكمان في أوقات أذكار الصباح/المساء/النوم اللي فوق. اسحبه لأي حافة، اضغطه يفتح الأذكار، اسحب لتحت أو اضغط مطوّل يقفله. بيظهر بعد فتح قفل الشاشة (أندرويد مايسمحش لأي برنامج يرسم فوق شاشة القفل نفسها). ويحتاج صلاحية «العرض فوق التطبيقات».' : 'في المتصفح تظهر الفقاعة داخل بصيرة فقط؛ في تطبيق أندرويد تظهر فوق كل التطبيقات.'}
            التنبيهات اليومية تعمل والتطبيق مفتوح. ربط الساعات الذكية غير مدعوم.
          </p>`; })()}
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong">منبه الفجر</span>
              <span class="small muted" data-alarm-summary>${alarmSummary()}</span>
            </div>
            <button class="switch ${state.alarm && state.alarm.on ? 'on' : ''}" data-alarm></button>
          </div>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" data-alarm-settings>${icon('settings', 'icon icon-sm')} إعدادات المنبه</button>
            <button class="btn btn-ghost btn-sm" data-alarm-test>${icon('bell', 'icon icon-sm')} تجربة</button>
          </div>
          <p class="tiny muted" style="margin-top:10px;line-height:1.7">
            ${isNative() ? 'في تطبيق أندرويد المنبه يرن والتطبيق مقفول (صوت متكرر وشاشة كاملة).' : 'في المتصفح يعمل المنبه والتطبيق مفتوح فقط — لا يمكن لمتصفح أن يرن والتطبيق مغلق.'}
            تقدر تختار نغمته، وتحدد عدد أسئلة لازم تجاوبها قبل ما يقف، وأيام التكرار.
          </p>
        </div>

        <p class="tiny muted center" style="margin:18px 0">
          التاريخ الهجري: ${esc(hijriDate(now))} • ${esc(weekdayAr(now))}<br>
          الحساب فلكي محلي على جهازك حسب إحداثيات ${esc(city.name)} والتوقيت المحلي للجهاز.
        </p>
      </div>`;

      el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
    el.querySelector('[data-dua-copy]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(DUA_AFTER_ADHAN);
        toast('تم نسخ الدعاء');
      } catch {
        toast('تعذر النسخ');
      }
    });
    el.querySelector('[data-city]').addEventListener('click', pickCity);
    el.querySelector('[data-method]').addEventListener('click', pickMethod);
    el.querySelector('[data-adhan]').addEventListener('click', (e) => {
      setSetting('adhanOn', !state.settings.adhanOn);
      e.currentTarget.classList.toggle('on', state.settings.adhanOn);
      draw();
    });
    el.querySelector('[data-test]').addEventListener('click', () => { playAdhan(np.id, true); });
    el.querySelector('[data-alarm]').addEventListener('click', (e) => {
      state.alarm = state.alarm || { on: false };
      state.alarm.on = !state.alarm.on;
      save();
      e.currentTarget.classList.toggle('on', state.alarm.on);
      draw();
      if (isNative()) pushAlarmCfg();
      toast(state.alarm.on ? (isNative() ? 'منبه الفجر مُفعّل — يرن والتطبيق مقفول' : 'منبه الفجر مُفعّل — يرن والتطبيق مفتوح') : 'منبه الفجر متوقف');
    });
    el.querySelector('[data-alarm-test]').addEventListener('click', () => ringFajr());
    el.querySelector('[data-alarm-settings]').addEventListener('click', () => alarmSheet(() => draw()));
    el.querySelector('[data-iqama-play]')?.addEventListener('click', () => playIqama(activeIqamaPrayer));
    el.querySelector('[data-adhan-settings]').addEventListener('click', adhanSettings);
    el.querySelector('[data-look-preview]').addEventListener('click', () => {
      showAdhanScreen({ name: 'الظهر', timeText: fmtTime(new Date()), iqamaMinutes: adhanFor('dhuhr').iqama || 0 });
    });
    el.querySelector('[data-look-change]').addEventListener('click', pickLook);
    el.querySelectorAll('[data-adh]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.adh;
      const c = adhkarCfg();
      const next = !c[k];
      if (k === 'float' && isNative()) {
        if (next && !canOverlay()) {
          openOverlaySettings();
          toast('اسمح بـ«العرض فوق التطبيقات» ثم شغّل الذكر العائم', 4000);
          return;
        }
        const rate = FLOAT_EVERY[c.rate] || 120;
        setNativeOverlay(next, rate, FLOAT_DHIKR, overlayTimes(c));
        setAdhkar({ float: next });
        b.classList.toggle('on', next);
        toast(next ? 'الذكر العائم شغّال فوق التطبيقات' : 'تم إيقاف الذكر العائم', 3000);
        return;
      }
      setAdhkar({ [k]: next });
      b.classList.toggle('on', next);
      toast(next ? 'تم التفعيل' : 'تم الإيقاف');
    }));
    el.querySelectorAll('[data-adh-on]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.adhOn;
      const c = adhkarCfg();
      setAdhkar({ [k]: { ...c[k], on: !c[k].on } });
      b.classList.toggle('on', !c[k].on);
      if (isNative() && adhkarCfg().float) setNativeOverlay(true, FLOAT_EVERY[adhkarCfg().rate] || 120, FLOAT_DHIKR, overlayTimes(adhkarCfg()));
    }));
    el.querySelectorAll('[data-adh-time]').forEach((inp) => inp.addEventListener('change', () => {
      const k = inp.dataset.adhTime;
      const c = adhkarCfg();
      setAdhkar({ [k]: { ...c[k], time: inp.value || c[k].time } });
      if (isNative() && adhkarCfg().float) setNativeOverlay(true, FLOAT_EVERY[adhkarCfg().rate] || 120, FLOAT_DHIKR, overlayTimes(adhkarCfg()));
      toast('تم حفظ وقت ' + (k === 'morning' ? 'الصباح' : k === 'evening' ? 'المساء' : 'النوم'));
    }));
    el.querySelectorAll('[data-adh-rate]').forEach((b) => b.addEventListener('click', () => {
      setAdhkar({ rate: b.dataset.adhRate });
      el.querySelectorAll('[data-adh-rate]').forEach((x) => x.classList.toggle('on', x === b));
      const c = adhkarCfg();
      if (isNative() && c.float) setNativeOverlay(true, FLOAT_EVERY[c.rate] || 120, FLOAT_DHIKR, overlayTimes(c));
    }));
  }

  function pickLook() {
    const body = h(`<div class="col" style="gap:12px">
      <div class="look-grid">${ADHAN_LOOKS.map((l) => `<button class="look-card ${adhanLook().id === l.id ? 'on' : ''}" data-look="${l.id}">
        <span class="look-swatch" style="background:linear-gradient(160deg, ${l.sky[0]}, ${l.sky[1]})"><span style="color:${l.accent}">بصيرة</span></span>
        <span class="look-name">${esc(l.name)}</span>
      </button>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" data-look-try>${icon('eye', 'icon icon-sm')} معاينة المظهر المختار</button>
    </div>`);
    const sh = sheet('مظاهر الأذان', body);
    const pick = (id) => {
      setSetting('adhanLook', id);
      save();
      body.querySelectorAll('[data-look]').forEach((x) => x.classList.toggle('on', x.dataset.look === id));
      const l = ADHAN_LOOKS.find((x) => x.id === id);
      const nameNode = el.querySelector('[data-look-name]');
      if (nameNode) nameNode.textContent = `المظهر الحالي (${l.name})`;
      const dot = el.querySelector('[data-look-dot]');
      if (dot) dot.style.background = `linear-gradient(160deg, ${l.sky[0]}, ${l.sky[1]})`;
      toast('تم اختيار مظهر ' + l.name);
    };
    body.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.look)));
    body.querySelector('[data-look-try]').addEventListener('click', () => {
      sh.close();
      showAdhanScreen({ name: 'الظهر', timeText: fmtTime(new Date()), iqamaMinutes: adhanFor('dhuhr').iqama || 0 });
    });
  }

  function pickCity() {
    const body = h(`<div class="col" style="gap:12px">
      <button class="btn btn-ghost btn-block" data-geo>${icon('pin', 'icon icon-sm')} استخدام موقعي الحالي</button>
      <div class="search-box"><svg class="icon"><use href="#i-search"/></svg>
        <input class="input" data-f placeholder="ابحث عن مدينة…"></div>
      <div data-cities style="max-height:44vh;overflow:auto"></div>
    </div>`);
    const sh = sheet('اختيار المدينة', body);
    const listEl = body.querySelector('[data-cities]');
    const drawList = (f = '') => {
      listEl.innerHTML = CITIES.filter((c) => !f || c.name.includes(f)).map((c) => `
        <button class="cat-card" style="margin-bottom:8px" data-id="${c.id}">
          <span class="cat-ic">${icon('pin', 'icon icon-sm')}</span>
          <span class="grow strong" style="font-size:13.5px">${esc(c.name)}</span>
          ${state.settings.city === c.id ? icon('check', 'icon icon-sm') : ''}
        </button>`).join('');
      listEl.querySelectorAll('[data-id]').forEach((b) => {
        b.addEventListener('click', () => {
          setSetting('city', b.dataset.id);
          sh.close();
          draw();
        });
      });
    };
    body.querySelector('[data-f]').addEventListener('input', (e) => drawList(e.target.value));
    body.querySelector('[data-geo]').addEventListener('click', () => {
      if (!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع');
      toast('جارٍ تحديد موقعك…');
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude, longitude } = pos.coords;
        let best = CITIES[0];
        let bestD = Infinity;
        CITIES.forEach((c) => {
          const d = (c.lat - latitude) ** 2 + (c.lng - longitude) ** 2;
          if (d < bestD) { bestD = d; best = c; }
        });
        setSetting('city', best.id);
        setSetting('geo', { lat: latitude, lng: longitude });
        sh.close();
        draw();
        toast(`تم تحديد ${best.name}`);
      }, () => toast('تعذر تحديد الموقع — اختر المدينة يدوياً'), { timeout: 8000 });
    });
    drawList();
  }

  function pickMethod() {
    const body = h(`<div>${METHODS.map((m) => `
      <button class="cat-card" style="margin-bottom:8px" data-id="${m.id}">
        <span class="cat-ic">${icon('mosque', 'icon icon-sm')}</span>
        <span class="grow strong" style="font-size:13px">${esc(m.name)}</span>
        ${state.settings.method === m.id ? icon('check', 'icon icon-sm') : ''}
      </button>`).join('')}</div>`);
    const sh = sheet('طريقة الحساب', body);
    body.querySelectorAll('[data-id]').forEach((b) => {
      b.addEventListener('click', () => {
        setSetting('method', b.dataset.id);
        sh.close();
        draw();
      });
    });
  }

  async function adhanSettings() {
    const list = await loadAdhanList();
    const names = new Map(list.map((x) => [x.id, x.name]));
    const body = h(`<div class="col" style="gap:8px">
      <p class="small muted">لكل صلاة مؤذنها وإقامتها. اختر الصلاة لتخصيصها.</p>
      <div data-rows></div>
      <div class="setting-row" style="border:0;padding:10px 0;margin-top:6px">
        <div class="sr-body"><div class="sr-title">دعاء بعد الأذان</div>
        <div class="sr-sub">يظهر بعد كل أذان</div></div>
        <button class="switch ${state.settings.duaAfterAdhan ? 'on' : ''}" data-dua></button>
      </div>
      <div class="card pad" style="background:var(--surface-2)">
        <p class="small" style="font-family:var(--font-quran);font-size:16px;line-height:1.9">${esc(DUA_AFTER_ADHAN)}</p>
      </div>
    </div>`);
    const sh = sheet('الأذان والإقامة', body);
    const rowsEl = body.querySelector('[data-rows]');

    const drawRows = () => {
      rowsEl.innerHTML = PRAYERS.filter((p) => p.id !== 'sunrise').map((p) => {
        const cfg = adhanFor(p.id);
        const mz = names.get(cfg.adhanId) || 'الافتراضي';
        return `<button class="cat-card" style="margin-bottom:8px;width:100%;text-align:start" data-p="${p.id}">
          <span class="cat-ic">${icon(p.icon, 'icon icon-sm')}</span>
          <span class="grow col" style="gap:0">
            <span class="strong" style="font-size:13.5px">${p.name}</span>
            <span class="small muted">${esc(mz)} • إقامة بعد ${ar(cfg.iqamaMinutes)} د${cfg.preOn ? ` • تنبيه قبل ${ar(cfg.preMinutes)} د` : ''}</span>
          </span>
          ${icon('chevron-left', 'icon icon-sm')}
        </button>`;
      }).join('');
      rowsEl.querySelectorAll('[data-p]').forEach((b) => {
        b.addEventListener('click', () => prayerAdhanSheet(b.dataset.p, list, () => { drawRows(); }));
      });
    };
    drawRows();

    body.querySelector('[data-dua]').addEventListener('click', (e) => {
      setSetting('duaAfterAdhan', !state.settings.duaAfterAdhan);
      e.currentTarget.classList.toggle('on', state.settings.duaAfterAdhan);
    });
  }

  /** تجميع مكتبة المؤذنين حسب البلد/المكان لتبقى القائمة مقروءة */
  function groupByPlace(list) {
    const groups = new Map();
    list.forEach((x) => {
      const key = x.place || 'تسجيلات أخرى';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    });
    return [...groups.entries()].sort((a, b) => {
      const rank = (k) => (k === 'تسجيلات أخرى' ? 2 : k === 'مصر' ? 0 : k === 'السعودية' ? 1 : 1.5);
      return rank(a[0]) - rank(b[0]);
    });
  }

  /** سطر مختصر تحت اسم المنبه */
  function alarmSummary() {
    const cfg = alarmCfg();
    if (!cfg.on) return 'متوقف';
    const tone = cfg.tone === 'chime' ? 'نغمة مميزة' : cfg.tone === 'voice' ? 'الصلاة خير من النوم' : 'أذان فجر';
    const q = cfg.questions ? `${ar(cfg.questions)} أسئلة` : 'بدون أسئلة';
    const days = cfg.days.length === 7 ? 'كل الأيام' : `${ar(cfg.days.length)} أيام`;
    return `مُفعّل • ${tone} • ${q} • ${days}`;
  }

  function alarmSheet(onChange) {
    const cfg = alarmCfg();
    const body = h(`<div class="col" style="gap:14px">
      <div class="field">
        <label>نغمة التنبيه</label>
        <div class="col" data-tones style="gap:6px"><p class="tiny muted">بيحمّل الأصوات…</p></div>
      </div>
      <div class="field">
        <label>عدد الأسئلة قبل ما المنبه يقف</label>
        <div class="row wrap-gap" style="gap:6px">
          ${[0, 1, 2, 3, 4, 5].map((n) => `<button class="chip ${cfg.questions === n ? 'on' : ''}" data-q="${n}">${n ? ar(n) : 'بدون'}</button>`).join('')}
        </div>
        <p class="tiny muted" style="margin-top:6px;line-height:1.7">لازم تجاوب الأسئلة صح عشان تقدر توقف المنبه — أسئلة بسيطة من بنك أسئلة التطبيق.</p>
      </div>
      <div class="field">
        <label>يكرر في أي أيام</label>
        <div class="row wrap-gap" style="gap:6px">
          ${ALARM_DAYS.map((d) => `<button class="chip ${cfg.days.includes(d.d) ? 'on' : ''}" data-day="${d.d}" title="${d.label}">${d.short}</button>`).join('')}
        </div>
      </div>
      <button class="btn btn-ghost btn-block" data-try>${icon('bell', 'icon icon-sm')} جرّب المنبه دلوقتي</button>
      <button class="btn btn-primary btn-block" data-close>تم</button>
      <p class="tiny muted" style="line-height:1.8">
        الأصوات المتاحة: نغمة مرسومة داخل التطبيق، نداء «الصلاة خير من النوم» بصوت المتصفح،
        وأذان فجر من مكتبة المؤذنين المرخّصة. المنبه يرن والتطبيق مفتوح فقط.
      </p>
    </div>`);
    const sh = sheet('منبه الفجر', body);

    const tonesEl = body.querySelector('[data-tones]');
    let chosenTone = cfg.tone;
    toneList().then((tones) => {
      tonesEl.innerHTML = tones.map((t) => `
        <div class="row" style="gap:8px;align-items:center;padding:4px 0">
          <button class="icon-btn" data-preview="${esc(t.id)}" title="استماع">${icon('play', 'icon icon-sm')}</button>
          <span class="grow small">${esc(t.name)}</span>
          <button class="switch ${chosenTone === t.id ? 'on' : ''}" data-tone="${esc(t.id)}"></button>
        </div>`).join('');
      tonesEl.querySelectorAll('[data-tone]').forEach((b) => b.addEventListener('click', () => {
        chosenTone = b.dataset.tone;
        tonesEl.querySelectorAll('[data-tone]').forEach((x) => x.classList.toggle('on', x === b));
        setAlarm({ tone: chosenTone });
      }));
      tonesEl.querySelectorAll('[data-preview]').forEach((b) => b.addEventListener('click', () => previewTone(b.dataset.preview)));
    }).catch(() => {});

    body.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
      setAlarm({ questions: Number(b.dataset.q) });
      body.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    body.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
      const d = Number(b.dataset.day);
      const days = alarmCfg().days.slice();
      const i = days.indexOf(d);
      if (i === -1) days.push(d); else days.splice(i, 1);
      if (!days.length) { toast('اختار يوم واحد على الأقل'); return; }
      setAlarm({ days });
      b.classList.toggle('on', days.includes(d));
    }));
    body.querySelector('[data-try]').addEventListener('click', () => {
      sh.close();
      stopTone();
      ringFajr();
    });
    body.querySelector('[data-close]').addEventListener('click', () => {
      stopTone();
      sh.close();
      onChange && onChange();
    });
  }

  function prayerAdhanSheet(prayerId, list, onChange) {
    let active = prayerId;
    const body = h(`<div class="col" style="gap:12px">
      <div class="row wrap-gap" data-tabs style="gap:6px"></div>
      <div data-pane></div>
    </div>`);
    const sh = sheet('إعدادات الصلاة المتقدمة', body);
    const tabsEl = body.querySelector('[data-tabs]');
    const paneEl = body.querySelector('[data-pane]');

    const savePer = (patch) => {
      const per = (state.settings.adhanPer || {})[active] || {};
      state.settings.adhanPer = state.settings.adhanPer || {};
      state.settings.adhanPer[active] = { ...per, ...patch };
      save();
    };

    const drawTabs = () => {
      tabsEl.innerHTML = PRAYERS.filter((x) => x.id !== 'sunrise').map((x) => `
        <button class="chip ${x.id === active ? 'on' : ''}" data-tab="${x.id}">${esc(x.name)}</button>`).join('');
      tabsEl.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
        active = b.dataset.tab;
        drawTabs();
        drawPane();
      }));
    };

    const drawPane = () => {
      const p = PRAYERS.find((x) => x.id === active);
      const cfg = adhanFor(active);
      const per = (state.settings.adhanPer || {})[active] || {};
      const item = list.find((x) => x.id === cfg.adhanId) || {};
      const mode = per.adhanMode || 'full';
      const mute = !!per.muteAdhan;
      const duaOn = per.duaOn != null ? per.duaOn : !!state.settings.duaAfterAdhan;
      const duaVoice = per.duaVoice || 'text';
      const iqSound = per.iqamaSound || 'chime';

      paneEl.innerHTML = `
        <div class="col" style="gap:12px">
          <div class="card pad">
            <div class="setting-row" style="border:0;padding:0">
              <div class="sr-body"><div class="sr-title">كتم صوت الأذان لهذه الصلاة</div>
              <div class="sr-sub">مفيد لو عايز تنبيه من غير صوت</div></div>
              <button class="switch ${mute ? 'on' : ''}" data-mute></button>
            </div>
            <p class="tiny muted" style="margin-top:8px;line-height:1.7">
              المتصفح ما يقدرش يحوّل الموبايل لوضع صامت، فده بيكتم صوت التطبيق هو بس.
            </p>
          </div>

          <div class="set-head">صوت الأذان</div>
          <div class="card pad">
            <label class="small muted">المؤذن</label>
            <div class="select-wrap" style="margin-top:6px">
              <select class="select" data-muezzin>
                <option value="">الافتراضي (${esc((list.find((x) => x.id === state.settings.adhanId) || {}).name || '')})</option>
                ${groupByPlace(list).map(([place, items]) => `<optgroup label="${esc(place)}">${items.map((x) => `<option value="${x.id}" ${cfg.adhanId === x.id && cfg.custom ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}
              </select>
            </div>
            <p class="tiny muted" data-lic style="margin-top:8px;line-height:1.7"></p>
            <label class="small muted" style="display:block;margin-top:12px">طريقة التنبيه</label>
            <div class="row wrap-gap" style="gap:6px;margin-top:6px">
              <button class="chip ${mode === 'full' ? 'on' : ''}" data-mode="full">الأذان كامل</button>
              <button class="chip ${mode === 'short' ? 'on' : ''}" data-mode="short">تنبيه قصير (نغمة)</button>
              <button class="icon-btn" data-play title="تجربة">${icon('play', 'icon icon-sm')}</button>
            </div>
          </div>

          <div class="set-head">إعدادات بعد الأذان</div>
          <div class="card pad">
            <div class="setting-row" style="border:0;padding:0">
              <div class="sr-body"><div class="sr-title">تفعيل الدعاء بعد الأذان</div>
              <div class="sr-sub">يظهر الدعاء بعد كل أذان</div></div>
              <button class="switch ${duaOn ? 'on' : ''}" data-dua></button>
            </div>
            <label class="small muted" style="display:block;margin-top:12px">صوت الدعاء</label>
            <div class="row wrap-gap" style="gap:6px;margin-top:6px">
              <button class="chip ${duaVoice === 'text' ? 'on' : ''}" data-dv="text">مكتوب فقط</button>
              <button class="chip ${duaVoice === 'tts' ? 'on' : ''}" data-dv="tts">بصوت المتصفح</button>
            </div>
          </div>

          <div class="set-head">إعدادات الإقامة</div>
          <div class="card pad">
            <div class="setting-row" style="border:0;padding:0">
              <div class="sr-body"><div class="sr-title">تفعيل تنبيه الإقامة</div>
              <div class="sr-sub">تنبيه بعد الأذان بمدة الإقامة</div></div>
              <button class="switch ${cfg.preOn ? 'on' : ''}" data-iq></button>
            </div>
            <label class="small muted" style="display:block;margin-top:12px">فرق الوقت بين الأذان والإقامة (دقيقة)</label>
            <input class="input" type="number" min="1" max="60" data-min value="${cfg.iqamaMinutes}" style="margin-top:6px">
            <label class="small muted" style="display:block;margin-top:12px">صوت الإقامة</label>
            <div class="row wrap-gap" style="gap:6px;margin-top:6px">
              <button class="chip ${iqSound === 'chime' ? 'on' : ''}" data-iqs="chime">نغمة تنبيه</button>
              <button class="chip ${iqSound === 'none' ? 'on' : ''}" data-iqs="none">بدون صوت</button>
              <button class="icon-btn" data-iqplay title="تجربة">${icon('play', 'icon icon-sm')}</button>
            </div>
            <label class="small muted" style="display:block;margin-top:12px">نص الإقامة</label>
            <div class="row wrap-gap" style="gap:6px;margin-top:6px">
              ${IQAMA_TEXTS.map((t) => `<button class="chip ${cfg.iqamaText === t.id ? 'on' : ''}" data-txt="${t.id}">${esc(t.name)}</button>`).join('')}
            </div>
          </div>

          <div class="set-head">تنبيه قبل الأذان</div>
          <div class="card pad">
            <div class="row wrap-gap" style="gap:6px">
              ${[5, 10, 15, 20, 30].map((n) => `<button class="chip ${cfg.preMinutes === n ? 'on' : ''}" data-premin="${n}">${ar(n)} دقيقة</button>`).join('')}
            </div>
            <p class="tiny muted" style="margin-top:8px;line-height:1.7">التنبيه يظهر لكل صلاة على حدة حسب اللي تختاره هنا.</p>
          </div>

          <button class="btn btn-primary btn-block" data-close>تم</button>
          <p class="tiny muted" style="line-height:1.8">
            الأصوات من مكتبة المؤذنين المرخّصة داخل التطبيق. المتصفح لا يشغّل صوتاً والتطبيق مغلق.
          </p>
        </div>`;

      const licEl = paneEl.querySelector('[data-lic]');
      const showLic = () => {
        const id = adhanFor(active).adhanId;
        const it = list.find((x) => x.id === id);
        if (!licEl) return;
        if (!it) { licEl.textContent = ''; return; }
        const lic = it.licence || 'غير معلن في المصدر';
        licEl.innerHTML = `الترخيص: ${esc(lic)}${it.source ? ` — <a href="${esc(it.source)}" target="_blank" rel="noopener" style="color:var(--brand)">المصدر</a>` : ''}`;
      };
      showLic();

      const on = (sel, fn) => paneEl.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));

      paneEl.querySelector('[data-muezzin]').addEventListener('change', (e) => {
        savePer({ adhanId: e.target.value });
        showLic();
      });
      paneEl.querySelector('[data-mute]').addEventListener('click', (e) => {
        const v = !e.currentTarget.classList.contains('on');
        savePer({ muteAdhan: v });
        e.currentTarget.classList.toggle('on', v);
      });
      on('[data-mode]', (b) => {
        savePer({ adhanMode: b.dataset.mode });
        paneEl.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
      });
      on('[data-dv]', (b) => {
        savePer({ duaVoice: b.dataset.dv });
        paneEl.querySelectorAll('[data-dv]').forEach((x) => x.classList.toggle('on', x === b));
      });
      on('[data-iqs]', (b) => {
        savePer({ iqamaSound: b.dataset.iqs });
        paneEl.querySelectorAll('[data-iqs]').forEach((x) => x.classList.toggle('on', x === b));
      });
      on('[data-txt]', (b) => {
        savePer({ iqamaText: b.dataset.txt });
        paneEl.querySelectorAll('[data-txt]').forEach((x) => x.classList.toggle('on', x === b));
      });
      on('[data-premin]', (b) => {
        savePer({ preMinutes: Number(b.dataset.premin), preOn: true });
        paneEl.querySelectorAll('[data-premin]').forEach((x) => x.classList.toggle('on', x === b));
      });
      paneEl.querySelector('[data-dua]').addEventListener('click', (e) => {
        const v = !e.currentTarget.classList.contains('on');
        savePer({ duaOn: v });
        e.currentTarget.classList.toggle('on', v);
      });
      paneEl.querySelector('[data-iq]').addEventListener('click', (e) => {
        const v = !e.currentTarget.classList.contains('on');
        savePer({ preOn: v });
        e.currentTarget.classList.toggle('on', v);
      });
      paneEl.querySelector('[data-min]').addEventListener('change', (e) => {
        const v = Math.min(60, Math.max(1, Number(e.target.value) || 10));
        e.target.value = v;
        savePer({ iqamaMinutes: v });
      });
      paneEl.querySelector('[data-play]').addEventListener('click', () => playAdhan(active, true));
      paneEl.querySelector('[data-iqplay]').addEventListener('click', () => playIqama(active));
      paneEl.querySelector('[data-close]').addEventListener('click', () => {
        sh.close();
        onChange && onChange();
      });
    };

    drawTabs();
    drawPane();
  }

  function duaCard(now, times) {
    for (const id of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const t = times[id];
      if (!t) continue;
      const diff = now - t;
      const cfg = adhanFor(id);
      if (!cfg.duaOn) continue;
      if (diff >= 0 && diff < 20 * 60000) {
        if (cfg.duaVoice === 'tts') speak(DUA_AFTER_ADHAN);
        return `<div class="card pad" style="margin-top:14px">
          <div class="row between" style="gap:8px;margin-bottom:8px">
            <span class="small strong">دعاء بعد أذان ${esc(PRAYERS.find((x) => x.id === id).name)}</span>
            <button class="icon-btn" data-dua-copy title="نسخ">${icon('copy', 'icon icon-sm')}</button>
          </div>
          <p style="font-family:var(--font-quran);font-size:17px;line-height:2">${esc(DUA_AFTER_ADHAN)}</p>
        </div>`;
      }
    }
    return '';
  }

  function iqamaBanner(now, times, np) {
    if (!state.settings.iqamaOn) return '';
    activeIqamaPrayer = np.id;
    for (const id of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const t = times[id];
      if (!t) continue;
      const mins = Number(adhanFor(id).iqamaMinutes) || 0;
      const iq = new Date(t.getTime() + mins * 60000);
      if (now >= t && now < iq) {
        const left = (iq - now) / 60000;
        const name = PRAYERS.find((x) => x.id === id)?.name || '';
        activeIqamaPrayer = id;
        return `<div class="card pad" style="margin-top:14px;border-color:var(--gold);background:var(--gold-soft)">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong">إقامة ${esc(name)}</span>
              <span class="small muted">بعد ${fmtDuration(left)} • ${fmtTime(iq)}</span>
            </div>
            <button class="btn btn-gold btn-sm" data-iqama-play>${icon('volume', 'icon icon-sm')} الإقامة</button>
          </div>
          <p class="tiny muted" style="margin-top:8px">${esc(iqamaLinesFor(activeIqamaPrayer).join(' • '))}</p>
        </div>`;
      }
    }
    const nid = np.id;
    const nt = np.time;
    const nmins = Number(adhanFor(nid).iqamaMinutes) || 0;
    const iq = new Date(nt.getTime() + nmins * 60000);
    return `<p class="small muted" style="margin-top:10px">الإقامة بعد الأذان بـ ${ar(nmins)} دقيقة — ${esc(PRAYERS.find((p) => p.id === nid)?.name || '')} ${fmtTime(iq)}</p>`;
  }

  clearInterval(timer);
  timer = setInterval(draw, 30000);
  draw();
}

const ADHAN_TIMEOUT = 15000;

/** تشغيل صوت الأذان */
export async function playAdhan(prayerId, test = false) {
  const cfg = adhanFor(prayerId);
  if (cfg.muteAdhan && !test) {
    toast('الأذان مكتوم لهذه الصلاة', 3000);
    return;
  }
  if (cfg.adhanMode === 'short') {
    tone(test);
    if (test) toast('تنبيه قصير (نغمة)');
    return;
  }
  const a = audio();
  const url = await currentAdhanUrl(prayerId);
  if (url) {
    a.src = url;
    a.volume = 0.9;
    const p = a.play();
    if (p && p.catch) p.catch(() => toast('تعذر تشغيل الأذان — تحقق من الاتصال'));
    if (test) toast('جارٍ تشغيل عيّنة من الأذان');
    return;
  }
  tone(test);
}

/** تشغيل الإقامة */
export async function playIqama(prayerId) {
  const a = audio();
  const cfg = adhanFor(prayerId);
  if (cfg.iqamaSound === 'none') {
    toast('حان وقت الإقامة', 4000);
    return;
  }
  if (cfg.iqamaUrl) {
    a.src = cfg.iqamaUrl;
    a.volume = 0.95;
    a.play().catch(() => toast('تعذر تشغيل صوت الإقامة'));
    return;
  }
  tone(false);
  toast('حان وقت الإقامة', 4000);
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('بصيرة — الإقامة', { body: iqamaLinesFor(prayerId).join(' • '), icon: 'assets/icons/icon-192.png' }); } catch { /* تجاهل */ }
  }
}

/** نغمة بديلة عند عدم وجود ملف */
function tone(test = false) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [0, 0.45, 0.9].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = [523.25, 659.25, 783.99][i];
      g.gain.setValueAtTime(0, now + t);
      g.gain.linearRampToValueAtTime(0.25, now + t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 1.4);
      o.connect(g).connect(ctx.destination);
      o.start(now + t);
      o.stop(now + t + 1.5);
    });
    if (test) toast('نغمة تجريبية (لم تختر مؤذناً)');
  } catch {
    toast('تعذر تشغيل الصوت');
  }
}

/* ====================== القبلة ====================== */
export function renderQibla(el) {
  const city = cityById(state.settings.city);
  const bearing = qiblaBearing(city.lat, city.lng);
  const dist = distanceToKaaba(city.lat, city.lng);
  let heading = null;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">اتجاه القبلة</span>
          <span class="tiny muted">${esc(city.name)} • ${ar(dist)} كم إلى الكعبة</span>
        </div>
        <button class="icon-btn" data-city>${icon('pin')}</button>
      </div>

      <div class="compass" data-compass>
        <div class="dial"></div>
        <div class="needle" data-needle><div class="kaaba">الكعبة</div></div>
        <div class="center-dot"></div>
        <div class="deg" data-deg>${Math.round(bearing)}°</div>
        <span class="mark" style="top:8px;inset-inline-start:50%;transform:translateX(-50%)">ش</span>
        <span class="mark" style="bottom:8px;inset-inline-start:50%;transform:translateX(-50%)">ج</span>
        <span class="mark" style="top:50%;inset-inline-end:8px;transform:translateY(-50%)">ق</span>
        <span class="mark" style="top:50%;inset-inline-start:8px;transform:translateY(-50%)">غ</span>
      </div>

      <div class="card pad" style="margin-top:16px">
        <p class="small" data-hint>للدقة في الاتجاه، استخدم البوصلة أدناه بعد السماح للمتصفح بالوصول إلى مستشعر الجهاز.</p>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" data-start>${icon('compass', 'icon icon-sm')} تشغيل البوصلة</button>
          <button class="btn btn-ghost btn-sm" data-open-maps>افتح في الخرائط</button>
        </div>
      </div>
      <p class="tiny muted center" style="margin:18px 0">القبلة محسوبة من إحداثيات المدينة. في مصر تكون غالباً بين ١٣٥° و ١٦٠° من الشمال.</p>
    </div>`;

  const needle = el.querySelector('[data-needle]');
  const degEl = el.querySelector('[data-deg]');
  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-city]').addEventListener('click', () => go('#/prayer'));
  el.querySelector('[data-open-maps]').addEventListener('click', () => {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=21.4225,39.8262`, '_blank', 'noopener');
  });

  function paint() {
    const rot = heading == null ? -bearing : bearing - heading;
    needle.style.transform = `rotate(${rot}deg)`;
    degEl.textContent = heading == null ? `${Math.round(bearing)}°` : `${Math.round((bearing - heading + 360) % 360)}°`;
  }
  paint();

  el.querySelector('[data-start]').addEventListener('click', async () => {
    const hint = el.querySelector('[data-hint]');
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const p = await DeviceOrientationEvent.requestPermission();
        if (p !== 'granted') throw new Error('مرفوض');
      }
      if (!('DeviceOrientationEvent' in window)) throw new Error('غير مدعوم');
      window.addEventListener('deviceorientationabsolute', onOrient, true);
      window.addEventListener('deviceorientation', onOrient, true);
      hint.textContent = 'البوصلة تعمل الآن. حرّك الجهاز على شكل رقم ٨ لمعايرتها، واتركه مستوياً.';
    } catch (e) {
      hint.textContent = 'هذا الجهاز أو المتصفح لا يوفّر مستشعر البوصلة. استخدم الزاوية المكتوبة (°) مع بوصلة عادية أو تطبيق آخر.';
    }
  });

  function onOrient(e) {
    if (e.webkitCompassHeading != null) heading = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) heading = 360 - e.alpha;
    else if (e.alpha != null) heading = 360 - e.alpha;
    paint();
  }
}

/* ====================== السبحة ====================== */
const PHRASES = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'لَا إِلَهَ إِلَّا اللَّهُ', 'أَسْتَغْفِرُ اللَّهَ', 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ'];

export function renderTasbih(el) {
  const tb = state.tasbih;

  function draw() {
    const pct = Math.min(100, Math.round((tb.count / tb.target) * 100));
    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0">
            <span class="strong">السبحة</span>
            <span class="tiny muted">إجمالي تسبيحاتك: ${ar(tb.total || 0)}</span>
          </div>
          <button class="icon-btn" data-reset title="تصفير">${icon('refresh')}</button>
        </div>

        <div class="center" style="margin-top:22px">
          <p style="font-family:var(--font-quran);font-size:26px;line-height:1.9">${esc(PHRASES[tb.phrase])}</p>
          <button data-tap style="position:relative;width:230px;height:230px;margin:18px auto;border-radius:50%;
            background:conic-gradient(var(--brand) ${pct}%, var(--surface-3) 0);display:grid;place-items:center;box-shadow:var(--shadow)">
            <span style="width:206px;height:206px;border-radius:50%;background:var(--surface);display:grid;place-items:center;flex-direction:column">
              <span style="font-size:52px;font-weight:800;line-height:1">${tb.count}</span>
              <span class="small muted">من ${tb.target}</span>
            </span>
          </button>
          <p class="small muted">${t('اضغط', 'اضغطي')} الدائرة للتسبيح</p>
        </div>

        <div class="row wrap-gap" style="gap:6px;justify-content:center;margin-top:22px">
          ${[33, 99, 100].map((n) => `<button class="chip ${tb.target === n ? 'on' : ''}" data-target="${n}">${ar(n)}</button>`).join('')}
        </div>
        <div class="row wrap-gap" style="gap:6px;justify-content:center;margin-top:10px">
          ${PHRASES.map((p, i) => `<button class="chip ${tb.phrase === i ? 'on' : ''}" data-phrase="${i}">${esc(p)}</button>`).join('')}
        </div>
      </div>`;

    el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
    el.querySelector('[data-reset]').addEventListener('click', () => {
      state.tasbih.count = 0;
      save();
      draw();
      toast('تم التصفير');
    });
    el.querySelector('[data-tap]').addEventListener('click', () => {
      tb.count += 1;
      tb.total = (tb.total || 0) + 1;
      buzz(10);
      if (tb.count === tb.target) {
        addPoints(5);
        toast(`أتممت ${ar(tb.target)} ✅`);
        tb.count = 0;
        save();
      } else {
        save();
      }
      draw();
    });
    el.querySelectorAll('[data-target]').forEach((b) => b.addEventListener('click', () => {
      tb.target = Number(b.dataset.target);
      tb.count = 0;
      save();
      draw();
    }));
    el.querySelectorAll('[data-phrase]').forEach((b) => b.addEventListener('click', () => {
      tb.phrase = Number(b.dataset.phrase);
      tb.count = 0;
      save();
      draw();
    }));
  }
  draw();
}

/* ====================== المزيد ====================== */
export function renderMore(el) {
  const items = [
    { icon: 'volume', title: 'التسميع', sub: 'اقرأ بصوتك ونقارنها بالمصحف', to: '#/tasmee3' },
    { icon: 'calendar', title: 'التقويم الهجري', sub: 'الشهر الهجري والمناسبات', to: '#/hijri' },
    { icon: 'mosque', title: 'المساجد القريبة', sub: 'من موقعك عبر OpenStreetMap', to: '#/mosques' },
    { icon: 'heart', title: 'كروت التهنئة وحالة واتساب', sub: 'اصنع كرتك بخطك وخلفيتك', to: '#/cards' },
    { icon: 'book-open', title: 'المكتبة الإسلامية', sub: 'نصوص بمصدرها وترخيصها', to: '#/library' },
    { icon: 'trophy', title: 'ملفي ونقاطي', sub: 'إحصاءاتك ومستواك', to: '#/profile' },
    { icon: 'check', title: 'متتبع الصلاة والصيام', sub: 'تقويم شهري بالنجوم والسلسلة', to: '#/tracker' },
    { icon: 'moon', title: 'صائمون', sub: 'فضل صيام اليوم وأحاديثه', to: '#/fasting' },
    { icon: 'book', title: 'الختمة', sub: 'تابع ختمك للقرآن', to: '#/khatma' },
    { icon: 'sparkles', title: 'أسماء الله الحسنى', sub: '٩٩ اسماً بمعانيها', to: '#/names' },
    { icon: 'image', title: 'خلفيات إسلامية', sub: 'معرض وتنزيل', to: '#/gallery' },
    { icon: 'prayer', title: 'مواقيت الصلاة', sub: 'والأذان والقبلة', to: '#/prayer' },
    { icon: 'compass', title: 'اتجاه القبلة', sub: 'بالبوصلة أو بالزاوية', to: '#/qibla' },
    { icon: 'beads', title: 'السبحة', sub: 'عدّاد التسبيح', to: '#/tasbih' },
    { icon: 'heart', title: 'الأذكار والأدعية', sub: 'صباح ومساء ونوم وهمّ', to: '#/adhkar' },
    { icon: 'book-open', title: 'تعليم الإسلام', sub: 'الوضوء والصلاة والطهارة والصيام', to: '#/teach' },
    ...(isNative() ? [{ icon: 'shield', title: 'صلاحيات التشغيل', sub: 'كل ما يحتاجه الأذان في شاشة واحدة', to: '#/permissions' }] : []),
    { icon: 'bookmark', title: 'المحفوظات', sub: `${ar(state.bookmarks.length)} آية`, to: '#/bookmarks' },
    { icon: 'chat', title: 'المساعد الذكي', sub: 'اسأل عن أي موضوع', to: '#/chat' },
    { icon: 'settings', title: 'الإعدادات', sub: 'المظهر والتلاوة والمساعد', to: '#/settings' },
    { icon: 'info', title: 'عن التطبيق', sub: 'المصادر والإصدار', to: '#/about' },
  ];

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head">
        <h1 class="page-title">المزيد</h1>
        <p class="page-sub">كل ما تحتاجه في مكان واحد</p>
      </div>
      <button class="cat-card" data-account style="margin-bottom:8px">
        <span class="cat-ic">${icon('shield', 'icon icon-sm')}</span>
        <span class="grow col" style="gap:0">
          <span class="strong" style="font-size:14px">${isSignedIn() ? 'حسابي — مزامنة' : 'حساب بصيرة (اختياري)'}</span>
          <span class="small muted">${isSignedIn() ? esc(account().email) : 'سجّل دخول تقدّمك يوصلك على أي جهاز'}</span>
        </span>
        ${icon('chevron-left', 'icon icon-sm')}
      </button>

      <div class="col" style="gap:8px;margin-top:6px">
        ${items.map((it) => `<button class="cat-card" data-to="${it.to}">
          <span class="cat-ic">${icon(it.icon, 'icon icon-sm')}</span>
          <span class="grow col" style="gap:0">
            <span class="strong" style="font-size:14px">${it.title}</span>
            <span class="small muted">${it.sub}</span>
          </span>
          ${icon('chevron-left', 'icon icon-sm')}
        </button>`).join('')}
      </div>
      <p class="tiny muted center" style="margin:22px 0">بصيرة — إصدار ٢.٠ • يعمل بدون إنترنت بعد أول فتح</p>
    </div>`;
  el.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', () => go(b.dataset.to)));
  el.querySelector('[data-account]')?.addEventListener('click', () => openAccountSheet());
}

/* ====================== الإعدادات ====================== */
export async function renderSettings(el) {
  const recs = await getReciters();
  const s = state.settings;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow"><span class="strong">الإعدادات</span></div>
      </div>

      <div class="card" style="margin-top:14px;overflow:hidden">
        <div class="setting-row">
          <span class="sr-ic">${icon('sun', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">المظهر</div><div class="sr-sub">فاتح أو ليلي أو حسب النظام</div></div>
          <div class="row" style="gap:4px">
            ${['auto', 'light', 'dark'].map((t) => `<button class="chip ${s.theme === t ? 'on' : ''}" data-theme="${t}">${t === 'auto' ? 'تلقائي' : t === 'light' ? 'فاتح' : 'ليلي'}</button>`).join('')}
          </div>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('heart', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">اسمك للترحيب</div><div class="sr-sub">يظهر في الصفحة الرئيسية</div></div>
          <input class="input" style="max-width:140px;height:36px" data-name value="${esc(state.name || '')}" placeholder="اسمك">
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('chat', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">صيغة الخطاب</div><div class="sr-sub">تُستخدم في الترحيب والتنبيهات</div></div>
          <div class="row" style="gap:4px">
            <button class="chip ${state.gender === 'm' ? 'on' : ''}" data-g="m">ذكر</button>
            <button class="chip ${state.gender === 'f' ? 'on' : ''}" data-g="f">أنثى</button>
          </div>
        </div>

        ${isNative() ? `<div class="card pad" style="margin:12px 0" data-native-card>
          <div class="row between" style="gap:10px">
            <span class="strong">الأذان في الخلفية</span>
            <span class="pill" data-native-state>…</span>
          </div>
          <p class="small muted" data-native-next style="margin-top:6px;line-height:1.7">التطبيق يجدول الأذان بنفسه ويشتغل وهو مقفول.</p>
          <div class="row wrap-gap" style="gap:8px;margin-top:10px">
            <button class="btn btn-soft btn-sm" data-test-adhan>جرّب الأذان بعد دقيقة</button>
            <button class="btn btn-ghost btn-sm" data-test-pre>جرّب التنبيه القبلي بعد ٣٠ ثانية</button>
            <button class="btn btn-ghost btn-sm" data-test-fajr>جرّب منبه الفجر بعد ٣٠ ثانية</button>
            <button class="btn btn-ghost btn-sm" data-exact>إذن المنبه الدقيق</button>
            <button class="btn btn-ghost btn-sm" data-notif>الإشعارات</button>
            <button class="btn btn-primary btn-sm" data-perms>صلاحيات التشغيل</button>
          </div>
          <div class="setting-row" style="border:0;padding:10px 0 0">
            <div class="sr-body"><div class="sr-title">تذكير قبل الصلاة</div><div class="sr-sub">تنبيه «اقتربت صلاة …»</div></div>
            <div class="row wrap-gap" style="gap:6px">
              ${[5, 10, 15, 20, 30].map((m) => `<button class="chip ${((nativeStatus() || {}).preMinutes || 15) === m ? 'on' : ''}" data-pre="${m}">${ar(m)}</button>`).join('')}
            </div>
          </div>
          ${canFullScreen() ? '' : `<div class="setting-row" style="border:0;padding:8px 0 0;cursor:pointer" data-fullscreen>
            <div class="sr-body"><div class="sr-title" style="color:#b4451f">شاشة الأذان الكاملة متوقفة</div><div class="sr-sub">اسمح بـ«إشعارات الشاشة الكاملة» ليظهر الأذان والشاشة مقفولة</div></div>
            ${icon('chevron-left', 'icon icon-sm')}
          </div>`}
          <div class="setting-row" style="border:0;padding:6px 0 0">
            <div class="sr-body"><div class="sr-title">إشعار دائم بالصلاة القادمة</div><div class="sr-sub">يعرض الوقت المتبقي في شريط الإشعارات</div></div>
            <button class="switch ${(nativeStatus() || {}).countdown !== false ? 'on' : ''}" data-countdown></button>
          </div>
        </div>` : ''}

        <div class="setting-row" data-offline-audio style="cursor:pointer">
          <span class="sr-ic">${icon('download', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">التلاوة بدون إنترنت</div><div class="sr-sub">نزّل صوت السور على جهازك</div></div>
          ${icon('chevron-left', 'icon icon-sm')}
        </div>

        <div class="setting-row" data-edition style="cursor:pointer">
          <span class="sr-ic">${icon('book-open', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">طبعة المصحف</div><div class="sr-sub" data-edition-sub>${esc(editionLabel())}</div></div>
          ${icon('chevron-left', 'icon icon-sm')}
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('book', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">حجم خط الآيات</div></div>
          <input type="range" min="20" max="40" value="${s.quranSize}" data-size style="max-width:130px">
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('volume', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">القارئ</div><div class="sr-sub">${esc(recs.reciters.length)} قارئاً متاحاً</div></div>
          <div class="select-wrap" style="max-width:170px">
            <select class="select" data-reciter>
              ${recs.reciters.map((r) => `<option value="${r.id}" ${r.id === s.reciter ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('pin', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">المدينة</div><div class="sr-sub">لمواقيت الصلاة والقبلة</div></div>
          <button class="btn btn-ghost btn-sm" data-city>${esc(cityById(s.city).name)}</button>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('bell', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">تذكير يومي</div><div class="sr-sub">آية قصيرة عند فتح التطبيق</div></div>
          <button class="switch ${s.reminderOn ? 'on' : ''}" data-reminder></button>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('heart', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">الصلاة على النبي ﷺ</div>
          <div class="sr-sub">أرسلت ${ar(s.salawatCount || 0)} مرة</div></div>
          <button class="switch ${s.salawatOn ? 'on' : ''}" data-salawat></button>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('clock', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">كل قد إيه تذكير الصلاة على النبي</div></div>
          <div class="row wrap-gap" style="gap:4px">
            ${[1, 5, 10, 60].map((n) => `<button class="chip ${s.salawatEvery === n ? 'on' : ''}" data-every="${n}">${n === 60 ? 'ساعة' : ar(n) + ' د'}</button>`).join('')}
          </div>
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('download', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">تحميل المصحف للأوفلاين</div><div class="sr-sub" data-offline-sub>نزّل كل السور والتفسير على جهازك</div></div>
          <button class="btn btn-ghost btn-sm" data-offline>تحميل</button>
        </div>

        <div class="setting-row" data-about style="cursor:pointer">
          <span class="sr-ic">${icon('info', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">عن التطبيق</div>
          <div class="sr-sub">بصيرة ٢.٠ — تصميم وتطوير: أحمد عرفات ممدوح</div></div>
          ${icon('chevron-left', 'icon icon-sm')}
        </div>

        <div class="setting-row">
          <span class="sr-ic">${icon('trash', 'icon icon-sm')}</span>
          <div class="sr-body"><div class="sr-title">تصفير كل البيانات</div><div class="sr-sub">النقاط والمحفوظات والإعدادات</div></div>
          <button class="btn btn-danger btn-sm" data-reset>تصفير</button>
        </div>
      </div>
      <p class="tiny muted center" style="margin:18px 0">كل شيء يُحفظ على جهازك فقط. لا يوجد حساب ولا سيرفر ولا مفتاح API داخل الكود.</p>
    </div>`;

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-offline-audio]').addEventListener('click', () => {
    openOfflineSheet(state.lastRead.surah || 1);
  });
  if (isNative()) {
    const st = nativeStatus() || {};
    const pill = el.querySelector('[data-native-state]');
    const next = el.querySelector('[data-native-next]');
    if (pill) {
      const ok = st.exact !== false;
      pill.className = 'pill ' + (ok ? 'ok' : 'gold');
      pill.textContent = ok ? 'شغال' : 'محتاج إذن المنبه الدقيق';
    }
    if (next && st.next) next.textContent = `الأذان القادم: ${st.next}`;
    el.querySelector('[data-test-adhan]')?.addEventListener('click', () => {
      testAdhan(60);
      toast('أقفل التطبيق — الأذان هيشتغل بعد دقيقة');
    });
    el.querySelectorAll('[data-pre]').forEach((b) => b.addEventListener('click', () => {
      const m = Number(b.dataset.pre);
      setNativePrefs({ preMinutes: m });
      el.querySelectorAll('[data-pre]').forEach((x) => x.classList.toggle('on', x === b));
      toast(`تذكير قبل الصلاة بـ${ar(m)} دقيقة`);
    }));
    el.querySelector('[data-perms]')?.addEventListener('click', () => go('#/permissions'));
    el.querySelector('[data-fullscreen]')?.addEventListener('click', () => go('#/permissions'));
    el.querySelector('[data-test-pre]')?.addEventListener('click', () => { testPre(30); toast('التنبيه القبلي بعد ٣٠ ثانية — اقفل الشاشة'); });
    el.querySelector('[data-test-fajr]')?.addEventListener('click', () => { testFajr(30); toast('منبه الفجر بعد ٣٠ ثانية — اقفل الشاشة'); });
    el.querySelector('[data-countdown]')?.addEventListener('click', (e) => {
      const on = !e.currentTarget.classList.contains('on');
      e.currentTarget.classList.toggle('on', on);
      setNativePrefs({ countdown: on });
    });
    el.querySelector('[data-exact]')?.addEventListener('click', () => openExactSettings());
    el.querySelector('[data-notif]')?.addEventListener('click', () => openNotificationSettings());
  }
  el.querySelector('[data-edition]').addEventListener('click', () => {
    openMushafSettings(() => {
      const sub = el.querySelector('[data-edition-sub]');
      if (sub) sub.textContent = editionLabel();
    });
  });
  el.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
    setSetting('theme', b.dataset.theme);
    document.documentElement.dataset.theme = b.dataset.theme;
    el.querySelectorAll('[data-theme]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  el.querySelector('[data-name]').addEventListener('change', (e) => {
    state.name = e.target.value.trim().slice(0, 40);
    save();
    toast('تم الحفظ');
  });
  el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
    state.gender = state.gender === b.dataset.g ? '' : b.dataset.g;
    save();
    el.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', x.dataset.g === state.gender));
    toast(state.gender ? 'تم الحفظ' : 'بدون صيغة محددة');
  }));
  el.querySelector('[data-size]').addEventListener('input', (e) => {
    setSetting('quranSize', Number(e.target.value));
    document.documentElement.style.setProperty('--quran-size', e.target.value + 'px');
  });
  el.querySelector('[data-reciter]').addEventListener('change', (e) => setSetting('reciter', e.target.value));
  el.querySelector('[data-city]').addEventListener('click', () => go('#/prayer'));
  el.querySelector('[data-reminder]').addEventListener('click', async (e) => {
    const on = !s.reminderOn;
    setSetting('reminderOn', on);
    e.currentTarget.classList.toggle('on', on);
    if (on && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* تجاهل */ }
    }
  });
  el.querySelector('[data-salawat]').addEventListener('click', (e) => {
    setSetting('salawatOn', !s.salawatOn);
    e.currentTarget.classList.toggle('on', s.salawatOn);
    toast(s.salawatOn ? 'تشغيل تذكير الصلاة على النبي' : 'إيقاف التذكير');
  });
  el.querySelectorAll('[data-every]').forEach((b) => b.addEventListener('click', () => {
    setSetting('salawatEvery', Number(b.dataset.every));
    el.querySelectorAll('[data-every]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  el.querySelector('[data-about]').addEventListener('click', () => go('#/about'));
  el.querySelector('[data-offline]').addEventListener('click', downloadAll);
  el.querySelector('[data-reset]').addEventListener('click', () => {
    const body = h(`<div class="col" style="gap:14px">
      <p class="small">سيتم حذف النقاط والمحفوظات والتقدّم والإعدادات من هذا الجهاز. لا يمكن التراجع.</p>
      <button class="btn btn-danger btn-block" data-yes>نعم، امسح كل شيء</button></div>`);
    const sh = sheet('تأكيد التصفير', body);
    body.querySelector('[data-yes]').addEventListener('click', () => {
      resetAll();
      sh.close();
      location.hash = '#/home';
      refresh();
      toast('تم التصفير');
    });
  });
}

async function downloadAll() {
  const btn = document.querySelector('[data-offline]');
  const sub = document.querySelector('[data-offline-sub]');
  if (!('caches' in window)) return toast('المتصفح لا يدعم التخزين للأوفلاين');
  const cache = await caches.open('baseera-quran-v2');
  if (btn) btn.disabled = true;
  let done = 0;
  const total = 114;
  for (let n = 1; n <= 114; n++) {
    const url = new URL(`data/quran/${String(n).padStart(3, '0')}.json`, document.baseURI).href;
    try {
      const hit = await cache.match(url);
      if (!hit) {
        const res = await fetch(url);
        if (res.ok) await cache.put(url, res);
      }
    } catch { /* تخطي */ }
    done += 1;
    if (sub) sub.textContent = `جارٍ التحميل… ${done}/${total}`;
  }
  setSetting('lastOfflineAt', Date.now());
  if (btn) btn.disabled = false;
  if (sub) sub.textContent = 'تم تحميل كل السور — التطبيق يعمل الآن بدون إنترنت';
  toast('تم تحميل المصحف كاملاً ✅');
}

/* ====================== عن التطبيق ====================== */
export function renderAbout(el) {
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow"><span class="strong">عن التطبيق</span></div>
      </div>

      <div class="card pad" style="margin-top:14px;text-align:center">
        <span class="brand-mark" style="width:64px;height:64px;border-radius:20px;margin:4px auto 12px">
          <svg viewBox="0 0 24 24" fill="none" stroke="#e6c988" stroke-width="1.6"><path d="M3 12c3-4 6-6 9-6s6 2 9 6c-3 4-6 6-9 6s-6-2-9-6z"/><circle cx="12" cy="12" r="2.4" fill="#e6c988" stroke="none"/></svg>
        </span>
        <h2 style="font-size:20px;font-weight:800">بصيرة</h2>
        <p class="small muted">الإصدار ٢.٠</p>
        <p class="small" style="margin-top:12px;line-height:1.9">
          تطبيق لتدبّر القرآن: مصحف كامل بالرسم العثماني والتفسير الميسر، تلاوات آية بآية،
          استوديو لصناعة مقاطع قصيرة، أذكار ومواقيت صلاة وقبلة وسبحة، وألعاب معرفية.
          يعمل من المتصفح ويُثبَّت على الشاشة الرئيسية، ويحفظ تقدّمك على جهازك فقط.
          القراءة والأذكار والمواقيت تعمل بدون إنترنت، أما التلاوات الصوتية فتحتاج اتصالاً بالشبكة.
        </p>
      </div>

      <div class="card pad" style="margin-top:12px">
        <p class="small muted" style="margin-bottom:6px">تصميم وتطوير</p>
        <p class="strong" style="font-size:16px">أحمد عرفات ممدوح</p>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <a class="btn btn-ghost btn-sm" href="https://github.com/ahmedarafat-ai" target="_blank" rel="noopener">
            ${icon('share', 'icon icon-sm')} GitHub
          </a>
          <a class="btn btn-ghost btn-sm" href="https://www.linkedin.com/in/ahmed-arafat-mamdouh" target="_blank" rel="noopener">
            ${icon('star', 'icon icon-sm')} LinkedIn
          </a>
          <a class="btn btn-ghost btn-sm" href="https://t.me/a_arafat9" target="_blank" rel="noopener">
            ${icon('chat', 'icon icon-sm')} Telegram
          </a>
        </div>
      </div>

      <div class="card pad" style="margin-top:12px">
        <h3 style="font-size:14px;margin-bottom:8px">المصادر</h3>
        <ul class="small" style="line-height:2;color:var(--text-2)">
          <li>نص المصحف والتفسير الميسر: alquran.cloud</li>
          <li>التلاوات آية بآية: everyayah.com</li>
          <li>تسجيلات الأذان: archive.org</li>
          <li>أسماء الله الحسنى: رواية الترمذي</li>
          <li>الخلفيات: مرسومة داخل التطبيق (حرة الاستخدام)</li>
          <li>فيديو خلفية شاشة الأذان: «Kaaba at Night» — Wikimedia Commons، رخصة CC BY 3.0، تصوير Swati</li>
          <li>الخطوط: Amiri و Cairo (رخصة مفتوحة)</li>
          <li>ترميز الفيديو: mp4-muxer (MIT)</li>
        </ul>
      </div>

      <div class="card pad" style="margin-top:12px">
        <h3 style="font-size:14px;margin-bottom:8px">تنبيه</h3>
        <p class="small" style="line-height:1.9;color:var(--text-2)">
          التطبيق أداة مساعدة للقراءة والتدبر، ولا يُغني عن مراجعة أهل العلم في الفتاوى والأحكام.
          الأذكار مأخوذة من السنة، ويُنصح بمراجعة تخريج الأحاديث في مصادرها.
        </p>
      </div>
      <p class="tiny muted center" style="margin:20px 0">© ٢٠٢٦ — جميع الحقوق محفوظة</p>
    </div>`;
  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
}
