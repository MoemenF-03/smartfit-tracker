"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { clampRestTarget, restPhase, REST_TARGET_FALLBACK, type RestPhase } from "@/lib/rest";

export interface RestTimerState {
  /** Wall-clock moment the rest started, or null when nothing is running. */
  anchorMs: number | null;
  /** Draft set id the rest hangs off, so the owner can un-complete it. */
  anchorSetId: string | null;
  targetSeconds: number;
  /** Negative once the target has passed — the clock counts up, never stops. */
  remainingSeconds: number;
  phase: RestPhase;
  hasFired: boolean;
  muted: boolean;
}

export interface RestTimerApi {
  start(setId: string, targetSeconds: number, anchorMs: number): void;
  stop(): void;
  /** Session-local nudge to the running clock; never touches the saved default. */
  adjust(deltaSeconds: number): void;
  setTarget(seconds: number): void;
  toggleMute(): void;
  /** MUST be called synchronously from the click handler — see below. */
  unlockAudio(): void;
}

interface Anchor {
  ms: number;
  setId: string;
}

/**
 * Screen Wake Lock, described locally rather than leaned on from lib.dom: the
 * API is absent on iOS and desktop Safari, and typing it ourselves keeps the
 * feature-detection honest instead of hiding behind an ambient declaration.
 */
interface WakeLockSentinelLike {
  release(): Promise<void>;
}
interface WakeLockLike {
  request(type: "screen"): Promise<WakeLockSentinelLike>;
}
type NavigatorWithWakeLock = Navigator & { wakeLock?: WakeLockLike };
type WindowWithWebkitAudio = Window & { webkitAudioContext?: typeof AudioContext };

/**
 * The rest countdown's timing engine, kept out of JSX.
 *
 * Every displayed value is recomputed from `Date.now() - anchorMs` on render.
 * Nothing accumulates: background tabs clamp timers to a second or more and
 * mobile Safari freezes them outright on lock, so a `remaining - 1` tick would
 * come back from a pocketed phone confidently wrong rather than obviously
 * broken. The timers here only trigger repaints and the one-shot alert.
 */
export function useRestTimer(): [RestTimerState, RestTimerApi] {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [targetSeconds, setTargetSeconds] = useState(REST_TARGET_FALLBACK);
  const [muted, setMuted] = useState(false);
  const [hasFired, setHasFired] = useState(false);

  // Repaint trigger only. The value is never read — see the render maths below.
  const [, setTick] = useState(0);

  // Read from timeout callbacks, so they must be refs rather than state.
  const firedRef = useRef(false);
  const mutedRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  /**
   * An AudioContext starts suspended and `resume()` only succeeds inside a live
   * user gesture. This has to run straight from the set-complete click — not
   * from an effect, not after an await — or the gesture is already spent and
   * the alert is silent for the whole session.
   */
  const unlockAudio = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const Ctor = window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!Ctor) return;
      audioRef.current ??= new Ctor();
      if (audioRef.current.state !== "running") void audioRef.current.resume();
    } catch {
      // Audio is a courtesy; the visual and haptic channels carry the alert.
    }
  }, []);

  /** Three short blips from an oscillator — the app ships no audio assets. */
  const playAlert = useCallback(() => {
    const ctx = audioRef.current;
    // iOS re-suspends a context when the app backgrounds, so re-check rather
    // than assuming the unlock from the tap still holds.
    if (!ctx || ctx.state !== "running") return;
    try {
      const startAt = ctx.currentTime;
      for (let i = 0; i < 3; i += 1) {
        const at = startAt + i * 0.18;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(i === 2 ? 1320 : 880, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.16);
      }
    } catch {
      // A throw here would land inside a timeout and take the tick with it.
    }
  }, []);

  /**
   * Idempotent on purpose: timers do run in background tabs, just late, so the
   * scheduled alarm and the visibility re-sync can both arrive for the same
   * rest. Whichever gets there first wins and the other is a no-op.
   */
  const fire = useCallback(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    setHasFired(true);
    if (mutedRef.current) return;
    playAlert();
    try {
      navigator.vibrate?.([120, 60, 120]);
    } catch {
      // Undefined on iOS and desktop Safari, and throws inside some iframes.
    }
  }, [playAlert]);

  const releaseWakeLock = useCallback(() => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel) void sentinel.release().catch(() => {});
  }, []);

  const requestWakeLock = useCallback(() => {
    if (typeof navigator === "undefined" || wakeLockRef.current) return;
    const wakeLock = (navigator as NavigatorWithWakeLock).wakeLock;
    if (!wakeLock) return;
    // Rejects outright while the document is hidden — the countdown is correct
    // without it, so a failure is silent.
    void wakeLock
      .request("screen")
      .then((sentinel) => {
        wakeLockRef.current = sentinel;
      })
      .catch(() => {});
  }, []);

  /**
   * The screen stays awake for as long as a rest is running — keyed on whether
   * one is, not on the anchor itself, so nudging the target by 15 s does not
   * drop and re-take the lock.
   */
  const resting = anchor !== null;
  useEffect(() => {
    if (!resting) return;

    requestWakeLock();

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      // The OS drops the lock when the screen goes off and the sentinel is
      // already dead, so let go of it before asking for a fresh one.
      releaseWakeLock();
      requestWakeLock();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      releaseWakeLock();
    };
  }, [resting, releaseWakeLock, requestWakeLock]);

  /**
   * One effect owns everything the countdown itself needs: the self-correcting
   * repaint tick, the one-shot alarm and the foreground re-sync. All of it is
   * torn down in the return, so StrictMode's double invocation in dev cannot
   * leave a second clock running at double speed.
   */
  useEffect(() => {
    if (!anchor) return;

    const fireAtMs = anchor.ms + targetSeconds * 1000;

    let tickTimer = 0;
    const scheduleTick = () => {
      // Aim at the next true second boundary measured from the anchor, so the
      // digit flips on time instead of drifting by each timeout's own lateness.
      const delay = 1000 - ((Date.now() - anchor.ms) % 1000);
      tickTimer = window.setTimeout(() => {
        setTick((value) => value + 1);
        scheduleTick();
      }, delay);
    };
    scheduleTick();

    const alarm = window.setTimeout(fire, Math.max(0, fireAtMs - Date.now()));

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      // Repaint before the browser does, so the first frame back is already
      // right rather than up to a second stale.
      setTick((value) => value + 1);
      if (Date.now() >= fireAtMs) fire();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(tickTimer);
      window.clearTimeout(alarm);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [anchor, targetSeconds, fire]);

  const start = useCallback((setId: string, seconds: number, anchorMs: number) => {
    // A new anchor is the only thing that clears the fired guard — adjusting or
    // re-targeting a rest that has already alerted must not alert again.
    firedRef.current = false;
    setHasFired(false);
    setTargetSeconds(clampRestTarget(seconds));
    setAnchor({ ms: anchorMs, setId });
  }, []);

  const stop = useCallback(() => {
    firedRef.current = false;
    setHasFired(false);
    setAnchor(null);
  }, []);

  const adjust = useCallback((deltaSeconds: number) => {
    setTargetSeconds((current) => clampRestTarget(current + deltaSeconds));
  }, []);

  const setTarget = useCallback((seconds: number) => {
    setTargetSeconds(clampRestTarget(seconds));
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((current) => !current);
  }, []);

  const remainingSeconds =
    anchor === null ? 0 : targetSeconds - (Date.now() - anchor.ms) / 1000;

  const state: RestTimerState = {
    anchorMs: anchor?.ms ?? null,
    anchorSetId: anchor?.setId ?? null,
    targetSeconds,
    remainingSeconds,
    phase: anchor === null ? "stale" : restPhase(remainingSeconds, targetSeconds),
    hasFired,
    muted,
  };

  const api = useMemo<RestTimerApi>(
    () => ({ start, stop, adjust, setTarget, toggleMute, unlockAudio }),
    [start, stop, adjust, setTarget, toggleMute, unlockAudio],
  );

  return [state, api];
}
