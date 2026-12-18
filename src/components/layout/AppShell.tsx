import { AnimatePresence, motion } from 'framer-motion';
import {
  BookMarked,
  Check,
  CircleCheck,
  Download,
  FileCode2,
  GripVertical,
  Keyboard,
  LayoutGrid,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Share2,
  Sliders,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { curriculum, findModuleBySlug, PART_META } from '../../data/curriculumIndex';
import { EXTRA_FLOWS } from '../../data/extraFlows';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useProgress } from '../../hooks/useProgress';
import { useStepController } from '../../hooks/useStepController';
import { useTheme } from '../../hooks/useTheme';
import { downloadFullWorkbook, downloadModuleCommands, downloadModuleMarkdown, downloadPrintableHtml } from '../../lib/practiceExport';
import type { DbaModule } from '../../types/curriculum';
import { BrandMark } from '../common/BrandMark';
import { Pg19Badge } from '../common/Pg19Badge';
import { StepInspector } from '../inspector/StepInspector';
import type { FocusLevel } from '../inspector/StepInspector';
import { AnimatedSvgStage } from '../visualizer/AnimatedSvgStage';
import type { StageViewMode } from '../visualizer/AnimatedSvgStage';
import { CurriculumSidebar } from './CurriculumSidebar';
import { DesktopStageControls, MobileBottomNav } from './StepNavControls';

const SPLIT_STORAGE_KEY = 'pg19-dba-academy:split-pct';

interface NavTarget {
  moduleId: string;
  entryStep: number;
  stageView: StageViewMode;
  inspectorTab: FocusLevel;
}

function normalizeStageView(raw: string | null, moduleId: string): StageViewMode {
  if (!raw || raw === 'diagram') return 'diagram';
  if (raw === 'flowchart' || raw === 'process') return 'process';
  if (raw === 'overview' || raw === 'lifecycle') return 'lifecycle';
  if (raw.startsWith('extra:')) {
    const id = raw.slice('extra:'.length);
    if ((EXTRA_FLOWS[moduleId] ?? []).some((f) => f.id === id)) return `extra:${id}`;
  }
  return 'diagram';
}

function serializeStageView(view: StageViewMode): string | null {
  if (view === 'diagram') return null;
  if (view === 'process') return 'flowchart';
  if (view === 'lifecycle') return 'overview';
  return view;
}

function normalizeInspectorTab(raw: string | null): FocusLevel {
  if (!raw || raw === 'all') return 'all';
  if (raw === 'runbook') return 'runbook';
  if (raw === 'calculator') return 'calculator';
  if (raw === 'junior') return 'junior';
  if (raw === 'commands' || raw === 'hands-on') return 'hands-on';
  if (raw === 'tips' || raw === 'advanced') return 'advanced';
  return 'all';
}

function serializeInspectorTab(tab: FocusLevel): string | null {
  if (tab === 'all') return null;
  if (tab === 'hands-on') return 'commands';
  if (tab === 'advanced') return 'tips';
  return tab;
}

function buildHash(slug: string, step: number, view: StageViewMode, tab: FocusLevel): string {
  const params = new URLSearchParams();
  const v = serializeStageView(view);
  const t = serializeInspectorTab(tab);
  if (v) params.set('view', v);
  if (t) params.set('tab', t);
  const qs = params.toString();
  return `#/${slug}/${step + 1}${qs ? `?${qs}` : ''}`;
}

function loadInitialSplit(): number {
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    const num = raw ? Number(raw) : 55;
    return Number.isFinite(num) && num >= 32 && num <= 76 ? num : 55;
  } catch {
    return 55;
  }
}

function parseRoute(rawPath: string): { target: NavTarget } | { unknownSlug: string } | null {
  const m = /^(?:#\/|\/)([\w-]+)(?:\/(\d+))?(?:\?(.*))?$/.exec(rawPath);
  if (!m) return null;
  const slug = m[1]!;
  const mod = findModuleBySlug(slug);
  if (!mod) return { unknownSlug: slug };
  const step = Math.min(Math.max(Number(m[2] ?? '1') - 1, 0), mod.steps.length - 1);
  const params = new URLSearchParams(m[3] ?? '');
  return {
    target: {
      moduleId: mod.id,
      entryStep: step,
      stageView: normalizeStageView(params.get('view'), mod.id),
      inspectorTab: normalizeInspectorTab(params.get('tab')),
    },
  };
}

function parseCurrentLocation(): { target: NavTarget } | { unknownSlug: string } | null {
  if (window.location.hash && window.location.hash !== '#') {
    return parseRoute(window.location.hash);
  }
  if (window.location.pathname && window.location.pathname !== '/') {
    return parseRoute(`${window.location.pathname}${window.location.search}`);
  }
  return null;
}

function initialState(lastModuleId: string | null, lastStep: number): { target: NavTarget; unknownSlug: string | null } {
  const parsed = parseCurrentLocation();
  if (parsed && 'target' in parsed) return { target: parsed.target, unknownSlug: null };
  const fallback = curriculum.find((x) => x.id === lastModuleId) ?? curriculum[0]!;
  return {
    target: {
      moduleId: fallback.id,
      entryStep: fallback.id === lastModuleId ? lastStep : 0,
      stageView: 'diagram',
      inspectorTab: 'all',
    },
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">All 12 Topics</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">72 step-by-step lessons from PostgreSQL 19 basics to production setup</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFullWorkbook(curriculum)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              Download All 12 Labs (.md)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Close modules overview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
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
                          ? 'border-cyan-500 bg-cyan-500/10 dark:bg-cyan-500/15'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-cyan-500/40 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
                          Module {String(m.number).padStart(2, '0')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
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

function PracticeDownloadModal({ module, onClose }: { module: DbaModule; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cardBtn =
    'flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-left transition-colors hover:border-cyan-500/50 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-cyan-500/40 dark:hover:bg-slate-800/80';

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Download practice lab materials"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0d1322]"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Download Practice Lab Materials</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Module {String(module.number).padStart(2, '0')} or complete 12-module DBA workbook
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Close download modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-2.5 p-4">
          <button
            type="button"
            onClick={() => {
              downloadModuleMarkdown(module);
              onClose();
            }}
            className={cardBtn}
          >
            <Download className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Module {String(module.number).padStart(2, '0')} Practice Guide (.md)</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Includes junior mental model, sandbox setup, step-by-step commands, expected outputs, parameter table & FAQs.
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadModuleCommands(module);
              onClose();
            }}
            className={cardBtn}
          >
            <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-cyan-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Runnable Commands Script (.sql)</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Cleanly commented SQL & shell commands for all 6 steps—ready to practice in psql or Docker.
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadPrintableHtml(module);
              onClose();
            }}
            className={cardBtn}
          >
            <Printer className="mt-0.5 h-5 w-5 shrink-0 text-violet-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Printable Study Sheet (.html → Print/PDF)</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Formatted offline document with a built-in Print / Save as PDF button.
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadFullWorkbook(curriculum);
              onClose();
            }}
            className={cardBtn}
          >
            <BookMarked className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Complete 12-Module Workbook (.md)</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                All 72 steps, internals, HA/backup labs, and PG 19 reference combined into one offline handbook.
              </p>
            </div>
          </button>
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
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [highlightPg19, setHighlightPg19] = useState(false);
  const [inspectingNode, setInspectingNode] = useState(false);
  const [stageView, setStageView] = useState<StageViewMode>(() => target.stageView);
  const [inspectorTab, setInspectorTab] = useState<FocusLevel>(() => target.inspectorTab);
  const [linkCopied, setLinkCopied] = useState(false);
  const [stagePct, setStagePct] = useState(loadInitialSplit);
  const [draggingSplit, setDraggingSplit] = useState(false);

  const mainSplitRef = useRef<HTMLElement>(null);
  const desktopInspectorRef = useRef<HTMLElement>(null);
  const mobileMainRef = useRef<HTMLElement>(null);
  const fromHistoryRef = useRef(false);
  const hasMountedRef = useRef(false);
  const keepLandingTitleRef = useRef(window.location.hash === '' && window.location.pathname === '/');

  useEffect(() => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(Math.round(stagePct)));
    } catch {
      /* ignore */
    }
  }, [stagePct]);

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
    setStageView((cur) => (cur.startsWith('extra:') ? 'diagram' : cur));
    setBoot((prev) => ({
      ...prev,
      target: { moduleId: nextModule.id, entryStep: 0, stageView: 'diagram', inspectorTab },
    }));
    return true;
  }, [moduleIndex, inspectorTab]);

  const controller = useStepController({
    totalSteps: module.steps.length,
    resetKey: module.id,
    initialStep: target.entryStep,
    paused: inspectingNode || overviewOpen || downloadOpen,
    onReachEnd,
  });
  const { step, goTo, setPlaying, isPlaying } = controller;
  const current = module.steps[step]!;

  // Sync URL hash (including ?view=...&tab=...), SEO meta tags, canonical URL, and progress.
  useEffect(() => {
    markVisited(module.id, step);
    const hash = buildHash(module.slug, step, stageView, inspectorTab);
    if (window.location.hash !== hash) {
      if (!hasMountedRef.current || fromHistoryRef.current || isPlaying) {
        window.history.replaceState(null, '', hash);
      } else {
        window.history.pushState(null, '', hash);
      }
    }
    hasMountedRef.current = true;
    fromHistoryRef.current = false;
    // A visit to the bare homepage keeps index.html's SEO title/meta until the learner first navigates.
    if (keepLandingTitleRef.current) {
      keepLandingTitleRef.current = false;
    } else {
      const pageTitle = `M${String(module.number).padStart(2, '0')}·S${step + 1} ${current.title} — Postgres Pilot`;
      const pageDesc = `${module.title}: ${current.summary.slice(0, 155)}…`;
      const canonicalUrl = `https://postgrespilot.tech/${module.slug}/${step + 1}`;
      document.title = pageTitle;
      document.querySelector('meta[name="description"]')?.setAttribute('content', pageDesc);
      document.querySelector('meta[property="og:title"]')?.setAttribute('content', pageTitle);
      document.querySelector('meta[property="og:description"]')?.setAttribute('content', pageDesc);
      document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
      document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', pageTitle);
      document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', pageDesc);
      document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);
    }
  }, [module, step, stageView, inspectorTab, current.title, current.summary, markVisited, isPlaying]);

  useEffect(() => {
    desktopInspectorRef.current?.scrollTo({ top: 0 });
    mobileMainRef.current?.scrollTo({ top: 0 });
  }, [module.id, step, inspectorTab]);

  // Keep browser Back/Forward and manual hash edits (including ?view & ?tab) in sync.
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseCurrentLocation();
      if (!parsed) return;
      if ('unknownSlug' in parsed) {
        setBoot((prev) => ({ ...prev, unknownSlug: parsed.unknownSlug }));
        return;
      }
      fromHistoryRef.current = true;
      setPlaying(false);
      const { moduleId, entryStep, stageView: nextView, inspectorTab: nextTab } = parsed.target;
      setStageView(nextView);
      setInspectorTab(nextTab);
      if (moduleId === module.id) {
        if (entryStep !== step) goTo(entryStep);
        else fromHistoryRef.current = false;
      } else {
        setBoot({ target: parsed.target, unknownSlug: null });
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, [module.id, step, goTo, setPlaying]);

  const onStartSplitDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingSplit(true);
    const onMove = (ev: PointerEvent) => {
      const rect = mainSplitRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setStagePct(Math.max(32, Math.min(76, Math.round(pct * 10) / 10)));
    };
    const onUp = () => {
      setDraggingSplit(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const selectStep = useCallback(
    (moduleId: string, stepIndex: number) => {
      setPlaying(false);
      if (moduleId === module.id) goTo(stepIndex);
      else {
        const nextView = stageView.startsWith('extra:') ? 'diagram' : stageView;
        setStageView(nextView);
        setBoot({
          target: { moduleId, entryStep: stepIndex, stageView: nextView, inspectorTab },
          unknownSlug: null,
        });
      }
      setDrawerOpen(false);
    },
    [module.id, goTo, setPlaying, stageView, inspectorTab],
  );

  const goNextModule = useCallback(() => {
    const nextModule = curriculum[moduleIndex + 1];
    if (nextModule) selectStep(nextModule.id, 0);
  }, [moduleIndex, selectStep]);

  const copyShareLink = useCallback(async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 1600);
  }, []);

  const stepHasPg19 = Boolean(current.isPg19New || current.diagram.nodes.some((n) => n.isPg19));
  const stage = (
    <AnimatedSvgStage
      diagram={current.diagram}
      stepKey={`${module.id}-${step}`}
      theme={theme}
      highlightPg19={highlightPg19}
      onToggleHighlight={() => setHighlightPg19((v) => !v)}
      stepHasPg19={stepHasPg19}
      module={module}
      stepIndex={step}
      viewMode={stageView}
      onViewModeChange={setStageView}
      isStageExpanded={stagePct >= 70}
      onToggleExpandStage={() => setStagePct((p) => (p >= 70 ? 55 : 74))}
      onPrevStep={() => {
        setPlaying(false);
        controller.prev();
      }}
      onNextStep={() => {
        setPlaying(false);
        controller.next();
      }}
      canPrevStep={step > 0}
      canNextStep={step < module.steps.length - 1}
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
      <span className="hidden md:inline">All 12 Topics</span>
    </button>
  );

  const downloadButton = (
    <button
      type="button"
      onClick={() => setDownloadOpen(true)}
      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 md:px-2.5 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
      aria-label="Download practice lab materials"
      title="Download practice guides & scripts"
    >
      <Download className="h-4.5 w-4.5" aria-hidden />
      <span className="hidden lg:inline">Download Labs</span>
    </button>
  );

  const calculatorButton = (
    <button
      type="button"
      onClick={() => setInspectorTab((t) => (t === 'calculator' ? 'all' : 'calculator'))}
      aria-pressed={inspectorTab === 'calculator'}
      className={`hidden h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors sm:inline-flex md:px-2.5 ${
        inspectorTab === 'calculator'
          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
      aria-label="Open PostgreSQL 19 RAM and parameter calculator"
      title="RAM & Config Calculator"
    >
      <Sliders className="h-4.5 w-4.5" aria-hidden />
      <span className="hidden xl:inline">RAM Calc</span>
    </button>
  );

  const shareButton = (
    <button
      type="button"
      onClick={copyShareLink}
      className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors md:px-2.5 ${
        linkCopied
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
      aria-label={linkCopied ? 'Link copied!' : 'Copy direct link to current view and tab'}
      title="Copy shareable link to this exact view & tab"
    >
      {linkCopied ? <Check className="h-4.5 w-4.5" aria-hidden /> : <Share2 className="h-4.5 w-4.5" aria-hidden />}
      <span className={linkCopied ? 'inline' : 'hidden 2xl:inline'}>{linkCopied ? 'Copied!' : 'Share'}</span>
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

  const modals = (
    <AnimatePresence>
      {overviewOpen && (
        <ModulesOverviewModal
          key="overview"
          activeModuleId={module.id}
          visited={progress.visited}
          onSelect={selectStep}
          onClose={() => setOverviewOpen(false)}
        />
      )}
      {downloadOpen && <PracticeDownloadModal key="download" module={module} onClose={() => setDownloadOpen(false)} />}
    </AnimatePresence>
  );

  if (!isDesktop) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
        {unknownBanner}
        {/* Sticky, non-scrolling 42dvh stage */}
        <section className="sticky top-0 z-10 flex h-[42dvh] shrink-0 flex-col border-b border-slate-200 dark:border-slate-800" {...controller.swipeHandlers} aria-label="Interactive diagram">
          <div className="flex h-11 shrink-0 items-center gap-0.5 bg-white/90 px-1 backdrop-blur dark:bg-[#0B0F19]/90">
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
            {calculatorButton}
            {downloadButton}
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
          <StepInspector
            module={module}
            stepIndex={step}
            direction={controller.direction}
            onSelectStep={(i) => selectStep(module.id, i)}
            level={inspectorTab}
            onLevelChange={setInspectorTab}
          />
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
        {modals}
      </div>
    );
  }

  return (
    <div className={`flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 ${draggingSplit ? 'select-none' : ''}`}>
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
          <BrandMark className="h-8 w-8" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-extrabold tracking-tight">
              Postgres <span className="bg-gradient-to-r from-emerald-500 to-cyan-500 bg-clip-text text-transparent dark:from-emerald-400 dark:to-cyan-400">Pilot</span>
            </p>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">PostgreSQL 19 DBA training · 12 modules · 72 animated steps</p>
          </div>
        </div>
        <div className="flex-1" />
        <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 xl:inline-flex dark:text-slate-400">
          <Keyboard className="h-3.5 w-3.5" aria-hidden />
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">←</kbd>
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">→</kbd> steps
          <kbd className="rounded border border-slate-300 px-1 font-mono dark:border-slate-700">Space</kbd> play
        </span>
        <Pg19Badge className="hidden 2xl:inline-flex" />
        {calculatorButton}
        {shareButton}
        {downloadButton}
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

        <main ref={mainSplitRef} className="flex min-w-0 flex-1">
          <section className="flex min-w-0 flex-col" style={{ width: `${stagePct}%` }}>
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

          {/* Draggable partition handle (double-click to reset to 55/45) */}
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize diagram and walkthrough panels (double-click to reset)"
            aria-valuemin={32}
            aria-valuemax={76}
            aria-valuenow={Math.round(stagePct)}
            title="Drag to resize diagram vs. walkthrough (double-click to reset 55/45)"
            onPointerDown={onStartSplitDrag}
            onDoubleClick={() => setStagePct(55)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setStagePct((p) => Math.max(32, p - 4));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setStagePct((p) => Math.min(76, p + 4));
              } else if (e.key === 'Home') {
                e.preventDefault();
                setStagePct(55);
              }
            }}
            className={`group relative flex w-2.5 shrink-0 cursor-col-resize items-center justify-center border-x border-slate-200 bg-slate-100/80 transition-colors hover:bg-cyan-500/20 focus:outline-none dark:border-slate-800 dark:bg-[#090e1a] dark:hover:bg-cyan-500/20 ${
              draggingSplit ? 'bg-cyan-500/30' : ''
            }`}
          >
            <span className="flex h-10 w-4 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-400 shadow-xs transition-colors group-hover:border-cyan-400 group-hover:text-cyan-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-500">
              <GripVertical className="h-3.5 w-3.5" aria-hidden />
            </span>
          </div>

          <section ref={desktopInspectorRef} className="min-w-0 flex-1 overflow-y-auto p-4" aria-label="Step walkthrough">
            <StepInspector
              module={module}
              stepIndex={step}
              direction={controller.direction}
              onSelectStep={(i) => selectStep(module.id, i)}
              level={inspectorTab}
              onLevelChange={setInspectorTab}
            />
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
      {modals}
    </div>
  );
}
