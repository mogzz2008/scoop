const IRREGULAR = new Map([
  ["children", "child"],
  ["people", "person"],
  ["mice", "mouse"],
  ["feet", "foot"],
  ["teeth", "tooth"],
  ["men", "man"],
  ["women", "woman"],
  ["leaves", "leaf"],
  ["lives", "life"],
  ["themselves", "themselves"],
]);

export function normalizeHead(word) {
  return String(word || "")
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/[-–—]/g, " ")
    .replace(/[^a-z0-9'\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripAffix(word) {
  if (IRREGULAR.has(word)) return IRREGULAR.get(word);
  if (word.endsWith("'s") || word.endsWith("s'")) return word.replace(/'s$|s'$/, "");
  if (word.endsWith("ies") && word.length > 5) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ves") && word.length > 5) return `${word.slice(0, -3)}f`;
  if (word.endsWith("ches") || word.endsWith("shes") || word.endsWith("sses") || word.endsWith("xes") || word.endsWith("zes")) {
    return word.slice(0, -2);
  }
  if (word.endsWith("eing") && word.length > 6) return word.slice(0, -3);
  if (word.endsWith("ing") && word.length > 6) {
    const stem = word.slice(0, -3);
    if (stem.endsWith(stem.at(-1)) && !"aeiou".includes(stem.at(-1))) {
      return stem.slice(0, -1);
    }
    return stem;
  }
  if (word.endsWith("ed") && word.length > 5) {
    const stem = word.slice(0, -2);
    if (stem.endsWith(stem.at(-1)) && !"aeiou".includes(stem.at(-1))) {
      return stem.slice(0, -1);
    }
    return stem;
  }
  if (word.endsWith("s") && word.length > 4 && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) {
    return word.slice(0, -1);
  }
  return word;
}

export function candidateHeads(word) {
  const head = normalizeHead(word);
  if (!head) return [];
  const out = [head];
  const stripped = stripAffix(head);
  if (stripped && stripped !== head) out.push(stripped);
  const twice = stripAffix(stripped);
  if (twice && twice !== stripped && twice !== head) out.push(twice);
  return out;
}

export function indexGlossary(entries) {
  const byHead = new Map();
  for (const entry of entries || []) {
    const head = normalizeHead(entry.head);
    if (!head) continue;
    byHead.set(head, { ...entry, head });
    for (const alias of entry.aliases || []) {
      const key = normalizeHead(alias);
      if (key && !byHead.has(key)) byHead.set(key, { ...entry, head });
    }
  }
  return byHead;
}

export function lookup(glossary, word) {
  const map = glossary instanceof Map ? glossary : indexGlossary(glossary);
  for (const head of candidateHeads(word)) {
    if (map.has(head)) return map.get(head);
  }
  return null;
}


export function phraseHeads(glossary) {
  const map = glossary instanceof Map ? glossary : indexGlossary(glossary);
  const entries = [...new Map([...map.values()].map((e) => [e.head, e])).values()];
  return entries
    .map((entry) => {
      const phrases = [entry.head, ...(entry.aliases || [])]
        .map((h) => normalizeHead(h))
        .filter((h) => h.includes(" ") || h.includes("-"));
      return { entry, phrases };
    })
    .filter((row) => row.phrases.length);
}

function findPhrase(text, phrase) {
  const src = String(text || "");
  const lower = src.toLowerCase();
  const needle = phrase.toLowerCase();
  const hits = [];
  let from = 0;
  while (from < lower.length) {
    const at = lower.indexOf(needle, from);
    if (at === -1) break;
    const before = at === 0 ? " " : src[at - 1];
    const after = at + needle.length >= src.length ? " " : src[at + needle.length];
    if (!/[A-Za-z0-9]/.test(before) && !/[A-Za-z0-9]/.test(after)) {
      hits.push({ start: at, end: at + needle.length, surface: src.slice(at, at + needle.length) });
    }
    from = at + needle.length;
  }
  return hits;
}

export function flagPhrases(text, glossary) {
  const flagged = [];
  const seen = new Set();
  const rows = phraseHeads(glossary).sort((a, b) => {
    const al = Math.max(...a.phrases.map((p) => p.length));
    const bl = Math.max(...b.phrases.map((p) => p.length));
    return bl - al;
  });
  for (const row of rows) {
    if (seen.has(row.entry.head)) continue;
    for (const phrase of row.phrases) {
      const hits = findPhrase(text, phrase);
      if (hits.length) {
        seen.add(row.entry.head);
        flagged.push({
          head: row.entry.head,
          surface: hits[0].surface,
          start: hits[0].start,
          end: hits[0].end,
          entry: row.entry,
          phrase: true,
        });
        break;
      }
    }
  }
  return flagged;
}

export function flagWords(text, glossary) {
  const map = glossary instanceof Map ? glossary : indexGlossary(glossary);
  const flags = [];
  const seen = new Set();
  for (const hit of flagPhrases(text, map)) {
    seen.add(hit.head);
    flags.push(hit);
  }
  const spans = flags.map((f) => [f.start, f.end]);
  const overlaps = (start, end) => spans.some(([a, b]) => start < b && end > a);
  const re = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g;
  let match = re.exec(text || "");
  while (match) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (overlaps(start, end)) {
      match = re.exec(text || "");
      continue;
    }
    const entry = lookup(map, match[0]);
    if (entry && !seen.has(entry.head)) {
      seen.add(entry.head);
      flags.push({
        head: entry.head,
        surface: match[0],
        start,
        end,
        entry,
      });
    }
    match = re.exec(text || "");
  }
  flags.sort((a, b) => a.start - b.start);
  return flags;
}

export function tokenizeWithIndex(text) {
  const tokens = [];
  const re = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*|[^\sA-Za-z0-9]+|\s+/g;
  let match = re.exec(text || "");
  while (match) {
    const value = match[0];
    const isWord = /[A-Za-z0-9]/.test(value) && !/^\s+$/.test(value) && !/^[^\sA-Za-z0-9]+$/.test(value);
    tokens.push({
      value,
      start: match.index,
      end: match.index + value.length,
      isWord: Boolean(isWord && /[A-Za-z]/.test(value)),
    });
    match = re.exec(text || "");
  }
  return tokens;
}

export function rangesForText(text, glossary) {
  const map = glossary instanceof Map ? glossary : indexGlossary(glossary);
  const src = String(text || "");
  const ranges = [];
  const occupied = [];
  const overlaps = (start, end) => occupied.some(([a, b]) => start < b && end > a);
  const rows = phraseHeads(map).sort((a, b) => {
    const al = Math.max(...a.phrases.map((p) => p.length));
    const bl = Math.max(...b.phrases.map((p) => p.length));
    return bl - al;
  });
  for (const row of rows) {
    for (const phrase of row.phrases) {
      const needle = phrase.toLowerCase();
      const lower = src.toLowerCase();
      let from = 0;
      while (from < lower.length) {
        const at = lower.indexOf(needle, from);
        if (at === -1) break;
        const end = at + needle.length;
        const before = at === 0 ? " " : src[at - 1];
        const after = end >= src.length ? " " : src[end];
        if (!/[A-Za-z0-9]/.test(before) && !/[A-Za-z0-9]/.test(after) && !overlaps(at, end)) {
          ranges.push({ start: at, end, surface: src.slice(at, end), entry: row.entry, phrase: true });
          occupied.push([at, end]);
        }
        from = at + needle.length;
      }
    }
  }
  const re = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g;
  let match = re.exec(src);
  while (match) {
    const start = match.index;
    const end = start + match[0].length;
    if (!overlaps(start, end)) {
      const entry = lookup(map, match[0]);
      if (entry) {
        ranges.push({ start, end, surface: match[0], entry, phrase: false });
        occupied.push([start, end]);
      }
    }
    match = re.exec(src);
  }
  ranges.sort((a, b) => a.start - b.start);
  return ranges;
}

export function segmentText(text, glossary) {
  const src = String(text || "");
  const ranges = rangesForText(src, glossary);
  const parts = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) parts.push({ text: src.slice(cursor, range.start), word: false });
    parts.push({ text: range.surface, word: true, entry: range.entry });
    cursor = range.end;
  }
  if (cursor < src.length) parts.push({ text: src.slice(cursor), word: false });
  return parts;
}
