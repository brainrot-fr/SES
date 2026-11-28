const SMALL_HIGH_ROUNDED_ZERO = "\u06DF";

export function removeReaderRoundedZeroMark(text) {
  return text.replaceAll(SMALL_HIGH_ROUNDED_ZERO, "");
}
