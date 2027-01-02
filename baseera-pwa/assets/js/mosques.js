/* mosques.js — المساجد القريبة عبر OpenStreetMap Overpass (بدون أي مفتاح) */

import { go } from './router.js';
import { esc, icon, ar, toast, h } from './ui.js';
import { state } from './store.js';
import { cityById } from './prayer.js';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const CACHE_KEY = 'baseera.mosques.v1';
const RADII = [1, 2, 5, 10];

function haversine(aLat, aLon, bLat, bLon) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function fmtDist(km) {
  if (km < 1) return `${ar(Math.round(km * 1000))} متر`;
  return `${ar(km.toFixed(1))} كم`;
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

function writeCache(obj) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(obj)); } catch { /* تجاهل */ }
}

async function overpass(query) {
  let lastErr = null;
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) { lastErr = new Error(`HTTP ${res.status}`); continue; }
      return await res.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('تعذر الاتصال بخدمة الخرائط');
}

function mosqueName(tags) {
  return tags['name:ar'] || tags.name || tags['name:en'] || 'مسجد';
}

export function renderMosques(el) {
  const city = cityById(state.settings.city);
  let radius = 2;
  let origin = null;      // {lat, lon, label, exact:bool}
  let busy = false;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">المساجد القريبة</span>
          <span class="tiny muted">بيانات OpenStreetMap</span>
        </div>
        <button class="icon-btn" data-refresh aria-label="تحديث">${icon('refresh')}</button>
      </div>

      <div class="row wrap-gap" style="gap:6px;margin-top:14px" data-radii>
        ${RADII.map((r) => `<button class="chip ${r === radius ? 'on' : ''}" data-r="${r}">${ar(r)} كم</button>`).join('')}
      </div>

      <p class="tiny muted" style="margin-top:10px" data-status>جارٍ تحديد موقعك…</p>
      <div class="col" style="gap:8px;margin-top:6px" data-list></div>

      <div class="card pad" style="margin-top:18px">
        <div class="row" style="gap:8px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('info', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">عن البيانات</div>
            <div class="sr-sub" style="line-height:1.8">المساجد تُقرأ من خرائط OpenStreetMap المفتوحة عبر خدمة Overpass، بلا حساب ولا مفتاح. تحتاج إنترنت، وقد لا تكون كل المساجد مسجّلة هناك. الموقع لا يُرسل لأي جهة غير الخريطة نفسها، ولا يُحفظ إلا على جهازك.</div>
          </div>
        </div>
      </div>
    </div>`;

  const listEl = el.querySelector('[data-list]');
  const statusEl = el.querySelector('[data-status]');

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-refresh]').addEventListener('click', () => locateAndLoad(true));
  el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
    radius = Number(b.dataset.r);
    el.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b));
    load();
  }));

  function setStatus(text) { statusEl.textContent = text; }

  function renderList(items) {
    if (!items.length) {
      listEl.innerHTML = `<div class="empty">${icon('mosque', 'icon')}<p>لا توجد مساجد مسجّلة في هذه المسافة</p><p class="tiny">جرّب توسيع النطاق أو تحديث الموقع</p></div>`;
      return;
    }
    listEl.innerHTML = items.map((m, i) => `<div class="card pad" style="margin:0">
      <div class="row between" style="gap:10px;align-items:flex-start">
        <div class="row" style="gap:10px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('mosque', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">${esc(m.name)}</div>
            <div class="sr-sub">${ar(i + 1)} • ${fmtDist(m.km)}${m.area ? ` • ${esc(m.area)}` : ''}</div>
          </div>
        </div>
        <span class="chip">${fmtDist(m.km)}</span>
      </div>
      <div class="row" style="gap:8px;margin-top:10px">
        <a class="btn btn-ghost btn-sm grow" href="https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lon}#map=18/${m.lat}/${m.lon}" target="_blank" rel="noopener">${icon('pin', 'icon icon-sm')} الخريطة</a>
        <a class="btn btn-primary btn-sm grow" href="https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lon}" target="_blank" rel="noopener">${icon('compass', 'icon icon-sm')} الاتجاهات</a>
      </div>
    </div>`).join('');
  }

  async function load() {
    if (busy || !origin) return;
    busy = true;
    setStatus('جارٍ البحث عن المساجد…');
    const query = `[out:json][timeout:25];
      nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radius * 1000},${origin.lat},${origin.lon});
      out center 80;`;
    try {
      const data = await overpass(query);
      const items = (data.elements || [])
        .map((e) => {
          const lat = e.lat != null ? e.lat : e.center && e.center.lat;
          const lon = e.lon != null ? e.lon : e.center && e.center.lon;
          if (lat == null || lon == null) return null;
          return {
            name: mosqueName(e.tags || {}),
            area: (e.tags || {})['addr:street'] || (e.tags || {})['addr:district'] || '',
            lat, lon, km: haversine(origin.lat, origin.lon, lat, lon),
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.km - b.km)
        .slice(0, 30);
      writeCache({ at: Date.now(), lat: origin.lat, lon: origin.lon, radius, items });
      setStatus(`${ar(items.length)} مسجداً داخل ${ar(radius)} كم — ${origin.exact ? 'حسب موقعك الحالي' : `حول ${city.name} (تقديري)`}`);
      renderList(items);
    } catch (e) {
      const cached = readCache();
      if (cached && cached.items && cached.items.length) {
        setStatus('تعذر الاتصال بالخرائط — نعرض آخر نتيجة محفوظة على جهازك');
        renderList(cached.items);
      } else {
        setStatus('تعذر الاتصال بخدمة الخرائط. تحقّق من الإنترنت ثم اضغط تحديث.');
        listEl.innerHTML = `<div class="empty">${icon('info', 'icon')}<p>لا توجد نتائج محفوظة</p><p class="tiny">هذه الميزة تحتاج إنترنت</p></div>`;
      }
    } finally {
      busy = false;
    }
  }

  function useCity() {
    origin = { lat: city.lat, lon: city.lng, exact: false };
    const cached = readCache();
    if (cached && cached.items && cached.items.length && Math.abs(cached.lat - city.lat) < 0.6) {
      setStatus(`موقعك غير متاح — آخر نتيجة محفوظة حول ${city.name}`);
      renderList(cached.items);
      return;
    }
    load();
  }

  function locateAndLoad(force) {
    const cached = !force && readCache();
    if (cached && cached.items && Date.now() - cached.at < 1000 * 60 * 60 * 6) {
      origin = { lat: cached.lat, lon: cached.lon, exact: true };
      radius = cached.radius || radius;
      setStatus(`${ar(cached.items.length)} مسجداً داخل ${ar(radius)} كم (محفوظة من زيارتك السابقة)`);
      renderList(cached.items);
    }
    if (!navigator.geolocation) {
      setStatus('جهازك لا يدعم تحديد الموقع');
      useCity();
      return;
    }
    setStatus('جارٍ تحديد موقعك…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        origin = { lat: pos.coords.latitude, lon: pos.coords.longitude, exact: true };
        load();
      },
      () => {
        setStatus('لم يُسمح بالوصول إلى موقعك — نعرض المساجد حول مدينتك');
        useCity();
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 },
    );
  }

  locateAndLoad(false);
}
