const VOLUME_KEY = 'study-kanban.volume';

/** Chime loudness, 0 to 1, kept on this device like the theme. */
export function getVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY) ?? 1);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  } catch {
    return 1;
  }
}

/**
 * Loudness is heard roughly logarithmically, so a linear gain puts nearly all of
 * the audible change in the slider's lowest fifth; squaring spreads it evenly.
 */
const gainOf = (volume: number) => volume * volume;

export function setVolume(v: number) {
  const volume = Math.min(1, Math.max(0, v));
  // Live, so chimes already scheduled follow the slider.
  if (master) master.gain.value = gainOf(volume);
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Storage blocked: the chimes stay at full volume.
  }
}

/** Pomodoro phase switches: back to work rises and ends bright, a break falls and settles. */
export const CUE_CHIMES = {
  work: [659.3, 880, 1318.5],
  break: [987.8, 783.99, 587.3],
};

/** A timer's end: three soft rising notes. */
const DONE_NOTES = [880, 1174.7, 1568];

export type Sound = 'done' | 'alarm' | keyof typeof CUE_CHIMES;

/** How long a timer's alarm rings unless dismissed: the done chime again every ALARM_EVERY_MS. */
export const ALARM_MS = 10_000;
const ALARM_EVERY_MS = 3500;

/** A suspended context that resumes later still rings a chime this late, not later. */
const LATE_MS = 2000;

let ctx: AudioContext | null = null;
/** Every chime goes through this gain, which carries the volume. */
let master: GainNode | null = null;
const stateListeners = new Set<() => void>();

/**
 * The page's one AudioContext, created on first use and kept. Browsers start it
 * suspended unless the page has had a click or key press (Safari: unless it is
 * created or resumed inside one), so every call also tries to resume it.
 */
function audio(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = gainOf(getVolume());
      master.connect(ctx.destination);
      ctx.addEventListener('statechange', () => stateListeners.forEach((f) => f()));
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null; // No Web Audio: "Done" still shows.
  }
}

/** Creates or resumes the context. Call it inside a click or key press that starts something that will chime. */
export const wakeAudio = () => void audio();

/** Resumes the context if there is one (for a page-wide gesture listener: never creates one). */
export function resumeAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}

/** Whether a chime scheduled now would ring on time. */
export const audioRunning = () => ctx?.state === 'running';

/**
 * Audio clock minus wall clock, in seconds. A scheduled chime rings on time only
 * while this holds: the audio clock stops while the computer sleeps.
 */
export const audioClockOffset = () => (ctx ? ctx.currentTime - Date.now() / 1000 : 0);

/** Called when the context starts, suspends or is interrupted. */
export function onAudioState(f: () => void): () => void {
  stateListeners.add(f);
  return () => void stateListeners.delete(f);
}


interface Tone {
  /** Rounds of the notes, 0.9 s apart. */
  rounds: number;
  /** Seconds between the notes of a round. */
  step: number;
  /** Seconds each note takes to fade out. */
  tail: number;
  /** Epoch ms it is due. */
  at: number;
  /** Loudest gain of a note (before the volume). */
  peak: number;
  /** A suspended context that resumes later than this (ms) after `at` skips it. */
  late: number;
}

/** Notes as soft sine chimes (no audio file, so nothing for the CSP to allow). */
function tone(notes: number[], opts: Partial<Tone>): () => void {
  const { rounds = 1, step = 0.16, tail = 0.7, at = Date.now(), peak = 0.16, late = LATE_MS } = opts;
  const c = audio();
  const out = master;
  if (!c || !out) return () => {};
  const oscs: OscillatorNode[] = [];
  let cancelled = false;
  const play = () => {
    if (cancelled || Date.now() - at > late) return;
    const t = c.currentTime + Math.max(0, (at - Date.now()) / 1000);
    try {
      for (let round = 0; round < rounds; round++) {
        notes.forEach((freq, i) => {
          const start = t + round * 0.9 + i * step;
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + tail);
          osc.connect(gain).connect(out);
          osc.onended = () => gain.disconnect();
          osc.start(start);
          osc.stop(start + tail + 0.05);
          oscs.push(osc);
        });
      }
    } catch {
      // No audio device: "Done" still shows.
    }
  };
  if (c.state === 'running') play();
  else c.resume().then(play, () => {});
  return () => {
    cancelled = true;
    for (const osc of oscs) {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
    }
  };
}

/**
 * Notes, rounds 0.9 s apart. `at` (epoch ms) schedules it ahead on the audio
 * clock, which keeps time in a background tab where timers are throttled.
 * Returns a cancel for what has not rung yet. A suspended context rings it once
 * it resumes, unless that is more than LATE_MS after it was due.
 */
export const chime = (notes = DONE_NOTES, rounds = 3, step = 0.16, tail = 0.7, at = Date.now()) =>
  tone(notes, { rounds, step, tail, at });

/**
 * The app's chimes by name: a timer's end (`alarm`: repeated until ALARM_MS has passed or it is
 * cancelled, each repeat scheduled ahead too), a pomodoro's switch to work or to a break.
 */
export function playSound(sound: Sound, at = Date.now()): () => void {
  if (sound === 'alarm') {
    const rings: (() => void)[] = [];
    for (let t = at; t < at + ALARM_MS; t += ALARM_EVERY_MS) rings.push(chime(DONE_NOTES, 3, 0.16, 0.7, t));
    return () => rings.forEach((cancel) => cancel());
  }
  return sound === 'done' ? chime(DONE_NOTES, 3, 0.16, 0.7, at) : chime(CUE_CHIMES[sound], 1, 0.6, 1.7, at);
}

// --- card sounds ---

const CARD_SOUNDS_KEY = 'study-kanban.card-sounds';

/** Whether picking up and dropping a card makes a sound (off unless turned on, on this device). */
export function getCardSounds(): boolean {
  try {
    return localStorage.getItem(CARD_SOUNDS_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setCardSounds(on: boolean) {
  try {
    localStorage.setItem(CARD_SOUNDS_KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked: card sounds stay off.
  }
}

/**
 * The timer chime's voice two octaves and more down, one soft sine note each:
 * a card lifts on G3 and lands a fifth lower, on C3.
 */
const CARD_CHIMES = {
  pick: 196,
  drop: 130.8,
};

export type CardSound = keyof typeof CARD_CHIMES;

/**
 * A card chime, unless card sounds are off. Quieter than every other sound
 * (half a timer note's gain): it comes with every drag. Never late: a drag
 * sound only fits its moment.
 */
export function cardSound(sound: CardSound, force = false) {
  if (!force && !getCardSounds()) return;
  tone([CARD_CHIMES[sound]], { tail: 0.45, peak: 0.08, late: 150 });
}

/**
 * Starts the audio as a card is pressed, so the pick-up chime that follows a
 * few pixels of movement is not held up by a context that is still starting.
 */
export function primeCardSounds() {
  if (getCardSounds()) wakeAudio();
}
