/**
 * The Quran text lives in src/data/quran/, one JSON file per surah
 * (001.json … 114.json). The app loads only the surah it needs, so the
 * full 2.7 MB of text never has to be parsed at startup.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const QURAN_TEXT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'quran');
export const QURAN_SURAH_TOTAL = 114;

export function surahFile(surahNumber) {
  return join(QURAN_TEXT_DIR, `${String(surahNumber).padStart(3, '0')}.json`);
}

export async function readSurah(surahNumber) {
  return JSON.parse(await readFile(surahFile(surahNumber), 'utf8'));
}

export async function readAllSurahs() {
  const numbers = Array.from({ length: QURAN_SURAH_TOTAL }, (_, index) => index + 1);
  return Promise.all(numbers.map(readSurah));
}

export async function writeSurah(surah) {
  await writeFile(surahFile(surah.number), `${JSON.stringify(surah, null, 4)}\n`, 'utf8');
}
