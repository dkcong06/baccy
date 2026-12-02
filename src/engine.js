export const BETS = ['player', 'banker', 'tie', 'playerPair', 'bankerPair', 'superSix', 'playerDragon', 'bankerDragon'];
export const DRAGON = { 4: 1, 5: 2, 6: 4, 7: 6, 8: 10, 9: 30 };
export const SUITS = ['♠', '♥', '♣', '♦'];
export const BACCARAT_DECKS = 8;
export const rankLabel = rank => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[rank] || String(rank));
export const cardValue = card => card.rank > 9 ? 0 : card.rank;
export const total = cards => cards.reduce((sum, card) => sum + cardValue(card), 0) % 10;

export function randomIndex(max) {
  const buffer = new Uint32Array(1);
  const limit = 0x100000000 - (0x100000000 % max);
  do { globalThis.crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
  return buffer[0] % max;
}

export function createShoe(random = randomIndex, decks = BACCARAT_DECKS) {
  const cards = [];
  for (let deck = 0; deck < decks; deck++) {
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 1; rank <= 13; rank++) cards.push({ rank, suit, id: `${deck}-${suit}-${rank}` });
    }
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function bankerDraws(points, playerThird = null) {
  if (playerThird === null) return points <= 5;
  if (points <= 2) return true;
  if (points === 3) return playerThird !== 8;
  if (points === 4) return playerThird >= 2 && playerThird <= 7;
  if (points === 5) return playerThird >= 4 && playerThird <= 7;
  if (points === 6) return playerThird === 6 || playerThird === 7;
  return false;
}

// A shoe is consumed from its end. Dealing order: P, P, B, B, optional P, optional B.
export function dealRound(shoe) {
  if (shoe.length < 6) throw new Error('Not enough cards in the shoe.');
  const player = [], banker = [], order = [];
  const draw = side => {
    const hand = side === 'player' ? player : banker;
    order.push({ side, index: hand.length });
    hand.push(shoe.pop());
  };
  draw('player'); draw('player'); draw('banker'); draw('banker');
  const natural = total(player) >= 8 || total(banker) >= 8;
  if (!natural) {
    if (total(player) <= 5) draw('player');
    if (bankerDraws(total(banker), player.length === 3 ? cardValue(player[2]) : null)) draw('banker');
  }
  const playerTotal = total(player), bankerTotal = total(banker);
  return { player, banker, order, natural, playerTotal, bankerTotal,
    winner: playerTotal === bankerTotal ? 'tie' : playerTotal > bankerTotal ? 'player' : 'banker' };
}

// Profit multiplier; -1 loses, 0 pushes. Stakes are returned separately.
export function payout(bet, round) {
  const { player, banker, playerTotal, bankerTotal, winner, natural } = round;
  if (bet === 'player') return winner === 'tie' ? 0 : winner === 'player' ? 1 : -1;
  if (bet === 'banker') return winner === 'tie' ? 0 : winner === 'banker' ? bankerTotal === 6 ? 0.5 : 1 : -1;
  if (bet === 'tie') return winner === 'tie' ? 8 : -1;
  if (bet === 'superSix') return winner === 'banker' && bankerTotal === 6 ? 12 : -1;
  if (bet === 'playerPair') return player[0].rank === player[1].rank ? 11 : -1;
  if (bet === 'bankerPair') return banker[0].rank === banker[1].rank ? 11 : -1;
  if (bet === 'playerDragon' || bet === 'bankerDragon') {
    if (natural && winner === 'tie') return 0;
    if (winner !== (bet === 'playerDragon' ? 'player' : 'banker')) return -1;
    if (natural) return 1;
    return DRAGON[Math.abs(playerTotal - bankerTotal)] ?? -1;
  }
  throw new Error('Unknown bet.');
}

export function settle(bets, round) {
  let returned = 0, wagered = 0;
  const entries = [];
  for (const key of BETS) {
    const stake = bets[key] || 0;
    if (!Number.isSafeInteger(stake) || stake < 0 || stake % 2 !== 0) throw new Error('Invalid stake.');
    if (!stake) continue;
    const odds = payout(key, round);
    const paid = stake * (odds + 1);
    wagered += stake; returned += paid;
    entries.push({ key, stake, odds, paid, net: paid - stake });
  }
  return { returned, wagered, net: returned - wagered, entries };
}
