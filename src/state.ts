import type { Lang } from './i18n';
import type { LogEntry, Progress, ScreenId } from './storage';

/** The unit's lessons, in order. */
export const LESSONS = ['1.1', '1.2', '1.3', '1.4', 'end'] as const;
export type LessonId = (typeof LESSONS)[number];

/** Log events the shell writes. Lessons log their own events (e.g. `assessment`, `feedback`). */
export const EVENT_START = 'start';
export const EVENT_SCREEN = 'screen';

export function newProgress(lang: Lang): Progress {
  return {
    lang,
    classNames: [],
    lessonDone: { '1.1': false, '1.2': false, '1.3': false, '1.4': false, end: false },
    current: 'lang',
    log: [],
  };
}

export function isLesson(id: ScreenId): id is LessonId {
  return (LESSONS as readonly string[]).includes(id);
}

export function nextLesson(id: LessonId): LessonId | null {
  return LESSONS[LESSONS.indexOf(id) + 1] ?? null;
}

/** The lesson just before the current one, if the child has finished it. */
export function backTarget(p: Progress): LessonId | null {
  if (!isLesson(p.current)) return null;
  const prev = LESSONS[LESSONS.indexOf(p.current) - 1];
  return prev && p.lessonDone[prev] ? prev : null;
}

export type ObserverSummary = {
  minutes: Record<LessonId, number>;
  assessment?: string;
  feedback?: string;
};

/**
 * Minutes per lesson come from `screen` events: each lasts until the next screen.
 * When the app was closed, a `start` event follows; the lesson then ends at the
 * last thing logged before it, so time away is not counted.
 */
export function summarise(log: LogEntry[]): ObserverSummary {
  const ms: Record<LessonId, number> = { '1.1': 0, '1.2': 0, '1.3': 0, '1.4': 0, end: 0 };
  const out: ObserverSummary = { minutes: { ...ms } };
  let open: { id: LessonId; at: number } | null = null;
  let lastAt = 0;
  const close = (at: number) => {
    if (open) ms[open.id] += Math.max(0, at - open.at);
    open = null;
  };

  for (const e of log) {
    if (e.event === EVENT_START) close(lastAt);
    else if (e.event === EVENT_SCREEN) {
      close(e.at);
      const id = e.detail as ScreenId;
      if (isLesson(id)) open = { id, at: e.at };
    } // The first answer is the measure of understanding; a later one never replaces it.
    else if (e.event === 'assessment') out.assessment ??= e.detail;
    else if (e.event === 'feedback') out.feedback = e.detail;
    lastAt = e.at;
  }
  close(lastAt);

  for (const id of LESSONS) out.minutes[id] = Math.round(ms[id] / 6000) / 10;
  return out;
}
