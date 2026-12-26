/* router.js — موجّه بسيط يعتمد على الهاش (يعمل على GitHub Pages بلا سيرفر) */

let renderer = null;

export function setRenderer(fn) {
  renderer = fn;
}

export function refresh() {
  if (renderer) renderer();
}

/** الانتقال إلى مسار داخلي */
export function go(hash, { replace = false } = {}) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (location.hash === target) {
    refresh();
    return;
  }
  if (replace) {
    const url = new URL(location.href);
    url.hash = target;
    history.replaceState(null, '', url);
    refresh();
  } else {
    location.hash = target;
  }
}

/** قراءة المسار الحالي: #/name/a/b?x=1 */
export function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart || '');
  return { name: parts[0] || 'home', parts: parts.slice(1), params };
}

export function q(name, def = '') {
  const v = route().params.get(name);
  return v == null ? def : v;
}

export function back() {
  if (history.length > 1) history.back();
  else go('#/home');
}
