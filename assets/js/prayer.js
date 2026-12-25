/* prayer.js — مواقيت الصلاة والقبلة والتاريخ الهجري (حساب فلكي محلي بدون إنترنت) */

const DEG = Math.PI / 180;
const sin = (d) => Math.sin(d * DEG);
const cos = (d) => Math.cos(d * DEG);
const tan = (d) => Math.tan(d * DEG);
const arcsin = (x) => Math.asin(x) / DEG;
const arccos = (x) => Math.acos(x) / DEG;
const arctan2 = (y, x) => Math.atan2(y, x) / DEG;
const fixHour = (h) => ((h % 24) + 24) % 24;

/* ---------- المدن ---------- */
export const CITIES = [
  { id: 'cairo', name: 'القاهرة', lat: 30.0444, lng: 31.2357 },
  { id: 'giza', name: 'الجيزة', lat: 30.0131, lng: 31.2089 },
  { id: 'alex', name: 'الإسكندرية', lat: 31.2001, lng: 29.9187 },
  { id: 'benisuef', name: 'بني سويف', lat: 29.0661, lng: 31.0994 },
  { id: 'minya', name: 'المنيا', lat: 28.1099, lng: 30.7503 },
  { id: 'asyut', name: 'أسيوط', lat: 27.1809, lng: 31.1837 },
  { id: 'sohag', name: 'سوهاج', lat: 26.5591, lng: 31.6957 },
  { id: 'qena', name: 'قنا', lat: 26.1551, lng: 32.7160 },
  { id: 'luxor', name: 'الأقصر', lat: 25.6872, lng: 32.6396 },
  { id: 'aswan', name: 'أسوان', lat: 24.0889, lng: 32.8998 },
  { id: 'fayoum', name: 'الفيوم', lat: 29.3084, lng: 30.8428 },
  { id: 'mansoura', name: 'المنصورة', lat: 31.0409, lng: 31.3785 },
  { id: 'tanta', name: 'طنطا', lat: 30.7865, lng: 31.0004 },
  { id: 'zagazig', name: 'الزقازيق', lat: 30.5877, lng: 31.5020 },
  { id: 'damietta', name: 'دمياط', lat: 31.4165, lng: 31.8133 },
  { id: 'portsaid', name: 'بورسعيد', lat: 31.2653, lng: 32.3019 },
  { id: 'ismailia', name: 'الإسماعيلية', lat: 30.5965, lng: 32.2715 },
  { id: 'suez', name: 'السويس', lat: 29.9668, lng: 32.5498 },
  { id: 'kafrelsheikh', name: 'كفر الشيخ', lat: 31.1107, lng: 30.9388 },
  { id: 'damanhour', name: 'دمنهور', lat: 31.0341, lng: 30.4682 },
  { id: 'shebin', name: 'شبين الكوم', lat: 30.5503, lng: 31.0090 },
  { id: 'banha', name: 'بنها', lat: 30.4660, lng: 31.1848 },
  { id: 'matrouh', name: 'مرسى مطروح', lat: 31.3543, lng: 27.2373 },
  { id: 'hurghada', name: 'الغردقة', lat: 27.2579, lng: 33.8116 },
  { id: 'sharm', name: 'شرم الشيخ', lat: 27.9158, lng: 34.3300 },
  { id: 'makkah', name: 'مكة المكرمة', lat: 21.4225, lng: 39.8262 },
  { id: 'madinah', name: 'المدينة المنورة', lat: 24.4672, lng: 39.6111 },
  { id: 'riyadh', name: 'الرياض', lat: 24.7136, lng: 46.6753 },
  { id: 'jeddah', name: 'جدة', lat: 21.4858, lng: 39.1925 },
  { id: 'doha', name: 'الدوحة', lat: 25.2854, lng: 51.5310 },
  { id: 'dubai', name: 'دبي', lat: 25.2048, lng: 55.2708 },
  { id: 'kuwait', name: 'الكويت', lat: 29.3759, lng: 47.9774 },
  { id: 'manama', name: 'المنامة', lat: 26.2285, lng: 50.5860 },
  { id: 'muscat', name: 'مسقط', lat: 23.5880, lng: 58.3829 },
  { id: 'amman', name: 'عمّان', lat: 31.9454, lng: 35.9284 },
  { id: 'beirut', name: 'بيروت', lat: 33.8938, lng: 35.5018 },
  { id: 'damascus', name: 'دمشق', lat: 33.5138, lng: 36.2765 },
  { id: 'baghdad', name: 'بغداد', lat: 33.3152, lng: 44.3661 },
  { id: 'khartoum', name: 'الخرطوم', lat: 15.5007, lng: 32.5599 },
  { id: 'tunis', name: 'تونس', lat: 36.8065, lng: 10.1815 },
  { id: 'algiers', name: 'الجزائر', lat: 36.7538, lng: 3.0588 },
  { id: 'rabat', name: 'الرباط', lat: 34.0209, lng: -6.8416 },
  { id: 'tripoli', name: 'طرابلس', lat: 32.8872, lng: 13.1913 },
  { id: 'istanbul', name: 'إستانبول', lat: 41.0082, lng: 28.9784 },
  { id: 'london', name: 'لندن', lat: 51.5074, lng: -0.1278 },
];

export const METHODS = [
  { id: 'egypt', name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  { id: 'mwl', name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  { id: 'umm', name: 'أم القرى (مكة المكرمة)', fajr: 18.5, isha: 0, ishaMinutes: 90 },
  { id: 'karachi', name: 'جامعة العلوم الإسلامية بكراتشي', fajr: 18, isha: 18 },
  { id: 'dubai', name: 'الإمارات (دبي)', fajr: 18.2, isha: 18.2 },
  { id: 'turkey', name: 'تركيا (ديانت)', fajr: 18, isha: 17 },
  { id: 'isna', name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 },
];

export const PRAYERS = [
  { id: 'fajr', name: 'الفجر', icon: 'sunrise' },
  { id: 'sunrise', name: 'الشروق', icon: 'sun' },
  { id: 'dhuhr', name: 'الظهر', icon: 'sun' },
  { id: 'asr', name: 'العصر', icon: 'sunset' },
  { id: 'maghrib', name: 'المغرب', icon: 'sunset' },
  { id: 'isha', name: 'العشاء', icon: 'moon' },
];

export function cityById(id) {
  return CITIES.find((c) => c.id === id) || CITIES[0];
}

export function methodById(id) {
  return METHODS.find((m) => m.id === id) || METHODS[0];
}

/* ---------- الحساب الفلكي ---------- */
function julianDay(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * D) % 360;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) % 360;
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(arctan2(cos(e) * sin(L), cos(L)) / 15);
  const eqTime = q / 15 - RA;
  const decl = arcsin(sin(e) * sin(L));
  return { decl, eqTime };
}

function tAngle(angle, lat, decl) {
  const num = -sin(angle) - sin(lat) * sin(decl);
  const den = cos(lat) * cos(decl);
  const x = num / den;
  if (!isFinite(x) || x > 1 || x < -1) return null;
  return arccos(x) / 15;
}

function asrAngle(factor, lat, decl) {
  // زاوية العصر: ظل المثل بمقدار (factor + ظل فرق الميل)
  const angle = Math.atan(1 / (factor + tan(Math.abs(lat - decl)))) / DEG;
  const num = sin(angle) - sin(lat) * sin(decl);
  const den = cos(lat) * cos(decl);
  const x = num / den;
  if (!isFinite(x) || x > 1 || x < -1) return null;
  return arccos(x) / 15;
}

/**
 * يحسب مواقيت الصلاة ليوم محلي معين
 * @param {Date} date
 * @param {{lat:number,lng:number}} loc
 * @param {{fajr:number,isha:number,ishaMinutes?:number}} method
 * @returns {Record<string, Date>} التواريخ المحلية لكل وقت
 */
export function prayerTimes(date, loc, method) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julianDay(y, m, d) - loc.lng / (15 * 24);
  const { decl, eqTime } = sunPosition(jd);
  const dhuhrH = fixHour(12 - eqTime) + tz - loc.lng / 15;
  const lat = loc.lat;

  const tSun = tAngle(0.833, lat, decl);
  const tFajr = tAngle(method.fajr, lat, decl);
  const tIsha = method.isha ? tAngle(method.isha, lat, decl) : null;
  const tAsr = asrAngle(1, lat, decl);

  const out = {};
  const toDate = (hours) => {
    if (hours == null || !isFinite(hours)) return null;
    const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
    dt.setMinutes(Math.round(hours * 60));
    return dt;
  };

  out.dhuhr = toDate(dhuhrH);
  out.sunrise = tSun != null ? toDate(dhuhrH - tSun) : toDate(dhuhrH - 6);
  out.maghrib = tSun != null ? toDate(dhuhrH + tSun) : toDate(dhuhrH + 6);
  out.asr = tAsr != null ? toDate(dhuhrH + tAsr) : toDate(dhuhrH + 3.5);
  if (tFajr != null) out.fajr = toDate(dhuhrH - tFajr);
  else out.fajr = toDate(dhuhrH - 1.5);
  if (tIsha != null) out.isha = toDate(dhuhrH + tIsha);
  else if (method.ishaMinutes) out.isha = new Date(out.maghrib.getTime() + method.ishaMinutes * 60000);
  else out.isha = toDate(dhuhrH + 1.5);

  return out;
}

/** المواقيت القادمة والوقت المتبقي */
export function nextPrayer(now, loc, method) {
  const today = prayerTimes(now, loc, method);
  const order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const id of order) {
    const t = today[id];
    if (t && t > now) return { id, time: t, today, isTomorrow: false };
  }
  const tomorrow = new Date(now.getTime() + 86400000);
  const t2 = prayerTimes(tomorrow, loc, method);
  return { id: 'fajr', time: t2.fajr, today, isTomorrow: true, tomorrow: t2 };
}

/** التاريخ الهجري */
export function hijriDate(date = new Date()) {
  try {
    const fmt = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', {
      day: 'numeric', month: 'long', year: 'numeric',
    });
    return fmt.format(date).replace('هـ', 'هـ');
  } catch {
    return '';
  }
}

/** اليوم بالعربية */
export function weekdayAr(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(date);
  } catch {
    return '';
  }
}

/** اتجاه القبلة بالدرجات من الشمال */
export function qiblaBearing(lat, lng) {
  const kLat = 21.4225;
  const kLng = 39.8262;
  const dLng = kLng - lng;
  const y = sin(dLng);
  const x = cos(lat) * tan(kLat) - sin(lat) * cos(dLng);
  return (arctan2(y, x) + 360) % 360;
}

/** المسافة بالكيلومترات إلى مكة */
export function distanceToKaaba(lat, lng) {
  const R = 6371;
  const dLat = (21.4225 - lat) * DEG;
  const dLng = (39.8262 - lng) * DEG;
  const a = sin(dLat / 2) ** 2 + cos(lat) * cos(21.4225) * sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
