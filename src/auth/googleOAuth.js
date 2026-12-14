// src/auth/googleOAuth.js
// Inicio de sesion con Google usando el navegador predeterminado del sistema
// (como TrustFarm Desktop), sin ventana embebida de Electron que pide llave de acceso.
// CommonJS - Electron main process

const http = require('http');
const crypto = require('crypto');

const CALLBACK_PORT = 54321;
const CALLBACK_PATH = '/auth/callback';
const COMPLETE_PATH = '/auth/complete';
const REDIRECT_URL = `http://localhost:${CALLBACK_PORT}${CALLBACK_PATH}`;
const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

let activeFlow = null;

function buildCallbackHtml(nonce) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TrustInsta — Inicio de sesión</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #141218;
      color: #f4f4f6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #23212a;
      border: 1px solid #353240;
      border-radius: 18px;
      padding: 32px 28px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .badge {
      width: 56px;
      height: 56px;
      margin: 0 auto 18px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
      background: rgba(129, 52, 175, 0.18);
      color: #c084fc;
    }
    .badge.ok { background: rgba(34, 197, 94, 0.16); color: #4ade80; }
    .badge.err { background: rgba(239, 68, 68, 0.16); color: #f87171; }
    h1 { font-size: 20px; font-weight: 700; margin-bottom: 8px; }
    p { font-size: 14px; color: #a1a1aa; line-height: 1.5; }
    .hint { margin-top: 16px; font-size: 12px; color: #71717a; }
  </style>
</head>
<body>
  <div class="card">
    <div id="badge" class="badge">⏳</div>
    <h1 id="title">Conectando con TrustInsta...</h1>
    <p id="msg">Completando tu inicio de sesión, un momento.</p>
    <p id="hint" class="hint"></p>
  </div>
  <script>
    (async function () {
      const badge = document.getElementById('badge');
      const title = document.getElementById('title');
      const msg = document.getElementById('msg');
      const hint = document.getElementById('hint');

      function showOk() {
        badge.className = 'badge ok';
        badge.textContent = '✓';
        title.textContent = '¡Sesión iniciada!';
        msg.textContent = 'Tu cuenta ya está conectada en TrustInsta Desktop.';
        hint.textContent = 'Ya puedes cerrar esta pestaña y volver a la app.';
        try { history.replaceState(null, '', '${CALLBACK_PATH}'); } catch {}
        setTimeout(() => { try { window.close(); } catch {} }, 800);
      }

      function showError(text) {
        badge.className = 'badge err';
        badge.textContent = '!';
        title.textContent = 'No se pudo iniciar sesión';
        msg.textContent = text || 'Ocurrió un error al conectar con TrustInsta.';
        hint.textContent = 'Cierra esta pestaña e inténtalo nuevamente desde TrustInsta.';
      }

      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const searchParams = new URLSearchParams(window.location.search);

        const payload = {
          nonce: ${JSON.stringify(nonce)},
          access_token: hashParams.get('access_token') || searchParams.get('access_token') || '',
          refresh_token: hashParams.get('refresh_token') || searchParams.get('refresh_token') || '',
          code: searchParams.get('code') || hashParams.get('code') || '',
          error: hashParams.get('error') || searchParams.get('error') || '',
          error_description: hashParams.get('error_description') || searchParams.get('error_description') || '',
        };

        if (!payload.access_token && !payload.code && !payload.error) {
          showError('No se recibieron credenciales de Google.');
          return;
        }

        const res = await fetch('${COMPLETE_PATH}', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          showError(data.error || 'Error completando el inicio de sesión.');
          return;
        }
        showOk();
      } catch (err) {
        showError(err && err.message ? err.message : 'Error de conexión con TrustInsta.');
      }
    })();
  </script>
</body>
</html>`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('Payload demasiado grande'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON invalido'));
      }
    });
    req.on('error', reject);
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    try {
      server.close(() => resolve());
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
    } catch {
      resolve();
    }
  });
}

function listenOn(handler, host, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function startCallbackServers(handler, port) {
  const servers = [];
  const ipv4 = await listenOn(handler, '127.0.0.1', port);
  servers.push(ipv4);

  // En macOS y Windows "localhost" a veces resuelve a ::1 antes que 127.0.0.1.
  // Escuchamos tambien en ::1 si esta disponible para evitar demoras o ECONNREFUSED.
  try {
    const ipv6 = await listenOn(handler, '::1', port);
    servers.push(ipv6);
  } catch {
    // No bloqueante si IPv6 no esta habilitado o el puerto ya esta compartido.
  }

  return servers;
}

async function cancelGoogleOAuth() {
  if (!activeFlow) return false;
  const flow = activeFlow;
  activeFlow = null;
  await flow.finish({ error: 'Login cancelado' });
  return true;
}

/**
 * Inicia el flujo Google OAuth en el navegador predeterminado del sistema.
 * @param {Object} options
 * @param {string} options.supabaseUrl
 * @param {import('@supabase/supabase-js').SupabaseClient} options.supabase
 * @param {(url: string) => Promise<void>|void} options.openExternal
 * @param {number} [options.port]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ user?: any, session?: any, error?: string }>}
 */
async function startGoogleOAuth({
  supabaseUrl,
  supabase,
  openExternal,
  port = CALLBACK_PORT,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  // Si habia un intento anterior esperando, lo cancelamos y liberamos el puerto primero
  if (activeFlow) {
    await cancelGoogleOAuth();
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const redirectUrl = `http://localhost:${port}${CALLBACK_PATH}`;
  const authUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectUrl)}`;

  let settled = false;
  let servers = [];
  let timer = null;
  let resolvePromise;

  const resultPromise = new Promise((resolve) => {
    resolvePromise = resolve;
  });

  const cleanup = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const toClose = servers;
    servers = [];
    await Promise.all(toClose.map(closeServer));
  };

  const finish = async (result) => {
    if (settled) return;
    settled = true;
    if (activeFlow && activeFlow.finish === finish) {
      activeFlow = null;
    }
    await cleanup();
    resolvePromise(result);
  };

  activeFlow = { finish };

  const handler = async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://localhost:${port}`);

    if (req.method === 'GET' && reqUrl.pathname === CALLBACK_PATH) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'close',
      });
      res.end(buildCallbackHtml(nonce));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === COMPLETE_PATH) {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
        return;
      }

      if (!body || body.nonce !== nonce) {
        res.writeHead(403, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ ok: false, error: 'Solicitud invalida' }));
        return;
      }

      if (settled) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (body.error) {
        const isCancelled = body.error === 'access_denied';
        const message = isCancelled
          ? 'Login cancelado'
          : (body.error_description || body.error);
        res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ ok: false, error: message }), () => {
          finish({ error: message });
        });
        return;
      }

      try {
        let authResult;
        if (body.access_token) {
          authResult = await supabase.auth.setSession({
            access_token: body.access_token,
            refresh_token: body.refresh_token || '',
          });
        } else if (body.code) {
          authResult = await supabase.auth.exchangeCodeForSession(body.code);
        } else {
          res.writeHead(400, { 'Content-Type': 'application/json', Connection: 'close' });
          res.end(JSON.stringify({ ok: false, error: 'No se obtuvo token de Google' }), () => {
            finish({ error: 'No se obtuvo token de Google' });
          });
          return;
        }

        if (authResult.error || !authResult.data?.user || !authResult.data?.session) {
          const msg = authResult.error?.message || 'No se pudo iniciar sesion con Google';
          res.writeHead(400, { 'Content-Type': 'application/json', Connection: 'close' });
          res.end(JSON.stringify({ ok: false, error: msg }), () => {
            finish({ error: msg });
          });
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ ok: true }), () => {
          finish({
            user: authResult.data.user,
            session: authResult.data.session,
          });
        });
      } catch (err) {
        const msg = err?.message || 'Error al validar la sesion de Google';
        res.writeHead(500, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ ok: false, error: msg }), () => {
          finish({ error: msg });
        });
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  };

  try {
    servers = await startCallbackServers(handler, port);
  } catch (err) {
    await finish({
      error: err.code === 'EADDRINUSE'
        ? `El puerto ${port} esta ocupado por otra app. Cierra otras instancias de TrustInsta e intenta de nuevo.`
        : `No se pudo iniciar el servidor local de login: ${err.message}`,
    });
    return resultPromise;
  }

  timer = setTimeout(() => {
    finish({ error: 'Tiempo de espera agotado. Intenta iniciar sesion de nuevo.' });
  }, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  try {
    await openExternal(authUrl);
  } catch (err) {
    await finish({ error: `No se pudo abrir el navegador: ${err.message}` });
    return resultPromise;
  }

  return resultPromise;
}

module.exports = {
  CALLBACK_PORT,
  CALLBACK_PATH,
  COMPLETE_PATH,
  REDIRECT_URL,
  startGoogleOAuth,
  cancelGoogleOAuth,
};
