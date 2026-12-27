/* global Netlify */
// Password for everything under /prive. The password is the environment variable
// PRIVE_WACHTWOORD in Netlify; without it the area stays closed.
const COOKIE = 'prive'
const DAYS = 180

const encoder = new TextEncoder()

async function sign(secret, text) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function equal(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hasValidCookie(request, secret) {
  const cookies = (request.headers.get('cookie') || '').split(/;\s*/)
  const value = cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || ''
  const [expires, signature = ''] = value.split('.')
  if (!/^\d+$/.test(expires) || Number(expires) < Date.now()) return false
  return equal(signature, await sign(secret, `cookie:${expires}`))
}

function loginPage(status, message = '') {
  const html = `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Inloggen</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font-family:system-ui,sans-serif}
form{display:grid;gap:12px;width:min(300px,85vw)}
input,button{font:inherit;padding:12px;border-radius:6px;border:1px solid #333}
input{background:#111;color:#fff}
button{background:#b4ff39;color:#000;border-color:#b4ff39;font-weight:700;cursor:pointer}
button:hover{background:#c6ff6b}
p{margin:0;color:#aaa}
</style>
</head>
<body>
<form method="post">
<label for="wachtwoord">Wachtwoord</label>
<input id="wachtwoord" name="wachtwoord" type="password" autocomplete="current-password" required autofocus>
<button>Inloggen</button>
${message ? `<p role="alert">${message}</p>` : ''}
</form>
</body>
</html>`
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  })
}

export default async function prive(request, context) {
  const secret = Netlify.env.get('PRIVE_WACHTWOORD')
  if (!secret) return loginPage(503, 'Er is nog geen wachtwoord ingesteld.')

  if (request.method === 'POST') {
    const form = await request.formData().catch(() => null)
    const given = String(form?.get('wachtwoord') || '')
    if (!equal(await sign(secret, given), await sign(secret, secret))) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return loginPage(401, 'Dat klopt niet. Probeer het nog eens.')
    }
    const expires = Date.now() + DAYS * 864e5
    const signature = await sign(secret, `cookie:${expires}`)
    return new Response(null, {
      status: 303,
      headers: {
        location: new URL(request.url).pathname,
        'cache-control': 'no-store',
        'set-cookie': `${COOKIE}=${expires}.${signature}; Path=/prive; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`,
      },
    })
  }

  if (!(await hasValidCookie(request, secret))) return loginPage(401)

  const page = await context.next()
  const response = new Response(page.body, page)
  response.headers.set('cache-control', 'private, no-cache')
  response.headers.set('x-robots-tag', 'noindex')
  return response
}

export const config = { path: ['/prive', '/prive/*'] }
