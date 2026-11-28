import test from "node:test";
import assert from "node:assert/strict";
import { removeReaderRoundedZeroMark } from "./quranReaderText.js";

test("removes the small high rounded zero from reader text", () => {
  assert.equal(
    removeReaderRoundedZeroMark("آمَنُوا۟ وَعَمِلُوا۟"),
    "آمَنُوا وَعَمِلُوا",
  );
});

test("preserves other Arabic and Quranic marks", () => {
  assert.equal(
    removeReaderRoundedZeroMark("نَعَمٌۭ ۖ أَنفُسَهُمْ"),
    "نَعَمٌۭ ۖ أَنفُسَهُمْ",
  );
});
