/* splash.js — شاشة الدخول: العين تُرسم ثم يظهر الاسم، ثم تُطوى الشاشة على التطبيق */

let removed = false;

export function mountSplash() {
  const el = document.getElementById('splash');
  if (!el || removed) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hold = reduce ? 220 : 2500;
  let timer = 0;

  const finish = () => {
    if (removed) return;
    removed = true;
    clearTimeout(timer);
    el.classList.add('out');
    el.setAttribute('aria-hidden', 'true');
    setTimeout(() => el.remove(), 460);
  };

  el.addEventListener('pointerdown', finish, { once: true });
  el.addEventListener('wheel', finish, { once: true, passive: true });
  window.addEventListener('keydown', finish, { once: true });
  timer = setTimeout(finish, hold);

  // لو المتصفح لا يدعم الحركات، أخفِ الشاشة فوراً
  if (reduce) setTimeout(finish, 260);
}
