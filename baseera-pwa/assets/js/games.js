/* games.js — الألعاب: تحدي المعرفة، ترتيب الآيات، أكمل الآية، تحدي التفسير */

import { state, addPoints, touchStreak, save } from './store.js';
import { getSurah, getIndex, SHORT_SURAHS, bare, posToGlobal } from './quran.js';
import { go } from './router.js';
import { esc, icon, ar, toast, h, buzz, sheet } from './ui.js';
import { t } from './gender.js';

const ROOT = new URL('../../', import.meta.url);
let quizData = null;

async function loadQuiz() {
  if (!quizData) {
    quizData = await fetch(new URL('data/quiz.json', ROOT)).then((r) => r.json());
  }
  return quizData;
}

const shuffle = (a) => {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function reward(points, label) {
  addPoints(points);
  const n = touchStreak();
  toast(`${label} +${points} نقطة${n > 1 ? ` • سلسلة ${n} يوم` : ''}`);
}

/* ====================== قائمة الألعاب ====================== */
export async function renderGames(el) {
  const q = state.quiz;
  const accuracy = q.correct + q.wrong ? Math.round((q.correct / (q.correct + q.wrong)) * 100) : 0;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head">
        <h1 class="page-title">الألعاب والتحديات</h1>
        <p class="page-sub">تعلّم وأنت تلعب — نقاطك وسلسلتك اليومية تُحفظ على جهازك</p>
      </div>

      <div class="card pad" style="display:flex;gap:14px;align-items:center">
        <div class="col" style="gap:2px;flex:1">
          <span class="small muted">نقاطك</span>
          <span style="font-size:24px;font-weight:800">${ar(state.points)}</span>
        </div>
        <div class="col" style="gap:2px;flex:1">
          <span class="small muted">السلسلة</span>
          <span style="font-size:24px;font-weight:800">${ar(state.streak.count)} <span class="small muted">يوم</span></span>
        </div>
        <div class="col" style="gap:2px;flex:1">
          <span class="small muted">دقة الإجابات</span>
          <span style="font-size:24px;font-weight:800">${ar(accuracy)}٪</span>
        </div>
      </div>

      <div class="section" style="display:grid;gap:12px">
        <button class="game-card" data-go="quiz">
          <div class="g-ic">${icon('trophy', 'icon icon-lg')}</div>
          <h3>تحدي المعرفة الإسلامية</h3>
          <p>١٢١ سؤالاً في القرآن والسيرة والفقه والعقيدة والأخلاق — ١٠ أسئلة في كل جولة</p>
          <div class="row" style="margin-top:12px;gap:6px">
            <span class="pill brand">${ar(q.played)} جولة</span>
            <span class="pill gold">أفضل نتيجة ${ar(q.best)}/${ar(10)}</span>
          </div>
        </button>

        <button class="game-card gold" data-go="order">
          <div class="g-ic">${icon('book-open', 'icon icon-lg')}</div>
          <h3>رتّب الآيات</h3>
          <p>آيات متتالية تختلط ترتيبها… أعد ترتيبها كما في المصحف. تدريب قوي للحفظ</p>
        </button>

        <button class="game-card" data-go="complete">
          <div class="g-ic">${icon('sparkles', 'icon icon-lg')}</div>
          <h3>أكمل الآية</h3>
          <p>نعطيك آية… اختر الآية التي تليها من نفس السورة</p>
        </button>

        <button class="game-card gold" data-go="tafsir">
          <div class="g-ic">${icon('eye', 'icon icon-lg')}</div>
          <h3>تحدي التفسير</h3>
          <p>نعرض التفسير الميسر… اختر الآية التي يشرحها</p>
        </button>
      </div>
    </div>`;

  el.querySelectorAll('[data-go]').forEach((b) => {
    b.addEventListener('click', () => go(`#/games/${b.dataset.go}`));
  });
}

/* ====================== تحدي المعرفة ====================== */
export async function renderQuiz(el, params) {
  const data = await loadQuiz();
  const cat = params[0] || 'all';
  const cats = [{ id: 'all', title: 'كل الأقسام' }, ...data.cats];
  const pool = cat === 'all' ? data.questions : data.questions.filter((q) => q.c === cat);
  const questions = shuffle(pool).slice(0, 10);
  let i = 0;
  let correct = 0;
  let answered = false;

  const shell = h(`
    <div class="wrap fade-in">
      <div class="reader-bar" style="gap:8px">
        <button class="icon-btn" data-exit aria-label="رجوع">${icon('chevron-right')}</button>
        <div class="grow">
          <div class="row between" style="margin-bottom:6px">
            <span class="small strong">سؤال ${ar(1)} من ${ar(questions.length)}</span>
            <span class="small muted" data-score>٠ نقاط</span>
          </div>
          <div class="progress"><i style="width:0%"></i></div>
        </div>
      </div>
      <div class="row wrap-gap" style="gap:6px;margin:10px 0 4px" data-cats></div>
      <div data-body style="margin-top:14px"></div>
    </div>`);

  const catBox = shell.querySelector('[data-cats]');
  cats.forEach((c) => {
    const b = h(`<button class="chip ${c.id === cat ? 'on' : ''}">${esc(c.title)}</button>`);
    b.addEventListener('click', () => go(`#/games/quiz${c.id === 'all' ? '' : '/' + c.id}`));
    catBox.appendChild(b);
  });
  shell.querySelector('[data-exit]').addEventListener('click', () => go('#/games'));

  const body = shell.querySelector('[data-body]');
  const bar = shell.querySelector('.progress > i');
  const scoreEl = shell.querySelector('[data-score]');

  function draw() {
    answered = false;
    const qn = questions[i];
    bar.style.width = `${(i / questions.length) * 100}%`;
    scoreEl.textContent = `${ar(correct * 10)} نقاط`;
    const opts = qn.o.map((text, idx) => ({ text, idx }));
    const ordered = shuffle(opts);

    body.innerHTML = `
      <div class="card pad">
        <div class="row between">
          <span class="pill gold">${esc(cats.find((c) => c.id === qn.c)?.title || '')}</span>
          <span class="small muted">سؤال ${ar(i + 1)} / ${ar(questions.length)}</span>
        </div>
        <div class="quiz-q">${esc(qn.q)}</div>
        <div data-opts></div>
        <div data-exp></div>
        <div class="row" style="margin-top:14px;gap:8px" data-foot></div>
      </div>`;

    const optsBox = body.querySelector('[data-opts]');
    ordered.forEach((o, pos) => {
      const btn = h(`<button class="opt"><span class="o-key">${ar(pos + 1)}</span><span>${esc(o.text)}</span></button>`);
      btn.addEventListener('click', () => choose(o.idx, btn));
      optsBox.appendChild(btn);
    });
  }

  function choose(idx, btn) {
    if (answered) return;
    answered = true;
    const qn = questions[i];
    const all = body.querySelectorAll('.opt');
    all.forEach((b) => { b.disabled = true; });
    const isRight = idx === qn.a;
    if (isRight) {
      correct += 1;
      btn.classList.add('correct');
      buzz(14);
    } else {
      btn.classList.add('wrong');
      all.forEach((b) => {
        if (b.textContent.includes(qn.o[qn.a])) b.classList.add('correct');
      });
    }
    body.querySelector('[data-exp]').innerHTML = `<div class="explain">${esc(qn.e)}</div>`;
    const foot = body.querySelector('[data-foot]');
    const next = h(`<button class="btn btn-primary btn-block">${i + 1 < questions.length ? 'السؤال التالي' : 'إظهار النتيجة'}</button>`);
    next.addEventListener('click', () => {
      if (i + 1 < questions.length) { i += 1; draw(); }
      else finish();
    });
    foot.appendChild(next);
    scoreEl.textContent = `${ar(correct * 10)} نقاط`;
  }

  function finish() {
    bar.style.width = '100%';
    const points = correct * 10 + (correct === questions.length ? 20 : 0);
    state.quiz.played += 1;
    state.quiz.best = Math.max(state.quiz.best, correct);
    state.quiz.correct += correct;
    state.quiz.wrong += questions.length - correct;
    state.quiz.byCat[cat] = (state.quiz.byCat[cat] || 0) + correct;
    save();
    reward(points, 'نتيجة الجولة');

    const pct = Math.round((correct / questions.length) * 100);
    const msg = pct === 100 ? 'ما شاء الله! نتيجة كاملة 🎉'
      : pct >= 70 ? `${t('أداء ممتاز، واصل', 'أداء ممتاز، واصلي')} 🌿`
      : pct >= 40 ? `${t('بداية جيدة، كرّر', 'بداية جيدة، كرّري')} التحدي 💪`
      : `لا بأس، التعلم يحتاج صبراً — ${t('جرّب', 'جرّبي')} مرة أخرى`;

    body.innerHTML = `
      <div class="card pad center">
        <div style="font-size:44px;font-weight:800;color:var(--brand)">${ar(correct)}<span class="muted" style="font-size:20px">/${ar(questions.length)}</span></div>
        <p class="strong" style="margin-top:6px">${msg}</p>
        <p class="small muted" style="margin-top:4px">حصلت على ${ar(points)} نقطة${correct === questions.length ? ' (منها ٢٠ مكافأة نتيجة كاملة)' : ''}</p>
        <div class="row" style="gap:8px;margin-top:18px;justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary" data-again>جولة جديدة</button>
          <button class="btn btn-ghost" data-home>قائمة الألعاب</button>
        </div>
      </div>`;
    body.querySelector('[data-again]').addEventListener('click', () => go('#/games/quiz' + (cat === 'all' ? '' : '/' + cat)));
    body.querySelector('[data-home]').addEventListener('click', () => go('#/games'));
  }

  if (!questions.length) {
    body.innerHTML = '<div class="empty">لا توجد أسئلة في هذا القسم.</div>';
  } else {
    draw();
  }
  el.innerHTML = '';
  el.appendChild(shell);
}

/* ====================== ترتيب الآيات ====================== */
export async function renderOrder(el) {
  const idx = await getIndex();
  const surahNum = pick(SHORT_SURAHS);
  const surah = await getSurah(surahNum);
  const span = Math.min(5, Math.max(3, surah.ayahs.length >= 5 ? 4 : 3));
  const startMax = Math.max(0, surah.ayahs.length - span);
  const start = Math.floor(Math.random() * (startMax + 1));
  const block = surah.ayahs.slice(start, start + span);
  const answer = block.map((a) => a.n);
  const pool = shuffle(block);

  let chosen = [];
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-exit>${icon('chevron-right')}</button>
        <div class="grow">
          <div class="strong">رتّب الآيات — سورة ${esc(surah.name)}</div>
          <div class="small muted">الآيات من ${ar(answer[0])} إلى ${ar(answer[answer.length - 1])}</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-reset>إعادة</button>
      </div>
      <p class="small muted" style="margin:12px 0">${t('اضغط', 'اضغطي')} الآيات بالترتيب الصحيح كما في المصحف.</p>
      <div data-slots style="margin-bottom:16px"></div>
      <div class="order-pool" data-pool></div>
      <div data-foot class="row" style="gap:8px;margin-top:16px"></div>
    </div>`;

  const slots = el.querySelector('[data-slots]');
  const poolEl = el.querySelector('[data-pool]');
  const foot = el.querySelector('[data-foot]');

  function draw() {
    slots.innerHTML = '';
    answer.forEach((_, i) => {
      const item = chosen[i];
      const div = h(`<div class="order-slot ${item ? 'filled' : ''}">${item ? esc(item.t) : `<span class="small muted">الموضع ${ar(i + 1)}</span>`}</div>`);
      if (item) div.addEventListener('click', () => { chosen.splice(i, 1); draw(); });
      slots.appendChild(div);
    });
    poolEl.innerHTML = '';
    const used = new Set(chosen.map((c) => c.n));
    block.forEach((a) => {
      if (used.has(a.n)) return;
      const b = h(`<button class="pool-item">${esc(a.t)}</button>`);
      b.addEventListener('click', () => {
        if (chosen.length >= answer.length) return;
        chosen.push(a);
        buzz(8);
        draw();
      });
      poolEl.appendChild(b);
    });
    foot.innerHTML = '';
    if (chosen.length === answer.length) {
      const check = h('<button class="btn btn-primary btn-block">تحقّق من الترتيب</button>');
      check.addEventListener('click', verify);
      foot.appendChild(check);
    }
  }

  function verify() {
    const ok = chosen.every((c, i) => c.n === answer[i]);
    if (ok) {
      reward(15, 'ترتيب صحيح');
      slots.innerHTML = `<div class="card pad center" style="border-color:var(--ok)">
        <div style="font-size:38px">✅</div>
        <p class="strong">ترتيب صحيح تماماً</p>
        <p class="small muted" style="margin-top:4px">+١٥ نقطة</p>
        <div class="row" style="gap:8px;justify-content:center;margin-top:16px;flex-wrap:wrap">
          <button class="btn btn-primary" data-next>سورة أخرى</button>
          <button class="btn btn-ghost" data-read>اقرأ السورة</button>
        </div></div>`;
      slots.querySelector('[data-next]').addEventListener('click', () => renderOrder(el));
      slots.querySelector('[data-read]').addEventListener('click', () => go(`#/surah/${surahNum}`));
      poolEl.innerHTML = '';
      foot.innerHTML = '';
    } else {
      buzz([20, 40, 20]);
      toast('الترتيب غير صحيح، حاول مرة أخرى');
      const wrongIdx = chosen.findIndex((c, i) => c.n !== answer[i]);
      const slotEls = slots.querySelectorAll('.order-slot');
      slotEls.forEach((s, i) => {
        if (i === wrongIdx) {
          s.style.borderColor = 'var(--bad)';
          setTimeout(() => { s.style.borderColor = ''; }, 900);
        }
      });
    }
  }

  el.querySelector('[data-exit]').addEventListener('click', () => go('#/games'));
  el.querySelector('[data-reset]').addEventListener('click', () => { chosen = []; draw(); });
  draw();
}

/* ====================== أكمل الآية ====================== */
export async function renderComplete(el) {
  const surahNum = pick(SHORT_SURAHS);
  const surah = await getSurah(surahNum);
  if (surah.ayahs.length < 3) return renderComplete(el);
  const i = Math.floor(Math.random() * (surah.ayahs.length - 1));
  const current = surah.ayahs[i];
  const correct = surah.ayahs[i + 1];
  const distractors = shuffle(surah.ayahs.filter((a) => a.n !== correct.n && a.n !== current.n)).slice(0, 3);
  const options = shuffle([correct, ...distractors]);

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-exit>${icon('chevron-right')}</button>
        <div class="grow">
          <div class="strong">أكمل الآية — سورة ${esc(surah.name)}</div>
          <div class="small muted">اختر الآية التي تلي الآية المعروضة</div>
        </div>
      </div>
      <div class="card pad" style="margin-top:14px">
        <span class="pill brand">الآية ${ar(current.n)}</span>
        <p style="font-family:var(--font-quran);font-size:24px;line-height:2;margin-top:10px;text-align:center">${esc(current.t)}</p>
      </div>
      <p class="small muted" style="margin:16px 0 8px">${t('اختر', 'اختاري')} الآية التالية:</p>
      <div data-opts></div>
    </div>`;

  const box = el.querySelector('[data-opts]');
  let done = false;
  options.forEach((o) => {
    const b = h(`<button class="opt" style="font-family:var(--font-quran);font-size:17px;line-height:1.9"><span class="o-key">﴿</span><span>${esc(o.t)}</span></button>`);
    b.addEventListener('click', () => {
      if (done) return;
      done = true;
      box.querySelectorAll('.opt').forEach((x) => { x.disabled = true; });
      if (o.n === correct.n) {
        b.classList.add('correct');
        reward(10, 'إجابة صحيحة');
      } else {
        b.classList.add('wrong');
        box.querySelectorAll('.opt').forEach((x) => {
          if (x.textContent.includes(correct.t)) x.classList.add('correct');
        });
      }
      const foot = h(`<div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
        <button class="btn btn-primary" data-next>آية أخرى</button>
        <button class="btn btn-ghost" data-read>اقرأ السورة</button></div>`);
      foot.querySelector('[data-next]').addEventListener('click', () => renderComplete(el));
      foot.querySelector('[data-read]').addEventListener('click', () => go(`#/surah/${surahNum}`));
      box.appendChild(foot);
    });
    box.appendChild(b);
  });
  el.querySelector('[data-exit]').addEventListener('click', () => go('#/games'));
}

/* ====================== تحدي التفسير ====================== */
export async function renderTafsir(el) {
  const surahNum = pick(SHORT_SURAHS);
  const surah = await getSurah(surahNum);
  const cands = surah.ayahs.filter((a) => a.f && a.f.length > 40);
  if (cands.length < 4) return renderTafsir(el);
  const target = pick(cands);
  const distractors = shuffle(cands.filter((a) => a.n !== target.n)).slice(0, 3);
  const options = shuffle([target, ...distractors]);

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-exit>${icon('chevron-right')}</button>
        <div class="grow">
          <div class="strong">تحدي التفسير</div>
          <div class="small muted">أي آية يشرحها هذا التفسير؟ (سورة ${esc(surah.name)})</div>
        </div>
      </div>
      <div class="card pad" style="margin-top:14px;background:var(--surface-2)">
        <span class="pill gold">التفسير الميسر</span>
        <p style="margin-top:10px;line-height:1.9;font-size:14px">${esc(target.f)}</p>
      </div>
      <p class="small muted" style="margin:16px 0 8px">${t('اختر', 'اختاري')} الآية المطابقة:</p>
      <div data-opts></div>
    </div>`;

  const box = el.querySelector('[data-opts]');
  let done = false;
  options.forEach((o) => {
    const b = h(`<button class="opt" style="font-family:var(--font-quran);font-size:17px;line-height:1.9"><span class="o-key">﴿</span><span>${esc(o.t)}</span></button>`);
    b.addEventListener('click', () => {
      if (done) return;
      done = true;
      box.querySelectorAll('.opt').forEach((x) => { x.disabled = true; });
      if (o.n === target.n) {
        b.classList.add('correct');
        reward(12, 'إجابة صحيحة');
      } else {
        b.classList.add('wrong');
        box.querySelectorAll('.opt').forEach((x) => {
          if (x.textContent.includes(target.t)) x.classList.add('correct');
        });
      }
      const foot = h(`<div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
        <button class="btn btn-primary" data-next>سؤال آخر</button>
        <button class="btn btn-ghost" data-read>اقرأ الآية في السورة</button></div>`);
      foot.querySelector('[data-next]').addEventListener('click', () => renderTafsir(el));
      foot.querySelector('[data-read]').addEventListener('click', () => go(`#/surah/${surahNum}/${target.n}`));
      box.appendChild(foot);
    });
    box.appendChild(b);
  });
  el.querySelector('[data-exit]').addEventListener('click', () => go('#/games'));
}
