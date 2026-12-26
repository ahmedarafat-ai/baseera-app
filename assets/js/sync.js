/* sync.js — حساب اختياري ومزامنة مع الباك إند (التطبيق يفضل شغال أوفلاين بدون أي حساب) */

import { state, save } from './store.js';
import { esc, icon, ar, toast, h, sheet } from './ui.js';

const DEFAULT_API = ''; // مثال: 'https://baseera-api.up.railway.app'
const LS_ACCOUNT = 'baseera.account.v1';
const LS_QUEUE = 'baseera.syncq.v1';

function readAccount() {
  try {
    const raw = localStorage.getItem(LS_ACCOUNT);
    if (!raw) return null;
    const acc = JSON.parse(raw);
    return acc && acc.token ? acc : null;
  } catch { return null; }
}

function writeAccount(acc) {
  try {
    if (acc) localStorage.setItem(LS_ACCOUNT, JSON.stringify(acc));
    else localStorage.removeItem(LS_ACCOUNT);
  } catch { /* تجاهل */ }
}

export function account() { return readAccount(); }
export function isSignedIn() { return !!readAccount(); }
export function apiBase() { return (readAccount()?.apiBase || DEFAULT_API || '').replace(/\/$/, ''); }

async function api(path, { method = 'GET', body, token, base } = {}) {
  const root = (base || apiBase()).replace(/\/$/, '');
  if (!root) throw new Error('مفيش عنوان للسيرفر — اكتبه في الإعدادات');
  const res = await fetch(root + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || `خطأ ${res.status}`;
    const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    err.status = res.status;
    throw err;
  }
  return data;
}

/** يبني نسخة نظيفة من الحالة للإرسال (بدون التوكنات) */
function snapshot() {
  const copy = JSON.parse(JSON.stringify(state));
  return copy;
}

/** يطبّق حالة قادمة من السيرفر على الحالة المحلية */
function applyRemote(remote) {
  if (!remote || typeof remote !== 'object') return;
  Object.keys(remote).forEach((k) => { state[k] = remote[k]; });
  save();
}

export async function signup(base, email, password, name) {
  const out = await api('/v1/auth/signup', { method: 'POST', base, body: { email, password, name } });
  writeAccount({ base: base.replace(/\/$/, ''), token: out.token, email: out.user.email, name: out.user.name, at: Date.now() });
  await pushState();
  return out.user;
}

export async function login(base, email, password) {
  const out = await api('/v1/auth/login', { method: 'POST', base, body: { email, password } });
  writeAccount({ base: base.replace(/\/$/, ''), token: out.token, email: out.user.email, name: out.user.name, at: Date.now() });
  return out.user;
}

export function logout() {
  writeAccount(null);
}

export async function forgot(base, email) {
  return api('/v1/auth/forgot', { method: 'POST', base, body: { email } });
}

export async function resetPassword(base, token, newPassword) {
  return api('/v1/auth/reset', { method: 'POST', base, body: { token, newPassword } });
}

/** يرفع الحالة الحالية للسيرفر */
export async function pushState() {
  const acc = readAccount();
  if (!acc) return null;
  const out = await api('/v1/state', { method: 'PUT', token: acc.token, body: { data: snapshot() } });
  acc.lastSyncAt = Date.now();
  acc.version = out.version;
  writeAccount(acc);
  return out;
}

/** ينزّل حالة السيرفر ويطبّقها */
export async function pullState({ force = false } = {}) {
  const acc = readAccount();
  if (!acc) return null;
  const out = await api('/v1/state', { token: acc.token });
  const hasServerData = out && out.data && Object.keys(out.data).length > 0;
  if (hasServerData && (force || !state.onboarded || confirmMerge())) {
    applyRemote(out.data);
  }
  acc.lastSyncAt = Date.now();
  acc.version = out.version;
  writeAccount(acc);
  return out;
}

function confirmMerge() {
  // لو الجهاز فيه بيانات بالفعل، نسأل قبل الاستبدال
  return window.confirm('السيرفر فيه بيانات محفوظة. تحب تنزّلها وتحل محل اللي على الجهاز؟');
}

/* ---------- مزامنة تلقائية مؤجّلة ---------- */
let timer = null;
let busy = false;

export function schedulePush(delay = 6000) {
  if (!isSignedIn()) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (busy || !navigator.onLine) return;
    busy = true;
    try {
      await pushState();
    } catch (e) {
      console.warn('مزامنة مؤجلة', e.message);
    } finally {
      busy = false;
    }
  }, delay);
}

window.addEventListener('online', () => schedulePush(1500));

/* ---------- شاشة الحساب ---------- */
export function openAccountSheet() {
  const acc = readAccount();
  const base = (acc && acc.base) || DEFAULT_API || '';
  const body = h(`<div class="col" style="gap:12px">
    ${acc ? `
      <div class="card pad" style="margin:0">
        <div class="row" style="gap:10px">
          <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('shield', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">${esc(acc.email)}</div>
            <div class="sr-sub">متصل${acc.lastSyncAt ? ` • آخر مزامنة ${new Date(acc.lastSyncAt).toLocaleString('ar-EG')}` : ''}</div>
          </div>
        </div>
      </div>
      <button class="btn btn-primary btn-block" data-sync>${icon('refresh', 'icon icon-sm')} مزامنة الآن</button>
      <button class="btn btn-ghost btn-block" data-pull>تنزيل نسخة السيرفر</button>
      <button class="btn btn-ghost btn-block" data-out>تسجيل الخروج</button>
      <p class="tiny muted" style="line-height:1.8">الخروج مش بيمسح حاجة من جهازك. بياناتك تفضل هنا زي ما هي، والسيرفر بيفضل محتفظ بنسخة.</p>
    ` : `
      <div class="field">
        <label>عنوان السيرفر</label>
        <input class="input" data-base value="${esc(base)}" placeholder="https://your-api.up.railway.app" dir="ltr">
      </div>
      <div class="field">
        <label>البريد</label>
        <input class="input" data-email type="email" dir="ltr" placeholder="you@example.com">
      </div>
      <div class="field">
        <label>كلمة المرور (٨ حروف على الأقل)</label>
        <input class="input" data-pass type="password" dir="ltr">
      </div>
      <div class="field">
        <label>اسمك (اختياري)</label>
        <input class="input" data-name value="${esc(state.name || '')}">
      </div>
      <button class="btn btn-primary btn-block" data-in>دخول</button>
      <button class="btn btn-ghost btn-block" data-up>إنشاء حساب جديد</button>
      <button class="btn btn-ghost btn-block" data-forgot>نسيت كلمة المرور</button>
      <p class="tiny muted" style="line-height:1.8">الحساب اختياري تماماً. التطبيق شغال أوفلاين بدون أي حساب — الحساب بس بيخلّي تقدّمك يوصلك على أي جهاز.</p>
    `}
  </div>`);
  const sh = sheet(acc ? 'حسابك' : 'حساب بصيرة', body);

  const val = (sel) => body.querySelector(sel)?.value?.trim() || '';

  if (acc) {
    body.querySelector('[data-sync]').addEventListener('click', async () => {
      try { await pushState(); toast('تمت المزامنة'); sh.close(); }
      catch (e) { toast(e.message); }
    });
    body.querySelector('[data-pull]').addEventListener('click', async () => {
      try { await pullState({ force: true }); toast('تم تنزيل نسخة السيرفر'); sh.close(); }
      catch (e) { toast(e.message); }
    });
    body.querySelector('[data-out]').addEventListener('click', () => {
      logout(); sh.close(); toast('تم تسجيل الخروج — بياناتك على جهازك زي ما هي');
    });
    return;
  }

  const baseVal = () => val('[data-base]');
  body.querySelector('[data-in]').addEventListener('click', async () => {
    try {
      await login(baseVal(), val('[data-email]'), val('[data-pass]'));
      toast('تم تسجيل الدخول');
      sh.close();
      await pullState();
    } catch (e) { toast(e.message); }
  });
  body.querySelector('[data-up]').addEventListener('click', async () => {
    try {
      await signup(baseVal(), val('[data-email]'), val('[data-pass]'), val('[data-name]'));
      toast('تم إنشاء الحساب وحفظ بياناتك');
      sh.close();
    } catch (e) { toast(e.message); }
  });
  body.querySelector('[data-forgot]').addEventListener('click', async () => {
    const email = val('[data-email]');
    if (!email) { toast('اكتب بريدك الأول'); return; }
    try {
      await forgot(baseVal(), email);
      toast('لو البريد مسجّل هيوصلك رمز — لو مفيش بريد مضبوط على السيرفر، الرمز بيظهر في لوج السيرفر', 6000);
    } catch (e) { toast(e.message); }
  });
}
