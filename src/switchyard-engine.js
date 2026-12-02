import { randomIndex } from './engine.js';

export const SIGNAL = 5;
export const WILD = 6;
export const WRENCH = 7;
export const CHIPS = [100, 500, 2500, 10000, 50000];
export const SYMBOLS = [
  { name: 'Bolt', icon: 'ϟ', pays: [7, 18, 39] },
  { name: 'Track', icon: '╪', pays: [12, 27, 87] },
  { name: 'Wheel', icon: '⊙', pays: [16, 44, 153] },
  { name: 'Lantern', icon: '✦', pays: [44, 100, 311] },
  { name: 'Engine', icon: '▰', pays: [68, 181, 888] },
  { name: 'Signal', icon: '◆' },
  { name: 'Wild', icon: '✣' },
  { name: 'Wrench', icon: '🔧' },
];

export const BONUSES = [
  { symbol: SIGNAL, label: 'Signals', name: 'Signal Run', threshold: 5, multipliers: [1, 1, 2, 2, 3], tiers: [0, 6, 11, 16] },
  { symbol: WRENCH, label: 'Wrenches', name: 'Express Repair', threshold: 3, multipliers: [2, 3, 5], tiers: [0, 4, 7, 11] },
];

export const BUILDINGS = [
  { name: 'Timber Shelter', credits: 25 },
  { name: 'Platform Station', credits: 50 },
  { name: 'Brick Depot', credits: 100 },
  { name: 'Grand Terminal', credits: 300 },
];

export function buildingTier(bonus, parts) {
  return bonus.tiers.findLastIndex(threshold => parts >= threshold);
}

const OUTER = [11, 9, 7, 5, 2, 4, 0, 2];
const INNER = [10, 9, 7, 5, 2, 4, 1, 2];
const REELS = [OUTER, INNER, INNER, INNER, OUTER];
const WEIGHT = 40;
const ROWS = 3;

export function drawGrid(random = randomIndex) {
  return REELS.map(weights => Array.from({ length: ROWS }, () => {
    let ticket = random(WEIGHT);
    return weights.findIndex(weight => (ticket -= weight) < 0);
  }));
}

export function evaluateGrid(grid) {
  const wins = [];
  for (const [symbol, { pays }] of SYMBOLS.entries()) {
    if (!pays) continue;
    let ways = 1;
    let reels = 0;
    for (const column of grid) {
      const matches = column.filter(value => value === symbol || value === WILD).length;
      if (!matches) break;
      ways *= matches;
      reels++;
    }
    if (reels >= 3) wins.push({ symbol, reels, ways, credits: ways * pays[reels - 3] });
  }
  const symbols = grid.flat();
  const scatters = Object.fromEntries(BONUSES.map(({ symbol }) =>
    [symbol, symbols.filter(value => value === symbol).length],
  ));
  return { wins, scatters };
}

export function createSession(bankroll = 100000) {
  return { bankroll, bonusSpins: [], bonusStake: 0, round: null, spins: 0, net: 0, history: [] };
}

export function pendingBonus(state) {
  if (state.bonusSpins) return state.bonusSpins;
  // Resume the original Signal Run schedule if a save predates scatter bonuses.
  return [1, 2, 3].slice(3 - (state.freeSpins ?? 0)).map(multiplier => ({ symbol: SIGNAL, multiplier }));
}

export function spin(state, selectedStake, random = randomIndex) {
  const [freeSpin, ...remaining] = pendingBonus(state);
  const paid = !freeSpin;
  const stake = paid ? selectedStake : state.bonusStake;
  if (paid && (!CHIPS.includes(stake) || stake > state.bankroll)) {
    throw new Error('Select a chip the available bankroll can cover.');
  }
  const multiplier = freeSpin?.multiplier ?? 1;
  const grid = drawGrid(random);
  const { wins, scatters } = evaluateGrid(grid);
  const triggered = paid ? BONUSES.filter(({ symbol, threshold }) => scatters[symbol] >= threshold) : [];
  let project = null;
  if (paid) {
    state.buildParts = triggered.length ? 0 : null;
  } else if (state.buildParts != null) {
    const bonus = BONUSES.find(({ symbol }) => symbol === freeSpin.symbol);
    const parts = state.buildParts + scatters[SIGNAL] + scatters[WRENCH];
    const tier = buildingTier(bonus, parts);
    const complete = remaining[0]?.symbol !== freeSpin.symbol;
    const award = complete ? BUILDINGS[tier].credits * (stake / 100) : 0;
    project = { symbol: bonus.symbol, parts, tier, complete, award };
    state.buildParts = complete ? (remaining.length ? 0 : null) : parts;
  }
  const reelPayout = wins.reduce((sum, win) => sum + win.credits, 0) * (stake / 100) * multiplier;
  const payout = reelPayout + (project?.award ?? 0);
  const net = payout - (paid ? stake : 0);
  state.bankroll += net;
  state.net += net;
  state.spins++;
  state.bonusSpins = paid ? triggered.flatMap(({ symbol, multipliers }) =>
    multipliers.map(multiplier => ({ symbol, multiplier })),
  ) : remaining;
  delete state.freeSpins;
  state.bonusStake = state.bonusSpins.length ? stake : 0;
  state.round = { grid, wins, scatters, payout, net, paid, stake, multiplier, project, triggers: triggered.map(bonus => bonus.symbol) };
  state.history = [...state.history.slice(-7), net];
}

function weightedDraws(cells, success, creditsForCount) {
  const weight = BigInt(WEIGHT);
  let combinations = 1n;
  let total = 0n;
  for (let count = 0n; count <= cells; count++) {
    total += BigInt(creditsForCount(Number(count))) * combinations * success ** count * (weight - success) ** (cells - count);
    combinations = combinations * (cells - count) / (count + 1n);
  }
  return total;
}

export function returnOdds() {
  const weight = BigInt(WEIGHT);
  const baseDenominator = 100n * weight ** 7n;
  let baseNumerator = 0n;
  for (const [symbol, { pays }] of SYMBOLS.entries()) {
    if (!pays) continue;
    const matches = REELS.map(reel => BigInt(reel[symbol] + reel[WILD]));
    for (const [i, pay] of pays.entries()) {
      const count = i + 3;
      const ways = matches.slice(0, count).reduce((product, match) => product * BigInt(ROWS) * match, 1n);
      const stop = count < REELS.length ? (weight - matches[count]) ** BigInt(ROWS) : 1n;
      const exponent = count < REELS.length ? 7 - count - ROWS : 7 - count;
      baseNumerator += BigInt(pay) * ways * stop * weight ** BigInt(exponent);
    }
  }
  const cells = BigInt(REELS.length * ROWS);
  const bonusDenominator = weight ** cells;
  const maxProjectCells = cells * BigInt(Math.max(...BONUSES.map(bonus => bonus.multipliers.length)));
  const projectDenominator = 100n * weight ** maxProjectCells;
  const partWeight = BigInt(OUTER[SIGNAL] + OUTER[WRENCH]);
  let bonusNumerator = 0n;
  let projectNumerator = 0n;
  // Each scatter uses the same weight on every reel, including in the bonuses.
  for (const bonus of BONUSES) {
    const { symbol, threshold, multipliers } = bonus;
    const triggerTickets = weightedDraws(cells, BigInt(OUTER[symbol]), count => Number(count >= threshold));
    bonusNumerator += triggerTickets * BigInt(multipliers.reduce((sum, multiplier) => sum + multiplier, 0));
    const projectCells = cells * BigInt(multipliers.length);
    const projectCredits = weightedDraws(projectCells, partWeight, parts => BUILDINGS[buildingTier(bonus, parts)].credits);
    projectNumerator += triggerTickets * projectCredits * weight ** (maxProjectCells - projectCells);
  }
  return {
    numerator: baseNumerator * (bonusDenominator + bonusNumerator) * projectDenominator + projectNumerator * baseDenominator,
    denominator: baseDenominator * bonusDenominator * projectDenominator,
  };
}
