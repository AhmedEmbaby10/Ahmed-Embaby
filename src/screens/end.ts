import type { Screen } from '../app';
import { t } from '../i18n';
import { renderNoor } from '../noor/noor';
import { assessmentDetail, runFixNoor, type Question } from './fixNoor';

export const NAME_MAX = 20;

/** The name for the certificate: trimmed, at most 20 characters, or none. */
export function cleanName(raw: string): string | undefined {
  const name = [...raw.trim()].slice(0, NAME_MAX).join('').trim();
  return name === '' ? undefined : name;
}

export const FEEDBACK = [
  { emoji: '😀', label: 'end.feedback.yes' },
  { emoji: '😐', label: 'end.feedback.maybe' },
  { emoji: '🙁', label: 'end.feedback.no' },
] as const;

function button(cls: string, text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  return b;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Runs `fn` on the first tap only, so a double tap never skips a step. */
function onceClick(b: HTMLButtonElement, fn: () => void): void {
  b.addEventListener('click', () => {
    if (b.disabled) return;
    b.disabled = true;
    fn();
  });
}

/**
 * The end of the unit: name for the certificate, the "Fix Noor" question, a feedback face,
 * then the certificate and a text-only card for the parent. The name stays on this phone.
 */
export const endScreen: Screen = (root, ctx) => {
  let disposed = false;
  const noor = el('div', 'noor-slot');
  const controls = el('div', 'end-controls');
  root.replaceChildren(noor, controls);

  /** The first run is the measure of understanding; a retake is logged apart from it. */
  const logAssessment = (retake: boolean, onDone: () => void) => {
    let cause = '';
    runFixNoor(noor, controls, {
      onAnswer(q: Question, id: string, first: boolean) {
        const base = retake ? 'assessment.retake' : 'assessment';
        if (!first) ctx.log(`${base}.retry`, `${q}=${id}`);
        else if (q === 'cause') cause = id;
        else ctx.log(base, assessmentDetail(cause, id));
      },
      onDone() {
        if (!disposed) onDone();
      },
    });
  };

  function showName(): void {
    renderNoor(noor, 'happy', t('end.nameIntro'));
    const label = el('label', 'end-name-label', t('end.nameLabel'));
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'end-name';
    input.maxLength = NAME_MAX;
    input.autocomplete = 'off';
    input.value = ctx.progress.childName ?? '';
    label.append(input);
    const next = button('primary-button', t('end.nameNext'));
    onceClick(next, () => {
      const name = cleanName(input.value);
      if (name) ctx.progress.childName = name;
      else delete ctx.progress.childName;
      void ctx.save().catch(() => ctx.log('error', 'end.save'));
      showFix();
    });
    controls.replaceChildren(label, el('p', 'end-hint', t('end.nameHint')), next);
  }

  function showFix(): void {
    logAssessment(false, showFeedback);
  }

  function showFeedback(): void {
    renderNoor(noor, 'curious', t('end.wantMore'));
    const row = el('div', 'end-faces');
    let tapped = false;
    for (const f of FEEDBACK) {
      const b = button('choice-button end-face', f.emoji);
      b.setAttribute('aria-label', t(f.label));
      b.addEventListener('click', async () => {
        if (tapped) return;
        tapped = true;
        for (const other of row.querySelectorAll('button')) other.disabled = true;
        ctx.log('feedback', f.emoji);
        ctx.progress.lessonDone.end = true;
        try {
          await ctx.save();
        } catch {
          // Progress stays in memory; the next save will try again.
          ctx.log('error', 'end.save');
        }
        if (!disposed) showFinal(true);
      });
      row.append(b);
    }
    controls.replaceChildren(row);
  }

  function showFinal(thanks: boolean): void {
    renderNoor(noor, 'proud', t(thanks ? 'end.thanks' : 'end.welcomeBack'));
    const name = ctx.progress.childName;

    const cert = el('section', 'end-certificate');
    cert.append(
      el('h2', 'end-cert-title', t('end.certTitle')),
      el('p', 'end-cert-name', name ?? ''),
      el('p', 'end-cert-text', t(name ? 'end.certText' : 'end.certTextNoName')),
    );
    if (!name) cert.querySelector('.end-cert-name')?.remove();

    const parent = el('section', 'end-parent');
    parent.append(
      el('h2', '', t('end.parentTitle')),
      el('p', 'end-parent-note', t('end.parentNote')),
      el('h3', '', t('end.dinnerTitle')),
      el('p', 'end-dinner', t('end.dinner')),
      el('h3', '', t('end.homeTitle')),
      el('p', 'end-home', t('end.home')),
    );

    const retake = button('secondary-button end-retake', t('end.retake'));
    onceClick(retake, () => {
      logAssessment(true, () => showFinal(false));
    });
    controls.replaceChildren(cert, parent, retake);
  }

  if (ctx.progress.lessonDone.end) showFinal(false);
  else showName();

  return () => {
    disposed = true;
  };
};
