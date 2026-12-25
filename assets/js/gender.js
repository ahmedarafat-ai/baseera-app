/* gender.js — صياغة عربية تراعي جنس المستخدم */

import { state } from './store.js';

export const isFemale = () => state.gender === 'f';

/**
 * يختار الصيغة المناسبة
 * @param {string} m صيغة المذكر
 * @param {string} f صيغة المؤنث
 */
export const t = (m, f) => (isFemale() ? f : m);

/** ضمير المخاطب: بك / بكِ */
export const you = (base) => (isFemale() ? `${base}ِ` : base);

/** أمثلة جاهزة */
export const G = {
  write: () => t('اكتب', 'اكتبي'),
  press: () => t('اضغط', 'اضغطي'),
  tryIt: () => t('جرّب', 'جرّبي'),
  say: () => t('قل', 'قولي'),
  repeat: () => t('ردد', 'رددي'),
  continue: () => t('واصل', 'واصلي'),
  youSaved: () => t('حفظت', 'حفظتِ'),
  welcomeName: (name) => (name ? `أهلاً ${you('بك')} يا ${name}` : `أهلاً ${you('بك')}`),
  welcome: () => `أهلاً ${you('بك')} في بصيرة`,
};
