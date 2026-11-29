import { t } from '../i18n';
import { renderNoor } from '../noor/noor';
import { nextLesson, type LessonId } from '../state';
import type { Screen } from '../app';

/**
 * Stand-in for a lesson that is not built yet, so the unit can be walked end to end.
 * Each lesson task replaces it with `registerScreen(id, realScreen)` in main.ts.
 */
export function placeholderScreen(id: LessonId): Screen {
  return (root, ctx) => {
    const next = nextLesson(id);
    const noor = document.createElement('div');
    noor.className = 'noor-slot';
    renderNoor(noor, 'happy', next ? t('placeholder.line', { lesson: id }) : t('placeholder.end'));
    root.replaceChildren(noor);
    if (!next) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'primary-button';
    b.textContent = t('placeholder.next');
    b.addEventListener('click', async () => {
      ctx.progress.lessonDone[id] = true;
      await ctx.save();
      ctx.go(next);
    });
    root.append(b);
  };
}
