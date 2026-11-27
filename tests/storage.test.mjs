import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PREFS,
  emptyState,
  loadState,
  memoryAdapter,
  pinsFor,
  recordTrail,
  saveState,
  setPref,
  togglePin,
  trailFor,
} from "../public/js/storage.js";

test("loadState returns defaults on empty or corrupt data", () => {
  const store = memoryAdapter();
  assert.deepEqual(loadState(store).prefs, DEFAULT_PREFS);
  store.setItem("scoop.accessed.v1", "{not json");
  assert.deepEqual(loadState(store).prefs.fontScale, "md");
});

test("prefs, pins, and trails persist through save and load", () => {
  const store = memoryAdapter();
  let state = emptyState();
  state = setPref(state, "mute", true);
  state = setPref(state, "contrast", "high");
  state = togglePin(state, "inspection-line", "newcomer");
  state = togglePin(state, "inspection-line", "inspection");
  state = recordTrail(state, "inspection-line", { heardCount: 4, scoopCount: 12 });
  saveState(state, store);

  const loaded = loadState(store);
  assert.equal(loaded.prefs.mute, true);
  assert.equal(loaded.prefs.contrast, "high");
  assert.deepEqual(pinsFor(loaded, "inspection-line").sort(), ["inspection", "newcomer"]);
  assert.equal(trailFor(loaded, "inspection-line").heardCount, 4);

  const unpinned = togglePin(loaded, "inspection-line", "newcomer");
  assert.deepEqual(pinsFor(unpinned, "inspection-line"), ["inspection"]);
});

test("setPref rejects unknown keys", () => {
  assert.throws(() => setPref(emptyState(), "laser", true));
});
