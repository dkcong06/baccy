import { drawMotion, faceClass, faceMarkup } from './cards.js';
import { animateFold, CARD_HEIGHT, CARD_WIDTH, DEFAULT_PEEL, mountFold } from './card-peel.js';

const REVEAL_THRESHOLD = .62;
const edge = value => value < .26 ? 1 : value > .74 ? -1 : 0;

function peelDirection(x, y) {
  const direction = [edge(x), edge(y)];
  if (direction.some(Boolean)) return direction;
  return [[x, 1, 0], [1 - x, -1, 0], [y, 0, 1], [1 - y, 0, -1]]
    .sort(([a], [b]) => a - b)[0].slice(1);
}

export function createPeeler(onReveal) {
  const dialog = document.querySelector('#peel-dialog');
  const card = document.querySelector('#squeeze-card');
  const face = card.querySelector('.card-face');
  const guides = card.querySelector('.peel-guides');
  const label = document.querySelector('#peel-label');
  const progressBar = document.querySelector('#peel-progress');
  const flip = document.querySelector('#flip-button');
  const fold = mountFold(card);

  let activeKey, drag, closeTimer, cancelAnimation;
  let direction = DEFAULT_PEEL, progress = 0, completing = false;
  function draw(value) {
    progress = Math.max(0, Math.min(1, value));
    fold(progress, direction);
    progressBar.style.width = Math.min(100, 100 * progress / REVEAL_THRESHOLD) + '%';
    guides.hidden = progress > .03;
  }
  function moveTo(value, done) {
    cancelAnimation?.();
    cancelAnimation = animateFold(draw, progress, value, drawMotion() ? 220 : 0, done);
  }
  function open(key, playingCard, heading) {
    clearTimeout(closeTimer);
    activeKey = key;
    completing = flip.disabled = false;
    direction = DEFAULT_PEEL;
    label.textContent = heading;
    face.className = faceClass(playingCard);
    face.innerHTML = faceMarkup(playingCard);
    draw(0);
    dialog.showModal();
    card.focus();
  }
  function complete() {
    if (completing || !activeKey || !dialog.open) return;
    completing = flip.disabled = true;
    moveTo(1, () => {
      onReveal(activeKey);
      closeTimer = setTimeout(() => dialog.close(), 280);
    });
  }

  card.addEventListener('pointerdown', event => {
    if (completing || drag || event.button !== 0) return;
    cancelAnimation?.();
    const rect = card.getBoundingClientRect();
    if (!progress) direction = peelDirection((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    drag = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height, start: progress, id: event.pointerId };
    card.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  card.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || completing) return;
    const [nx, ny] = direction;
    const dx = (event.clientX - drag.x) * CARD_WIDTH / drag.width;
    const dy = (event.clientY - drag.y) * CARD_HEIGHT / drag.height;
    const span = Math.abs(nx) * CARD_WIDTH + Math.abs(ny) * CARD_HEIGHT;
    draw(Math.min(.96, drag.start + (dx * nx + dy * ny) / span));
  });
  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (card.hasPointerCapture(event.pointerId)) card.releasePointerCapture(event.pointerId);
    if (completing) return;
    if (event.type === 'pointerup' && progress >= REVEAL_THRESHOLD) complete();
    else moveTo(0);
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) card.addEventListener(name, finishDrag);
  card.addEventListener('keydown', event => {
    if (['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      complete();
    }
  });
  flip.addEventListener('click', complete);
  dialog.addEventListener('close', () => {
    cancelAnimation?.();
    clearTimeout(closeTimer);
    activeKey = drag = null;
    completing = false;
    draw(0);
  });

  return { open, close: () => dialog.close() };
}

