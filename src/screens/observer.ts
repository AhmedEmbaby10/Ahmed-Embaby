import { getLang, t } from '../i18n';
import { loadProgress } from '../storage';
import { LESSONS, summarise } from '../state';
import type { Screen } from '../app';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** For the adult running the session. Read-only and local: there is no export. */
export const observerScreen: Screen = (root, ctx) => {
  let alive = true;
  const back = el('button', 'secondary-button', t('observer.back'));
  back.type = 'button';
  back.addEventListener('click', () => ctx.go(ctx.progress.current));
  root.replaceChildren(el('h1', '', t('observer.title')), el('p', 'observer-note', t('observer.note')), back);

  // The stored log also holds events written straight to storage since the app started.
  void loadProgress().then((stored) => {
    if (!alive) return;
    const log = stored?.log ?? ctx.progress.log;
    const s = summarise(log);
    const none = t('observer.none');

    const lessons = el('table', 'observer-lessons');
    const head = el('tr', '');
    head.append(el('th', '', t('observer.lesson')), el('th', '', t('observer.minutes')));
    lessons.append(head);
    for (const id of LESSONS) {
      const row = el('tr', '');
      row.dataset.lesson = id;
      row.append(el('td', '', t(`observer.lesson.${id}`)), el('td', 'observer-minutes', String(s.minutes[id])));
      lessons.append(row);
    }

    const answers = el('dl', 'observer-answers');
    answers.append(
      el('dt', '', t('observer.assessment')), el('dd', 'observer-assessment', s.assessment ?? none),
      el('dt', '', t('observer.feedback')), el('dd', 'observer-feedback', s.feedback ?? none),
    );

    const list = el('ol', 'observer-log');
    const time = new Intl.DateTimeFormat(getLang(), { dateStyle: 'short', timeStyle: 'medium' });
    for (const e of log) {
      const item = el('li', '');
      item.append(el('time', '', time.format(e.at)), el('span', 'observer-event', e.event));
      if (e.detail !== undefined) item.append(el('span', 'observer-detail', e.detail));
      list.append(item);
    }
    if (log.length === 0) list.append(el('li', '', none));

    back.before(lessons, answers, el('h2', '', t('observer.log')), list);
  });

  return () => {
    alive = false;
  };
};
