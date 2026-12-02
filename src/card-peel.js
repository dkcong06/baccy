export const CARD_WIDTH = 240;
export const CARD_HEIGHT = 336;
export const DEFAULT_PEEL = [-1, -1];
const rectangle = [[0, 0], [CARD_WIDTH, 0], [CARD_WIDTH, CARD_HEIGHT], [0, CARD_HEIGHT]];
let foldId = 0;

function clipPolygon(points, distance, keep) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const aDistance = distance(a), bDistance = distance(b);
    if (keep(aDistance)) result.push(a);
    if (keep(aDistance) !== keep(bDistance)) {
      const t = aDistance / (aDistance - bDistance);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return result;
}

export function mountFold(card) {
  const back = card.querySelector('.card-back');
  const gradient = 'paper-' + ++foldId;
  card.insertAdjacentHTML('beforeend', `
    <svg class="fold-svg" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" preserveAspectRatio="none" aria-hidden="true" hidden>
      <defs><linearGradient id="${gradient}"><stop offset="0" stop-color="#b5ada0"/><stop offset=".44" stop-color="#ece7dd"/><stop offset="1" stop-color="#fffdf6"/></linearGradient></defs>
      <polygon class="fold-paper" fill="url(#${gradient})"></polygon>
      <polyline class="fold-line" fill="none" stroke="#30271c" stroke-opacity=".28" stroke-width="2"></polyline>
    </svg>`);
  const svg = card.querySelector('.fold-svg');
  const paper = svg.querySelector('.fold-paper');
  const line = svg.querySelector('.fold-line');

  return (progress, direction = DEFAULT_PEEL) => {
    const partial = progress > 0 && progress < 1;
    svg.toggleAttribute('hidden', !partial);
    back.hidden = progress === 1;
    card.classList.toggle('is-peeling', progress < 1);
    if (!partial) {
      back.style.clipPath = '';
      return;
    }
    const norm = Math.hypot(...direction);
    const [nx, ny] = direction.map(value => value / norm);
    const project = ([x, y]) => nx * x + ny * y;
    const projections = rectangle.map(project);
    const min = Math.min(...projections), max = Math.max(...projections);
    const crease = min + (max - min) * progress;
    const distance = point => project(point) - crease;
    const covered = clipPolygon(rectangle, distance, value => value >= 0);
    const loose = clipPolygon(rectangle, distance, value => value <= 0);
    const reflected = loose.map(point => {
      const offset = 2 * distance(point);
      return [point[0] - offset * nx, point[1] - offset * ny];
    });
    back.style.clipPath = `polygon(${covered.map(([x, y]) => `${x / CARD_WIDTH * 100}% ${y / CARD_HEIGHT * 100}%`).join(',')})`;
    paper.setAttribute('points', reflected.join(' '));
    line.setAttribute('points', covered.filter(point => Math.abs(distance(point)) < .01).join(' '));
  };
}

export function animateFold(draw, from, to, duration, done) {
  const start = performance.now();
  let frame;
  function cancel() {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', finishIfHidden);
  }
  function finish() {
    cancel();
    draw(to);
    done?.();
  }
  function finishIfHidden() {
    if (document.hidden) finish();
  }
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    if (t >= 1) {
      finish();
    } else {
      draw(from + (to - from) * (1 - (1 - t) ** 2));
      frame = requestAnimationFrame(tick);
    }
  }
  if (!duration || document.hidden) {
    finish();
  } else {
    document.addEventListener('visibilitychange', finishIfHidden);
    frame = requestAnimationFrame(tick);
  }
  return cancel;
}
