# Project rules

Use components from src/components/shadcn before writing custom ones.

Run `npm run lint` before finishing UI work: it checks i18n keys and the CSS policy (no `!important`, no `[data-slot]` selectors).

Quran text lives in src/data/quran/, one JSON file per surah. Load it only through `fetchSurah` in src/features/quran/quranData.js so each surah stays its own lazy chunk; never import the whole folder or a combined file eagerly.
