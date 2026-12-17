export type StudyStatus = 'untouched' | 'attempted' | 'solved' | 'revisit';

export interface ProblemProgressEntry {
  number: number;
  slug: string;
  title: string;
  studyStatus: StudyStatus;
  confidence: 1 | 2 | 3;
  lastPracticedAt: string | null;
  nextRevisionAt: string | null;
  revisionIntervalDays: number;
  notes: string;
}

export interface ProgressStore {
  version: 1;
  entries: Record<string, ProblemProgressEntry>;
}

const STORAGE_KEY = 'dsa_atlas_progress_v1';
const SERVER_SNAPSHOT: ProgressStore = { version: 1, entries: {} };
let cachedRaw: string | null = null;
let cachedStore: ProgressStore = SERVER_SNAPSHOT;

export function getServerProgressSnapshot(): ProgressStore {
  return SERVER_SNAPSHOT;
}

export function getProgressSnapshot(): ProgressStore {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedRaw = null;
      cachedStore = SERVER_SNAPSHOT;
      return SERVER_SNAPSHOT;
    }
    if (raw === cachedRaw) {
      return cachedStore;
    }
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
      cachedRaw = raw;
      cachedStore = { version: 1, entries: parsed.entries };
      return cachedStore;
    }
    return SERVER_SNAPSHOT;
  } catch {
    return SERVER_SNAPSHOT;
  }
}

export function subscribeProgressStore(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener('dsa-atlas-progress-updated', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('dsa-atlas-progress-updated', handler);
    window.removeEventListener('storage', handler);
  };
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isRevisionDue(
  entry: ProblemProgressEntry | undefined,
  todayStr: string = getTodayIsoDate()
): boolean {
  if (!entry || !entry.nextRevisionAt) return false;
  return entry.nextRevisionAt <= todayStr;
}

export function readProgressStore(): ProgressStore {
  if (typeof window === 'undefined') {
    return { version: 1, entries: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, entries: {} };
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
      return { version: 1, entries: parsed.entries };
    }
    return { version: 1, entries: {} };
  } catch {
    return { version: 1, entries: {} };
  }
}

export function writeProgressStore(store: ProgressStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent('dsa-atlas-progress-updated'));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function upsertProgressEntry(entry: ProblemProgressEntry): ProgressStore {
  const store = readProgressStore();
  store.entries[entry.slug] = entry;
  writeProgressStore(store);
  return store;
}

export function computeProgressSummary(
  store: ProgressStore,
  todayStr: string = getTodayIsoDate()
) {
  const all = Object.values(store.entries);
  let solvedCount = 0;
  let attemptedCount = 0;
  let revisitCount = 0;
  const dueItems: ProblemProgressEntry[] = [];

  for (const entry of all) {
    if (entry.studyStatus === 'solved') solvedCount += 1;
    else if (entry.studyStatus === 'attempted') attemptedCount += 1;
    else if (entry.studyStatus === 'revisit') revisitCount += 1;

    if (isRevisionDue(entry, todayStr)) {
      dueItems.push(entry);
    }
  }

  dueItems.sort((a, b) => {
    const da = a.nextRevisionAt ?? '';
    const db = b.nextRevisionAt ?? '';
    if (da !== db) return da.localeCompare(db);
    return a.number - b.number;
  });

  return {
    solvedCount,
    attemptedCount,
    revisitCount,
    dueCount: dueItems.length,
    dueItems,
  };
}

export function parseImportedProgressJson(raw: string): ProgressStore | null {
  try {
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
      return { version: 1, entries: parsed.entries };
    }
    return null;
  } catch {
    return null;
  }
}
