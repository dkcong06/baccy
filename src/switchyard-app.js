import { BONUSES, BUILDINGS, CHIPS, SIGNAL, SYMBOLS, WILD, WRENCH, buildingTier, pendingBonus, returnOdds, spin } from './switchyard-engine.js';
import { connectTable, editSharedBankroll } from './shared-bankroll.js';
import { renderTotals } from './totals.js';
import { bindResetTables } from './reset-tables.js';

const $ = selector => document.querySelector(selector);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => currency.format(cents / 100);
const signed = cents => (cents > 0 ? '+' : '') + money(cents);
const chipColors = ['#626f69', '#963f3e', '#326c57', '#34576b', '#655075'];
const bonusesBySymbol = Object.fromEntries(BONUSES.map(bonus => [bonus.symbol, bonus]));
let chip = CHIPS[0], view, busy = false, toastTimer;

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
}

function renderReels(round, triggers) {
  const cells = [];
  for (let row = 0; row < 3; row++) {
    for (let reel = 0; reel < 5; reel++) {
      const symbol = round?.grid[reel][row];
      const winner = round?.wins.some(win => reel < win.reels && (symbol === win.symbol || symbol === WILD));
      const part = round?.project && (symbol === SIGNAL || symbol === WRENCH);
      const highlight = winner || part || triggers.includes(symbol);
      const cell = document.createElement('div');
      cell.className = 'slot-cell';
      if (highlight) cell.classList.add('is-winning');
      if (symbol === undefined) {
        cell.textContent = '·';
        cell.setAttribute('aria-hidden', 'true');
      } else {
        const { name, icon } = SYMBOLS[symbol];
        cell.dataset.symbol = symbol;
        cell.innerHTML = `<span aria-hidden="true">${icon}</span><small>${name}</small>`;
      }
      cells.push(cell);
    }
  }
  $('#reels').replaceChildren(...cells);
}

function renderProject(state, nextSpin) {
  const completed = state.round?.project?.complete ? state.round.project : null;
  const active = nextSpin && state.buildParts != null;
  $('#slot-build').hidden = !active && !completed;
  if (!active && !completed) return;

  const feature = bonusesBySymbol[active ? nextSpin.symbol : completed.symbol];
  const parts = active ? state.buildParts : completed.parts;
  const tier = buildingTier(feature, parts);
  $('#slot-build-count').textContent = `${feature.name} · ${parts} ${parts === 1 ? 'part' : 'parts'}`;
  $('#slot-build-tiers').innerHTML = BUILDINGS.map(({ name }, i) =>
    `<li${i === tier ? ' aria-current="step"' : ''}><span class="building-icon" aria-hidden="true"></span><span>${name}<small>${feature.tiers[i]} parts</small></span></li>`,
  ).join('');
}

function render() {
  if (!view) return;
  const { state, bankroll, held } = view;
  const { round, bonusStake, spins, history } = state;
  const queue = pendingBonus(state);
  const [nextSpin] = queue;
  const triggers = round?.triggers ?? (round?.trigger ? [SIGNAL] : []);
  const tally = BONUSES.map(({ symbol, label, threshold }) => {
    const count = round?.scatters?.[symbol] ?? round?.grid.flat().filter(value => value === symbol).length ?? 0;
    return `${label} ${count}/${threshold}`;
  });
  $('#slot-scatters').textContent = tally.join(' · ');
  $('#bankroll').textContent = money(bankroll);
  $('#available').textContent = held ? `${money(state.bankroll)} available here` : '';
  $('#stake-label').textContent = nextSpin ? 'BONUS STAKE' : 'SPIN WAGER';
  $('#total-bet').textContent = money(nextSpin ? bonusStake : chip);
  $('#spin-button').textContent = nextSpin ? `Free spin ×${nextSpin.multiplier}` : `Spin ${money(chip)}`;
  $('#spin-button').disabled = busy || (!nextSpin && chip > state.bankroll);
  $('#spin-count').textContent = `${spins} played`;
  $('#history').innerHTML = history.map(value => `<span class="${value > 0 ? 'positive' : value < 0 ? 'negative' : ''}">${signed(value)}</span>`).join('');
  for (const button of $('#chip-rack').children) {
    button.disabled = busy || !!nextSpin;
    button.setAttribute('aria-pressed', Number(button.dataset.chip) === chip);
    button.classList.toggle('selected', Number(button.dataset.chip) === chip);
  }
  renderReels(round, triggers);
  renderProject(state, nextSpin);
  if (round) {
    const result = round.payout ? `${money(round.payout)} returned` : 'No payout';
    const unlocked = triggers.map(symbol => bonusesBySymbol[symbol].name).join(' + ');
    $('#status-title').textContent = unlocked ? `${unlocked} unlocked` : result;
    const wagers = round.paid ? signed(round.net) + ' net' : `Free spin ×${round.multiplier}`;
    const wins = round.wins.map(win => `${win.ways}× ${SYMBOLS[win.symbol].name}`).join(', ');
    const bonus = nextSpin ? `${queue.length} free ${queue.length === 1 ? 'spin' : 'spins'} left · Next ${bonusesBySymbol[nextSpin.symbol].name}` : '';
    const buildingAward = round.project?.complete ? `${BUILDINGS[round.project.tier].name} paid ${money(round.project.award)}` : '';
    $('#status-detail').textContent = [unlocked && result, buildingAward, wins, wagers, bonus].filter(Boolean).join(' · ');
  } else {
    $('#status-title').textContent = 'Ready to spin';
    $('#status-detail').textContent = 'Choose a chip to set the total wager.';
  }
}

for (const [i, value] of CHIPS.entries()) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chip';
  button.dataset.chip = value;
  button.style.setProperty('--chip', chipColors[i]);
  button.textContent = value / 100;
  button.setAttribute('aria-label', `Wager ${money(value)}`);
  button.addEventListener('click', () => { chip = value; render(); });
  $('#chip-rack').append(button);
}

$('#slot-paytable').innerHTML = SYMBOLS.filter(symbol => symbol.pays).map(({ name, pays }) =>
  `<tr><th scope="row">${name}</th>${pays.map(value => `<td>${money(value)}</td>`).join('')}</tr>`,
).join('');
$('#slot-bonus-rules').innerHTML = BONUSES.map(({ name, label, threshold, multipliers }) =>
  `<li><strong>${name}</strong> takes ${threshold}+ ${label.toLowerCase()} and awards ${multipliers.length} free spins at ${multipliers.map(multiplier => `${multiplier}×`).join(', ')} in order.</li>`,
).join('');
$('#slot-build-paytable').innerHTML = BUILDINGS.map(({ name, credits }, i) =>
  `<tr><th scope="row">${name}</th>${BONUSES.map(bonus => `<td>${bonus.tiers[i]}</td>`).join('')}<td>${money(credits)}</td></tr>`,
).join('');
const { numerator, denominator } = returnOdds();
const percentage = value => (100 * Number(value) / Number(denominator)).toFixed(4);
$('#slot-odds').textContent = `Theoretical return ${percentage(numerator)}%. House edge ${percentage(denominator - numerator)}%, including free spins and building awards.`;

const table = connectTable('switchyard', next => { view = next; renderTotals(view); render(); });
$('#spin-button').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  render();
  try { await table.change(state => spin(state, chip)); }
  catch (error) { toast(error.message); }
  finally { busy = false; render(); }
});

const rules = $('#switchyard-rules');
document.addEventListener('click', event => { if (rules.open && !rules.contains(event.target)) rules.open = false; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && rules.open) {
    rules.open = false;
    rules.querySelector('summary').focus();
  }
});

$('#bankroll-button').addEventListener('click', () => {
  if (!view) return;
  $('#bankroll-input').value = (view.bankroll / 100).toFixed(2);
  $('#bankroll-error').textContent = '';
  $('#bankroll-dialog').showModal();
  $('#bankroll-input').select();
});
$('#bankroll-form').addEventListener('submit', async event => {
  event.preventDefault();
  const raw = $('#bankroll-input').value;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    $('#bankroll-error').textContent = 'Use at most two decimals.';
    return;
  }
  try {
    await table.change((state, held) => editSharedBankroll(state, Math.round(Number(raw) * 100), held, (next, amount) => {
      next.bankroll = amount;
    }));
    $('#bankroll-dialog').close();
    toast('Shared bankroll updated.');
  } catch (error) { $('#bankroll-error').textContent = error.message; }
});

bindResetTables(async () => {
  await table.reset();
  chip = CHIPS[0];
  render();
  toast('All games reset. Shared bankroll restored to $1,000.');
});
try { table.refresh(); }
catch { toast('The shared bankroll could not be loaded.'); }
