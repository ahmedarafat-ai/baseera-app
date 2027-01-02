/* tasmee3-voice.js — التوجيه الآلي بعد التسميع (Web Speech Synthesis)
 *
 * ده المسار الاحتياطي بس: التصحيح الأساسي بيشتغل بصوت القارئ المختار من everyayah
 * (شوف playCorrection في tasmee3.js). الكلام الآلي بيتستخدم لما الصوت يفشل في التحميل.
 */

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let current = null;

export function voiceSupported() {
  return !!synth && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

function pickArabicVoice() {
  if (!voiceSupported()) return null;
  const list = synth.getVoices() || [];
  const arabic = list.filter((v) => /^ar\b/i.test(v.lang || '') || /^ar-/i.test(v.lang || ''));
  if (!arabic.length) return null;
  return arabic.find((v) => /^ar-(EG|SA|AE)/i.test(v.lang || '')) || arabic[0];
}

/** بعض الأجهزة بتجهّز الأصوات متأخر، فبنستنى لحظة قبل ما نحكم */
function readyVoices(timeout = 1200) {
  if (!voiceSupported()) return Promise.resolve([]);
  const list = synth.getVoices() || [];
  if (list.length) return Promise.resolve(list);
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(synth.getVoices() || []);
    };
    try { synth.addEventListener('voiceschanged', finish, { once: true }); } catch { /* تجاهل */ }
    setTimeout(finish, timeout);
  });
}

export async function hasArabicVoice() {
  await readyVoices();
  return !!pickArabicVoice();
}

/**
 * ينطق نصاً عربياً.
 * @returns {Promise<'spoken'|'novoice'|'unsupported'>}
 */
export async function speak(text, { rate = 0.82 } = {}) {
  cancelVoice();
  if (!voiceSupported() || !text) return 'unsupported';
  await readyVoices();
  const voice = pickArabicVoice();
  if (!voice) return 'novoice';
  return new Promise((resolve) => {
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = voice.lang || 'ar-SA';
    u.voice = voice;
    u.rate = rate;
    u.pitch = 1;
    u.onend = () => { if (current === u) current = null; resolve('spoken'); };
    u.onerror = () => { if (current === u) current = null; resolve('novoice'); };
    current = u;
    try {
      synth.speak(u);
    } catch {
      current = null;
      resolve('unsupported');
    }
  });
}

export function cancelVoice() {
  if (!voiceSupported()) return;
  try { synth.cancel(); } catch { /* تجاهل */ }
  current = null;
}
