import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

export function readJson(rel) {
  return JSON.parse(readFileSync(resolve(root, rel), "utf8"));
}

export function loadLessons() {
  return readJson("public/data/lessons.json");
}

export function loadGlossary() {
  return readJson("public/data/glossary.json");
}
