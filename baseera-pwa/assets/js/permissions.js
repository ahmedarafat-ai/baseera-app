/* permissions.js — شاشة «صلاحيات التشغيل»: كل ما يحتاجه الأذان في مكان واحد */

import { esc, icon, ar, toast } from './ui.js';
import { native } from './native.js';

/** تعريف الصلاحيات مع مسارها في النظام إن لم يوجد زر مباشر */
const ITEMS = [
  {
    key: 'notif',
    title: 'الإشعارات',
    why: 'بدونها لا يظهر تنبيه الصلاة ولا الأذان.',
    path: 'الإعدادات ← التطبيقات ← بصيرة ← الإشعارات ← اسمح',
  },
  {
    key: 'exact',
    title: 'المنبهات الدقيقة',
    why: 'حتى يضرب الأذان في وقته بالثانية، لا متأخراً.',
    path: 'الإعدادات ← التطبيقات ← بصيرة ← المنبهات والتذكيرات',
  },
  {
    key: 'fullScreen',
    title: 'إشعارات الشاشة الكاملة',
    why: 'هي التي تُظهر صفحة الأذان والشاشة مقفولة.',
    path: 'الإعدادات ← التطبيقات ← بصيرة ← الوصول الخاص ← إشعارات الشاشة الكاملة',
    sdk34: true,
  },
  {
    key: 'battery',
    title: 'البطارية بدون قيود',
    why: 'يمنع النظام من قتل التطبيق قبل وقت الصلاة.',
    path: 'الإعدادات ← البطارية ← توفير طاقة التطبيقات ← بصيرة ← بدون قيود',
  },
  {
    key: 'overlay',
    title: 'العرض فوق التطبيقات',
    why: 'تسمح لصفحة الأذان بالظهور فوق أي شاشة.',
    path: 'الإعدادات ← التطبيقات ← بصيرة ← الأذونات ← العرض فوق التطبيقات',
  },
  {
    key: 'autostart',
    title: 'التشغيل التلقائي (شاومي)',
    why: 'يمنع MIUI من إيقاف التطبيق بعد إعادة التشغيل.',
    path: 'الإعدادات ← التطبيقات ← إدارة التطبيقات ← بصيرة ← التنزيل التلقائي',
    manual: true,
  },
];

function app() {
  return native();
}

export function permState() {
  const a = app();
  if (!a || typeof a.permState !== 'function') return null;
  try { return JSON.parse(a.permState()); } catch { return null; }
}

/** ملخّص قصير يُستخدم في بطاقة الأذان */
export function permSummary() {
  const st = permState();
  if (!st) return null;
  const auto = st.autostart === 1;
  const keys = ['notif', 'exact', 'fullScreen', 'battery', 'overlay'];
  const total = keys.length + (st.autostart === -1 ? 1 : 0);
  let ok = keys.filter((k) => st[k]).length + (auto ? 1 : 0);
  return { ok, total, missing: keys.filter((k) => !st[k]) };
}

export async function renderPermissions(el) {
  const a = app();
  if (!a || typeof a.permState !== 'function') {
    el.innerHTML = `<div class="wrap fade-in"><div class="card pad" style="margin-top:20px">
      <p class="small">هذه الشاشة تعمل داخل تطبيق أندرويد فقط. في المتصفح لا توجد صلاحيات خلفية.</p>
      <a class="btn btn-ghost btn-sm" href="#/home" style="margin-top:10px">رجوع</a>
    </div></div>`;
    return;
  }

  const draw = () => {
    const st = permState() || {};
    const sdk = Number(st.sdk || 0);
    const items = ITEMS.filter((it) => !(it.sdk34 && sdk < 34));
    const checkable = items.filter((it) => !it.manual);
    const okCount = checkable.filter((it) => st[it.key]).length;
    const manualOk = st.autostart === 1;
    const total = items.length;
    const done = okCount + (manualOk ? 1 : 0);
    const allGreen = done >= total;

    el.innerHTML = `<div class="wrap fade-in">
      <div class="page-head">
        <h1 class="page-title">صلاحيات التشغيل</h1>
        <p class="page-sub">كل ما يحتاجه الأذان ليعمل والتطبيق مقفول</p>
      </div>

      <div class="card pad" style="margin-top:12px">
        <div class="row between">
          <span class="strong">${allGreen ? 'كل الصلاحيات جاهزة' : `${ar(done)} من ${ar(total)}`}</span>
          <span class="pill ${allGreen ? 'ok' : ''}">${allGreen ? 'تم' : 'ناقص'}</span>
        </div>
        <div class="progress" style="margin-top:10px"><i style="width:${Math.round((done / total) * 100)}%"></i></div>
        <p class="tiny muted" style="margin-top:8px;line-height:1.7">
          ${allGreen ? 'الأذان سيعمل في وقته وصفحته ستظهر والشاشة مقفولة.' : 'افتح كل بند واسمح له. التطبيق يعيد الفحص تلقائياً لما ترجع.'}
        </p>
      </div>

      ${items.map((it) => {
        const isManual = !!it.manual;
        const ok = isManual ? st[it.key] === 1 : !!st[it.key];
        return `<div class="card pad" style="margin-top:10px">
          <div class="row between" style="gap:10px">
            <div class="col" style="gap:2px">
              <span class="strong" style="font-size:14px">${esc(it.title)}</span>
              <span class="small muted" style="line-height:1.6">${esc(it.why)}</span>
            </div>
            <span class="perm-tick ${ok ? 'ok' : ''}">${ok ? icon('check', 'icon icon-sm') : ''}</span>
          </div>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn btn-soft btn-sm" data-perm="${it.key}">${ok ? 'مراجعة' : 'فتح'}</button>
            ${isManual ? `<button class="btn btn-ghost btn-sm" data-perm-done="${it.key}">تم بالفعل</button>` : ''}
          </div>
          <p class="tiny muted" style="margin-top:8px;line-height:1.7">${esc(it.path)}</p>
        </div>`;
      }).join('')}

      <p class="tiny muted center" style="margin:16px 0">
        لو بند مش لاقي له صفحة، الزر بيفتح صفحة التطبيق نفسها — دوّر على الاسم اللي مكتوب تحته.
      </p>
    </div>`;

    el.querySelectorAll('[data-perm]').forEach((b) => b.addEventListener('click', () => {
      try { a.openPerm(b.dataset.perm); } catch { toast('تعذر فتح الصفحة'); }
    }));
    el.querySelectorAll('[data-perm-done]').forEach((b) => b.addEventListener('click', () => {
      toast('تم — الفحص يتحدث لما ترجع للتطبيق');
    }));
  };

  draw();

  const onBack = () => { if (!document.hidden) draw(); };
  document.addEventListener('visibilitychange', onBack);
  window.addEventListener('focus', onBack);
  const stop = () => {
    document.removeEventListener('visibilitychange', onBack);
    window.removeEventListener('focus', onBack);
    window.removeEventListener('hashchange', stop);
  };
  window.addEventListener('hashchange', stop, { once: true });
}
