import Band from "@/components/layout/Band";
import { Button } from "@/components/shadcn/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/shadcn/toggle-group";

export default function QuranHeader({
  surah,
  showBismillah,
  viewMode,
  onViewModeChange,
  showTranslation,
  onShowTranslationChange,
  hasTranslations,
  fontScale,
  onFontScaleChange,
  minFontScale,
  maxFontScale,
  t,
}) {
  const decreaseTextSize = () => {
    onFontScaleChange((scale) => Math.max(minFontScale, Math.round((scale - 0.1) * 10) / 10));
  };
  const increaseTextSize = () => {
    onFontScaleChange((scale) => Math.min(maxFontScale, Math.round((scale + 0.1) * 10) / 10));
  };

  return (
    <Band as="header" glow className="quran-surah-header">
      <h1 className="quran-surah-header__ar" lang="ar" dir="rtl">{surah.name}</h1>
      <p className="quran-surah-header__en">
        {surah.englishName} · {surah.englishNameTranslation}
      </p>
      <div className="quran-reader-controls">
        <ToggleGroup
          type="single"
          value={viewMode}
          onValueChange={(value) => {
            if (value) onViewModeChange(value);
          }}
          aria-label={t("quranViewMode")}
          className="quran-reader-controls__view-mode"
        >
          <ToggleGroupItem value="verse" className="min-h-11 px-3">
            {t("quranVerseByVerse")}
          </ToggleGroupItem>
          <ToggleGroupItem value="reading" className="min-h-11 px-3">
            {t("quranReadingMode")}
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="quran-reading-controls__font-size" role="group" aria-label={t("quranTextSize")}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("quranDecreaseTextSize")}
            disabled={fontScale <= minFontScale}
            onClick={decreaseTextSize}
          >
            <span aria-hidden="true" className="text-xs font-semibold">A−</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("quranIncreaseTextSize")}
            disabled={fontScale >= maxFontScale}
            onClick={increaseTextSize}
          >
            <span aria-hidden="true" className="text-base font-semibold">A+</span>
          </Button>
        </div>
        {hasTranslations && viewMode === "verse" && (
          <ToggleGroup
            type="single"
            value={showTranslation ? "shown" : "hidden"}
            onValueChange={(value) => {
              if (value) onShowTranslationChange(value === "shown");
            }}
            aria-label={t("quranTranslation")}
            className="quran-reader-controls__translations"
          >
            <ToggleGroupItem value="shown" className="min-h-11 px-3">
              {t("quranShowTranslation")}
            </ToggleGroupItem>
            <ToggleGroupItem value="hidden" className="min-h-11 px-3">
              {t("quranHideTranslation")}
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {showBismillah && (
        <p className="quran-bismillah" lang="ar" dir="rtl">
          بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
        </p>
      )}
    </Band>
  );
}
