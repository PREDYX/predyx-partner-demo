import { esc, sats } from './http.ts';

/**
 * Server-rendered pages: no front-end build, so the demo's Predyx calls are easy to follow in
 * src/app.ts. The look follows the "Pulse" homepage design (dark, IBM Plex Mono for numbers);
 * the market page and the portfolio use the UI kit's web components, themed by the same tokens.
 */

const CSS = `
:root{--bg:#0d0e12;--bar:#101116;--card:#14161c;--card2:#1b1d24;--line:#1d1f26;--line2:#24262e;--line3:#2b2e37;
--text:#e8eaed;--text2:#c9cdd3;--muted:#8a8f98;--muted2:#6b7078;--dim:#5b616e;--green:#0ec06e;--green2:#12d67d;--on-green:#06130c;
--red:#f04452;--blue:#4c8dff;--warn:#f0b44c;--mono:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
--sans:'Helvetica Neue',Helvetica,Arial,sans-serif;
/* UI kit theme: the kit reads these custom properties (see the partner-ui-kit README). */
--predyx-color-primary:var(--green);--predyx-color-on-primary:var(--on-green);--predyx-color-bg:var(--bg);--predyx-color-surface:var(--card);
--predyx-color-surface-alt:var(--card2);--predyx-color-text:var(--text);--predyx-color-muted:var(--muted);--predyx-color-border:var(--line2);
--predyx-color-positive:var(--green);--predyx-color-negative:var(--red);--predyx-color-warning:var(--warn);--predyx-color-focus:var(--blue);
--predyx-chart-1:var(--blue);--predyx-chart-2:var(--red);--predyx-chart-3:var(--green);--predyx-chart-4:#e3c45a;--predyx-chart-5:#c98cf0;
--predyx-chart-6:#4fc3dc;--predyx-chart-7:#ff9a5f;--predyx-chart-8:var(--muted);
--predyx-radius:8px;--predyx-font-family:var(--sans);--predyx-font-mono:var(--mono);--predyx-font-size:14px}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font:14px/1.45 var(--sans);-webkit-font-smoothing:antialiased}
a{color:var(--muted);text-decoration:none}a:hover{color:var(--text)}
::-webkit-scrollbar{height:6px;width:6px}::-webkit-scrollbar-thumb{background:#26282f;border-radius:3px}::-webkit-scrollbar-track{background:transparent}
.mono,.num{font-family:var(--mono)}.muted{color:var(--muted)}.dim{color:var(--dim)}.pos{color:var(--green)}.neg{color:var(--red)}
.banner{background:var(--bar);border-bottom:1px solid var(--line);color:var(--muted2);font:11.5px var(--mono);padding:6px 24px;text-align:center}
.banner b{color:var(--warn);font-weight:600}
header.top{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px;padding:12px 24px;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(13,14,18,.95);backdrop-filter:blur(10px);z-index:50}
.brand{display:flex;align-items:center;gap:9px;color:var(--text)}.brand:hover{color:var(--text)}
.logo{width:26px;height:26px;background:var(--green);border-radius:5px;display:flex;align-items:center;justify-content:center;color:var(--bg);font-weight:700;font-size:15px}
.brand b{font-weight:700;font-size:17px;letter-spacing:-.3px}.brand small{font:10.5px var(--mono);color:var(--dim);border:1px solid var(--line3);border-radius:4px;padding:1px 5px;margin-left:2px}
nav.main{display:flex;gap:2px;font-size:13.5px;font-weight:500;flex-wrap:wrap}
nav.main a{padding:6px 12px;border-radius:6px;color:var(--muted)}nav.main a:hover{color:#fff}nav.main a.on{background:var(--card2);color:#fff}
form.search{flex:1 1 160px;min-width:120px;max-width:320px;margin-left:auto;display:flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line2);border-radius:6px;padding:0 12px;color:var(--dim)}
form.search input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:var(--text);font:13px var(--sans);padding:8px 0}
form.search input::placeholder{color:var(--dim)}form.search kbd{font:10.5px var(--mono);border:1px solid var(--line3);border-radius:4px;padding:1px 5px}
.acct{display:flex;align-items:center;gap:10px}
.cash{display:flex;align-items:baseline;gap:7px;background:var(--card);border:1px solid var(--line2);border-radius:6px;padding:8px 12px}
.cash span{font-size:10.5px;color:var(--dim);letter-spacing:.5px;font-weight:500}.cash b{font:600 14px var(--mono)}
.avatar{width:32px;height:32px;border-radius:6px;background:var(--line2);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:12px;color:var(--text2)}
main{max-width:1240px;margin:0 auto;padding:24px 24px 72px;display:flex;flex-direction:column;gap:32px}
main.narrow{max-width:980px;gap:20px}
footer.bottom{border-top:1px solid var(--line);padding:20px 24px;display:flex;align-items:center;flex-wrap:wrap;gap:20px;color:var(--dim);font-size:12px}
footer.bottom b{font-weight:600;color:var(--muted)}footer.bottom .links{margin-left:auto;display:flex;gap:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--green);color:var(--on-green);font:600 13px var(--sans);padding:8px 14px;border-radius:6px;border:0;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--green2);color:var(--on-green)}.btn.lg{font-size:14px;padding:9px 20px}
.btn.ghost{background:transparent;border:1px solid var(--line3);color:var(--text2);font-weight:500}.btn.ghost:hover{border-color:#4a4e59;color:#fff}
.btn.sm{padding:5px 10px;font-size:12px}.btn.danger{background:transparent;border:1px solid #4a2228;color:var(--red)}.btn.danger:hover{border-color:var(--red)}
.card{border-radius:8px;border:1px solid var(--line2);background:var(--card)}a.card{display:block;color:var(--text)}a.card:hover,.card.hover:hover{border-color:#3a3e48;color:var(--text)}
.pad{padding:16px}.pad2{padding:20px}.pad3{padding:28px}
.sec{display:flex;flex-direction:column;gap:12px}.sec-h{display:flex;align-items:baseline;flex-wrap:wrap;gap:12px}
h1,h2,h3{margin:0}.sec-h h2{font-size:17px;letter-spacing:-.3px;font-weight:700}.sec-h .sub{color:var(--dim);font-size:12.5px}.sec-h .more{margin-left:auto;font-size:12.5px}
.page-h{display:flex;align-items:flex-end;flex-wrap:wrap;gap:12px}.page-h h1{font-size:26px;letter-spacing:-.6px;font-weight:700}.page-h .more{margin-left:auto}
.tag{font:600 11px var(--mono);color:var(--muted);letter-spacing:.5px;text-transform:uppercase}
.meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font:11px var(--mono)}.meta .v{color:var(--dim)}
.hero{display:grid;grid-template-columns:1fr 330px;gap:16px}
.feat{padding:28px;display:flex;flex-direction:column;gap:18px;min-height:280px}
.flag{background:var(--red);color:#fff;font-size:10.5px;font-weight:700;letter-spacing:.8px;padding:3px 8px;border-radius:4px}
.feat h1{font-size:30px;line-height:1.15;letter-spacing:-.8px;font-weight:700;max-width:620px}.feat h1 a{color:var(--text)}
.bars{display:flex;flex-direction:column;gap:10px;max-width:560px}.bars.sm{gap:9px;max-width:none}
.barrow{display:flex;align-items:center;gap:12px}.barrow .n{width:140px;font-size:13.5px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bars.sm .barrow{gap:10px}.bars.sm .n{width:96px;font-size:12.5px}
.track{flex:1;height:6px;border-radius:2px;background:var(--line);overflow:hidden}.bars.sm .track{height:5px}.track i{display:block;height:100%;background:var(--blue);transition:width .4s}
.barrow .p{font:600 13px var(--mono);width:44px;text-align:right}.bars.sm .p{font-size:12px;width:38px}
.barrow.other .n,.barrow.other .p{color:var(--muted2)}.barrow.other .track i{background:var(--dim)}
.actions{display:flex;gap:8px;margin-top:auto;flex-wrap:wrap}
.pf{padding:20px;display:flex;flex-direction:column;gap:14px}.pf-h{display:flex;align-items:baseline;justify-content:space-between}
.label{font-size:11.5px;color:var(--muted2);letter-spacing:.6px;font-weight:600;text-transform:uppercase}
.big{font:600 26px var(--mono)}.chg{font:12.5px var(--mono);margin-top:2px}
.pos-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.pos-row .t{flex:1;min-width:0}
.pos-row .q{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text)}.pos-row .s{font:11px var(--mono);color:var(--dim);margin-top:2px}
.pos-row .pl{font:12.5px var(--mono)}
.strip{display:flex;gap:12px;overflow-x:auto;padding-bottom:6px}
.qcard{min-width:240px;max-width:240px;padding:16px;display:flex;flex-direction:column;gap:12px}
.qcard .q,.mcard .q{font-size:14px;font-weight:600;line-height:1.35;color:var(--text)}.qcard .q{min-height:56px}
.yn{display:flex;gap:6px}.yn a{flex:1;text-align:center;font:600 13px var(--mono);padding:8px 0;border-radius:5px}
.yn .y{background:rgba(14,192,110,.1);color:var(--green)}.yn .y:hover{background:rgba(14,192,110,.2);color:var(--green)}
.yn .n{background:rgba(240,68,82,.1);color:var(--red)}.yn .n:hover{background:rgba(240,68,82,.2);color:var(--red)}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.mcard{padding:16px;display:flex;flex-direction:column;gap:12px}
.spark{width:100%;height:40px;display:block}
.pills{display:flex;gap:4px;margin-left:12px;font-size:12.5px;font-weight:500;flex-wrap:wrap}.pills a{padding:5px 11px;border-radius:5px;color:var(--muted)}
.pills a:hover{color:#fff}.pills a.on{background:var(--line2);color:#fff}
.cat{padding:18px;display:flex;flex-direction:column;gap:4px}.cat .row{display:flex;align-items:center;justify-content:space-between}
.cat b{font-size:15.5px;font-weight:700}.cat .n{font:11px var(--mono);color:var(--green)}.cat .d{color:var(--muted2);font-size:12.5px}
.empty{padding:40px 24px;text-align:center;color:var(--muted);display:flex;flex-direction:column;gap:12px;align-items:center}
.empty h2{font-size:18px;color:var(--text)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.stat{padding:16px}.stat .k{font-size:11px;color:var(--muted2);letter-spacing:.6px;font-weight:600;text-transform:uppercase}.stat .v{font:600 18px var(--mono);margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stat .h{font:11.5px var(--mono);color:var(--dim);margin-top:2px}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
th{color:var(--muted2);font-weight:600;font-size:11px;letter-spacing:.5px;text-transform:uppercase}tr:last-child td{border-bottom:0}
td.r,th.r{text-align:right}td.num{font-family:var(--mono)}.tbl{overflow-x:auto}
.pill{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid var(--line3);font:11px var(--mono);color:var(--muted)}
.pill.open{color:var(--green);border-color:#164a32}.pill.paused,.pill.closed{color:var(--warn);border-color:#4d3b18}.pill.resolved{color:var(--blue);border-color:#1f3766}
.msg{padding:10px 14px;border-radius:6px;font-size:13px}.msg.ok{background:#0f2a1d;color:var(--green)}.msg.err{background:#2e1418;color:#ff8a94}
form.row,div.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}form.stack{display:flex;flex-direction:column;gap:10px}
input,select,textarea{background:var(--bg);border:1px solid var(--line2);color:var(--text);border-radius:6px;padding:8px 10px;font:13px var(--sans)}
input:focus,select:focus,textarea:focus{outline:1px solid var(--blue);border-color:var(--blue)}
textarea{width:100%;min-height:90px;font-family:var(--mono)}
code,pre{font:12px var(--mono)}pre{white-space:pre-wrap;word-break:break-all;background:var(--bg);border:1px solid var(--line);padding:12px;border-radius:6px;margin:0;color:var(--text2);max-height:420px;overflow:auto}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.side{display:grid;grid-template-columns:1fr 340px;gap:16px;align-items:start}
.crumbs{font-size:12.5px;color:var(--dim);display:flex;gap:8px;align-items:center}
.login{max-width:440px;margin:40px auto 0;padding:28px;display:flex;flex-direction:column;gap:16px}.login h1{font-size:24px;letter-spacing:-.5px}
.login input{font-size:15px;padding:11px 12px}.hint{font-size:12.5px;color:var(--muted2)}
predyx-market,predyx-portfolio,predyx-markets{display:block}
predyx-portfolio::part(balance){display:none}
@media (max-width:900px){.hero,.side,.two{grid-template-columns:1fr}.grid3{grid-template-columns:1fr 1fr}}
@media (max-width:600px){.grid3{grid-template-columns:1fr}main{padding:16px 14px 56px}header.top{padding:10px 14px}.feat{padding:20px}.feat h1{font-size:24px}form.search{order:5;max-width:none;flex-basis:100%}}
`;

export interface LayoutOpts {
  title: string;
  mode: 'test' | 'live';
  brand: string;
  /** Current section, for the nav highlight. */
  active?: 'home' | 'markets' | 'portfolio' | 'admin';
  user?: { id: string; name: string; availableSats: string | null } | null;
  admin?: boolean;
  adminSection?: 'treasury' | 'users' | 'markets' | 'events';
  /** Category links in the header (from the open markets). */
  categories?: string[];
  query?: string;
  narrow?: boolean;
  msg?: string | null;
  err?: string | null;
  /** Data for the browser script (site.js): stream key, etc. */
  data?: Record<string, string>;
}

export function layout(o: LayoutOpts, body: string): string {
  const on = (a: LayoutOpts['active']) => (o.active === a ? ' class="on"' : '');
  const at = (section: string) => (o.adminSection === section ? ' class="on"' : '');
  const nav = o.admin
    ? `<a href="/admin"${at('treasury')}>Treasury</a><a href="/admin/users"${at('users')}>Users</a><a href="/admin/markets"${at('markets')}>Markets</a><a href="/admin/events"${at('events')}>Events</a><a href="/">← Site</a>`
    : `<a href="/"${on('home')}>Home</a><a href="/markets"${on('markets')}>Markets</a>${(o.categories ?? [])
        .slice(0, 3)
        .map((c) => `<a href="/markets?category=${encodeURIComponent(c)}">${esc(label(c))}</a>`)
        .join('')}${o.user ? `<a href="/portfolio"${on('portfolio')}>Portfolio</a>` : ''}`;
  const acct = o.admin
    ? `<span class="pill">admin</span>`
    : o.user
      ? `<div class="acct"><a class="cash" href="/portfolio" title="Available balance"><span>CASH</span><b data-cash>${esc(o.user.availableSats === null ? '–' : satsShort(o.user.availableSats))}</b></a>
<div class="avatar" title="${esc(o.user.name)}">${esc(initials(o.user.name))}</div>
<form method="post" action="/logout"><button class="btn ghost sm">Log out</button></form></div>`
      : `<div class="acct"><a class="btn" href="/login">Log in</a></div>`;
  const search = o.admin ? '<span style="margin-left:auto"></span>' : `<form class="search" method="get" action="/markets" role="search"><span aria-hidden="true">⌕</span><input name="q" placeholder="Search markets" value="${esc(o.query ?? '')}" aria-label="Search markets"><kbd>/</kbd></form>`;
  const data = Object.entries(o.data ?? {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)} · ${esc(o.brand)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=swap">
<style>${CSS}</style><script type="module" src="/assets/site.js"></script></head><body${data}>
${o.mode === 'test' ? `<div class="banner"><b>TEST MODE</b> · the SDK's in-memory bridge with a market simulator. No real money; data resets on restart.</div>` : ''}
<header class="top"><a class="brand" href="${o.admin ? '/admin' : '/'}"><span class="logo">${esc(o.brand.slice(0, 1).toUpperCase())}</span><b>${esc(o.brand)}</b>${o.admin ? '<small>ADMIN</small>' : ''}</a>
<nav class="main">${nav}</nav>${search}${acct}</header>
<main${o.narrow ? ' class="narrow"' : ''}>${o.msg ? `<div class="msg ok" role="status">${esc(o.msg)}</div>` : ''}${o.err ? `<div class="msg err" role="alert">${esc(o.err)}</div>` : ''}${body}</main>
<footer class="bottom"><b>${esc(o.brand)}</b><span>A partner demo on Predyx: every number on this site comes from the partner SDK.</span><span class="links"><a href="/markets">Markets</a>${o.admin ? '' : '<a href="/admin">Admin</a>'}</span></footer>
</body></html>`;
}

export const loginPage = (next: string) => `
<section class="card login">
  <div><div class="label">Sign in</div></div>
  <h1>Pick a nickname to start</h1>
  <p class="muted" style="margin:0">This stands in for your own login. On first sign-in the site creates the Predyx user with <code>client.users.create({ externalUserId })</code>; Predyx never sees your users' passwords.</p>
  <form method="post" action="/login" class="stack">
    <input type="hidden" name="next" value="${esc(next)}">
    <input name="name" placeholder="e.g. deniz" required maxlength="40" pattern="[A-Za-z0-9._\\-]+" autofocus autocomplete="username" aria-label="Nickname">
    <button class="btn lg">Continue</button>
  </form>
  <p class="hint">Letters, digits, dot, dash or underscore. New users start with 0 sats: give yourself some in Admin → Users.</p>
</section>`;

export function stat(k: string, v: string, hint = ''): string {
  return `<div class="card stat"><div class="k">${esc(k)}</div><div class="v">${v}</div>${hint ? `<div class="h">${hint}</div>` : ''}</div>`;
}

export function jsonBlock(v: unknown): string {
  return `<pre>${esc(JSON.stringify(v, null, 2))}</pre>`;
}

// ------------------------------------------------------------------ formatting

/** Price 0..1 as the share price in cents, like the design ("62¢"). */
export function cents(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return '–';
  const c = p * 100;
  return `${c > 0 && c < 1 ? c.toFixed(1) : c > 99 && c < 100 ? c.toFixed(1) : Math.round(c)}¢`;
}

/** "12,500 sats"; amounts stay strings end to end. */
export function satsShort(v: unknown): string {
  return sats(v).replace(/ sat$/, ' sats');
}

/** "1.2M sats" for volumes (approximate on purpose). */
export function satsCompact(v: unknown): string {
  const n = Number(String(v ?? '0'));
  if (!Number.isFinite(n)) return '–';
  const f = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  return `${f} sats`;
}

/** Signed sats with a colour class: +1,234 / −56. */
export function pnl(v: bigint): string {
  const s = v.toString().replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `<span class="${v > 0n ? 'pos' : v < 0n ? 'neg' : 'muted'}">${v > 0n ? '+' : v < 0n ? '−' : ''}${s} sats</span>`;
}

export function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z0-9 ._-]/g, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : (parts[0] ?? '?').slice(0, 2)) || '?').toUpperCase();
}

/** "crypto" -> "Crypto". */
export function label(category: string): string {
  return category.slice(0, 1).toUpperCase() + category.slice(1);
}

export function day(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
}

export function when(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toISOString().replace('T', ' ').slice(0, 16);
}

/** SVG polyline points (viewBox 0 0 100 30) for a price series, oldest first. */
export function sparkPoints(values: number[]): string {
  if (values.length < 2) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 0.01;
  return values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(28 - ((v - lo) / span) * 26).toFixed(1)}`).join(' ');
}

export { esc, sats };
