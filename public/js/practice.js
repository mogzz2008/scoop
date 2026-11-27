export function normalizeAnswer(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function answersMatch(expected, given) {
  const a = Array.isArray(expected) ? expected : [expected];
  const got = normalizeAnswer(given);
  return a.some((item) => normalizeAnswer(item) === got);
}

export function gradeQuestion(question, response) {
  if (!question) {
    return { ok: false, correct: false, label: "missing question", expected: null };
  }
  if (question.kind === "choice" || question.kind === "scoop" || question.kind === "bank") {
    const correct = answersMatch(question.answer, response);
    return {
      ok: true,
      correct,
      expected: question.answer,
      explain: question.explain,
      scoopId: question.scoopId || null,
    };
  }
  if (question.kind === "order") {
    const expected = question.answer;
    const given = Array.isArray(response) ? response : String(response || "").split("|");
    const correct =
      expected.length === given.length && expected.every((id, i) => normalizeAnswer(id) === normalizeAnswer(given[i]));
    return {
      ok: true,
      correct,
      expected,
      explain: question.explain,
      scoopId: question.scoopId || null,
    };
  }
  return { ok: false, correct: false, label: "unknown kind", expected: question.answer };
}

export function scorePractice(questions, answers) {
  const results = (questions || []).map((q, i) => {
    const grade = gradeQuestion(q, answers ? answers[q.id] ?? answers[i] : undefined);
    return { id: q.id, prompt: q.prompt, ...grade };
  });
  const answered = results.filter((r) => r.ok && answers && (answers[r.id] !== undefined || answers[results.indexOf(r)] !== undefined));
  const correct = results.filter((r) => r.correct).length;
  return {
    total: results.length,
    answered: answered.length,
    correct,
    results,
  };
}

export function formatScore(score) {
  if (!score || !score.total) return "No practice yet";
  return `${score.correct} of ${score.total} supported by the passage`;
}

export function trailNote(input) {
  const lesson = input.lessonTitle || "Untitled lesson";
  const heard = input.heardCount ?? 0;
  const scoops = input.scoopCount ?? 0;
  const pins = (input.pins || []).map((p) => p.head || p).join(", ") || "none";
  const score = input.score ? formatScore(input.score) : "not started";
  const hard = (input.hardScoops || []).join(", ") || "none marked";
  const minutes = input.seconds !== undefined && input.seconds !== null ? Math.max(1, Math.round(input.seconds / 60)) : null;
  const time = minutes ? `${minutes} min on the shared phone` : "time not recorded";
  return [
    `Scoop trail — ${lesson}`,
    `Heard ${heard} of ${scoops} scoops. ${time}.`,
    `Pinned words: ${pins}.`,
    `Still hard: ${hard}.`,
    `Practice: ${score}.`,
    "This note stays on the device unless you copy it.",
  ].join("\n");
}
