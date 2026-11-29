import { getLang, t } from '../i18n';
import { canSpeak, onVoicesChanged, speak } from '../speech';
import { FACES, type Expression } from './faces';

export type { Expression };

const ROBOT = (face: string) => `
<svg class="noor-robot" viewBox="0 0 140 150" width="120" height="129" role="img" aria-label="${t('noor.label')}" focusable="false">
  <line x1="70" y1="6" x2="70" y2="20" stroke="#5b6b8c" stroke-width="5" stroke-linecap="round"/>
  <circle cx="70" cy="7" r="6" fill="#ffb84d"/>
  <rect x="4" y="52" width="10" height="34" rx="5" fill="#5b6b8c"/>
  <rect x="126" y="52" width="10" height="34" rx="5" fill="#5b6b8c"/>
  <rect x="12" y="20" width="116" height="104" rx="30" fill="#e8eef9"/>
  <rect x="22" y="30" width="96" height="84" rx="22" fill="#1b2438"/>
  <svg x="25" y="30" width="90" height="84" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid meet" style="color:#8be9fd">
    <g class="noor-face">${face}</g>
  </svg>
  <rect x="44" y="126" width="52" height="18" rx="9" fill="#5b6b8c"/>
</svg>`;

export function renderNoor(root: HTMLElement, expr: Expression, line?: string): void {
  root.replaceChildren();
  const wrap = document.createElement('div');
  wrap.className = 'noor';
  wrap.dataset.expression = expr;
  wrap.insertAdjacentHTML('beforeend', ROBOT(FACES[expr]));
  root.append(wrap);
  if (!line) return;

  const bubble = document.createElement('div');
  bubble.className = 'noor-bubble';
  const text = document.createElement('p');
  text.className = 'noor-line';
  text.textContent = line;
  bubble.append(text);
  wrap.append(bubble);

  const addListen = (): void => {
    if (bubble.querySelector('.noor-listen') || !canSpeak(getLang())) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'noor-listen';
    btn.textContent = t('noor.listen');
    btn.addEventListener('click', () => speak(line, getLang()));
    bubble.append(btn);
  };
  addListen();
  if (bubble.querySelector('.noor-listen')) return;
  const unsubscribe = onVoicesChanged(() => {
    if (bubble.isConnected) addListen();
    if (!bubble.isConnected || bubble.querySelector('.noor-listen')) unsubscribe();
  });
}
