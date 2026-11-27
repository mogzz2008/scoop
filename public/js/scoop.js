/**
 * Phrase-scooping: split assigned text into breath-sized groups.
 * Teachers mark scoops with a U-shaped underline so readers can
 * take a dense sentence in spoken phrases instead of a wall of words.
 */

const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "sr",
  "jr",
  "st",
  "mt",
  "vs",
  "etc",
  "al",
  "u.s",
  "u.k",
  "e.g",
  "i.e",
  "a.m",
  "p.m",
  "inc",
  "ltd",
  "no",
]);

const CONJUNCTIONS = new Set(["and", "but", "so", "or", "yet", "nor"]);

export const DEFAULT_MIN_WORDS = 4;
export const DEFAULT_MAX_WORDS = 12;

export function normalizeWhitespace(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function tokenizeWords(text) {
  const matches = String(text || "").match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g);
  return matches || [];
}

export function wordCount(text) {
  return tokenizeWords(text).length;
}

function endsWithAbbreviation(token) {
  const bare = token.replace(/["')\]]+$/, "");
  if (!bare.endsWith(".")) return false;
  const core = bare.slice(0, -1).toLowerCase();
  if (ABBREVIATIONS.has(core)) return true;
  if (/^[a-z]$/i.test(core)) return true;
  if (/^[a-z](?:\.[a-z])+$/i.test(core)) return true;
  return false;
}

export function splitSentences(text) {
  const src = normalizeWhitespace(text);
  if (!src) return [];
  const sentences = [];
  let start = 0;
  const parts = src.split(/(\s+)/);
  let buf = "";
  for (const part of parts) {
    buf += part;
    if (/^\s+$/.test(part)) continue;
    const token = part;
    const isEndPunct = /[.!?]+["')\]]*$/.test(token);
    if (!isEndPunct) continue;
    if (endsWithAbbreviation(token)) continue;
    const nextIndex = start + buf.length;
    const rest = src.slice(nextIndex);
    if (rest && !/^\s*$/.test(rest) && !/^[\s]*["A-Z0-9]/.test(rest) && !/^\s*$/.test(rest)) {
      continue;
    }
    const sentence = buf.trim();
    if (sentence) sentences.push(sentence);
    start = nextIndex;
    buf = "";
  }
  const tail = (buf || src.slice(start)).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

function splitOnDelimiters(chunk, pattern) {
  const pieces = [];
  let last = 0;
  const re = new RegExp(pattern, "g");
  let match = re.exec(chunk);
  while (match) {
    const cut = match.index + match[0].length;
    const piece = chunk.slice(last, cut).trim();
    if (piece) pieces.push(piece);
    last = cut;
    match = re.exec(chunk);
  }
  const rest = chunk.slice(last).trim();
  if (rest) pieces.push(rest);
  return pieces.length ? pieces : [chunk.trim()];
}

function splitOnConjunctions(chunk, minWords) {
  const tokens = chunk.split(/(\s+)/);
  const words = [];
  let pos = 0;
  for (const tok of tokens) {
    if (!/^\s+$/.test(tok) && tokenizeWords(tok).length) {
      words.push({ tok, pos, end: pos + tok.length });
    }
    pos += tok.length;
  }
  if (words.length <= minWords * 2) return [chunk.trim()];

  const cuts = [];
  for (let i = 1; i < words.length - 1; i += 1) {
    const w = words[i].tok.toLowerCase().replace(/[^a-z]/g, "");
    if (!CONJUNCTIONS.has(w)) continue;
    const left = i;
    const right = words.length - i;
    if (left >= minWords && right >= minWords) {
      cuts.push(words[i].pos);
    }
  }
  if (!cuts.length) return [chunk.trim()];

  const preferred = cuts.reduce((best, cut) => {
    const left = chunk.slice(0, cut).trim();
    const mid = Math.abs(wordCount(left) - words.length / 2);
    const bestLeft = chunk.slice(0, best).trim();
    const bestMid = Math.abs(wordCount(bestLeft) - words.length / 2);
    return mid < bestMid ? cut : best;
  });
  const left = chunk.slice(0, preferred).trim();
  const right = chunk.slice(preferred).trim();
  return [left, right].filter(Boolean);
}

function breakLongChunk(chunk, minWords, maxWords) {
  const count = wordCount(chunk);
  if (count <= maxWords) return [chunk.trim()];

  let pieces = splitOnDelimiters(chunk, "[;:—]|--| – ");
  if (pieces.length === 1) {
    pieces = splitOnDelimiters(chunk, ",");
  }
  if (pieces.length === 1) {
    pieces = splitOnConjunctions(chunk, minWords);
  }
  if (pieces.length === 1 && count > maxWords) {
    const words = chunk.match(/\S+/g) || [chunk];
    const mid = Math.ceil(words.length / 2);
    pieces = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }

  const out = [];
  for (const piece of pieces) {
    if (wordCount(piece) > maxWords) {
      out.push(...breakLongChunk(piece, minWords, maxWords));
    } else if (piece.trim()) {
      out.push(piece.trim());
    }
  }
  return out;
}

function mergeShortTails(pieces, minWords, maxWords) {
  const merged = [];
  for (const piece of pieces) {
    if (!merged.length) {
      merged.push(piece);
      continue;
    }
    const prev = merged[merged.length - 1];
    const prevCount = wordCount(prev);
    const count = wordCount(piece);
    if (count < minWords && prevCount + count <= maxWords + 2) {
      merged[merged.length - 1] = `${prev} ${piece}`.replace(/\s+/g, " ").trim();
    } else if (prevCount < minWords && prevCount + count <= maxWords + 2) {
      merged[merged.length - 1] = `${prev} ${piece}`.replace(/\s+/g, " ").trim();
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

export function scoopSentence(sentence, options = {}) {
  const minWords = options.minWords ?? DEFAULT_MIN_WORDS;
  const maxWords = options.maxWords ?? DEFAULT_MAX_WORDS;
  const clean = normalizeWhitespace(sentence);
  if (!clean) return [];
  if (wordCount(clean) <= maxWords) return [clean];
  const broken = breakLongChunk(clean, minWords, maxWords);
  return mergeShortTails(broken, minWords, maxWords);
}

export function scoopText(text, options = {}) {
  const src = normalizeWhitespace(text);
  if (!src) return [];
  const scoops = [];
  for (const sentence of splitSentences(src)) {
    for (const piece of scoopSentence(sentence, options)) {
      scoops.push({
        id: `s${scoops.length + 1}`,
        text: piece,
      });
    }
  }
  return scoops;
}

export function passageFromScoops(scoops) {
  return (scoops || []).map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
}

export function scoopIdList(scoops) {
  return (scoops || []).map((s) => s.id);
}
