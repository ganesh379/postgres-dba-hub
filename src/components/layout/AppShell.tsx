import { AnimatePresence, motion } from 'framer-motion';
import { BookMarked, Database, Keyboard, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { curriculum, findModuleBySlug, PART_META } from '../../data/curriculumIndex';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useProgress } from '../../hooks/useProgress';
import { useStepController } from '../../hooks/useStepController';
import { useTheme } from '../../hooks/useTheme';
import type { DbaModule } from '../../types/curriculum';
import { Pg19Badge } from '../common/Pg19Badge';
import { StepInspector } from '../inspector/StepInspector';
import { AnimatedSvgStage } from '../visualizer/AnimatedSvgStage';
import { CurriculumSidebar } from './CurriculumSidebar';
import { DesktopStageControls, MobileBottomNav } from './StepNavControls';

interface NavTarget {
  moduleId: string;
  entryStep: number;
}

function initialTarget(lastModuleId: string | null, lastStep: number): NavTarget {
  const m = /^#\/([\w-]+)(?:\/(\d+))?/.exec(window.location.hash);
  if (m) {
    const mod = findModuleBySlug(m[1]!);
    if (mod) {
      const step = Math.min(Math.max(Number(m[2] ?? '1') - 1, 0), mod.steps.length - 1);
      return { moduleId: mod.id, entryStep: step };
    }
  }
  const fallback = curriculum.find((x) => x.id === lastModuleId) ?? curriculum[0]!;
  return { moduleId: fallback.id, entryStep: fallback.id === lastModuleId ? lastStep : 0 };
}

function ModuleHeader({ module, compact }: { module: DbaModule; compact?: boolean }) {
  return (
    <header className={compact ? 'space-y-2' : 'space-y-1.5'}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
        <span className={`rounded-md px-1.5 py-0.5 ${module.part === 'core-pg19' ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300' : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'}`}>
          {PART_META[module.part].short} · Module {String(module.number).padStart(2, '0')}
        </span>
        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <BookMarked className="h-3.5 w-3.5" aria-hidden />
          {module.docsReference}
        </span>
      </div>
      <h1 className={`font-bold leading-tight text-slate-900 dark:text-white ${compact ? 'text-base' : 'text-lg xl:text-xl'}`}>{module.title}</h1>
      <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">{module.subtitle}</p>
      {module.pg19Highlights.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pt-0.5">
          {module.pg19Highlights.map((h) => (
            <li key={h} className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              {h}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

export function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { progress, markVisited, resetProgress } = useProgress();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [target, setTarget] = useState<NavTarget>(() => initialTarget(progress.lastModuleId, progress.lastStep));
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [highlightPg19, setHighlightPg19] = useState(false);

  const module = useMemo(() => curriculum.find((m) => m.id === target.moduleId) ?? curriculum[0]!, [target.moduleId]);
  const moduleIndex = curriculum.indexOf(module);

  const onReachEnd = useCallback(() => {
    const nextModule = curriculum[moduleIndex + 1];
    if (!nextModule) return false;
    setTarget({ moduleId: nextModule.id, entryStep: 0 });
    return true;
  }, [moduleIndex]);

  const controller = useStepController({
    totalSteps: module.steps.length,
    resetKey: module.id,
    initialStep: target.entryStep,
    onReachEnd,
  });
  const { step, goTo, setPlaying } = controller;
  const current = module.steps[step]!;

  useEffect(() => {
    markVisited(module.id, step);
    const hash = `#/${module.slug}/${step + 1}`;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    document.title = `M${String(module.number).padStart(2, '0')}·S${step + 1} ${current.title} — PG 19 DBA Visual Academy`;
  }, [module, step, current.title, markVisited]);

  const selectStep = useCallback(
    (moduleId: string, stepIndex: number) => {
      setPlaying(false);
      if (moduleId === module.id) goTo(stepIndex);
      else setTarget({ moduleId, entryStep: stepIndex });
      setDrawerOpen(false);
    },
    [module.id, goTo, setPlaying],
  );

  const stepHasPg19 = Boolean(current.isPg19New || current.diagram.nodes.some((n) => n.isPg19));
  const stage = (
    <AnimatedSvgStage
      diagram={current.diagram}
      stepKey={`${module.id}-${step}`}
      theme={theme}
      highlightPg19={highlightPg19}
      onToggleHighlight={() => setHighlightPg19((v) => !v)}
      stepHasPg19={stepHasPg19}
    />
  );
  const sidebar = (onClose?: () => void) => (
    <CurriculumSidebar
      modules={curriculum}
      activeModuleId={module.id}
      activeStep={step}
      visited={progress.visited}
      onSelect={selectStep}
      onResetProgress={resetProgress}
      onClose={onClose}
    />
  );
  const themeButton = (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );

  if (!isDesktop) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
        {/* Sticky, non-scrolling 42dvh stage */}
        <section className="sticky top-0 z-10 flex h-[42dvh] shrink-0 flex-col border-b border-slate-200 dark:border-slate-800" {...controller.swipeHandlers} aria-label="Interactive diagram">
          <div className="flex h-11 shrink-0 items-center gap-1 bg-white/90 px-1 backdrop-blur dark:bg-[#0B0F19]/90">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200"
              aria-label="Open curriculum and search"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                M{String(module.number).padStart(2, '0')} · Step {step + 1}/{module.steps.length}
                {current.isPg19New && <span className="ml-1.5 text-emerald-600 dark:text-emerald-400">● PG 19 NEW</span>}
              </p>
              <p className="truncate text-[13px] font-semibold leading-tight">{current.title}</p>
            </div>
            {themeButton}
          </div>
          <div className="min-h-0 flex-1">{stage}</div>
        </section>

        {/* Scrollable 58dvh inspector deck */}
        <main className="h-[58dvh] min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-20 pt-3" {...controller.swipeHandlers}>
          <details className="mb-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
            <summary className="cursor-pointer list-none text-[12px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="text-slate-900 dark:text-white">{module.title}</span>
              <span className="ml-1 text-cyan-600 dark:text-cyan-400">· module info</span>
            </summary>
            <div className="mt-2">
              <ModuleHeader module={module} compact />
            </div>
          </details>
          <StepInspector module={module} stepIndex={step} direction={controller.direction} onSelectStep={(i) => selectStep(module.id, i)} />
        </main>

        <MobileBottomNav controller={controller} />

        <AnimatePresence>
          {drawerOpen && (
            <>
              <motion.div
                key="scrim"
                className="fixed inset-0 z-40 bg-black/60"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawerOpen(false)}
              />
              <motion.aside
                key="drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Curriculum"
                className="fixed inset-y-0 left-0 z-50 w-[88vw] max-w-[340px] bg-white shadow-2xl dark:bg-[#0d1322]"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              >
                {sidebar(() => setDrawerOpen(false))}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-[#0d1322]">
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={sidebarOpen ? 'Collapse curriculum sidebar' : 'Expand curriculum sidebar'}
          aria-expanded={sidebarOpen}
        >
          {sidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
        </button>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-[#0B0F19]">
            <Database className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold">PostgreSQL 19 DBA Visual Academy</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">12 modules · 72 animated steps · internals to production ecosystem</p>
          </div>
        </div>
        <div className="flex-1" />
        <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 lg:inline-flex dark:text-slate-400">
          <Keyboard className="h-3.5 w-3.5" aria-hidden />
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">←</kbd>
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">→</kbd> steps
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">Space</kbd> play
        </span>
        <Pg19Badge className="hidden xl:inline-flex" />
        {themeButton}
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className="shrink-0 overflow-hidden border-r border-slate-200 bg-white transition-[width] duration-300 dark:border-slate-800 dark:bg-[#0d1322]"
          style={{ width: sidebarOpen ? 280 : 0 }}
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
        >
          <div className="h-full w-[280px]">{sidebar()}</div>
        </aside>

        <main className="flex min-w-0 flex-1">
          <section className="flex w-[55%] min-w-0 flex-col">
            <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0d1322]">
              <ModuleHeader module={module} />
            </div>
            <div className="min-h-0 flex-1">{stage}</div>
            <DesktopStageControls controller={controller} pg19Steps={module.steps.map((s) => Boolean(s.isPg19New))} />
          </section>
          <section className="w-[45%] min-w-0 overflow-y-auto border-l border-slate-200 p-4 dark:border-slate-800" aria-label="Step walkthrough">
            <StepInspector module={module} stepIndex={step} direction={controller.direction} onSelectStep={(i) => selectStep(module.id, i)} />
          </section>
        </main>
      </div>
    </div>
  );
}
