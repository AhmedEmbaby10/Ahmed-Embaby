import { t } from '../i18n';
import { renderNoor } from '../noor/noor';

/** What Noor got wrong and how to fix it. The right answers are `color` and `many`. */
export const CAUSES = ['few', 'color', 'dark'] as const;
export const FIXES = ['orange', 'bright', 'many'] as const;
export type CauseId = (typeof CAUSES)[number];
export type FixId = (typeof FIXES)[number];
export type Question = 'cause' | 'fix';

export const CORRECT_CAUSE: CauseId = 'color';
export const CORRECT_FIX: FixId = 'many';

export const isCorrectCause = (id: string): boolean => id === CORRECT_CAUSE;
export const isCorrectFix = (id: string): boolean => id === CORRECT_FIX;

/** The log detail the observer summary shows: the child's first answer to each question. */
export const assessmentDetail = (cause: string, fix: string): string => `cause=${cause};fix=${fix}`;

function cat(x: number, fill: string, eye: string): string {
  return `<g transform="translate(${x} 36)">
    <path d="M6 24 L10 2 L26 14 Z M54 24 L50 2 L34 14 Z" fill="${fill}"/>
    <ellipse cx="30" cy="62" rx="26" ry="20" fill="${fill}"/>
    <circle cx="30" cy="30" r="22" fill="${fill}"/>
    <circle cx="22" cy="28" r="3.5" fill="${eye}"/><circle cx="38" cy="28" r="3.5" fill="${eye}"/>
    <path d="M26 38 Q30 42 34 38" fill="none" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>
  </g>`;
}

/** Drawn in code: three orange cats Noor learned from, and a black cat it now gets wrong. */
export function fixNoorPicture(): string {
  const label = (x: number, text: string) =>
    `<text x="${x}" y="18" text-anchor="middle" font-size="13" font-weight="600" fill="#1b2438">${text}</text>`;
  return `<svg class="fixnoor-picture" viewBox="0 0 330 150" role="img" focusable="false">
    <rect x="1" y="1" width="328" height="148" rx="16" fill="#f4f7fd" stroke="#c9d4ea" stroke-width="2"/>
    ${label(105, t('end.pic.learned'))}${label(268, t('end.pic.new'))}
    ${cat(15, '#f4902c', '#1b2438')}${cat(75, '#f4902c', '#1b2438')}${cat(135, '#f4902c', '#1b2438')}
    <line x1="208" y1="30" x2="208" y2="138" stroke="#c9d4ea" stroke-width="2" stroke-dasharray="5 5"/>
    ${cat(238, '#23283a', '#ffe08a')}
    <text x="298" y="58" text-anchor="middle" font-size="26" font-weight="700" fill="#5b6b8c">?</text>
  </svg>`;
}

export type FixNoorHooks = {
  /** Every tap on a choice. `first` is true for the first tap on that question. */
  onAnswer(q: Question, id: string, first: boolean): void;
  /** The child has seen both explanations and pressed continue. */
  onDone(): void;
};

function button(cls: string, text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  return b;
}

function para(cls: string, text: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = cls;
  p.textContent = text;
  return p;
}

/**
 * Asks the two questions one after the other. A wrong tap gets a kind hint and the child
 * may try another answer or ask Noor to show the answer. Nothing is ever marked in red.
 */
export function runFixNoor(noor: HTMLElement, controls: HTMLElement, hooks: FixNoorHooks): void {
  const picture = document.createElement('div');
  picture.className = 'fixnoor-picture-slot';
  picture.innerHTML = fixNoorPicture();
  picture.querySelector('svg')?.setAttribute('aria-label', t('end.pic.alt'));

  function ask(q: Question): void {
    const ids: readonly string[] = q === 'cause' ? CAUSES : FIXES;
    const correct = q === 'cause' ? CORRECT_CAUSE : CORRECT_FIX;
    let asked = false;
    let resolved = false;

    renderNoor(noor, 'curious', t(q === 'cause' ? 'end.fixIntro' : 'end.fixQuestion'));
    const heading = para('fixnoor-question', t(q === 'cause' ? 'end.causeQ' : 'end.fixQ'));
    const choices = document.createElement('div');
    choices.className = 'fixnoor-choices';
    const buttons = new Map<string, HTMLButtonElement>();
    const actions = document.createElement('div');
    actions.className = 'fixnoor-actions';
    controls.replaceChildren(picture, heading, choices, actions);

    const resolve = (wasRight: boolean): void => {
      resolved = true;
      for (const [id, b] of buttons) {
        b.disabled = true;
        b.setAttribute('aria-pressed', String(id === correct));
      }
      renderNoor(noor, wasRight ? 'proud' : 'happy', t(`end.${q}${wasRight ? 'Right' : 'Reveal'}`));
      const next = button('primary-button', t('end.continue'));
      let tapped = false;
      next.addEventListener('click', () => {
        if (tapped) return;
        tapped = true;
        next.disabled = true;
        if (q === 'cause') ask('fix');
        else hooks.onDone();
      });
      actions.replaceChildren(next);
    };

    for (const id of ids) {
      const b = button('choice-button fixnoor-choice', t(`end.${q}.${id}`));
      b.dataset.choice = id;
      b.addEventListener('click', () => {
        if (resolved || b.disabled) return;
        hooks.onAnswer(q, id, !asked);
        asked = true;
        if (id === correct) {
          resolve(true);
          return;
        }
        b.disabled = true;
        renderNoor(noor, 'curious', t(`end.${q}Wrong`));
        if (!actions.querySelector('.fixnoor-show')) {
          const show = button('secondary-button fixnoor-show', t('end.showAnswer'));
          show.addEventListener('click', () => {
            if (!resolved) resolve(false);
          });
          actions.replaceChildren(para('fixnoor-hint', t('end.tryAgain')), show);
        }
      });
      buttons.set(id, b);
      choices.append(b);
    }
  }

  ask('cause');
}
