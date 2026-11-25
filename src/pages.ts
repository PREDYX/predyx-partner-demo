import { esc, sats } from './http.ts';

/** Server-rendered pages: no front-end build, so the demo's Predyx calls are easy to follow. */

const CSS = `
:root{--bg:#0f1115;--panel:#171a21;--line:#262b36;--text:#e7e9ee;--muted:#9aa3b2;--accent:#f7931a;--ok:#3ecf8e;--bad:#ff6b6b}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text)}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
header{display:flex;gap:16px;align-items:center;padding:12px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
header b{font-size:16px}header nav{display:flex;gap:14px;flex-wrap:wrap}header .sp{flex:1}
main{max-width:1080px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:22px;margin:0 0 16px}h2{font-size:16px;margin:24px 0 10px;color:var(--muted);font-weight:600}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.k{color:var(--muted);font-size:13px}.v{font-size:20px;font-weight:600}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--muted);font-weight:500}
form.inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,select,textarea{background:#0b0d11;border:1px solid var(--line);color:var(--text);border-radius:8px;padding:7px 9px;font:inherit}
textarea{width:100%;min-height:90px}
button{background:var(--accent);color:#111;border:0;border-radius:8px;padding:7px 12px;font-weight:600;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
.msg{padding:10px 12px;border-radius:8px;margin-bottom:14px}.msg.ok{background:#12301f;color:var(--ok)}.msg.err{background:#3a1717;color:var(--bad)}
code,pre{font:13px ui-monospace,SFMono-Regular,Menlo,monospace}pre{white-space:pre-wrap;word-break:break-all;background:#0b0d11;padding:10px;border-radius:8px;margin:0}
.muted{color:var(--muted)}.pill{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid var(--line);font-size:12px}
.banner{background:#2a2110;color:#ffcf8a;padding:8px 20px;font-size:13px}
`;

export interface LayoutOpts {
  title: string;
  mode: 'test' | 'live';
  user?: string | null;
  admin?: boolean;
  msg?: string | null;
  err?: string | null;
}

export function layout(o: LayoutOpts, body: string): string {
  const nav = o.admin
    ? `<a href="/admin">Treasury</a><a href="/admin/users">Users</a><a href="/admin/markets">Markets</a><a href="/admin/events">Events</a><a href="/app">User view</a>`
    : `<a href="/app">Markets</a><a href="/app/portfolio">Portfolio</a><a href="/admin">Admin</a>`;
  const who = o.user ? `<span class="muted">${esc(o.user)}</span><form method="post" action="/logout"><button class="ghost">Log out</button></form>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)} · Partner demo</title><style>${CSS}</style></head><body>
${o.mode === 'test' ? '<div class="banner">Test mode: the SDK\'s in-memory bridge. Nothing reaches Predyx; data resets on restart. Set PREDYX_MODE=live to use a real bridge.</div>' : ''}
<header><b>Partner demo</b><nav>${nav}</nav><span class="sp"></span>${who}</header>
<main>${o.msg ? `<div class="msg ok">${esc(o.msg)}</div>` : ''}${o.err ? `<div class="msg err">${esc(o.err)}</div>` : ''}${body}</main></body></html>`;
}

export const loginPage = () => `
<h1>Log in to the demo site</h1>
<p class="muted">This stands in for your own login. On first login the demo creates the Predyx user with <code>client.users.create({ externalUserId })</code>; Predyx never sees your users' passwords.</p>
<form method="post" action="/login" class="inline card" style="max-width:520px">
  <input name="name" placeholder="a nickname, e.g. player1" required maxlength="40" pattern="[A-Za-z0-9._-]+" autofocus>
  <button>Continue</button>
</form>`;

export function stat(k: string, v: string): string {
  return `<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`;
}

export function jsonBlock(v: unknown): string {
  return `<pre>${esc(JSON.stringify(v, null, 2))}</pre>`;
}

export { esc, sats };
