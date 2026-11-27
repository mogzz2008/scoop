import { splitSentences, wordCount, tokenizeWords } from "./scoop.js";
import { flagWords, indexGlossary, lookup, tokenizeWithIndex } from "./glossary.js";

function matchNumber(source, replacement) {
  const src = source.toLowerCase();
  const isPlural = /s$/.test(src) && !/ss$/.test(src) && !/ous$/.test(src) && src !== replacement.toLowerCase();
  if (!isPlural) return replacement;
  const words = replacement.split(" ");
  const last = words[words.length - 1];
  if (/s$/.test(last) || last.includes("/")) return replacement;
  if (last.endsWith("y") && last.length > 1 && !"aeiou".includes(last.at(-2))) {
    words[words.length - 1] = `${last.slice(0, -1)}ies`;
  } else {
    words[words.length - 1] = `${last}s`;
  }
  return words.join(" ");
}

function matchCase(source, replacement) {
  if (!source) return replacement;
  const numbered = matchNumber(source, replacement);
  if (source === source.toUpperCase() && source.length > 1) return numbered.toUpperCase();
  if (source[0] === source[0].toUpperCase()) {
    return numbered.charAt(0).toUpperCase() + numbered.slice(1);
  }
  return numbered;
}

const AN_EXCEPTIONS = new Set(["university", "useful", "one", "once", "european", "union", "uniform", "unique", "unit", "user"]);

export function fixArticles(text) {
  return String(text || "").replace(/\b([Aa])\s+([A-Za-z][A-Za-z'-]*)/g, (match, article, word) => {
    const lower = word.toLowerCase();
    const vowel = /^[aeiou]/.test(lower) && !AN_EXCEPTIONS.has(lower);
    const wantAn = vowel;
    const hasAn = article.toLowerCase() === "an";
    if (wantAn === hasAn) return match;
    const next = wantAn ? (article === "A" ? "An" : "an") : (article === "A" || article === "An" ? "A" : "a");
    return `${next} ${word}`;
  });
}

export function replaceWithGlossary(text, glossary) {
  const map = glossary instanceof Map ? glossary : indexGlossary(glossary);
  const tokens = tokenizeWithIndex(text);
  let changed = 0;
  const parts = tokens.map((tok) => {
    if (!tok.isWord) return tok.value;
    const entry = lookup(map, tok.value);
    if (!entry || !entry.simpler) return tok.value;
    const simpler = entry.simpler;
    if (simpler.toLowerCase() === tok.value.toLowerCase()) return tok.value;
    changed += 1;
    return matchCase(tok.value, simpler);
  });
  return { text: fixArticles(parts.join("")), changed };
}

export function splitLongSentences(text, maxWords = 22) {
  const out = [];
  for (const sentence of splitSentences(text)) {
    if (wordCount(sentence) <= maxWords) {
      out.push(sentence);
      continue;
    }
    const words = sentence.match(/\S+/g) || [sentence];
    const mid = Math.ceil(words.length / 2);
    const left = words.slice(0, mid).join(" ");
    let right = words.slice(mid).join(" ");
    if (right && !/[.!?]$/.test(right)) {
      right = right.replace(/[.!?]+$/, "");
      if (!/[.!?]$/.test(right)) right = `${right}.`;
    }
    out.push(left.replace(/[,;:]$/, ".") + (left.endsWith(".") ? "" : "."));
    out.push(right);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

export function simplifyText(text, glossary, options = {}) {
  const maxWords = options.maxWords ?? 22;
  const replaced = replaceWithGlossary(text, glossary);
  const split = fixArticles(splitLongSentences(replaced.text, maxWords));
  const flags = flagWords(text, glossary);
  return {
    text: split,
    changed: replaced.changed,
    flagged: flags.map((f) => f.head),
    kind: "glossary-help",
    label: "Glossary help — not a full rewrite",
  };
}

export function simplifyScoops(scoops, glossary, options = {}) {
  return (scoops || []).map((scoop) => {
    const result = simplifyText(scoop.text, glossary, options);
    return {
      ...scoop,
      plain: result.text,
      plainKind: result.kind,
      changed: result.changed,
    };
  });
}

export function countAcademicWords(text, glossary) {
  return flagWords(text, glossary).length;
}

export function readingMeta(text) {
  const words = tokenizeWords(text);
  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  const avg = words.length / sentences;
  return {
    words: words.length,
    sentences,
    averageWordsPerSentence: Number(avg.toFixed(1)),
  };
}
