/* tasmee3-compare.js — مقارنة التسميع بنص الآية (منطق خالص، بلا واجهة) */

/** يهرّب التشكيل والعلامات القرآنية ويوحّد الحروف */
export function normalizeArabic(input) {
  if (!input) return '';
  let s = String(input);
  // علامات التشكيل والتطويل والوقف والرموز القرآنية
  s = s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  // الأرقام والرموز
  s = s.replace(/[٠-٩0-9]/g, ' ');
  s = s.replace(/[^\u0621-\u064A\s]/g, ' ');
  // توحيد الألف والياء والهاء والهمزات
  s = s.replace(/[أإآٱ]/g, 'ا');
  s = s.replace(/ى/g, 'ي');
  s = s.replace(/ؤ/g, 'و');
  s = s.replace(/ئ/g, 'ي');
  s = s.replace(/ة/g, 'ه');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

export function words(input) {
  const n = normalizeArabic(input);
  return n ? n.split(' ') : [];
}

/**
 * محاذاة كلمة بكلمة بين المتوقع والمسموع (Levenshtein على الكلمات)
 * @returns {{items: Array<{word: string, status: 'ok'|'missing'|'wrong', heard?: string}>, matches: number, subs: number, total: number, score: number}}
 */
export function align(expectedText, heardText) {
  const a = words(expectedText);
  const b = words(heardText);
  const n = a.length;
  const m = b.length;
  const total = n;

  if (!n) return { items: [], matches: 0, subs: 0, total: 0, score: 0 };
  if (!m) {
    return {
      items: a.map((w) => ({ word: w, status: 'missing' })),
      matches: 0, subs: 0, total, score: 0,
    };
  }

  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i += 1) dp[i][0] = i;
  for (let j = 0; j <= m; j += 1) dp[0][j] = j;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }

  // تتبّع المسار للخلف
  const ops = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      ops.push({ type: a[i - 1] === b[j - 1] ? 'ok' : 'sub', word: a[i - 1], heard: b[j - 1] });
      i -= 1; j -= 1;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      ops.push({ type: 'missing', word: a[i - 1] });
      i -= 1;
    } else {
      ops.push({ type: 'extra', word: b[j - 1] });
      j -= 1;
    }
  }
  ops.reverse();

  const items = [];
  let matches = 0;
  let subs = 0;
  for (let k = 0; k < ops.length; k += 1) {
    const op = ops[k];
    if (op.type === 'ok') { matches += 1; items.push({ word: op.word, status: 'ok' }); continue; }
    if (op.type === 'sub') { subs += 1; items.push({ word: op.word, status: 'wrong', heard: op.heard }); continue; }
    if (op.type === 'missing') {
      // لو بعدها كلمة مسموعة زيادة، نعتبرها إبدالاً بدل حذف + زيادة
      const next = ops[k + 1];
      if (next && next.type === 'extra') {
        subs += 1;
        items.push({ word: op.word, status: 'wrong', heard: next.word });
        k += 1;
      } else {
        items.push({ word: op.word, status: 'missing' });
      }
    }
  }

  const score = total ? Math.round(((matches + subs * 0.5) / total) * 100) : 0;
  return { items, matches, subs, total, score };
}

/** ملخص عربي قصير للنتيجة */
export function verdict(score, total) {
  if (!total) return { text: 'لم يُسمع شيء', tone: 'warn' };
  if (score >= 95) return { text: 'تسميع متقن ما شاء الله', tone: 'good' };
  if (score >= 85) return { text: 'جيد جداً — أخطاء قليلة', tone: 'good' };
  if (score >= 70) return { text: 'جيد — راجع الكلمات المعلَّمة', tone: 'warn' };
  if (score >= 45) return { text: 'محتاج مراجعة — في كلمات ناقصة', tone: 'warn' };
  return { text: 'يبدو أن الصوت لم يُسمع جيداً أو الآية لم تُحفظ بعد', tone: 'bad' };
}
