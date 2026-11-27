// Browser side of the demo: configures the partner UI kit, whose components make up every user
// page. The kit talks only to this site's /predyx/* (the SDK handler, which holds the API key);
// live prices come from Predyx's public stream when a publishable key is set, otherwise the kit
// polls prices from /predyx/*. Served at /assets/site.js.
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
