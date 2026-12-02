import { SUITS, rankLabel } from './engine.js';
import { animateFold, mountFold } from './card-peel.js';
const pipPositions = {
  1: [[50, 50]], 2: [[50, 12], [50, 88]], 3: [[50, 12], [50, 50], [50, 88]],
  4: [[12, 12], [88, 12], [12, 88], [88, 88]],
  5: [[12, 12], [88, 12], [50, 50], [12, 88], [88, 88]],
  6: [[12, 12], [88, 12], [12, 50], [88, 50], [12, 88], [88, 88]],
  7: [[12, 12], [88, 12], [50, 31], [12, 50], [88, 50], [12, 88], [88, 88]],
  8: [[12, 12], [88, 12], [50, 31], [12, 50], [88, 50], [50, 69], [12, 88], [88, 88]],
  9: [[12, 8], [88, 8], [12, 36], [88, 36], [50, 50], [12, 64], [88, 64], [12, 92], [88, 92]],
  10: [[12, 8], [88, 8], [50, 22], [12, 36], [88, 36], [12, 64], [88, 64], [50, 78], [12, 92], [88, 92]]
};
export function faceMarkup(card) {
  const rank = rankLabel(card.rank), suit = SUITS[card.suit];
  const middle = card.rank <= 10 ? `<div class="card-pips">${pipPositions[card.rank].map(([x, y]) => `<span class="pip" style="left:${x}%;top:${y}%;${y > 50 ? 'transform:translate(-50%,-50%) rotate(180deg);' : ''}">${suit}</span>`).join('')}</div>` : `<div class="court">${rank}<span>${suit}</span></div>`;
  return `<span class="card-corner">${rank}<span>${suit}</span></span>${middle}<span class="card-corner bottom">${rank}<span>${suit}</span></span>`;
}
export const faceClass = card => ['card-face', 'card-face red', 'card-face club', 'card-face diamond'][card.suit];
export const backMarkup = '<div class="card-back"><div class="back-frame"><span>♠</span><small>BACCY</small></div></div>';

export const drawMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function peelCard(element, card) {
  if (document.hidden || !drawMotion()) return;
  element.insertAdjacentHTML('afterbegin', `<div class="${faceClass(card)}" aria-hidden="true">${faceMarkup(card)}</div>`);
  const fold = mountFold(element);
  fold(0);
  await new Promise(resolve => animateFold(fold, 0, 1, 240, resolve));
}

