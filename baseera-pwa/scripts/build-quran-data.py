#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
يبني ملفات بيانات المصحف داخل data/quran/ من واجهة alquran.cloud العامة.

    python3 scripts/build-quran-data.py

المصادر:
  - نص المصحف بالرسم العثماني:  https://api.alquran.cloud/v1/quran/quran-uthmani
  - التفسير الميسر:              https://api.alquran.cloud/v1/quran/ar.muyassar

الناتج:
  data/quran/index.json   فهرس 114 سورة
  data/quran/NNN.json     آيات السورة + تفسيرها
  data/quran/search.json  فهرس بحث لغوي (كلمة -> أرقام الآيات)
"""
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'quran')
CACHE = '/tmp/data'

QURAN_URL = 'https://api.alquran.cloud/v1/quran/quran-uthmani'
TAFSIR_URL = 'https://api.alquran.cloud/v1/quran/ar.muyassar'

# أسماء تحتاج تصحيحاً بعد إزالة التشكيل من الواجهة
NAME_FIX = {
    3: 'آل عمران',
    5: 'المائدة',
    34: 'سبأ',
    78: 'النبأ',
    84: 'الانشقاق',
    82: 'الانفطار',
}

DIACRITICS = re.compile(r'[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06E1\u06E2\u06E5\u06E6\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED\u0640]')


def fetch(url, cache_name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, cache_name)
    if not os.path.exists(path):
        print('fetching', url, file=sys.stderr)
        with urllib.request.urlopen(url, timeout=180) as r:
            open(path, 'wb').write(r.read())
    with open(path, encoding='utf-8') as f:
        return json.load(f)['data']


def bare(s):
    """نص بلا تشكيل ولا تطويل (للمقارنة والبحث فقط)."""
    s = s.replace('\u0671', 'ا')
    s = DIACRITICS.sub('', s)
    return re.sub(r'\s+', ' ', s).strip()


def surah_name(raw):
    n = bare(raw)
    n = re.sub(r'^سورة\s+', '', n).strip()
    return n


BASMALA = 'بسم الله الرحمن الرحيم'


def main():
    quran = fetch(QURAN_URL, 'quran.json')
    tafsir = fetch(TAFSIR_URL, 'tafsir.json')
    q_surahs = quran['surahs']
    t_surahs = tafsir['surahs']
    assert len(q_surahs) == len(t_surahs) == 114

    os.makedirs(OUT, exist_ok=True)
    index = []
    offset = 0
    postings = {}
    stop = set()

    for i in range(114):
        s = q_surahs[i]
        t = t_surahs[i]
        num = s['number']
        name = NAME_FIX.get(num) or surah_name(s['name'])
        ayahs = s['ayahs']
        tayahs = t['ayahs']
        assert len(ayahs) == len(tayahs), num

        out = []
        has_basmala = False
        for j, a in enumerate(ayahs):
            text = a['text'].replace('\ufeff', '').strip()
            if j == 0 and num not in (1, 9) and bare(text).startswith(BASMALA):
                # البسملة ملتصقة بأول آية في كل سورة عدا الفاتحة والتوبة: نفصلها
                parts = text.split()
                if len(parts) > 4:
                    text = ' '.join(parts[4:]).strip()
                    has_basmala = True
            gid = offset + a['numberInSurah']
            out.append({
                'n': a['numberInSurah'],
                't': text,
                'f': tayahs[j]['text'].strip(),
            })
            # فهرس البحث: كلمات الآية
            words = set()
            for w in re.findall(r'[^\s]+', bare(text)):
                w = re.sub(r'[^\u0621-\u064A]', '', w)
                if len(w) < 3:
                    continue
                if w.startswith('ال') and len(w) > 4:
                    w = w[2:]
                if w.endswith('ون') or w.endswith('ين') or w.endswith('ات') or w.endswith('ان'):
                    w = w[:-2]
                words.add(w)
            for w in words:
                postings.setdefault(w, []).append(gid)
        offset += len(ayahs)

        payload = {
            'n': num,
            'name': name,
            'type': 'مكية' if s['revelationType'] == 'Meccan' else 'مدنية',
            'basmala': has_basmala or num == 1,
            'ayahs': out,
        }
        with open(os.path.join(OUT, '%03d.json' % num), 'w', encoding='utf-8') as f:
            json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))

        index.append({
            'n': num,
            'name': name,
            'en': s['englishName'],
            'type': payload['type'],
            'count': len(out),
        })

    # فهرس البحث: نحتفظ بالكلمات المفيدة فقط لتقليل الحجم
    df = {w: len(v) for w, v in postings.items()}
    total = offset
    kept = {}
    for w, ids in postings.items():
        d = df[w]
        if d > 420:
            continue
        kept[w] = ids
    print('search terms kept:', len(kept), 'of', len(postings), 'ayahs', total, file=sys.stderr)

    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(OUT, 'search.json'), 'w', encoding='utf-8') as f:
        json.dump(kept, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
