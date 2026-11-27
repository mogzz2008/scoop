import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeWhitespace,
  wordCount,
  splitSentences,
  scoopSentence,
  scoopText,
  passageFromScoops,
  DEFAULT_MAX_WORDS,
} from "../public/js/scoop.js";

test("normalizeWhitespace collapses runs and trims", () => {
  assert.equal(normalizeWhitespace("  A   B\n\n\nC  "), "A B\n\nC");
});

test("wordCount ignores punctuation", () => {
  assert.equal(wordCount("Hello, world's end!"), 3);
  assert.equal(wordCount(""), 0);
});

test("splitSentences keeps U.S. and Dr. abbreviations intact", () => {
  const sentences = splitSentences(
    "Dr. Chen works in the U.S. Senate. She introduced a bill. It did not pass.",
  );
  assert.equal(sentences.length, 3);
  assert.match(sentences[0], /U\.S\. Senate/);
  assert.equal(sentences[1], "She introduced a bill.");
});

test("splitSentences handles quotes and question marks", () => {
  const sentences = splitSentences('Did it pass? "Not today," he said. Done.');
  assert.ok(sentences.length >= 2);
  assert.equal(sentences[0], "Did it pass?");
});

test("a short sentence stays one scoop", () => {
  const scoops = scoopSentence("Most bills never leave committee.");
  assert.deepEqual(scoops, ["Most bills never leave committee."]);
});

test("a long sentence breaks near a comma or conjunction and stays in range", () => {
  const sentence =
    "Committee members can study the bill, invite testimony, and change its language before they decide whether it should go to the full chamber for a vote.";
  const scoops = scoopSentence(sentence);
  assert.ok(scoops.length >= 2);
  for (const piece of scoops) {
    assert.ok(wordCount(piece) <= DEFAULT_MAX_WORDS + 3, `"${piece}" is too long`);
    assert.ok(wordCount(piece) >= 3, `"${piece}" is too short`);
  }
  assert.equal(scoops.join(" ").replace(/\s+/g, " "), sentence);
});

test("scoopText numbers scoops and covers the whole passage", () => {
  const text =
    "The Moon always shows Earth roughly the same face. That is not because the Moon sits still. It is because the Moon rotates on its axis in about the same time it takes to orbit Earth.";
  const scoops = scoopText(text);
  assert.ok(scoops.length >= 3);
  assert.equal(scoops[0].id, "s1");
  assert.equal(scoops[1].id, "s2");
  const rebuilt = passageFromScoops(scoops);
  for (const word of ["Moon", "face", "rotates", "orbit"]) {
    assert.match(rebuilt, new RegExp(word));
  }
});

test("empty input yields no scoops", () => {
  assert.deepEqual(scoopText("   "), []);
  assert.deepEqual(scoopSentence(""), []);
});
