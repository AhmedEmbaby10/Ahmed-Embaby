import { get, set, del, update } from 'idb-keyval';
import type { SerializedKnn } from './ml/knn';
import type { Lang } from './i18n';

export type ScreenId = 'lang' | 'intro' | '1.1' | '1.2' | '1.3' | '1.4' | 'end' | 'observer';
export type LogEntry = { at: number; event: string; detail?: string };
export type Progress = {
  lang: Lang;
  childName?: string;
  classNames: string[];
  lessonDone: Record<'1.1' | '1.2' | '1.3' | '1.4' | 'end', boolean>;
  current: ScreenId;
  log: LogEntry[];
};

const PROGRESS_KEY = 'progress';
const MODEL_KEY = 'model';

const PENDING_KEY = 'pendingLog';
export const MAX_LOG = 500;

// All writes run one after another, so read-modify-write sequences never interleave.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

const key = (e: LogEntry) => `${e.at}|${e.event}|${e.detail ?? ''}`;

// Entries in `stored` that `incoming` does not already contain (multiset match).
function missingFrom(incoming: LogEntry[], stored: LogEntry[]): LogEntry[] {
  const counts = new Map<string, number>();
  for (const e of incoming) counts.set(key(e), (counts.get(key(e)) ?? 0) + 1);
  return stored.filter((e) => {
    const n = counts.get(key(e)) ?? 0;
    if (n > 0) { counts.set(key(e), n - 1); return false; }
    return true;
  });
}

export function saveProgress(p: Progress): Promise<void> {
  return enqueue(async () => {
    const stored = await get<Progress>(PROGRESS_KEY);
    const pending = (await get<LogEntry[]>(PENDING_KEY)) ?? [];
    const log = [...p.log, ...missingFrom(p.log, stored?.log ?? []), ...pending].slice(-MAX_LOG);
    await set(PROGRESS_KEY, { ...p, log });
    if (pending.length) await del(PENDING_KEY);
  });
}

export async function loadProgress(): Promise<Progress | null> {
  return (await get<Progress>(PROGRESS_KEY)) ?? null;
}

export async function saveModel(s: SerializedKnn): Promise<void> {
  await set(MODEL_KEY, s);
}

export async function loadModel(): Promise<SerializedKnn | null> {
  return (await get<SerializedKnn>(MODEL_KEY)) ?? null;
}

export function logEvent(event: string, detail?: string): Promise<void> {
  const entry: LogEntry = { at: Date.now(), event };
  if (detail !== undefined) entry.detail = detail;
  return enqueue(async () => {
    if (await get(PROGRESS_KEY)) {
      await update<Progress>(PROGRESS_KEY, (p) => ({ ...p!, log: [...p!.log, entry].slice(-MAX_LOG) }));
    } else {
      // No progress yet: keep the event and merge it on the first saveProgress.
      await update<LogEntry[]>(PENDING_KEY, (l) => [...(l ?? []), entry].slice(-MAX_LOG));
    }
  });
}

export function resetAll(): Promise<void> {
  return enqueue(async () => {
    await del(PROGRESS_KEY);
    await del(MODEL_KEY);
    await del(PENDING_KEY);
  });
}
