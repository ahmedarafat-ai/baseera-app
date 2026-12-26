/* kb-match.js — مطابقة عربية بسيطة للمساعد المحلي: توحيد الحروف، حذف كلمات الوقف، وترجيح الكلمات الأطول */

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/** كلمات وقف شائعة (فصحى + دارج مصري) */
const STOP = new Set(`
من في على الى إلى عن مع انا أنا انت أنت هو هي هم هما احنا إحنا نحن مش ما لا ده دي دا كده كدا
اللي التي الذي عند عندي عندك كان كانت كانوا يكون يا ايوه أيوه اوي أوي جدا خالص بقالي لسه
فين ازاي إزاي ليه ليش ايه إيه عايز عاوز عايزة ممكن اكتر أكثر اقل أقل كمان برضه برضو
حد حاجة حاجه شيء شئ بس يعني قوي فيه فيها بيه بيها علي عليه عليها انه أنه إنه
`.trim().split(/\s+/));

export function normalize(input) {
  if (!input) return '';
  let s = String(input).replace(DIACRITICS, '');
  s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه');
  s = s.replace(/[^\u0621-\u064A\s]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/** يوحّد الكلمة: يشيل «ال» التعريف والضمائر الملتصقة البسيطة */
export function stem(word) {
  let w = normalize(word);
  if (w.length > 4 && w.startsWith('ال')) w = w.slice(2);
  // حروف الجر والهمزة في أول الكلمة (اصبر/أصبر -> صبر، بوحدة -> وحدة)
  if (w.length > 4 && /^[ابلف]/.test(w)) w = w.slice(1);
  if (w.length > 4 && (w.endsWith('ها') || w.endsWith('هم') || w.endsWith('نا'))) w = w.slice(0, -2);
  if (w.length > 4 && (w.endsWith('ي') || w.endsWith('ه'))) w = w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

function kwScore(token, keyword) {
  if (token === keyword) return 3 + Math.min(keyword.length, 8) / 2;
  if (token.length >= 3 && keyword.length >= 3) {
    if (keyword.startsWith(token) || token.startsWith(keyword)) return 2;
    if (keyword.includes(token) && token.length >= 4) return 1.2;
  }
  return 0;
}

/** أفضل موضوع مطابق لسؤال */
export function bestTopic(topics, query) {
  const tokens = tokenize(query);
  if (!tokens.length) return null;
  let best = null;
  let bestScore = 0;
  for (const topic of topics) {
    const kws = String(topic.keywords || '').split(/\s+/).map(stem).filter(Boolean);
    let score = 0;
    const used = new Set();
    for (const tok of tokens) {
      let local = 0;
      for (const k of kws) {
        const s = kwScore(tok, k);
        if (s > local) local = s;
      }
      if (local > 0) { score += local; used.add(tok); }
    }
    // تطابق العنوان يعطي دفعة صغيرة
    const titleTokens = tokenize(topic.title || '');
    for (const tt of titleTokens) {
      if (tokens.some((tok) => tok === tt || tt.startsWith(tok) || tok.startsWith(tt))) score += 2;
    }
    if (score > bestScore) { bestScore = score; best = topic; }
  }
  return bestScore >= 2.5 ? { topic: best, score: bestScore } : null;
}

/** بحث داخل قائمة نصوص (أحاديث مثلاً) */
export function searchItems(items, query, limit = 3) {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const scored = [];
  for (const it of items) {
    const text = normalize(it.text || '');
    let score = 0;
    for (const tok of tokens) if (text.includes(tok)) score += 1;
    if (score > 0) scored.push({ item: it, score });
  }
  scored.sort((a, b) => b.score - a.score || (a.item.text || '').length - (b.item.text || '').length);
  return scored.slice(0, limit).map((s) => s.item);
}
