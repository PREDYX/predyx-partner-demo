// Browser side of the demo: configures the partner UI kit, whose components make up every user
// page. The kit talks only to this site's /predyx/* (the SDK handler, which holds the API key).
// Live: prices, trades and order book signals from Predyx's public price stream (in test mode a
// stand-in on this server); the user's own balance moves, fills and payouts and market status
// changes from /predyx/events, which this site relays from the SDK's partner event stream.
// Served at /assets/site.js.
import { configure } from '/assets/predyx-ui-kit.js';

const data = document.body.dataset;

let io;
if (data.streamKey) {
  try {
    ({ io } = await import('/assets/socket.io.js'));
  } catch {
    // no socket.io build: the kit polls
  }
}

// <predyx-config> in the page sets base URL, locale, price format, theme and the event channel;
// here what markup cannot carry: the socket.io client for the live price stream, and wording.
configure({
  stream: { publishableKey: data.streamKey || undefined, url: data.streamUrl || (data.streamKey ? location.origin : undefined), io, pollMs: 4000 },
  strings: {
    en: {
      'trade.limitPrice': 'Limit price (¢)',
      'trade.stopPrice': 'Stop price (¢)',
      'market.chance': 'per share',
    },
  },
});

// A kit component asks the visitor to sign in on this site.
document.addEventListener('predyx-auth-required', () => {
  if (location.pathname !== '/login') location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
});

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
