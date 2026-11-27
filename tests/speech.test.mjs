import test from "node:test";
import assert from "node:assert/strict";
import { chunkForSpeech, pickVoice } from "../public/js/speech.js";

test("chunkForSpeech trims and flattens whitespace", () => {
  assert.equal(chunkForSpeech("  A   fever\n is not  "), "A fever is not");
  assert.equal(chunkForSpeech(""), "");
});

test("pickVoice prefers a clear English voice when one is listed", () => {
  const voices = [
    { name: "Compact", lang: "de-DE" },
    { name: "Google US English", lang: "en-US" },
    { name: "Quiet", lang: "en-GB" },
  ];
  assert.equal(pickVoice(voices).name, "Google US English");
  assert.equal(pickVoice([], "en"), null);
  assert.equal(pickVoice([{ name: "Only", lang: "fr-FR" }]).name, "Only");
});
