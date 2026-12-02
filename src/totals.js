const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function renderTotals({ gameNet, sessionNet }) {
  for (const [id, net] of [['game-net', gameNet], ['session-net', sessionNet]]) {
    const total = document.getElementById(id);
    total.textContent = `${net > 0 ? '+' : net < 0 ? '−' : ''}${money.format(Math.abs(net) / 100)}`;
    total.className = net > 0 ? 'positive' : net < 0 ? 'negative' : '';
  }
}
