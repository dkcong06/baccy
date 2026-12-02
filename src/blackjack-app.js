import { SUITS, rankLabel } from './engine.js';
import { backMarkup, drawMotion, faceClass, faceMarkup, peelCard } from './cards.js';
import { CUT_CARDS, DECKS, IN_BETWEEN, handTotal, isNatural } from './blackjack-engine.js';
import {
  actions, betTotal, clearBets, createSession, doubleBets, editBankroll,
  needsNewShoe, newShoe, nextRound, placeBet, play, repeatBets, startRound, undoBet,
} from './blackjack-session.js';
import { connectTable, editSharedBankroll } from './shared-bankroll.js';
import { bindResetTables } from './reset-tables.js';
import { renderTotals } from './totals.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => currency.format(cents / 100);
const signed = cents => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${money(Math.abs(cents))}`;
const tone = cents => cents > 0 ? 'positive' : cents < 0 ? 'negative' : '';
const chipStyles = [[100, '#626f69'], [500, '#963f3e'], [2500, '#326c57'], [10000, '#34576b'], [50000, '#655075']];
const labels = { hit: 'Hit', stand: 'Stand', double: 'Double down', split: 'Split', surrender: 'Surrender' };
const betNames = { main: 'Blackjack', between: 'In-Between' };
const placeholder = '<div class="card-placeholder" aria-hidden="true">♠</div>';
let state = createSession(), bankroll = state.bankroll, held = 0, chip = 2500, toastTimer;
let drawing = false, drawPreview = null, incomingCard = null;

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
}

async function act(change, dealCards = false) {
  if (drawing) return;
  const showCards = dealCards && drawMotion();
  try {
    if (!showCards) {
      await table.change(change);
      return;
    }
    drawing = true;
    render();
    await table.change(async next => {
      const knownPlayerCards = new Set(next.round?.hands.flatMap(hand => hand.cards));
      const knownDealerCount = next.round?.dealer.length ?? 0;
      await change(next);
      await revealRound(next.round, knownPlayerCards, knownDealerCount);
    });
  }
  catch (error) { toast(error.message); }
  finally {
    if (showCards) {
      drawing = false;
      drawPreview = incomingCard = null;
      render();
    }
  }
}

function cardMarkup(card, hidden = false) {
  if (hidden || card === incomingCard) {
    const label = hidden ? 'Hidden dealer card' : 'Dealing card';
    return `<div class="table-card locked-card" role="img" aria-label="${label}">${backMarkup}</div>`;
  }
  return `<div class="table-card" role="img" aria-label="${rankLabel(card.rank)} ${SUITS[card.suit]}">
    <div class="${faceClass(card)}">${faceMarkup(card)}</div>
  </div>`;
}

function totalLabel(cards) {
  const { total, soft } = handTotal(cards);
  return total > 21 ? `Bust · ${total}` : soft && total !== 21 ? `Soft ${total}` : String(total);
}

function showInStrip(strip, item) {
  const itemBox = item.getBoundingClientRect();
  const stripBox = strip.getBoundingClientRect();
  if (itemBox.left < stripBox.left) strip.scrollLeft += itemBox.left - stripBox.left;
  else if (itemBox.right > stripBox.right) strip.scrollLeft += itemBox.right - stripBox.right;
}

function renderCards() {
  const round = drawPreview ?? state.round;
  const hands = $('#player-hands');
  hands.classList.toggle('is-split', Boolean(round && round.hands.length > 1));
  if (!round) {
    $('#dealer-cards').innerHTML = placeholder.repeat(2);
    $('#dealer-total').textContent = '';
    hands.innerHTML = `<div class="bj-hand"><div class="bj-cards cards">${placeholder.repeat(2)}</div><p class="bj-hand-caption"></p></div>`;
    return;
  }
  $('#dealer-cards').innerHTML = round.dealer.map((card, i) => cardMarkup(card, i === 1 && !round.dealerVisible)).join('')
    + placeholder.repeat(Math.max(0, 2 - round.dealer.length));
  $('#dealer-total').textContent = drawPreview ? '' : round.dealerVisible
    ? isNatural(round.dealer) ? 'Blackjack' : totalLabel(round.dealer)
    : `Upcard · ${rankLabel(round.dealer[0].rank)}`;
  const scroll = $$('.bj-hand .bj-cards').map(row => row.scrollLeft);
  hands.innerHTML = round.hands.map((hand, i) => {
    const active = !drawing && state.phase === 'player' && i === round.active;
    const result = round.result?.entries[i].outcome;
    const title = hand.cards.length === 1 ? 'Waiting for second card' : totalLabel(hand.cards);
    const caption = drawPreview ? '&nbsp;' : `<strong>${round.hands.length > 1 ? `Hand ${i + 1} · ` : ''}${title}</strong>
        · ${money(hand.stake)}${result ? ` · ${result}` : active ? ' · Playing' : hand.status === 'stood' ? ' · Stood' : ''}`;
    return `<section class="bj-hand${active ? ' is-active' : ''}" aria-label="Hand ${i + 1}${active ? ', playing' : ''}">
      <div class="bj-cards cards">${hand.cards.map(card => cardMarkup(card)).join('')}${placeholder.repeat(Math.max(0, 2 - hand.cards.length))}</div>
      <p class="bj-hand-caption">${caption}</p>
    </section>`;
  }).join('');
  $$('.bj-hand .bj-cards').forEach((row, i) => { row.scrollLeft = scroll[i] ?? 0; });
  const activeHand = hands.querySelector('.is-active');
  if (activeHand) showInStrip(hands, activeHand);
}

async function revealRound(round, knownPlayerCards, knownDealerCount) {
  const playerDraws = round.hands.flatMap((hand, index) => hand.cards
    .filter(card => !knownPlayerCards.has(card)).map(card => ({ index, card })));
  const dealerDraws = round.dealer.slice(knownDealerCount);
  const revealHole = round.dealerVisible && round.dealer.length >= 2;
  if (!playerDraws.length && !dealerDraws.length && !revealHole) return;

  drawPreview = {
    ...round,
    result: null,
    dealerVisible: false,
    dealer: round.dealer.slice(0, knownDealerCount),
    hands: round.hands.map(hand => ({ ...hand, cards: hand.cards.filter(card => knownPlayerCards.has(card)) })),
  };
  async function showDraw(card, cards, getRow, reveal = true) {
    cards.push(card);
    incomingCard = card;
    renderCards();
    const row = getRow();
    const slot = row.children[cards.length - 1];
    const hand = row.closest('.bj-hand');
    if (hand) showInStrip($('#player-hands'), hand);
    showInStrip(row, slot);
    if (reveal) await peelCard(slot, card);
    incomingCard = null;
    renderCards();
  }
  async function showHoleCard() {
    if (!revealHole || drawPreview.dealerVisible) return;
    await peelCard($('#dealer-cards').children[1], drawPreview.dealer[1]);
    drawPreview.dealerVisible = true;
    renderCards();
  }
  try {
    for (const { index, card } of playerDraws) {
      await showDraw(card, drawPreview.hands[index].cards, () => $$('.bj-hand .bj-cards')[index]);
    }
    for (const card of dealerDraws) {
      if (drawPreview.dealer.length >= 2) await showHoleCard();
      await showDraw(card, drawPreview.dealer, () => $('#dealer-cards'), drawPreview.dealer.length !== 1);
    }
    await showHoleCard();
  } finally {
    drawPreview = incomingCard = null;
  }
}

function addAction(label, id, listener, primary = false, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.id = id;
  if (primary) button.classList.add('primary-button');
  button.disabled = disabled;
  button.addEventListener('click', listener);
  $('#actions').append(button);
}

function renderActions() {
  $('#actions').replaceChildren();
  const title = $('#status-title');
  const detail = $('#status-detail');
  const side = $('#side-status');
  const round = state.round;
  title.className = '';
  side.hidden = drawing || !round || !state.bets.between || state.phase !== 'player';
  if (drawing) {
    title.textContent = 'Dealing cards…';
    detail.textContent = '';
    return;
  }
  if (!side.hidden) {
    const { label, odds } = round.side;
    side.textContent = `In-Between · ${label}${odds >= 0 ? ` · ${odds}:1` : ''}`;
  }
  if (state.phase === 'betting') {
    title.textContent = state.bets.main ? 'Ready to deal' : 'Place your bets';
    detail.textContent = 'Choose a chip and place your Blackjack bet.';
    addAction('Deal hand', 'deal-button', () => act(next => startRound(next), true), true, !state.bets.main || betTotal(state) > state.bankroll);
  } else if (state.phase === 'player') {
    const hand = round.hands[round.active];
    title.textContent = round.hands.length > 1 ? `Play hand ${round.active + 1}` : 'Your decision';
    detail.textContent = hand.splitAces ? 'Split aces can stand or re-split.' : `${totalLabel(hand.cards)} against a dealer ${rankLabel(round.dealer[0].rank)}.`;
    for (const move of actions(state)) addAction(labels[move], `action-${move}`, () => act(next => play(next, move), true), move === 'hit');
  } else {
    const result = round.result;
    const outcome = result.entries[0].outcome;
    title.className = tone(result.net);
    title.textContent = result.voided ? 'Round refunded' : `${round.hands.length === 1 ? outcome : 'Split hands settled'} · ${signed(result.net)}`;
    detail.textContent = result.voided ? 'The shoe ran out of cards. All wagers were returned.' : 'Open Round payouts to see each wager.';
    addAction('Next hand', 'next-hand', () => act(nextRound), true);
    addAction('Round payouts', 'payout-button', () => $('#settlement').showModal());
    $('#settlement-rows').innerHTML = result.entries.map(entry => {
      const net = entry.returned - entry.stake;
      return `<tr><th scope="row">${entry.label}</th><td>${money(entry.stake)}</td><td>${money(entry.returned)}</td>
        <td class="${tone(net)}">${signed(net)}</td><td>${entry.outcome}</td></tr>`;
    }).join('');
  }
}

function render() {
  const betting = !drawing && state.phase === 'betting';
  const staged = betTotal(state);
  const available = money(Math.max(0, state.bankroll - (betting ? staged : 0)));
  $('#bankroll').textContent = money(bankroll);
  $('#available').textContent = `${available} available${held ? ` · ${money(held)} held elsewhere` : ''}`;
  $('#total-bet').textContent = money(state.round
    ? state.bets.between + state.round.hands.reduce((sum, hand) => sum + hand.stake, 0) : staged);
  const toCut = state.shoe.length - CUT_CARDS;
  $('#shoe-caption').textContent = !state.shoeNumber ? 'Six decks · one deck cut off'
    : needsNewShoe(state) ? `Shoe ${state.shoeNumber} · New shoe on next deal`
    : state.shoeSize !== undefined && state.shoeSize !== 52 * DECKS ? `Shoe ${state.shoeNumber} · ${state.shoe.length} cards left`
    : `Shoe ${state.shoeNumber} · ${toCut} cards to the cut`;
  $('#bankroll-button').disabled = drawing || state.phase === 'player';
  $('#new-shoe-button').disabled = drawing || state.phase === 'player';
  $('#undo-button').disabled = !betting || !state.trail.length;
  $('#clear-button').disabled = !betting || !staged;
  $('#repeat-button').disabled = !betting || !state.previousBets.main;
  $('#double-button').disabled = !betting || !staged;
  for (const button of $$('[data-bet]')) {
    const key = button.dataset.bet;
    const stake = state.bets[key];
    button.disabled = !betting;
    button.classList.toggle('has-bet', stake > 0);
    button.querySelector('.bet-amount').textContent = stake ? money(stake) : '';
    button.setAttribute('aria-label', `${betNames[key]}: ${money(stake)} placed. Add ${money(chip)}.`);
  }
  for (const button of $$('.chip')) {
    const selected = Number(button.dataset.chip) === chip;
    button.disabled = !betting;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  $('#hand-count').textContent = `${state.hands} dealt`;
  $('#history').innerHTML = state.history.length
    ? state.history.slice(-12).reverse().map(net => `<span class="history-hand ${tone(net)}">${signed(net)}</span>`).join('')
    : '<span class="history-empty">Your first round is waiting.</span>';
  renderCards();
  renderActions();
}

$('#chip-rack').innerHTML = chipStyles.map(([amount, color]) =>
  `<button type="button" class="chip" data-chip="${amount}" style="--chip:${color}" aria-label="Select ${money(amount)} chip">${amount / 100}</button>`
).join('');
$('#between-paytable').innerHTML = IN_BETWEEN.map(([label, odds]) =>
  `<tr><th scope="row">${label}</th><td>${odds}:1</td></tr>`
).join('');
for (const button of $$('.chip')) {
  button.addEventListener('click', () => { chip = Number(button.dataset.chip); render(); });
}
for (const button of $$('[data-bet]')) {
  button.addEventListener('click', () => {
    const amount = chip;
    act(next => placeBet(next, button.dataset.bet, amount));
  });
}
for (const [id, change] of [['undo', undoBet], ['clear', clearBets], ['repeat', repeatBets], ['double', doubleBets]]) {
  $(`#${id}-button`).addEventListener('click', () => act(change));
}
$('#new-shoe-button').addEventListener('click', async () => {
  try {
    await table.change(next => newShoe(next));
    toast('A six-deck shoe is ready.');
  } catch (error) { toast(error.message); }
});
for (const button of $$('[data-close]')) {
  button.addEventListener('click', () => $(`#${button.dataset.close}`).close());
}
const rules = $('#blackjack-rules');
document.addEventListener('click', event => { if (rules.open && !rules.contains(event.target)) rules.open = false; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && rules.open) {
    rules.open = false;
    rules.querySelector('summary').focus();
  }
});

$('#bankroll-button').addEventListener('click', () => {
  $('#bankroll-input').value = (bankroll / 100).toFixed(2);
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
    await table.change((next, reserved) => editSharedBankroll(next, Math.round(Number(raw) * 100), reserved, editBankroll));
    $('#bankroll-dialog').close();
    toast('Shared bankroll updated.');
  } catch (error) { $('#bankroll-error').textContent = error.message; }
});

const table = connectTable('blackjack', (view, externalTableChange) => {
  if (externalTableChange) $('#settlement').close();
  ({ state, bankroll, held } = view);
  renderTotals(view);
  render();
});
bindResetTables(async () => {
  await table.reset();
  chip = 2500;
  render();
  toast('All games reset. Shared bankroll restored to $1,000.');
});
try { table.refresh(); }
catch { render(); toast('The shared bankroll could not be loaded.'); }
