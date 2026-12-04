// A tiny synthesized soundtrack: no audio files, every sound is a WebAudio
// oscillator shaped in code. The context is created on the first user gesture,
// so the page stays silent until the pilot touches the controls.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AudioContext();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const t0 = ac.currentTime + (when ?? 0);
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain ?? 0.12, t0 + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    /** Call from any gesture so later sounds have a context to play in. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** The scanner's ping: a soft sweep upward. */
    ping() {
      tone(520, 0.5, 'sine', 0.07, 0, 940);
    },
    /** A survey completes: two notes that land like a stamp. */
    discovery() {
      tone(660, 0.22, 'triangle', 0.14, 0);
      tone(990, 0.4, 'triangle', 0.14, 0.14);
    },
    /** A deep scan completes: a lower, richer chord. */
    deepScan() {
      tone(440, 0.2, 'triangle', 0.12, 0);
      tone(587, 0.2, 'triangle', 0.12, 0.1);
      tone(880, 0.35, 'triangle', 0.12, 0.2);
    },
    /** A cache is collected: a quick rising arpeggio. */
    cache() {
      tone(740, 0.12, 'sine', 0.1, 0);
      tone(880, 0.12, 'sine', 0.1, 0.09);
      tone(1174, 0.25, 'sine', 0.1, 0.18);
    },
    /** An anomaly arrives: a shimmering two-note warning. */
    anomaly() {
      tone(392, 0.3, 'sine', 0.09, 0, 523);
      tone(523, 0.3, 'sine', 0.09, 0.15, 392);
    },
    /** Comet data harvested: a bright chime. */
    comet() {
      tone(1046, 0.15, 'sine', 0.1, 0);
      tone(1318, 0.3, 'sine', 0.1, 0.1);
    },
    /** Hull takes a hit: a low thud. */
    thud() {
      tone(110, 0.25, 'sawtooth', 0.12, 0, 55);
    },
    /** Docking clunk and refuel hum. */
    dock() {
      tone(330, 0.15, 'square', 0.06, 0);
      tone(440, 0.3, 'sine', 0.08, 0.12);
    },
    /** A menu click. */
    click() {
      tone(880, 0.06, 'sine', 0.06);
    },
  };
}
