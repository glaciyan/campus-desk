import { useEffect, useRef, useState } from 'react';
import {
  ALARM_MS,
  audioClockOffset,
  audioRunning,
  onAudioState,
  playSound,
  resumeAudio,
  wakeAudio,
  type Sound,
} from '../lib/chime';
import type { Entry } from './entries';
import { bringToFront, type JobView } from './store';

/** A chime scheduled on the audio clock for a job's `nextChime`. */
interface Scheduled {
  /** The `nextChime` it was scheduled for (sound@at). */
  key: string;
  sound: Sound;
  at: number;
  /** audioClockOffset() when scheduled. */
  offset: number;
  cancel: () => void;
}

/** Audio and wall clock may part this much (s) before a chime counts as off: they drift a little anyway. */
const MAX_DRIFT_S = 1;
const drifted = (s: Scheduled) => Math.abs(audioClockOffset() - s.offset) > MAX_DRIFT_S;

/** Rings what the jobs ask for: finishes, phase cues, and chimes scheduled ahead of time. */
export function useJobChimes(entries: Entry[]) {
  // Chimes are scheduled ahead on the audio clock (below), so they ring on time even when the
  // browser throttles this tab's timers (hidden for a few minutes, it re-renders about once a
  // minute). The two effects that follow are the fallback for when nothing could be scheduled
  // (audio still suspended): they ring as soon as the island sees the change.
  const scheduled = useRef(new Map<string, Scheduled>());
  /** Whether a scheduled chime for this job has already rung. */
  const rang = (id: string) => {
    const s = scheduled.current.get(id);
    return !!s && s.at <= Date.now() && !drifted(s);
  };

  // Every job chimes once per finish (a restarted timer chimes again); some open the island.
  const chimed = useRef(new Set<string>());
  for (const e of entries) if (!e.view.finished) chimed.current.delete(e.job.id);
  const finishedKey = entries
    .filter((e) => e.view.finished)
    .map((e) => e.job.id)
    .join(' ');
  useEffect(() => {
    const fresh = entries.filter((e) => e.view.finished && !chimed.current.has(e.job.id));
    if (!fresh.length) return;
    fresh.forEach((e) => chimed.current.add(e.job.id));
    const unrung = fresh.filter((e) => !rang(e.job.id));
    // An alarm rings on until dismissed, so it is kept with the scheduled ones to be cancelled;
    // one that is long over (a timer that ran out before a reload) stays quiet.
    const alarm = unrung.find((e) => e.view.nextChime?.sound === 'alarm');
    const now = Date.now();
    if (alarm?.view.nextChime && alarm.view.nextChime.at + ALARM_MS > now) {
      const next = alarm.view.nextChime;
      scheduled.current.get(alarm.job.id)?.cancel();
      scheduled.current.set(alarm.job.id, {
        key: chimeKeyOf(next),
        sound: 'alarm',
        at: now,
        offset: audioClockOffset(),
        cancel: playSound('alarm'),
      });
    }
    if (unrung.some((e) => e.view.nextChime?.sound !== 'alarm')) playSound('done');
    const opener = fresh.find((e) => e.view.expandOnFinish);
    if (opener) bringToFront(opener.job.id);
    // Keyed on what finished (finishedKey), not on `entries`, which is new every render.
  }, [finishedKey]);

  // A running job can cue a chime too (pomodoro phase change); the first sight of a job is silent.
  const cues = useRef(new Map<string, string>());
  const cueKey = entries.map((e) => `${e.job.id}:${e.view.cue ?? ''}`).join(' ');
  useEffect(() => {
    let ring: string | null = null;
    for (const e of entries) {
      const cue = e.view.cue;
      if (cue === undefined) continue;
      const prev = cues.current.get(e.job.id);
      if (prev !== undefined && prev !== cue && !rang(e.job.id)) ring = cue.split(':')[0];
      cues.current.set(e.job.id, cue);
    }
    if (ring === 'work' || ring === 'break') playSound(ring);
    // Keyed on the cues (cueKey), not on `entries`.
  }, [cueKey]);

  // Scheduling. Runs after the fallbacks above, which still need the record of what rang.
  // A browser only lets audio start after a click or key press, so every one resumes it.
  const [audioState, setAudioState] = useState(0);
  useEffect(() => onAudioState(() => setAudioState((n) => n + 1)), []);
  useEffect(() => {
    window.addEventListener('pointerdown', resumeAudio, true);
    window.addEventListener('keydown', resumeAudio, true);
    return () => {
      window.removeEventListener('pointerdown', resumeAudio, true);
      window.removeEventListener('keydown', resumeAudio, true);
    };
  }, []);
  const chimeKeyOf = (c: JobView['nextChime']) => (c ? `${c.sound}@${c.at}` : '');
  const chimeKey = entries.map((e) => `${e.job.id}:${chimeKeyOf(e.view.nextChime)}`).join(' ');
  useEffect(() => {
    const now = Date.now();
    const running = audioRunning();
    const want = new Map(entries.flatMap((e) => (e.view.nextChime ? [[e.job.id, e.view.nextChime] as const] : [])));
    for (const [id, s] of scheduled.current) {
      const same = s.key === chimeKeyOf(want.get(id));
      if (drifted(s)) {
        // The computer slept: the audio clock lags, so this rings late or not yet. Start over.
        s.cancel();
        scheduled.current.delete(id);
      } else if (s.at <= now) {
        // Already rang: kept while the job still shows that chime, so the fallbacks stay quiet.
        // An alarm still ringing stops with it (dismissed, restarted, expired).
        if (!same) {
          if (s.sound === 'alarm') s.cancel();
          scheduled.current.delete(id);
        }
      } else if (!same || !running) {
        // Paused, stopped or restarted, or the audio was suspended (a chime held back by a
        // suspended context would ring late; the fallbacks cover it instead).
        s.cancel();
        scheduled.current.delete(id);
      }
    }
    if (!want.size) return;
    // Not running yet: try now; the state change brings this effect back.
    if (!running) return wakeAudio();
    for (const [id, next] of want) {
      if (next.at > now && !scheduled.current.has(id)) {
        const offset = audioClockOffset();
        scheduled.current.set(id, {
          key: chimeKeyOf(next),
          sound: next.sound,
          at: next.at,
          offset,
          cancel: playSound(next.sound, next.at),
        });
      }
    }
    // Keyed on the wanted chimes (chimeKey) and the audio state.
  }, [chimeKey, audioState]);
  // After a sleep nothing above changes, but the clock tick re-renders: reschedule from here.
  useEffect(() => {
    for (const s of scheduled.current.values()) {
      if (s.at > Date.now() && drifted(s)) return setAudioState((n) => n + 1);
    }
  });
  // Signing out or locking: nothing rings on the lock screen.
  useEffect(() => {
    const pending = scheduled.current;
    return () => {
      pending.forEach((s) => (s.at > Date.now() || s.sound === 'alarm') && s.cancel());
      pending.clear();
    };
  }, []);
}
