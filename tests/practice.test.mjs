import test from "node:test";
import assert from "node:assert/strict";
import { answersMatch, gradeQuestion, scorePractice, trailNote, formatScore } from "../public/js/practice.js";

test("answersMatch is case- and punctuation-insensitive", () => {
  assert.equal(answersMatch("Hours", "hours!"), true);
  assert.equal(answersMatch(["s7", "S7"], "s7"), true);
  assert.equal(answersMatch("hours", "weeks"), false);
});

test("gradeQuestion scores choice, scoop, bank, and order items", () => {
  const choice = gradeQuestion(
    { kind: "choice", answer: "They never leave committee.", explain: "e" },
    "they never leave committee",
  );
  assert.equal(choice.correct, true);

  const scoop = gradeQuestion({ kind: "scoop", answer: "s9", explain: "e" }, "s8");
  assert.equal(scoop.correct, false);
  assert.equal(scoop.expected, "s9");

  const bank = gradeQuestion({ kind: "bank", answer: "hours", explain: "e" }, "HOURS");
  assert.equal(bank.correct, true);

  const order = gradeQuestion({ kind: "order", answer: ["c2", "c1", "c3"], explain: "e" }, ["c2", "c1", "c3"]);
  assert.equal(order.correct, true);
  const wrongOrder = gradeQuestion({ kind: "order", answer: ["c2", "c1", "c3"], explain: "e" }, "c1|c2|c3");
  assert.equal(wrongOrder.correct, false);
});

test("scorePractice tallies a mixed set of answers", () => {
  const questions = [
    { id: "q1", kind: "choice", prompt: "p", answer: "a" },
    { id: "q2", kind: "scoop", prompt: "p", answer: "s3" },
  ];
  const score = scorePractice(questions, { q1: "a", q2: "s2" });
  assert.equal(score.total, 2);
  assert.equal(score.correct, 1);
  assert.match(formatScore(score), /1 of 2/);
});

test("trailNote is a copyable plain-text summary with no gradebook claim", () => {
  const note = trailNote({
    lessonTitle: "The Inspection Line",
    heardCount: 8,
    scoopCount: 12,
    pins: [{ head: "inspection" }, { head: "newcomer" }],
    hardScoops: ["s12"],
    score: { correct: 3, total: 4 },
    seconds: 700,
  });
  assert.match(note, /Inspection Line/);
  assert.match(note, /Heard 8 of 12/);
  assert.match(note, /inspection, newcomer/);
  assert.match(note, /s12/);
  assert.match(note, /3 of 4/);
  assert.match(note, /device/);
  assert.doesNotMatch(note, /GPA|official grade|student record/i);
});
