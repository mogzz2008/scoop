import test from "node:test";
import assert from "node:assert/strict";
import { replaceWithGlossary, simplifyText, readingMeta, simplifyScoops, fixArticles } from "../public/js/plain.js";
import { scoopText } from "../public/js/scoop.js";
import { loadGlossary } from "./helpers.mjs";

const glossary = loadGlossary().entries;

test("replaceWithGlossary swaps academic words and keeps capitalization", () => {
  const result = replaceWithGlossary("Pathogens grow less well.", glossary);
  assert.ok(result.changed >= 1);
  assert.match(result.text, /Germs grow less well/i);
});

test("simplifyText labels itself as glossary help, not a full rewrite", () => {
  const long =
    "Committee members can study the bill, invite testimony, and change its language before they decide whether it should go to the full chamber for a vote on the proposal.";
  const result = simplifyText(long, glossary);
  assert.equal(result.kind, "glossary-help");
  assert.match(result.label, /not a full rewrite/i);
  assert.ok(result.text.length > 20);
  assert.ok(result.flagged.includes("committee") || result.flagged.includes("testimony"));
});

test("simplifyScoops adds a plain line to each scoop", () => {
  const scoops = scoopText("Most bills never leave committee. The president may veto it.");
  const plain = simplifyScoops(scoops, glossary);
  assert.equal(plain.length, scoops.length);
  assert.ok(plain.every((s) => typeof s.plain === "string" && s.plain.length > 0));
});

test("readingMeta counts words and sentences", () => {
  const meta = readingMeta("A fever is not the illness itself. It is a controlled rise.");
  assert.equal(meta.sentences, 2);
  assert.ok(meta.words >= 12);
  assert.ok(meta.averageWordsPerSentence > 0);
});

test("fixArticles turns a into an before a vowel sound", () => {
  assert.equal(fixArticles("A important theory."), "An important theory.");
  assert.equal(fixArticles("a outcome and a useful plan"), "an outcome and a useful plan");
});
