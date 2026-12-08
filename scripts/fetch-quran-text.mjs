/**
 * One-time offline data builder.
 *
 * Run locally with: node scripts/fetch-quran-text.mjs
 *
 * Refreshes only ayah text from Al Quran Cloud in src/data/quran/*.json
 * (one file per surah).
 * Existing surah metadata and the data shape are retained verbatim.
 * Audio is NOT touched by this script; it stays streamed live from the
 * CDN, unchanged.
 *
 * Needs Node 18+ (native fetch). Re-run any time you want to refresh
 * the bundled text from the source.
 */

import { QURAN_SURAH_TOTAL, QURAN_TEXT_DIR, readSurah, writeSurah } from './quranTextFiles.mjs';

const API_BASE = 'https://api.alquran.cloud/v1';

async function fetchJson(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  const payload = await res.json();
  if (payload.code !== 200 || !payload.data) {
    throw new Error(`${path} returned an invalid API response`);
  }
  const { data } = payload;
  return data;
}

async function main() {
  for (let n = 1; n <= QURAN_SURAH_TOTAL; n++) {
    console.log(`Fetching surah ${n}/${QURAN_SURAH_TOTAL}...`);
    const raw = await fetchJson(`/surah/${n}/quran-uthmani`);
    const existing = await readSurah(n);
    if (
      !existing
      || raw.number !== n
      || !Array.isArray(raw.ayahs)
      || raw.ayahs.length !== existing.ayahs.length
    ) {
      throw new Error(`Surah ${n} does not match the existing Quran data`);
    }

    await writeSurah({
      ...existing,
      ayahs: existing.ayahs.map((ayah, index) => {
        const sourceAyah = raw.ayahs[index];
        if (
          sourceAyah.numberInSurah !== ayah.numberInSurah
          || typeof sourceAyah.text !== 'string'
        ) {
          throw new Error(`Ayah ${n}:${ayah.numberInSurah} does not match upstream`);
        }
        return { ...ayah, text: sourceAyah.text };
      }),
    });
    // Be polite to the free API between requests.
    await new Promise((r) => setTimeout(r, 150));
  }

  console.log(`Done. Updated ${QURAN_TEXT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
