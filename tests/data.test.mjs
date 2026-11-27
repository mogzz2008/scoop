import test from "node:test";
import assert from "node:assert/strict";
import { passageFromScoops, wordCount } from "../public/js/scoop.js";
import { indexGlossary, lookup, flagWords } from "../public/js/glossary.js";
import { gradeQuestion } from "../public/js/practice.js";
import { loadGlossary, loadLessons } from "./helpers.mjs";

const lessons = loadLessons();
const glossary = loadGlossary();
const map = indexGlossary(glossary.entries);

test("lesson pack is complete and internally consistent", () => {
  assert.equal(lessons.count, 4);
  assert.equal(lessons.lessons.length, 4);
  const ids = new Set();
  for (const lesson of lessons.lessons) {
    assert.ok(lesson.id && lesson.title && lesson.subject && lesson.task && lesson.barrier);
    assert.ok(lesson.minutes >= 8 && lesson.minutes <= 20);
    assert.equal(ids.has(lesson.id), false, `duplicate lesson ${lesson.id}`);
    ids.add(lesson.id);
    assert.ok(lesson.scoops.length >= 8, `${lesson.id} needs enough scoops`);
    const scoopIds = lesson.scoops.map((s) => s.id);
    lesson.scoops.forEach((scoop, i) => {
      assert.equal(scoop.id, `s${i + 1}`);
      assert.ok(wordCount(scoop.text) >= 3, `${lesson.id} ${scoop.id} is too short`);
      assert.ok(wordCount(scoop.text) <= 22, `${lesson.id} ${scoop.id} is too long`);
      assert.ok(scoop.plain && wordCount(scoop.plain) >= 3, `${lesson.id} ${scoop.id} needs a plain line`);
    });
    const rebuilt = passageFromScoops(lesson.scoops);
    assert.equal(rebuilt, lesson.passage.replace(/\s+/g, " ").trim());
    assert.equal(lesson.questions.length, 4);
    const kinds = lesson.questions.map((q) => q.kind).sort();
    assert.deepEqual(kinds, ["bank", "choice", "order", "scoop"]);
    for (const question of lesson.questions) {
      assert.ok(question.prompt && question.explain && question.scoopId);
      assert.ok(scoopIds.includes(question.scoopId), `${lesson.id} ${question.id} points at a missing scoop`);
      if (question.kind === "scoop") {
        assert.ok(scoopIds.includes(question.answer));
      }
      if (question.kind === "choice" || question.kind === "bank") {
        assert.ok(Array.isArray(question.choices) && question.choices.length >= 3);
        assert.ok(question.choices.includes(question.answer));
      }
      if (question.kind === "order") {
        assert.equal(question.cards.length, 3);
        assert.deepEqual(new Set(question.answer), new Set(question.cards.map((c) => c.id)));
      }
      const grade = gradeQuestion(question, question.answer);
      assert.equal(grade.correct, true, `${lesson.id} ${question.id} should accept its own answer`);
    }
  }
});

test("every bundled passage flags real glossary words, and no lesson invents statistics", () => {
  const banned = /(\d+\s*%|studies show|students improved|test scores rose)/i;
  for (const lesson of lessons.lessons) {
    const flags = flagWords(lesson.passage, map);
    assert.ok(flags.length >= 4, `${lesson.id} should mark academic words`);
    assert.doesNotMatch(lesson.passage, banned);
    assert.doesNotMatch(lesson.task, banned);
    for (const scoop of lesson.scoops) {
      for (const word of scoop.text.split(/[^A-Za-z]+/)) {
        if (!word) continue;
        const hit = lookup(map, word);
        if (hit) assert.ok(hit.def.length > 12);
      }
    }
  }
});

test("data files disclose original authorship and no student records", () => {
  assert.match(lessons.source, /Original/i);
  assert.match(lessons.source, /no private student records/i);
  assert.match(glossary.source, /Original/i);
  assert.match(glossary.source, /not copied from a commercial dictionary/i);
});
