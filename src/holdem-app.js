import { SUITS, rankLabel } from './engine.js';
import { backMarkup, drawMotion, faceClass, faceMarkup, peelCard } from './cards.js';
import { LABELS, HAND_NAMES, TRIPS, ODDS, BAD_BEAT, FLOP_DRAW, evaluateBest } from './holdem-engine.js';
import { createSession, betTotal, playMultipliers, isActive, placeBet, undoBet, clearBets, repeatBets, doubleBets, editBankroll, startHand, availableKeys, revealCard, revealStage, decide, nextHand } from './holdem-session.js';
import { bindResetTables } from './reset-tables.js';
import { connectTable } from './shared-bankroll.js';
import { bindBankrollEditor } from './bankroll-editor.js';
import { renderTotals } from './totals.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
const signed = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`;
let state = createSession(), bankroll = state.bankroll, held = 0, chip = 2500, toastTimer;
let busy = false, interrupted = false, revision;
function toast(message) {
  clearTimeout(toastTimer); $('#toast').textContent = message; $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
}
async function act(fn) {
  if (busy) return;
  busy = true;
  interrupted = false;
  renderActions();
  try {
    if (fn) await table.change(async next => {
      await fn(next);
      if (next.phase === 'revealing' && (next.stage === 'preflop' || next.folded || !drawMotion())) revealStage(next);
    });
    while (!interrupted && state.phase === 'revealing') {
      const key = availableKeys(state).find(card => !state.revealed.includes(card));
      if (state.stage !== 'preflop' && !state.folded) {
        const [side, index] = key.split('-');
        await peelCard($(`#${side}-cards`).children[index], state.round[side][index]);
      }
      if (!interrupted && state.phase === 'revealing') await table.change(next => revealCard(next, key));
    }
  }
  catch (error) { toast(error.message); }
  finally { busy = false; renderActions(); }
}
function cardMarkup(side, index) {
  const key = `${side}-${index}`, card = state.round?.[side][index];
  if (!card) return '<div class="card-placeholder" aria-hidden="true">♠</div>';
  const name = side === 'player' ? 'Your' : side === 'dealer' ? 'Dealer' : 'Community';
  if (state.revealed.includes(key)) {
    const best = state.result?.player.cards.some(c => c.id === card.id);
    return `<div class="table-card ${best && side !== 'dealer' ? 'best-card' : ''}" role="img" aria-label="${name} card ${index + 1}: ${rankLabel(card.rank)} ${SUITS[card.suit]}"><div class="${faceClass(card)}">${faceMarkup(card)}</div></div>`;
  }
  return `<div class="table-card locked-card" role="img" aria-label="${name} card ${index + 1}, hidden until its stage">${backMarkup}</div>`;
}
function addAction(label, fn, primary = false, disabled = false, id = '') {
  const button = document.createElement('button');
  button.textContent = label; button.disabled = disabled || busy;
  if (primary) button.className = 'primary-button';
  if (id) button.id = id;
  if (label === 'Fold') button.classList.add('fold');
  button.addEventListener('click', fn); $('#actions').append(button);
}
function addChipsAmount() {
  if (state.phase !== 'decision' || state.bets.play) return 0;
  return Math.max(0, playMultipliers(state)[0] * state.bets.ante - state.bankroll);
}
function renderActions() {
  renderBankrollButton(state, busy);
  $('#actions').replaceChildren();
  const status = $('#status-title'); status.className = '';
  if (state.phase === 'betting') {
    const affordable = betTotal(state) <= state.bankroll;
    status.textContent = state.bets.ante && affordable ? 'Ready to deal' : 'Place your bets';
    $('#status-detail').textContent = affordable ? 'Pick a chip, then tap a betting spot. Ante and Odds stay equal.' : 'Reduce your opening bets or edit the bankroll.';
    addAction('Deal hand', () => act(startHand), true, !state.bets.ante || !affordable, 'deal-button');
  } else if (state.phase === 'decision') {
    const next = state.stage === 'preflop' ? 'Reveal flop' : state.stage === 'flop' ? 'Reveal turn & river' : 'Show dealer';
    if (state.bets.play) {
      status.textContent = 'Let the cards unfold.';
      $('#status-detail').textContent = `${money(state.bets.play)} on Play. No further wagers are needed.`;
      addAction(next, () => act(session => decide(session, 'continue')), true, false, 'continue-button');
    } else {
      status.textContent = state.stage === 'preflop' ? 'Make your first move.' : state.stage === 'flop' ? 'Play it, or see two more.' : 'One last decision.';
      const multipliers = playMultipliers(state);
      const shortfall = addChipsAmount();
      $('#status-detail').textContent = shortfall ? `Add ${money(shortfall)} for ${multipliers[0]}× Play.`
        : state.stage === 'river' ? 'Bet 1× to compare hands, or fold and forfeit Ante and Odds.' : 'Make your Play bet now or check to see more cards.';
      for (const n of multipliers) {
        const stake = n * state.bets.ante;
        addAction(`Play ${n}× · ${money(stake)}`, () => act(session => decide(session, String(n))), n === multipliers[0], stake > state.bankroll, `play-${n}`);
      }
      const river = state.stage === 'river';
      addAction(river ? 'Fold' : 'Check', () => act(session => decide(session, river ? 'fold' : 'check')), false, false, 'check-fold');
    }
  } else if (state.phase === 'revealing') {
    const dealing = { preflop: 'Dealing pocket cards…', flop: 'Dealing the flop…', river: 'Dealing the turn and river…', showdown: 'Revealing the dealer’s cards…' };
    status.textContent = dealing[state.stage];
    $('#status-detail').textContent = '';
    if (!busy) addAction('Resume reveal', () => act(), true);
  } else {
    const names = { player: 'You win', dealer: 'Dealer wins', tie: 'Equal hands', fold: 'Hand folded' };
    status.textContent = `${names[state.result.winner]}. ${signed(state.result.net)}`;
    status.className = state.result.net > 0 ? 'positive' : state.result.net < 0 ? 'negative' : '';
    $('#status-detail').textContent = `${state.result.player.name} against ${state.result.dealer.name}. ${state.result.qualifies ? 'Dealer qualifies.' : 'Dealer does not qualify.'}`;
    addAction('Next hand', () => act(nextHand), true, false, 'next-hand');
    addAction('Hand payouts', () => $('#settlement').showModal(), false, false, 'payout-button');
  }
}
function render(cardsChanged = true) {
  if (cardsChanged) {
    for (const side of ['player', 'dealer', 'board']) $(`#${side}-cards`).innerHTML = Array.from({ length: side === 'board' ? 5 : 2 }, (_, i) => cardMarkup(side, i)).join('');
  }
  const seenBoard = state.round ? state.round.board.filter((_, i) => state.revealed.includes(`board-${i}`)) : [];
  const holeSeen = state.revealed.includes('player-0') && state.revealed.includes('player-1');
  $('#player-description').textContent = state.result ? `${state.result.player.name} · best five outlined` : holeSeen && seenBoard.length >= 3 ? evaluateBest([...state.round.player, ...seenBoard]).name : '';
  $('#dealer-description').textContent = state.result ? state.result.dealer.name : 'Hidden until showdown';
  const betting = state.phase === 'betting';
  $('#bankroll').textContent = money(bankroll);
  const available = money(Math.max(0, state.bankroll - (betting ? betTotal(state) : 0)));
  $('#available').textContent = `${available} available${held ? ` · ${money(held)} held elsewhere` : ''}`;
  $('#total-bet').textContent = money(betTotal(state));
  const wagerDetail = $('#wager-detail');
  const flop = state.flopResult;
  wagerDetail.textContent = flop ? `Flop Draw ${signed(flop.net)}`
    : betting ? 'Opening wagers' : state.bets.flop ? 'Flop Draw pending'
      : state.bets.play ? 'Play bet included in total' : isActive(state) ? 'Play bet pending' : 'Stake returns are in your bankroll';
  wagerDetail.title = flop?.detail ?? '';
  wagerDetail.className = flop ? (flop.net > 0 ? 'positive' : 'negative') : '';
  $('#play-amount').textContent = state.bets.play ? money(state.bets.play).replace('.00', '') : '';
  $('.spot-play').classList.toggle('has-bet', Boolean(state.bets.play));
  const stages = ['preflop', 'flop', 'river', 'showdown'];
  $$('[data-street]').forEach(node => {
    node.classList.toggle('current', !betting && node.dataset.street === state.stage);
    node.classList.toggle('past', !betting && stages.indexOf(node.dataset.street) < stages.indexOf(state.stage));
  });
  $$('[data-bet]').forEach(button => {
    const key = button.dataset.bet, amount = state.bets[key];
    button.disabled = !betting; button.classList.toggle('has-bet', amount > 0);
    button.querySelector('.bet-amount').textContent = amount ? money(amount).replace('.00', '') : '';
    const target = ['ante', 'odds'].includes(key) ? 'Ante and Odds' : LABELS[key];
    button.setAttribute('aria-label', `${LABELS[key]}: ${money(amount)} placed. Add ${money(chip)} to ${target}.`);
  });
  $$('.chip').forEach(button => { button.disabled = !betting; button.classList.toggle('selected', Number(button.dataset.chip) === chip); button.setAttribute('aria-pressed', String(Number(button.dataset.chip) === chip)); });
  $('#undo-button').disabled = !betting || !state.trail.length;
  $('#clear-button').disabled = !betting || !betTotal(state);
  $('#repeat-button').disabled = !betting || !state.previousBets.ante;
  $('#double-button').disabled = !betting || !state.bets.ante;
  renderActions();
  if (state.result) {
    $('#qualification').textContent = state.result.folded ? 'Fold · Ante and Odds lost' : state.result.qualifies ? 'Dealer qualified · Ante has action' : 'Dealer did not qualify · Ante returned';
    $('#settlement-rows').innerHTML = state.result.entries.map(e => `<tr><td>${LABELS[e.key]}</td><td>${money(e.stake)}</td><td>${money(e.returned)}</td><td class="${e.net > 0 ? 'positive' : e.net < 0 ? 'negative' : ''}">${signed(e.net)}</td><td>${e.detail}</td></tr>`).join('');
  }
  $('#hand-count').textContent = `${state.hands} dealt`;
  $('#history').innerHTML = state.history.length ? state.history.slice(-12).reverse().map(h => `<span class="history-hand ${h.winner}" title="${h.hand}">${h.winner === 'player' ? 'YOU' : h.winner.toUpperCase()} <b>${signed(h.net)}</b></span>`).join('') : '<span class="history-empty">Your first hand is waiting.</span>';
}

$('#chip-rack').innerHTML = [[100, '#626f69'], [500, '#963f3e'], [2500, '#326c57'], [10000, '#34576b'], [50000, '#655075']].map(([amount, color]) => `<button class="chip" data-chip="${amount}" style="--chip:${color}" aria-label="Select ${money(amount)} chip">${amount / 100}</button>`).join('');
$$('.chip').forEach(button => button.addEventListener('click', () => { chip = Number(button.dataset.chip); render(); }));
$$('[data-bet]').forEach(button => button.addEventListener('click', () => {
  const amount = chip;
  act(next => placeBet(next, button.dataset.bet, amount));
}));
for (const [id, fn] of [['undo', undoBet], ['clear', clearBets], ['repeat', repeatBets], ['double', doubleBets]]) $(`#${id}-button`).addEventListener('click', () => act(fn));
$$('[data-close]').forEach(button => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  const r = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
}));
const payoutRows = rows => rows.map(([label, ...values]) =>
  `<tr><th scope="row">${label}</th>${values.map(value => `<td>${value}</td>`).join('')}</tr>`
).join('');
$('#holdem-paytables').innerHTML = `
  <section class="payout-card trips"><h3 id="trips-title">Trips Plus</h3>
    <table aria-labelledby="trips-title"><tbody>${payoutRows(Object.keys(TRIPS).reverse().map(rank => [HAND_NAMES[rank], TRIPS[rank]]))}</tbody></table>
  </section>
  <section class="payout-card odds"><h3 id="odds-title">Odds</h3>
    <table aria-labelledby="odds-title"><thead><tr><th scope="col">Your hand</th><th scope="col">Win</th><th scope="col">Bad Beat</th></tr></thead>
    <tbody>${payoutRows([...Object.keys(ODDS).reverse().map(rank => [HAND_NAMES[rank], ODDS[rank], BAD_BEAT[rank] ?? '—']), ['Other hands', 'Push', 'Loss']])}</tbody></table>
  </section>
  <p class="payout-note">Pays to 1. Bad Beat applies when the dealer beats your straight or better.</p>
  <section class="payout-card flop"><h3 id="flop-title">Flop Draw</h3>
    <table aria-labelledby="flop-title">
      <thead><tr><th scope="col">Flop hand or draw</th><th scope="col">Pays</th><th scope="col">Frequency</th></tr></thead>
      <tbody>${payoutRows(Object.values(FLOP_DRAW).map(({ label, odds, frequency }) =>
        [label, odds < 0 ? 'Lose' : `${odds}:1`, frequency]))}</tbody>
    </table>
  </section>`;
$('#rules-content').innerHTML = `
  <p>Fresh shuffles use a 52-card deck. Your best five cards can come from any combination of your pocket cards and the community board.</p>
  <p>The first two cards go to you and the next two go to the dealer.</p>
  <ol>
    <li>Place equal <strong>Ante and Odds</strong> bets. A chip on either spot adds the same amount to both. Trips Plus and Flop Draw are optional.</li>
    <li>The deal shows your pocket cards. Check or bet <strong>3× or 4× Ante</strong> on Play.</li>
    <li>Flop Draw settles after the third flop card is revealed. If you checked preflop, you can now check or bet <strong>2× Ante</strong>.</li>
    <li>If you checked twice, see the turn and river, then bet <strong>1× Ante</strong> or fold. You can bet Play once per hand.</li>
    <li>Reveal the dealer’s cards to settle the remaining bets. Open <strong>Hand payouts</strong> to see each wager.</li>
  </ol>
  <p><strong>Ante and Play</strong> pay even money on wins. Both push on ties. Ante also pushes when the dealer has less than a pair.</p>
  <p><strong>Odds</strong> pays the Win column when you beat the dealer with a straight or better. A lower winning hand pushes, as does a tie. If the dealer beats your straight or better, Odds pays the Bad Beat column. Other losses forfeit Odds.</p>
  <p><strong>Trips Plus</strong> uses your best five of seven and settles even on a fold. <strong>Flop Draw</strong> uses your two hole cards and the three flop cards. Two different completing ranks count as open-ended, including double gutshots. One completing rank counts as a gutshot. Only the highest payout applies.</p>
  <p>Fund the opening wagers to deal. Use <strong>Add chips</strong> during a decision to fund a Play bet. Wins return the stake plus the posted profit. A push returns the stake.</p>
  <p><a href="https://www.galaxygaming.com/products/heads-up-holdem" target="_blank" rel="noreferrer">Galaxy Gaming game overview</a> · <a href="https://www.theoceanac.com/sites/default/files/2023-08/HeadsUpHoldEm_GamingGuide_ADA.pdf" target="_blank" rel="noreferrer">Ocean Casino Resort dealing guide</a>.</p>`;
const rulesMenu = $('#holdem-rules');
document.addEventListener('click', event => {
  if (rulesMenu.open && !rulesMenu.contains(event.target)) rulesMenu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && rulesMenu.open) {
    rulesMenu.open = false;
    rulesMenu.querySelector('summary').focus();
  }
});
const table = connectTable('holdem', (view, externalTableChange) => {
  if (externalTableChange) {
    interrupted = true;
    $('#settlement').close();
  }
  const cardsChanged = revision !== view.revision;
  revision = view.revision;
  ({ state, bankroll, held } = view);
  renderTotals(view);
  render(cardsChanged);
});
const renderBankrollButton = bindBankrollEditor(table, {
  getBalance: () => bankroll, canAdd: next => next.phase === 'decision',
  suggestedAmount: addChipsAmount, editBankroll, toast,
});
bindResetTables(async () => {
  await table.reset();
  chip = 2500;
  render(false);
  toast('All games reset. Shared bankroll restored to $1,000.');
});
try {
  table.refresh();
  if (state.phase === 'revealing') act();
} catch { render(); toast('The shared bankroll could not be loaded.'); }
