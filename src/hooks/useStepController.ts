import { useCallback, useEffect, useRef, useState } from 'react';
import type { TouchEvent as ReactTouchEvent } from 'react';

export const AUTO_PLAY_INTERVAL_MS = 4500;
const SWIPE_MIN_DISTANCE = 50;

export type PlaybackSpeed = 0.5 | 1 | 2;
const SPEED_ORDER: PlaybackSpeed[] = [1, 0.5, 2];
const SPEED_INTERVAL: Record<PlaybackSpeed, number> = {
  0.5: 8000,
  1: AUTO_PLAY_INTERVAL_MS,
  2: 2500,
};

export interface StepControllerOptions {
  totalSteps: number;
  /** Changing this key resets the controller to `initialStep` (e.g. module id). */
  resetKey: string;
  initialStep?: number;
  /** Temporarily pauses the auto-play timer (e.g. while inspecting a node tooltip). */
  paused?: boolean;
  /** Called when auto-play runs past the last step. Return true if the caller handled it (e.g. moved to next module). */
  onReachEnd?: () => boolean;
}

export interface StepController {
  step: number;
  totalSteps: number;
  isPlaying: boolean;
  isSuspended: boolean;
  speed: PlaybackSpeed;
  intervalMs: number;
  direction: 1 | -1;
  next: () => void;
  prev: () => void;
  goTo: (index: number) => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  cycleSpeed: () => void;
  swipeHandlers: {
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => void;
    onTouchEnd: (e: ReactTouchEvent<HTMLElement>) => void;
  };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable || target.getAttribute('role') === 'separator';
}

export function useStepController({ totalSteps, resetKey, initialStep = 0, paused = false, onReachEnd }: StepControllerOptions): StepController {
  const [step, setStep] = useState(initialStep);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [tabHidden, setTabHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [prevKey, setPrevKey] = useState(resetKey);
  const touchStart = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const onReachEndRef = useRef(onReachEnd);
  const stepRef = useRef(step);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    onReachEndRef.current = onReachEnd;
  }, [onReachEnd]);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Reset when the module changes (adjust-state-during-render pattern).
  if (prevKey !== resetKey) {
    setPrevKey(resetKey);
    setStep(Math.min(Math.max(initialStep, 0), totalSteps - 1));
    setDirection(1);
  }

  const goTo = useCallback(
    (index: number) => {
      const clamped = Math.min(Math.max(index, 0), totalSteps - 1);
      setDirection(clamped >= stepRef.current ? 1 : -1);
      setStep(clamped);
    },
    [totalSteps],
  );

  const next = useCallback(() => {
    setDirection(1);
    setStep((s) => Math.min(s + 1, totalSteps - 1));
  }, [totalSteps]);

  const prev = useCallback(() => {
    setDirection(-1);
    setStep((s) => Math.max(s - 1, 0));
  }, []);

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), []);

  const cycleSpeed = useCallback(() => {
    setSpeed((cur) => SPEED_ORDER[(SPEED_ORDER.indexOf(cur) + 1) % SPEED_ORDER.length]!);
  }, []);

  const intervalMs = SPEED_INTERVAL[speed];
  const isSuspended = isPlaying && (paused || tabHidden);

  // Auto-play loop. Pauses automatically while inspecting a node or when tab is hidden.
  useEffect(() => {
    if (!isPlaying || paused || tabHidden) return undefined;
    const timer = window.setInterval(() => {
      if (stepRef.current < totalSteps - 1) {
        setDirection(1);
        setStep(stepRef.current + 1);
        return;
      }
      const handled = onReachEndRef.current?.() ?? false;
      if (!handled) setIsPlaying(false);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, paused, tabHidden, totalSteps, intervalMs]);

  // Keyboard: ← → and Space.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        prev();
      } else if (e.key === ' ' || e.code === 'Space') {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === 'BUTTON' || el.tagName === 'A')) return; // native activation
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, togglePlay]);

  const onTouchStart = useCallback((e: ReactTouchEvent<HTMLElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const target = e.target as HTMLElement;
    touchStart.current = { x: t.clientX, y: t.clientY, ignore: Boolean(target.closest('[data-no-swipe]')) };
  }, []);

  const onTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const start = touchStart.current;
      touchStart.current = null;
      const t = e.changedTouches[0];
      if (!start || !t || start.ignore) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      setIsPlaying(false);
      if (dx < 0) next();
      else prev();
    },
    [next, prev],
  );

  return {
    step,
    totalSteps,
    isPlaying,
    isSuspended,
    speed,
    intervalMs,
    direction,
    next,
    prev,
    goTo,
    togglePlay,
    setPlaying: setIsPlaying,
    cycleSpeed,
    swipeHandlers: { onTouchStart, onTouchEnd },
  };
}
