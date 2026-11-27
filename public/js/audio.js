function preferReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function createAudio(getMuted) {
  let ctx = null;
  let unlocked = false;

  function context() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  }

  async function unlock() {
    const audio = context();
    if (!audio) return;
    if (audio.state === "suspended") {
      try {
        await audio.resume();
      } catch (_err) {
        /* ignore autoplay limits */
      }
    }
    unlocked = audio.state === "running";
  }

  function tone({ freq, freqEnd, duration, type = "sine", gain = 0.05, delay = 0, slide = false }) {
    if (getMuted() || preferReducedMotion()) return;
    const audio = context();
    if (!audio || audio.state !== "running") return;
    const start = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const env = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide && freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(filter);
    filter.connect(env);
    env.connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  return {
    unlock,
    get unlocked() {
      return unlocked;
    },
    click() {
      tone({ freq: 420, freqEnd: 520, duration: 0.07, gain: 0.03, type: "triangle", slide: true });
    },
    scoop() {
      tone({ freq: 330, freqEnd: 494, duration: 0.14, gain: 0.045, type: "sine", slide: true });
      tone({ freq: 494, freqEnd: 660, duration: 0.12, gain: 0.03, type: "triangle", delay: 0.07, slide: true });
    },
    pin() {
      tone({ freq: 700, duration: 0.06, gain: 0.04, type: "triangle" });
      tone({ freq: 1040, duration: 0.08, gain: 0.03, type: "sine", delay: 0.05 });
    },
    correct() {
      tone({ freq: 392, duration: 0.12, gain: 0.045, type: "sine" });
      tone({ freq: 523, duration: 0.16, gain: 0.04, type: "triangle", delay: 0.1 });
    },
    retry() {
      tone({ freq: 247, freqEnd: 196, duration: 0.16, gain: 0.03, type: "sine", slide: true });
    },
    open() {
      tone({ freq: 262, freqEnd: 392, duration: 0.2, gain: 0.04, type: "sine", slide: true });
    },
  };
}
