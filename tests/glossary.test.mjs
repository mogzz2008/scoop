import test from "node:test";
import assert from "node:assert/strict";
import { candidateHeads, flagWords, indexGlossary, lookup, normalizeHead, segmentText } from "../public/js/glossary.js";
import { loadGlossary } from "./helpers.mjs";

const glossary = loadGlossary().entries;
const map = indexGlossary(glossary);

test("glossary has unique heads and complete fields", () => {
  const heads = new Set();
  for (const entry of glossary) {
    assert.ok(entry.head, "entry needs a head");
    assert.ok(entry.def && entry.def.length > 12, `${entry.head} needs a definition`);
    assert.ok(entry.simpler && entry.simpler.length > 1, `${entry.head} needs a simpler wording`);
    assert.ok(entry.syllables, `${entry.head} needs syllables`);
    const key = entry.head.toLowerCase();
    assert.equal(heads.has(key), false, `duplicate head ${entry.head}`);
    heads.add(key);
  }
  assert.ok(glossary.length >= 80, "glossary should cover a useful academic core");
});

test("normalizeHead and irregular plurals", () => {
  assert.equal(normalizeHead("  Pathogens! "), "pathogens");
  assert.ok(candidateHeads("pathogens").includes("pathogen"));
  assert.ok(candidateHeads("committees").includes("committee"));
  assert.ok(candidateHeads("children").includes("child"));
});

test("lookup finds stemmed and aliased forms", () => {
  assert.equal(lookup(map, "Pathogens").head, "pathogen");
  assert.equal(lookup(map, "admitted").head, "admit");
  assert.equal(lookup(map, "interpreters").head, "interpreter");
  assert.equal(lookup(map, "xyzzy"), null);
});

test("flagWords finds both single words and phrases once each", () => {
  const text =
    "A state called tidal locking means the far side is not permanently dark, even when pathogens are absent.";
  const flags = flagWords(text, map);
  const heads = flags.map((f) => f.head);
  assert.ok(heads.includes("tidal locking"), heads.join(","));
  assert.ok(heads.includes("far side") || heads.includes("permanently"), heads.join(","));
  assert.ok(heads.includes("pathogen"), heads.join(","));
  assert.equal(heads.filter((h) => h === "pathogen").length, 1);
});

test("segmentText wraps glossary words and leaves other text alone", () => {
  const parts = segmentText("Many pathogens grow less well.", map);
  const words = parts.filter((part) => part.word).map((part) => part.entry.head);
  assert.ok(words.includes("pathogen"));
  assert.equal(parts.map((part) => part.text).join(""), "Many pathogens grow less well.");
});
