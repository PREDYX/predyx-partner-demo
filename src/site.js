// Browser side of the demo. The UI kit talks only to this site's /predyx/* (the SDK handler, which
// holds the API key); live prices come from Predyx's public stream when a publishable key is set,
// otherwise the kit polls prices from /predyx/*. Served at /assets/site.js.
import { configure, getKit } from '/assets/predyx-ui-kit.js';

const data = document.body.dataset;

let io;
if (data.streamKey) {
  try {
    ({ io } = await import('/assets/socket.io.js'));
  } catch {
    // no socket.io build: the kit polls
  }
}

configure({
  baseUrl: '/predyx',
  locale: 'en',
  priceFormat: 'cents',
  theme: 'dark',
  stream: { publishableKey: data.streamKey || undefined, url: data.streamUrl || undefined, io, pollMs: 4000 },
  strings: {
    en: {
      'trade.limitPrice': 'Limit price (¢)',
      'trade.stopPrice': 'Stop price (¢)',
      'market.chance': 'per share',
    },
  },
});

// ------------------------------------------------------------------ live prices on server-rendered cards

const cents = (p) => {
  if (p === null || p === undefined || !Number.isFinite(p)) return '–';
  const c = p * 100;
  return `${(c > 0 && c < 1) || (c > 99 && c < 100) ? c.toFixed(1) : Math.round(c)}¢`;
};

const cards = new Map();
for (const el of document.querySelectorAll('[data-mid]')) {
  const id = el.dataset.mid;
  if (!cards.has(id)) cards.set(id, []);
  cards.get(id).push(el);
}
for (const [marketId, els] of cards) {
  getKit().feed.subscribe(marketId, (prices) => {
    const map = new Map();
    for (const o of prices.outcomes ?? []) {
      if (o.price !== null && o.price !== undefined) map.set(o.outcomeId, o.price);
      if (o.noOutcomeId && o.noPrice !== null && o.noPrice !== undefined) map.set(o.noOutcomeId, o.noPrice);
    }
    for (const el of els) {
      for (const row of el.querySelectorAll('[data-oid]')) {
        const p = map.get(row.dataset.oid);
        if (p === undefined) continue;
        const text = row.querySelector('[data-p]');
        if (text) text.textContent = cents(p);
        const bar = row.querySelector('[data-w]');
        if (bar) bar.style.width = `${Math.max(0, Math.min(100, Math.round(p * 100)))}%`;
      }
    }
  });
}

// ------------------------------------------------------------------ cash in the header, order box

const cashEl = document.querySelector('[data-cash]');
async function refreshCash() {
  if (!cashEl) return;
  try {
    const r = await fetch('/predyx/me', { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (!r.ok) return;
    const me = await r.json();
    cashEl.textContent = `${String(me.availableSats ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',')} sats`;
  } catch {
    // keep the last value
  }
}

async function refreshFragments() {
  for (const el of document.querySelectorAll('[data-refresh]')) {
    try {
      const r = await fetch(el.dataset.refresh, { credentials: 'same-origin' });
      if (r.ok) el.innerHTML = await r.text();
    } catch {
      // keep the last view
    }
  }
}

let pending = null;
const refreshSoon = () => {
  clearTimeout(pending);
  // Trades are accepted asynchronously; give the fill a moment.
  pending = setTimeout(() => void Promise.all([refreshCash(), refreshFragments()]), 700);
};
for (const ev of ['predyx-order-placed', 'predyx-order-cancelled']) document.addEventListener(ev, refreshSoon);
if (cashEl) setInterval(() => !document.hidden && void refreshCash(), 15_000);
if (document.querySelector('[data-refresh]')) setInterval(() => !document.hidden && void refreshFragments(), 10_000);

// The kit asks the visitor to sign in on the partner's site.
document.addEventListener('predyx-auth-required', () => {
  location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
});

// ------------------------------------------------------------------ small things

// Confirm before irreversible admin actions (no inline handlers: the CSP allows none).
document.addEventListener('submit', (e) => {
  const msg = e.target instanceof HTMLFormElement ? e.target.dataset.confirm : undefined;
  if (msg && !window.confirm(msg)) e.preventDefault();
});

document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('[data-back]') && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});

// "/" focuses the search box.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  const input = document.querySelector('form.search input');
  if (input) {
    e.preventDefault();
    input.focus();
  }
});
