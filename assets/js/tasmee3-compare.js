/* tasmee3-compare.js — مقارنة التسميع بنص الآية (منطق خالص، بلا واجهة) */

/** يهرّب التشكيل والعلامات القرآنية ويوحّد الحروف */
export function normalizeArabic(input) {
  if (!input) return '';
  let s = String(input);
  // علامات التشكيل والتطويل وعلامات الوقف والرموز القرآنية (ومنها الألف الخنجرية U+0670)
  s = s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F2]/g, '');
  s = s.replace(/[٠-٩0-9]/g, ' ');
  s = s.replace(/[^\u0621-\u064A\s]/g, ' ');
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
 * كلمات المسموع مع إصلاحات بسيطة لأخطاء أدوات التعرف الشائعة:
 * تقسيم «الرحمن» إلى «ال رحمن»، وأحرف مفردة شاردة.
 */
export function heardWords(input) {
  const raw = words(input);
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const w = raw[i];
    const next = raw[i + 1];
    if (next && (w === 'ال' || (w.length === 1 && 'وفب'.includes(w)))) {
      raw[i + 1] = w + next;
      continue;
    }
    if (w.length === 1 && !'اوي'.includes(w)) continue;
    out.push(w);
  }
  return out;
}

/** شكل مختصر: نحذف حروف المد لأن أدوات التعرف كثيراً ما تسقطها */
function skeleton(w) {
  return w.replace(/[اوي]/g, '').replace(/(.)\1+/g, '$1');
}

/** مسافة تحرير بين كلمتين */
export function editDistance(a, b) {
  if (a === b) return 0;
  const n = a.length;
  const m = b.length;
  if (!n) return m;
  if (!m) return n;
  let prev = new Array(m + 1);
  let cur = new Array(m + 1);
  for (let j = 0; j <= m; j += 1) prev[j] = j;
  for (let i = 1; i <= n; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= m; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m];
}

/** تشابه بين كلمتين من ٠ إلى ١ (يتسامح مع حرف أو حرفين وحروف المد) */
export function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const max = Math.max(a.length, b.length);
  const d = editDistance(a, b);
  let sim = 1 - d / max;
  if (sim < 0.85) {
    const sa = skeleton(a);
    const sb = skeleton(b);
    if (sa && sa === sb) sim = Math.max(sim, 0.92);
    else if (sa.length && sb.length) {
      const ds = editDistance(sa, sb) / Math.max(sa.length, sb.length);
      sim = Math.max(sim, 1 - ds);
    }
  }
  // كلمة داخل كلمة (مثل «الرحمن» و«رحمن»)
  if (sim < 0.85 && (a.includes(b) || b.includes(a))) sim = Math.max(sim, 0.88);
  return sim;
}

const OK = 0.82;        // تشابه كافٍ: تُحسب صحيحة
const CLOSE = 0.62;     // قريبة: ثلاثة أرباع الدرجة
const W_CREDIT = 0.75;  // نصيب «قريبة» من الدرجة
const SUB_CREDIT = 0.3; // نصيب «مختلفة» من الدرجة

/**
 * محاذاة تسلسلية (Needleman–Wunsch) بين المتوقع والمسموع،
 * فالترتيب مش لازم يكون حرفياً: الكلمة المتوقعة بتتطابق مع أقرب كلمة ليها في المسموع،
 * والكلمات الزيادة (زي البسملة قبل الآية، أو قراءة أكتر من آية) بتتسجل زيادة ومش بتتحسب غلط.
 *
 * @param {string|string[]} expected نص الآية، أو مصفوفة آيات لنطاق
 * @param {string} heardText النص المسموع
 * @returns {{items: Array, extras: string[], extraCount: number, matches: number, closes: number,
 *            wrongs: number, missing: number, total: number, score: number, segments: Array}}
 */
export function align(expected, heardText) {
  const segs = Array.isArray(expected) ? expected : [expected];
  const a = [];
  const aSeg = [];
  const aRaw = [];
  const segRaw = segs.map(() => []);

  segs.forEach((text, si) => {
    String(text || '').split(/\s+/).filter(Boolean).forEach((token) => {
      const n = normalizeArabic(token);
      if (!n) return;
      n.split(' ').filter(Boolean).forEach((part) => {
        a.push(part);
        aSeg.push(si);
        aRaw.push(token);
        segRaw[si].push(token);
      });
    });
  });

  const b = heardWords(heardText);
  const n = a.length;
  const m = b.length;
  const total = n;

  const segments = segs.map((_, si) => ({
    index: si, words: segRaw[si], matches: 0, closes: 0, wrongs: 0, missing: 0, total: 0, score: 0,
  }));

  if (!n) {
    return {
      items: [], extras: [], extraCount: 0, matches: 0, closes: 0, wrongs: 0, missing: 0, total: 0, score: 0,
      segments,
    };
  }
  if (!m) {
    segments.forEach((s) => { s.total = s.words.length; s.missing = s.words.length; });
    return {
      items: a.map((w, i) => ({ word: w, raw: aRaw[i], status: 'missing', seg: aSeg[i] })),
      extras: [], extraCount: 0, matches: 0, closes: 0, wrongs: 0, missing: n, total, score: 0,
      segments,
    };
  }

  // تكلفة الإبدال = ١ - التشابه (فالكلمة القريبة تكلفتها صغيرة)
  const subCost = (x, y) => {
    const sim = similarity(x, y);
    if (sim >= OK) return 0;
    if (sim >= CLOSE) return 0.35;
    return 1;
  };

  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i += 1) dp[i][0] = i;
  for (let j = 0; j <= m; j += 1) dp[0][j] = j;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + subCost(a[i - 1], b[j - 1]),
      );
    }
  }

  const ops = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const c = subCost(a[i - 1], b[j - 1]);
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + c)) < 1e-9) {
        const sim = similarity(a[i - 1], b[j - 1]);
        const type = sim >= OK ? 'ok' : sim >= CLOSE ? 'close' : 'sub';
        ops.push({ type, word: a[i - 1], raw: aRaw[i - 1], heard: b[j - 1], sim, seg: aSeg[i - 1] });
        i -= 1; j -= 1;
        continue;
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-9) {
      ops.push({ type: 'missing', word: a[i - 1], raw: aRaw[i - 1], seg: aSeg[i - 1] });
      i -= 1;
      continue;
    }
    ops.push({ type: 'extra', word: b[j - 1] });
    j -= 1;
  }
  ops.reverse();

  const items = [];
  const extras = [];
  let matches = 0;
  let closes = 0;
  let wrongs = 0;
  let missing = 0;

  const push = (it) => {
    items.push(it);
    const seg = segments[it.seg];
    if (seg) seg.total += 1;
  };

  for (let k = 0; k < ops.length; k += 1) {
    const op = ops[k];
    if (op.type === 'extra') { extras.push(op.word); continue; }
    if (op.type === 'ok') {
      matches += 1; segments[op.seg].matches += 1;
      push({ word: op.word, raw: op.raw, status: 'ok', seg: op.seg });
      continue;
    }
    if (op.type === 'close') {
      closes += 1; segments[op.seg].closes += 1;
      push({ word: op.word, raw: op.raw, status: 'close', heard: op.heard, seg: op.seg });
      continue;
    }
    if (op.type === 'sub') {
      wrongs += 1; segments[op.seg].wrongs += 1;
      push({ word: op.word, raw: op.raw, status: 'wrong', heard: op.heard, seg: op.seg });
      continue;
    }
    // ناقصة: لو الكلمة اللي بعدها زيادة، نجرب نطابقهم مع بعض
    const next = ops[k + 1];
    if (next && next.type === 'extra') {
      const sim = similarity(op.word, next.word);
      if (sim >= OK) {
        matches += 1; segments[op.seg].matches += 1;
        push({ word: op.word, raw: op.raw, status: 'ok', seg: op.seg });
        k += 1;
        continue;
      }
      if (sim >= CLOSE) {
        closes += 1; segments[op.seg].closes += 1;
        push({ word: op.word, raw: op.raw, status: 'close', heard: next.word, seg: op.seg });
        k += 1;
        continue;
      }
    }
    missing += 1;
    segments[op.seg].missing += 1;
    push({ word: op.word, raw: op.raw, status: 'missing', seg: op.seg });
  }

  const credit = matches + closes * W_CREDIT + wrongs * SUB_CREDIT;
  const score = total ? Math.round((credit / total) * 100) : 0;
  segments.forEach((s) => {
    const c = s.matches + s.closes * W_CREDIT + s.wrongs * SUB_CREDIT;
    s.score = s.total ? Math.round((c / s.total) * 100) : 0;
  });

  return {
    items, extras, extraCount: extras.length,
    matches, closes, wrongs, missing, total, score, segments,
  };
}

/**
 * التوجيه بعد التوقف: الآية اللي فيها أول كلمة ناقصة، مقسومة للي قاله واللي عليه.
 * بيرجع null لو مفيش كلمة ناقصة.
 * @returns {{seg:number, said:string, rest:string, text:string}|null}
 */
export function continuationOf(result) {
  const bad = result.items.findIndex((it) => it.status !== 'ok');
  if (bad === -1) return null;
  const seg = result.items[bad].seg;
  const segWords = result.segments?.[seg]?.words || [];
  const said = result.items.slice(0, bad).filter((it) => it.seg === seg).length;
  const cut = Math.max(0, Math.min(segWords.length, said));
  return {
    seg,
    said: segWords.slice(0, cut).join(' '),
    rest: segWords.slice(cut).join(' '),
    text: segWords.join(' '),
  };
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
