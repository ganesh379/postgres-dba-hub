import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { StepController } from '../../hooks/useStepController';

interface NavExtraProps {
  hasNextModule?: boolean;
  onNextModule?: () => void;
}

/** Mobile fixed bottom bar: [Prev] [Step X / 6] [Auto-Play] [Next] — every target >= 44px. */
export function MobileBottomNav({ controller, hasNextModule, onNextModule }: { controller: StepController } & NavExtraProps) {
  const { step, totalSteps, isPlaying, isSuspended, intervalMs, prev, next, togglePlay, setPlaying } = controller;
  const atLastStep = step === totalSteps - 1;
  const canAdvanceModule = atLastStep && Boolean(hasNextModule && onNextModule);
  const btn =
    'inline-flex h-11 min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors active:scale-95 disabled:opacity-35';
  return (
    <nav
      aria-label="Step navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-between gap-1.5 border-t border-slate-200 bg-white/95 px-2 backdrop-blur dark:border-slate-800 dark:bg-[#0B0F19]/95"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {isPlaying && !isSuspended && (
        <motion.div
          key={`mob-bar-${step}-${intervalMs}`}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: intervalMs / 1000, ease: 'linear' }}
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left bg-gradient-to-r from-emerald-400 to-cyan-400"
        />
      )}
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          prev();
        }}
        disabled={step === 0}
        className={`${btn} bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100`}
        aria-label="Previous step"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden /> Prev
      </button>
      <span className="min-w-0 whitespace-nowrap text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-200" aria-live="polite">
        Step {step + 1} / {totalSteps}
      </span>
      <button
        type="button"
        onClick={togglePlay}
        aria-pressed={isPlaying}
        className={`${btn} ${isPlaying ? 'bg-amber-500 text-amber-950' : 'bg-emerald-500 text-emerald-950'}`}
        aria-label={isPlaying ? 'Pause auto-play' : 'Start auto-play'}
      >
        {isPlaying ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />}
        <span className="hidden min-[380px]:inline">{isPlaying ? (isSuspended ? 'Paused' : 'Pause') : 'Auto'}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          if (canAdvanceModule) onNextModule?.();
          else next();
        }}
        disabled={atLastStep && !canAdvanceModule}
        className={`${btn} ${canAdvanceModule ? 'bg-emerald-500 text-emerald-950' : 'bg-cyan-500 text-cyan-950'}`}
        aria-label={canAdvanceModule ? 'Continue to next module' : 'Next step'}
      >
        {canAdvanceModule ? 'Next Mod' : 'Next'} <ChevronRight className="h-5 w-5" aria-hidden />
      </button>
    </nav>
  );
}

/** Desktop control strip under the stage. */
export function DesktopStageControls({
  controller,
  pg19Steps,
  hasNextModule,
  onNextModule,
}: { controller: StepController; pg19Steps: boolean[] } & NavExtraProps) {
  const { step, totalSteps, isPlaying, isSuspended, speed, intervalMs, prev, next, togglePlay, goTo, setPlaying, cycleSpeed } = controller;
  const atLastStep = step === totalSteps - 1;
  const canAdvanceModule = atLastStep && Boolean(hasNextModule && onNextModule);
  const btn =
    'inline-flex h-10 min-w-[44px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:opacity-35 lg:h-11 lg:gap-1.5 lg:px-3 lg:text-sm';
  return (
    <div className="relative flex items-center justify-between gap-2 border-t border-slate-200 bg-white/80 px-2.5 py-2 dark:border-slate-800 dark:bg-[#0d1322] lg:px-3">
      {isPlaying && !isSuspended && (
        <motion.div
          key={`desk-bar-${step}-${intervalMs}`}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: intervalMs / 1000, ease: 'linear' }}
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left bg-gradient-to-r from-emerald-400 to-cyan-400"
        />
      )}
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          prev();
        }}
        disabled={step === 0}
        className={`${btn} bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700`}
      >
        <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden /> Prev
      </button>

      <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
        <div className="hidden items-center gap-1 2xl:flex">
          {Array.from({ length: totalSteps }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setPlaying(false);
                goTo(i);
              }}
              aria-label={`Go to step ${i + 1}`}
              aria-current={i === step ? 'step' : undefined}
              className="group inline-flex h-11 w-7 shrink-0 items-center justify-center"
            >
              <span
                className={`block rounded-full transition-all ${i === step ? 'h-3 w-6 bg-cyan-500' : 'h-2.5 w-2.5 bg-slate-300 group-hover:bg-slate-400 dark:bg-slate-700'} ${
                  pg19Steps[i] ? 'ring-2 ring-emerald-500/80 ring-offset-2 ring-offset-white dark:ring-offset-[#0d1322]' : ''
                }`}
              />
            </button>
          ))}
        </div>
        <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
          Step {step + 1} / {totalSteps}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={cycleSpeed}
          className="inline-flex h-10 min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 lg:h-11"
          aria-label={`Auto-play speed ${speed}x (click to change)`}
          title="Auto-play speed"
        >
          {speed}×
        </button>
        <button
          type="button"
          onClick={togglePlay}
          aria-pressed={isPlaying}
          className={`${btn} ${isPlaying ? 'bg-amber-500 text-amber-950' : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'}`}
        >
          {isPlaying ? <Pause className="h-4 w-4 shrink-0" aria-hidden /> : <Play className="h-4 w-4 shrink-0" aria-hidden />}
          {isPlaying ? (
            <span>{isSuspended ? 'Hold' : 'Pause'}</span>
          ) : (
            <>
              <span className="hidden xl:inline">Auto-Play</span>
              <span className="xl:hidden">Auto</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            if (canAdvanceModule) onNextModule?.();
            else next();
          }}
          disabled={atLastStep && !canAdvanceModule}
          className={`${btn} ${canAdvanceModule ? 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400' : 'bg-cyan-500 text-cyan-950 hover:bg-cyan-400'}`}
          aria-label={canAdvanceModule ? 'Continue to next module' : 'Next step'}
        >
          {canAdvanceModule ? 'Next Mod' : 'Next'} <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </div>
    </div>
  );
}
