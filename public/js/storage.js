const KEY = "scoop.accessed.v1";

export const DEFAULT_PREFS = Object.freeze({
  mute: false,
  contrast: "warm",
  fontScale: "md",
  spacing: "comfy",
  reduceMotion: false,
});

export function memoryAdapter() {
  const bag = new Map();
  return {
    getItem(key) {
      return bag.has(key) ? bag.get(key) : null;
    },
    setItem(key, value) {
      bag.set(key, String(value));
    },
    removeItem(key) {
      bag.delete(key);
    },
  };
}

function canUse(adapter) {
  try {
    const probe = "__scoop_probe__";
    adapter.setItem(probe, "1");
    adapter.removeItem(probe);
    return true;
  } catch (_err) {
    return false;
  }
}

export function resolveAdapter(preferred) {
  if (preferred && canUse(preferred)) return preferred;
  if (typeof localStorage !== "undefined" && canUse(localStorage)) return localStorage;
  return memoryAdapter();
}

export function emptyState() {
  return {
    prefs: { ...DEFAULT_PREFS },
    pins: {},
    trails: {},
  };
}

export function loadState(adapter) {
  const store = resolveAdapter(adapter);
  try {
    const raw = store.getItem(KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return {
      prefs: { ...DEFAULT_PREFS, ...(parsed.prefs || {}) },
      pins: parsed.pins && typeof parsed.pins === "object" ? parsed.pins : {},
      trails: parsed.trails && typeof parsed.trails === "object" ? parsed.trails : {},
    };
  } catch (_err) {
    return emptyState();
  }
}

export function saveState(state, adapter) {
  const store = resolveAdapter(adapter);
  store.setItem(KEY, JSON.stringify(state));
  return state;
}

export function setPref(state, name, value) {
  if (!(name in DEFAULT_PREFS)) throw new Error(`Unknown pref: ${name}`);
  return {
    ...state,
    prefs: { ...state.prefs, [name]: value },
  };
}

export function togglePin(state, lessonId, head) {
  const key = String(lessonId || "custom");
  const current = new Set(state.pins[key] || []);
  if (current.has(head)) current.delete(head);
  else current.add(head);
  return {
    ...state,
    pins: { ...state.pins, [key]: [...current] },
  };
}

export function pinsFor(state, lessonId) {
  return [...(state.pins[String(lessonId || "custom")] || [])];
}

export function recordTrail(state, lessonId, trail) {
  return {
    ...state,
    trails: {
      ...state.trails,
      [String(lessonId || "custom")]: { ...trail, updatedAt: trail.updatedAt || Date.now() },
    },
  };
}

export function trailFor(state, lessonId) {
  return state.trails[String(lessonId || "custom")] || null;
}
