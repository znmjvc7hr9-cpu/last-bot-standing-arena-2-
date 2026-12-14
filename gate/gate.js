// Closed testing: the whole site sits behind a password page until the game is ready.
// Used by the Cloudflare Pages middleware (functions/_middleware.js) and by the local dev server (GATE=1).
// Only SHA-256 hashes of the passwords live here; the password itself is kept in an HttpOnly cookie and
// checked again on every request, so a copied hash is not enough to get in.
// New password: node -e "console.log(require('crypto').createHash('sha256').update('lbs-arena2:' + 'NEW-PASSWORD').digest('hex'))"
export const PASSWORDS = {
  '615b4235ab910e627484e2c4090dbb9e727f0d963426f668bc121af44ea40f16': 'admin',
  'dc2da4772aa0fd68066c42d0f70f7e35d5096148ad413e9e3eace2e15f70e085': 'tester',
};
export const COOKIE = 'lbs2_pass';
export const LOGIN_PATH = '/__login';
const OPEN = [/^\/fonts\//, /^\/icon-\d+\.png$/, /^\/apple-touch-icon\.png$/, /^\/favicon\.ico$/];
export const isOpenPath = (p) => p === LOGIN_PATH || OPEN.some((r) => r.test(p));

export async function roleOf(pw) {
  if (!pw || pw.length > 100) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lbs-arena2:' + pw.trim()));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return PASSWORDS[hex] || null;
}
export function cookieOf(header) {
  const m = String(header || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]*)'));
  try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; }
}
export const setCookie = (pw, secure) => `${COOKIE}=${encodeURIComponent(pw.trim())}; Path=/; Max-Age=${60 * 60 * 24 * 180}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

export function page(err = '', next = '/') {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Last Bot Standing: Arena 2 — in development</title>
<style>
@font-face{font-family:'Anton';src:url('/fonts/anton-400.woff') format('woff')}
@font-face{font-family:'Chakra Petch';font-weight:600;src:url('/fonts/ChakraPetch-SemiBold.ttf') format('truetype')}
@font-face{font-family:'Chakra Petch';font-weight:700;src:url('/fonts/ChakraPetch-Bold.ttf') format('truetype')}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#0b0c0e;color:#e9ecef;font-family:'Chakra Petch',sans-serif}
body{display:flex;align-items:center;justify-content:center;padding:20px;
  background:repeating-linear-gradient(45deg,rgba(255,212,0,.05) 0 18px,transparent 18px 36px),#0b0c0e}
.box{width:min(440px,100%);background:#14171b;border:1px solid #2a2f36;position:relative;padding:34px 30px 26px}
.box:before{content:'';position:absolute;left:0;right:0;top:0;height:10px;background:repeating-linear-gradient(45deg,#ffd400 0 12px,#0b0c0e 12px 24px)}
.a{font:700 12px 'Chakra Petch';letter-spacing:4px;color:#9aa2ac}
h1{font:400 44px/1 Anton,sans-serif;margin:6px 0 2px;letter-spacing:1px}
h1 span{color:#ffd400}
.dev{display:inline-block;margin:14px 0 6px;padding:5px 12px;background:#ffd400;color:#0b0c0e;font:700 12px 'Chakra Petch';letter-spacing:3px;transform:skewX(-12deg)}
p{color:#9aa2ac;font-size:14px;line-height:1.5;margin:10px 0 22px}
label{display:block;font:700 11px 'Chakra Petch';letter-spacing:3px;color:#9aa2ac;margin-bottom:6px}
.row{display:flex;gap:10px}
input{flex:1;min-width:0;background:#0b0c0e;border:1px solid #2a2f36;color:#e9ecef;font:600 16px 'Chakra Petch';padding:11px 12px;outline:none;letter-spacing:1px}
input:focus{border-color:#ffd400}
button{background:#ffd400;color:#0b0c0e;border:0;font:700 14px 'Chakra Petch';letter-spacing:2px;padding:0 20px;cursor:pointer;transform:skewX(-12deg)}
button span{display:inline-block;transform:skewX(12deg)}
.err{color:#ff3b3b;font:700 12px 'Chakra Petch';letter-spacing:2px;margin-top:10px;min-height:16px}
</style></head><body>
<form class="box" method="post" action="${LOGIN_PATH}">
  <div class="a">LAST BOT STANDING</div>
  <h1>ARENA <span>2</span></h1>
  <div class="dev">IN DEVELOPMENT</div>
  <p>The game is still being built and tested. For now only the team and testers can play.</p>
  <label for="pw">ADMIN / TESTER PASSWORD</label>
  <div class="row"><input id="pw" name="pw" type="password" autocomplete="current-password" autofocus required><button type="submit"><span>ENTER</span></button></div>
  <input type="hidden" name="next" value="${esc(next)}">
  <div class="err">${esc(err)}</div>
</form></body></html>`;
}
const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)[\w\-./?=&%]*$/.test(n) ? n : '/');

// Cloudflare: returns a Response when the request must stop at the gate, null when it may pass
export async function gate(request) {
  const url = new URL(request.url), secure = url.protocol === 'https:';
  if (url.pathname === LOGIN_PATH && request.method === 'POST') {
    const f = await request.formData().catch(() => null), pw = f ? String(f.get('pw') || '') : '', next = safeNext(f && f.get('next'));
    if (await roleOf(pw)) return new Response(null, { status: 303, headers: { location: next, 'set-cookie': setCookie(pw, secure), 'cache-control': 'no-store' } });
    await new Promise((r) => setTimeout(r, 600));     // slow down guessing a little
    return new Response(page('WRONG PASSWORD', next), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  if (url.pathname === LOGIN_PATH) return new Response(page(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (isOpenPath(url.pathname)) return null;
  if (await roleOf(cookieOf(request.headers.get('cookie')))) return null;
  const wantsPage = request.method === 'GET' && (request.headers.get('accept') || '').includes('text/html');
  if (wantsPage) return new Response(page('', safeNext(url.pathname + url.search)), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response('Closed testing: password needed', { status: 401, headers: { 'cache-control': 'no-store' } });
}
