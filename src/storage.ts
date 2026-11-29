import { get, set, del } from 'idb-keyval';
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

export async function saveProgress(p: Progress): Promise<void> {
  await set(PROGRESS_KEY, p);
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

export async function logEvent(event: string, detail?: string): Promise<void> {
  const p = await loadProgress();
  if (!p) return;
  const entry: LogEntry = { at: Date.now(), event };
  if (detail !== undefined) entry.detail = detail;
  await saveProgress({ ...p, log: [...p.log, entry] });
}

export async function resetAll(): Promise<void> {
  await del(PROGRESS_KEY);
  await del(MODEL_KEY);
}
