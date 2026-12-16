import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'pg19-dba-academy:progress:v1';

export interface ProgressState {
  visited: Record<string, number[]>;
  lastModuleId: string | null;
  lastStep: number;
}

const EMPTY: ProgressState = { visited: {}, lastModuleId: null, lastStep: 0 };

function load(): ProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      visited: typeof parsed.visited === 'object' && parsed.visited !== null ? parsed.visited : {},
      lastModuleId: typeof parsed.lastModuleId === 'string' ? parsed.lastModuleId : null,
      lastStep: typeof parsed.lastStep === 'number' ? parsed.lastStep : 0,
    };
  } catch {
    return EMPTY;
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<ProgressState>(load);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      /* storage full or disabled — progress stays in memory */
    }
  }, [progress]);

  const markVisited = useCallback((moduleId: string, step: number) => {
    setProgress((p) => {
      const seen = p.visited[moduleId] ?? [];
      const already = seen.includes(step);
      if (already && p.lastModuleId === moduleId && p.lastStep === step) return p;
      return {
        visited: already ? p.visited : { ...p.visited, [moduleId]: [...seen, step].sort((a, b) => a - b) },
        lastModuleId: moduleId,
        lastStep: step,
      };
    });
  }, []);

  const resetProgress = useCallback(() => setProgress(EMPTY), []);

  return { progress, markVisited, resetProgress };
}
