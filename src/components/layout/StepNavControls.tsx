import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { StepController } from '../../hooks/useStepController';

/** Mobile fixed bottom bar: [Prev] [Step X / 6] [Auto-Play] [Next] — every target >= 44px. */
export function MobileBottomNav({ controller }: { controller: StepController }) {
  const { step, totalSteps, isPlaying, prev, next, togglePlay, setPlaying } = controller;
  const btn =
    'inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl px-3 text-sm font-semibold transition-colors active:scale-95 disabled:opacity-35';
  return (
    <nav
      aria-label="Step navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-between gap-1.5 border-t border-slate-200 bg-white/95 px-2 backdrop-blur dark:border-slate-800 dark:bg-[#0B0F19]/95"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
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
      <span className="min-w-0 text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-200" aria-live="polite">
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
        <span className="hidden min-[380px]:inline">Auto</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          next();
        }}
        disabled={step === totalSteps - 1}
        className={`${btn} bg-cyan-500 text-cyan-950`}
        aria-label="Next step"
      >
        Next <ChevronRight className="h-5 w-5" aria-hidden />
      </button>
    </nav>
  );
}

/** Desktop control strip under the stage. */
export function DesktopStageControls({ controller, pg19Steps }: { controller: StepController; pg19Steps: boolean[] }) {
  const { step, totalSteps, isPlaying, prev, next, togglePlay, goTo, setPlaying } = controller;
  const btn = 'inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors disabled:opacity-35';
  return (
    <div className="flex items-center gap-2 border-t border-slate-200 bg-white/80 px-3 py-2 dark:border-slate-800 dark:bg-[#0d1322]">
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          prev();
        }}
        disabled={step === 0}
        className={`${btn} bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700`}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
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
            className="group inline-flex h-11 w-8 items-center justify-center"
          >
            <span
              className={`block rounded-full transition-all ${i === step ? 'h-3 w-6 bg-cyan-500' : 'h-2.5 w-2.5 bg-slate-300 group-hover:bg-slate-400 dark:bg-slate-700'} ${
                pg19Steps[i] ? 'ring-2 ring-emerald-500/80 ring-offset-2 ring-offset-white dark:ring-offset-[#0d1322]' : ''
              }`}
            />
          </button>
        ))}
        <span className="ml-1 font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
          Step {step + 1} / {totalSteps}
        </span>
      </div>
      <button type="button" onClick={togglePlay} aria-pressed={isPlaying} className={`${btn} ${isPlaying ? 'bg-amber-500 text-amber-950' : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'}`}>
        {isPlaying ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        {isPlaying ? 'Pause' : 'Auto-Play'}
      </button>
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          next();
        }}
        disabled={step === totalSteps - 1}
        className={`${btn} bg-cyan-500 text-cyan-950 hover:bg-cyan-400`}
      >
        Next <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
