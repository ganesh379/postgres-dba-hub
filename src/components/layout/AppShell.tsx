import { AnimatePresence, motion } from 'framer-motion';
import { BookMarked, CircleCheck, Database, Keyboard, LayoutGrid, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

function parseHash(hash: string): { target: NavTarget } | { unknownSlug: string } | null {
  const m = /^#\/([\w-]+)(?:\/(\d+))?/.exec(hash);
  if (!m) return null;
  const slug = m[1]!;
  const mod = findModuleBySlug(slug);
  if (!mod) return { unknownSlug: slug };
  const step = Math.min(Math.max(Number(m[2] ?? '1') - 1, 0), mod.steps.length - 1);
  return { target: { moduleId: mod.id, entryStep: step } };
}

function initialState(lastModuleId: string | null, lastStep: number): { target: NavTarget; unknownSlug: string | null } {
  const parsed = parseHash(window.location.hash);
  if (parsed && 'target' in parsed) return { target: parsed.target, unknownSlug: null };
  const fallback = curriculum.find((x) => x.id === lastModuleId) ?? curriculum[0]!;
  return {
    target: { moduleId: fallback.id, entryStep: fallback.id === lastModuleId ? lastStep : 0 },
    unknownSlug: parsed && 'unknownSlug' in parsed ? parsed.unknownSlug : null,
  };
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

function ModulesOverviewModal({
  activeModuleId,
  visited,
  onSelect,
  onClose,
}: {
  activeModuleId: string;
  visited: Record<string, number[]>;
  onSelect: (moduleId: string, stepIndex: number) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const parts = (['core-pg19', 'ecosystem'] as const).map((part) => ({
    part,
    items: curriculum.filter((m) => m.part === part),
  }));

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs md:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="All curriculum modules"
        className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0d1322]"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">All 12 Curriculum Modules</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">72 interactive steps from PostgreSQL 19 internals to production operations</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Close modules overview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
          {parts.map(({ part, items }) => (
            <section key={part}>
              <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">{PART_META[part].label}</h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((m) => {
                  const seen = visited[m.id]?.length ?? 0;
                  const done = seen >= m.steps.length;
                  const active = m.id === activeModuleId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelect(m.id, 0);
                        onClose();
                      }}
                      className={`flex flex-col rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
                          Module {String(m.number).padStart(2, '0')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                          {done && <CircleCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden />}
                          {seen}/{m.steps.length}
                        </span>
                      </div>
                      <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-white">{m.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{m.subtitle}</p>
                      {m.pg19Highlights.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {m.pg19Highlights.slice(0, 2).map((h) => (
                            <span key={h} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              {h}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { progress, markVisited, resetProgress } = useProgress();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const isWideDesktop = useMediaQuery('(min-width: 1100px)');
  const [{ target, unknownSlug }, setBoot] = useState(() => initialState(progress.lastModuleId, progress.lastStep));
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1100px)').matches : true,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [highlightPg19, setHighlightPg19] = useState(false);
  const [inspectingNode, setInspectingNode] = useState(false);

  const desktopInspectorRef = useRef<HTMLElement>(null);
  const mobileMainRef = useRef<HTMLElement>(null);
  const fromHistoryRef = useRef(false);
  const hasMountedRef = useRef(false);

  // Collapse inline sidebar automatically when viewport shrinks below 1100px so 768px–1099px never overlaps controls.
  useEffect(() => {
    if (!isWideDesktop) setSidebarOpen(false);
  }, [isWideDesktop]);

  const module = useMemo(() => curriculum.find((m) => m.id === target.moduleId) ?? curriculum[0]!, [target.moduleId]);
  const moduleIndex = curriculum.indexOf(module);
  const hasNextModule = moduleIndex < curriculum.length - 1;

  const onReachEnd = useCallback(() => {
    const nextModule = curriculum[moduleIndex + 1];
    if (!nextModule) return false;
    setBoot((prev) => ({ ...prev, target: { moduleId: nextModule.id, entryStep: 0 } }));
    return true;
  }, [moduleIndex]);

  const controller = useStepController({
    totalSteps: module.steps.length,
    resetKey: module.id,
    initialStep: target.entryStep,
    paused: inspectingNode || overviewOpen,
    onReachEnd,
  });
  const { step, goTo, setPlaying, isPlaying } = controller;
  const current = module.steps[step]!;

  // Sync URL hash, document title, progress, and reset walkthrough scroll position on step/module change.
  useEffect(() => {
    markVisited(module.id, step);
    const hash = `#/${module.slug}/${step + 1}`;
    if (window.location.hash !== hash) {
      if (!hasMountedRef.current || fromHistoryRef.current || isPlaying) {
        window.history.replaceState(null, '', hash);
      } else {
        window.history.pushState(null, '', hash);
      }
    }
    hasMountedRef.current = true;
    fromHistoryRef.current = false;
    document.title = `M${String(module.number).padStart(2, '0')}·S${step + 1} ${current.title} — PG 19 DBA Visual Academy`;
  }, [module, step, current.title, markVisited, isPlaying]);

  useEffect(() => {
    desktopInspectorRef.current?.scrollTo({ top: 0 });
    mobileMainRef.current?.scrollTo({ top: 0 });
  }, [module.id, step]);

  // Keep browser Back/Forward and manual hash edits in sync with active module & step.
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseHash(window.location.hash);
      if (!parsed) return;
      if ('unknownSlug' in parsed) {
        setBoot((prev) => ({ ...prev, unknownSlug: parsed.unknownSlug }));
        return;
      }
      fromHistoryRef.current = true;
      setPlaying(false);
      const { moduleId, entryStep } = parsed.target;
      if (moduleId === module.id) {
        if (entryStep !== step) goTo(entryStep);
        else fromHistoryRef.current = false;
      } else {
        setBoot({ target: { moduleId, entryStep }, unknownSlug: null });
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, [module.id, step, goTo, setPlaying]);

  const selectStep = useCallback(
    (moduleId: string, stepIndex: number) => {
      setPlaying(false);
      if (moduleId === module.id) goTo(stepIndex);
      else setBoot({ target: { moduleId, entryStep: stepIndex }, unknownSlug: null });
      setDrawerOpen(false);
    },
    [module.id, goTo, setPlaying],
  );

  const goNextModule = useCallback(() => {
    const nextModule = curriculum[moduleIndex + 1];
    if (nextModule) selectStep(nextModule.id, 0);
  }, [moduleIndex, selectStep]);

  const stepHasPg19 = Boolean(current.isPg19New || current.diagram.nodes.some((n) => n.isPg19));
  const stage = (
    <AnimatedSvgStage
      diagram={current.diagram}
      stepKey={`${module.id}-${step}`}
      theme={theme}
      highlightPg19={highlightPg19}
      onToggleHighlight={() => setHighlightPg19((v) => !v)}
      stepHasPg19={stepHasPg19}
      onInspectChange={setInspectingNode}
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

  const overviewButton = (
    <button
      type="button"
      onClick={() => setOverviewOpen(true)}
      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      aria-label="Open all modules overview"
      title="All 12 modules"
    >
      <LayoutGrid className="h-4.5 w-4.5" aria-hidden />
      <span className="hidden md:inline">All Modules</span>
    </button>
  );

  const unknownBanner = unknownSlug && (
    <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300">
      <span>
        Topic <code className="font-mono font-semibold">{unknownSlug}</code> was not found — showing Module {String(module.number).padStart(2, '0')} instead.
      </span>
      <button
        type="button"
        onClick={() => setBoot((prev) => ({ ...prev, unknownSlug: null }))}
        className="rounded px-1.5 py-0.5 font-semibold hover:bg-amber-500/20"
        aria-label="Dismiss route notice"
      >
        Dismiss
      </button>
    </div>
  );

  const overviewModal = (
    <AnimatePresence>
      {overviewOpen && (
        <ModulesOverviewModal
          activeModuleId={module.id}
          visited={progress.visited}
          onSelect={selectStep}
          onClose={() => setOverviewOpen(false)}
        />
      )}
    </AnimatePresence>
  );

  if (!isDesktop) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
        {unknownBanner}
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
            {overviewButton}
            {themeButton}
          </div>
          <div className="min-h-0 flex-1">{stage}</div>
        </section>

        {/* Scrollable 58dvh inspector deck */}
        <main ref={mobileMainRef} className="h-[58dvh] min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-20 pt-3" {...controller.swipeHandlers}>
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

        <MobileBottomNav controller={controller} hasNextModule={hasNextModule} onNextModule={goNextModule} />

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
        {overviewModal}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-[#0d1322]">
        <button
          type="button"
          onClick={() => (isWideDesktop ? setSidebarOpen((v) => !v) : setDrawerOpen(true))}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={isWideDesktop ? (sidebarOpen ? 'Collapse curriculum sidebar' : 'Expand curriculum sidebar') : 'Open curriculum sidebar'}
          aria-expanded={isWideDesktop ? sidebarOpen : drawerOpen}
        >
          {isWideDesktop && sidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-[#0B0F19]">
            <Database className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold">PostgreSQL 19 DBA Visual Academy</p>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">12 modules · 72 animated steps · internals to production ecosystem</p>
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
        {overviewButton}
        {themeButton}
      </header>

      {unknownBanner}

      <div className="flex min-h-0 flex-1">
        {isWideDesktop && (
          <aside
            className="shrink-0 overflow-hidden border-r border-slate-200 bg-white transition-[width] duration-300 dark:border-slate-800 dark:bg-[#0d1322]"
            style={{ width: sidebarOpen ? 280 : 0 }}
            aria-hidden={!sidebarOpen}
            inert={!sidebarOpen}
          >
            <div className="h-full w-[280px]">{sidebar()}</div>
          </aside>
        )}

        <main className="flex min-w-0 flex-1">
          <section className="flex w-[55%] min-w-0 flex-col">
            <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0d1322]">
              <ModuleHeader module={module} />
            </div>
            <div className="min-h-0 flex-1">{stage}</div>
            <DesktopStageControls
              controller={controller}
              pg19Steps={module.steps.map((s) => Boolean(s.isPg19New))}
              hasNextModule={hasNextModule}
              onNextModule={goNextModule}
            />
          </section>
          <section ref={desktopInspectorRef} className="w-[45%] min-w-0 overflow-y-auto border-l border-slate-200 p-4 dark:border-slate-800" aria-label="Step walkthrough">
            <StepInspector module={module} stepIndex={step} direction={controller.direction} onSelectStep={(i) => selectStep(module.id, i)} />
          </section>
        </main>
      </div>

      {/* Tablet drawer (768px–1099px) so opening curriculum doesn't crush stage controls */}
      <AnimatePresence>
        {!isWideDesktop && drawerOpen && (
          <>
            <motion.div
              key="tab-scrim"
              className="fixed inset-0 z-40 bg-black/60"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              key="tab-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Curriculum"
              className="fixed inset-y-0 left-0 z-50 w-[300px] bg-white shadow-2xl dark:bg-[#0d1322]"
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
      {overviewModal}
    </div>
  );
}
