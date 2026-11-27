export function chunkForSpeech(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

export function pickVoice(voices, lang = "en") {
  const list = Array.isArray(voices) ? voices : [];
  const english = list.filter((v) => (v.lang || "").toLowerCase().startsWith(lang));
  const preferred = english.find((v) => /natural|jenny|aria|guy|samantha|daniel|google us/i.test(v.name));
  return preferred || english[0] || list[0] || null;
}

export function createSpeech() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  function speak(text, options = {}) {
    if (!supported) return false;
    const clean = chunkForSpeech(text);
    if (!clean) return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = options.rate ?? 0.92;
    utterance.pitch = options.pitch ?? 1;
    utterance.lang = options.lang ?? "en-US";
    const voice = pickVoice(window.speechSynthesis.getVoices(), "en");
    if (voice) utterance.voice = voice;
    if (options.onend) utterance.onend = options.onend;
    if (options.onerror) utterance.onerror = options.onerror;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function stop() {
    if (supported) window.speechSynthesis.cancel();
  }

  return {
    supported,
    speak,
    stop,
  };
}
