import { BACCARAT_DECKS, SUITS, rankLabel, total } from './engine.js';
import { backMarkup, faceClass, faceMarkup } from './cards.js';
import {
  availableCards, betTotal, cardKey, clearBets, createSession, doubleBets,
  editBankroll, newShoe, nextRound, placeBet, repeatBets, revealCard, startRound, undoBet,
} from './session.js';
import { bindResetTables } from './reset-tables.js';
import { connectTable, editSharedBankroll } from './shared-bankroll.js';
import { renderTotals } from './totals.js';
import { createPeeler } from './peeler.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const signedMoney = cents => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${money(Math.abs(cents))}`;
const labels = { player: 'Player', banker: 'Banker', tie: 'Tie', playerPair: 'Player Pair', bankerPair: 'Banker Pair', superSix: 'Super Six', playerDragon: 'Player Dragon', bankerDragon: 'Banker Dragon' };
let state = createSession(), bankroll = state.bankroll, held = 0, selectedChip = 2500, toastTimer;
function toast(message) {
  clearTimeout(toastTimer); $('#toast').textContent = message; $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
}
async function act(fn) {
  try { await table.change(fn); }
  catch (error) { toast(error.message); }
}

function renderHands() {
  const available = availableCards(state);
  for (const side of ['player', 'banker']) {
    const cards = available.filter(card => card.side === side);
    $(`#${side}-cards`).innerHTML = cards.length ? cards.map(item => {
      const key = cardKey(item), card = state.round[side][item.index];
      const visible = state.revealed.includes(key);
      return visible ? `<div class="table-card" role="img" aria-label="${labels[side]} card ${item.index + 1}: ${rankLabel(card.rank)} ${SUITS[card.suit]}"><div class="${faceClass(card)}">${faceMarkup(card)}</div></div>` : `<button class="table-card face-down" data-card="${key}" aria-label="Peel ${side} card ${item.index + 1}">${backMarkup}</button>`;
    }).join('') : '<div class="card-placeholder" aria-hidden="true">♠</div><div class="card-placeholder" aria-hidden="true">♠</div>';
    const allVisible = cards.length && cards.every(card => state.revealed.includes(cardKey(card)));
    $(`#${side}-total`).textContent = allVisible ? total(cards.map(item => state.round[side][item.index])) : '—';
  }
  $$('[data-card]').forEach(button => button.addEventListener('click', () => openPeel(button.dataset.card)));
}

function render() {
  const betting = state.phase === 'betting', revealing = state.phase === 'revealing', wagered = betTotal(state);
  $('#bankroll').textContent = money(bankroll);
  const available = money(Math.max(0, state.bankroll - wagered));
  $('#available').textContent = betting ? `${available} available${held ? ` · ${money(held)} held elsewhere` : ''}` : revealing ? 'Bet placed · cards are yours' : 'All bets settled';
  $('#total-bet').textContent = money(wagered);
  $('#bankroll-button').disabled = revealing;
  $('#shoe-button').disabled = revealing;
  const undealt = revealing ? state.round.order.length - availableCards(state).length : 0;
  $('#shoe-label').textContent = state.shoeNumber ? `SHOE ${String(state.shoeNumber).padStart(2, '0')} · ${state.shoe.length + undealt} / ${state.shoeSize ?? 52 * BACCARAT_DECKS} CARDS` : '8-DECK SHOE';
  $('#round-label').textContent = `HAND ${String(state.roundNumber + (betting ? 1 : 0)).padStart(3, '0')}`;
  $$('[data-bet]').forEach(button => {
    const key = button.dataset.bet, amount = state.bets[key];
    button.disabled = !betting;
    button.classList.toggle('has-bet', amount > 0);
    button.querySelector('.bet-amount').textContent = amount ? money(amount).replace('.00', '') : '';
    button.setAttribute('aria-label', `${labels[key]} bet, ${money(amount)} placed. Add ${money(selectedChip)}.`);
  });
  $$('.chip').forEach(button => {
    const active = Number(button.dataset.chip) === selectedChip;
    button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); button.disabled = !betting;
  });
  $('#undo-button').disabled = !betting || !state.trail.length;
  $('#clear-button').disabled = !betting || !wagered;
  $('#double-button').disabled = !betting || !wagered;
  $('#repeat-button').disabled = !betting || !Object.values(state.previousBets).some(Boolean);
  $('#deal-button').disabled = betting && (!wagered || wagered > state.bankroll);
  $('#deal-button').innerHTML = `${betting ? 'Deal hand' : revealing ? 'Peel next card' : 'Next hand'} <span aria-hidden="true">♠</span>`;
  $('#quick-reveal').hidden = !revealing;
  const title = $('#status-title'); title.className = '';
  if (betting) {
    $('#status-kicker').textContent = 'THE TABLE IS YOURS';
    title.textContent = wagered ? 'Ready when you are.' : 'Place your chips.';
    $('#status-detail').textContent = wagered ? `${money(wagered)} on the table. Deal to lock in your bets.` : 'Choose a chip below, then tap a betting area.';
  } else if (revealing) {
    $('#status-kicker').textContent = 'A LITTLE SUSPENSE';
    title.textContent = state.revealed.length >= 4 ? 'One more twist.' : 'Take a peek.';
    $('#status-detail').textContent = state.revealed.length >= 4 ? 'A third card is drawn. Tap it to peel from any corner or side.' : 'Tap a face-down card, then drag from any corner or side.';
  } else {
    const result = state.result;
    $('#status-kicker').textContent = state.round.natural ? 'NATURAL · HAND COMPLETE' : 'HAND COMPLETE';
    title.textContent = `${state.round.winner === 'tie' ? 'It’s a tie' : `${labels[state.round.winner]} wins`}. ${signedMoney(result.net)}`;
    title.classList.add(result.net > 0 ? 'positive' : result.net < 0 ? 'negative' : 'neutral');
    const wins = result.entries.filter(entry => entry.odds > 0).map(entry => `${labels[entry.key]} ${signedMoney(entry.net)}`);
    const pushes = result.entries.filter(entry => entry.odds === 0).map(entry => `${labels[entry.key]} push`);
    $('#status-detail').textContent = [...wins, ...pushes].join(' · ') || 'No winning bets this hand. Take your time with the next one.';
  }
  renderHands();
  for (const side of ['player', 'banker', 'tie']) $(`#${side}-count`).textContent = state.history.filter(hand => hand.winner === side).length;
  const last = state.history.slice(-48);
  $('#history').innerHTML = Array.from({ length: Math.max(36, last.length) }, (_, i) => {
    const hand = last[i];
    return hand ? `<span class="history-cell ${hand.winner}" title="${labels[hand.winner]} · Player ${hand.player}, Banker ${hand.banker} · ${signedMoney(hand.net)}" aria-label="${labels[hand.winner]}, Player ${hand.player}, Banker ${hand.banker}, net ${signedMoney(hand.net)}">${labels[hand.winner][0]}</span>` : '<span class="history-cell" aria-hidden="true"></span>';
  }).join('');
}

const chips = [[100, '#626f69'], [500, '#963f3e'], [2500, '#326c57'], [10000, '#34576b'], [50000, '#655075']];
$('#chip-rack').innerHTML = chips.map(([amount, color]) => `<button class="chip" data-chip="${amount}" style="--chip:${color}" aria-label="Select ${money(amount)} chip">${amount / 100}</button>`).join('');
$$('.chip').forEach(button => button.addEventListener('click', () => { selectedChip = Number(button.dataset.chip); render(); }));
$$('[data-bet]').forEach(button => button.addEventListener('click', () => {
  const amount = selectedChip;
  act(next => placeBet(next, button.dataset.bet, amount));
}));
$('#undo-button').addEventListener('click', () => act(undoBet));
$('#clear-button').addEventListener('click', () => act(clearBets));
$('#double-button').addEventListener('click', () => act(doubleBets));
$('#repeat-button').addEventListener('click', () => act(repeatBets));
$('#deal-button').addEventListener('click', () => {
  if (state.phase === 'betting') act(next => startRound(next));
  else if (state.phase === 'settled') act(nextRound);
  else openPeel(cardKey(availableCards(state).find(card => !state.revealed.includes(cardKey(card)))));
});
$('#quick-reveal').addEventListener('click', () => act(next => {
  for (const item of next.round.order) revealCard(next, cardKey(item));
}));
$('#shoe-button').addEventListener('click', async () => {
  try {
    await table.change(next => newShoe(next));
    toast('A fresh eight-deck shoe is ready.');
  } catch (error) { toast(error.message); }
});
$('#rules-button').addEventListener('click', () => $('#rules-dialog').showModal());
$('#bankroll-button').addEventListener('click', () => {
  $('#bankroll-input').value = (bankroll / 100).toFixed(2);
  $('#bankroll-error').textContent = ''; $('#bankroll-dialog').showModal(); $('#bankroll-input').select();
});
$('#bankroll-form').addEventListener('submit', async event => {
  event.preventDefault();
  const raw = $('#bankroll-input').value;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) { $('#bankroll-error').textContent = 'Enter a dollar amount with up to two decimals.'; return; }
  try {
    const amount = Math.round(Number(raw) * 100);
    await table.change((next, reserved) => editSharedBankroll(next, amount, reserved, editBankroll));
    $('#bankroll-dialog').close();
    toast('Shared bankroll updated.');
  } catch (error) { $('#bankroll-error').textContent = error.message; }
});
$$('[data-close]').forEach(button => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  const rect = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
}));

const peeler = createPeeler(key => act(next => revealCard(next, key)));
function openPeel(key) {
  if (state.phase !== 'revealing' || state.revealed.includes(key)) return;
  const item = availableCards(state).find(card => cardKey(card) === key);
  if (item) peeler.open(key, state.round[item.side][item.index], labels[item.side].toUpperCase() + ' · CARD ' + (item.index + 1));
}

const table = connectTable('baccarat', (view, externalTableChange) => {
  if (externalTableChange) peeler.close();
  ({ state, bankroll, held } = view);
  renderTotals(view);
  render();
});
bindResetTables(async () => {
  await table.reset();
  selectedChip = 2500;
  render();
  toast('All games reset. Shared bankroll restored to $1,000.');
});
try { table.refresh(); }
catch { render(); toast('The shared bankroll could not be loaded.'); }
