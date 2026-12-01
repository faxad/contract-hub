'use strict';
/**
 * Sends a "Try it" request to a real service on behalf of the browser (which can't call SOAP
 * endpoints directly because of CORS) and returns the raw response.
 *
 * Settings (environment variables):
 *   INVOKE_ENABLED=false        turn the feature off
 *   INVOKE_ALLOWED_HOSTS=a,b    only these hosts may be called; "*.example.com" matches subdomains
 *   INVOKE_TIMEOUT_MS=30000     upper bound for a call
 */
const http = require('http');
const https = require('https');

const ENABLED = !/^(0|false|no|off)$/i.test(process.env.INVOKE_ENABLED || '');
const ALLOWED = String(process.env.INVOKE_ALLOWED_HOSTS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MAX_TIMEOUT = Number(process.env.INVOKE_TIMEOUT_MS) || 30000;
const MAX_BODY = 5 * 1024 * 1024; // request and response bodies
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
// hop-by-hop and computed headers are set by Node, never by the caller
const BLOCKED_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding', 'keep-alive', 'upgrade', 'te', 'trailer']);

const hostAllowed = (host) => !ALLOWED.length || ALLOWED.some((a) => (a.startsWith('*.') ? host === a.slice(2) || host.endsWith(a.slice(1)) : host === a));

function config() {
  const port = Number(process.env.PORT) || 8090;
  return { enabled: ENABLED, allowedHosts: ALLOWED, maxTimeoutMs: MAX_TIMEOUT, inDocker: require('fs').existsSync('/.dockerenv'), mockUrl: `http://127.0.0.1:${port}/mock` };
}

/** Explain common network failures in plain words. */
function explain(err, url) {
  const local = /^(localhost|127\.|\[?::1\]?$)/.test(url.hostname);
  const hint = local && config().inDocker ? ' Contract Hub runs in Docker, so "localhost" is the container itself: use host.docker.internal to reach your machine.' : '';
  switch (err.code) {
    case 'ECONNREFUSED': return `Connection refused by ${url.host}.${hint}`;
    case 'ENOTFOUND': case 'EAI_AGAIN': return `Host ${url.hostname} could not be resolved.${hint}`;
    case 'ETIMEDOUT': case 'ECONNRESET': return `${err.code === 'ETIMEDOUT' ? 'Timed out connecting to' : 'Connection reset by'} ${url.host}.`;
    case 'DEPTH_ZERO_SELF_SIGNED_CERT': case 'SELF_SIGNED_CERT_IN_CHAIN': case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE': case 'CERT_HAS_EXPIRED': case 'ERR_TLS_CERT_ALTNAME_INVALID':
      return `TLS certificate rejected (${err.code}). Tick "Allow self-signed certificates" for this environment in Settings if you trust it.`;
    default: return err.message || String(err);
  }
}

/**
 * @param {{url:string, method?:string, headers?:object, body?:string, timeoutMs?:number, insecure?:boolean}} req
 * @returns {Promise<{status:number, statusText:string, headers:object, body:string, durationMs:number, size:number, truncated:boolean, url:string}>}
 */
function invoke(req) {
  return new Promise((resolve, reject) => {
    const fail = (status, message) => reject(Object.assign(new Error(message), { status }));
    if (!ENABLED) return fail(403, 'Calling services is disabled on this server (INVOKE_ENABLED=false).');
    let url;
    try { url = new URL(String(req.url || '')); } catch { return fail(400, 'Enter a full URL, e.g. https://host:8443/path'); }
    if (!/^https?:$/.test(url.protocol)) return fail(400, 'Only http:// and https:// URLs can be called.');
    const ownMock = url.href.startsWith(`${config().mockUrl}/`) || url.href === config().mockUrl;
    if (!ownMock && !hostAllowed(url.hostname.toLowerCase())) return fail(403, `${url.hostname} is not in INVOKE_ALLOWED_HOSTS on this server.`);
    const method = String(req.method || 'POST').toUpperCase();
    if (!METHODS.has(method)) return fail(400, `Method ${method} is not supported.`);
    const body = req.body == null || method === 'GET' ? '' : String(req.body);
    if (Buffer.byteLength(body) > MAX_BODY) return fail(413, 'Request body is larger than 5 MB.');
    const timeout = Math.min(Math.max(Number(req.timeoutMs) || MAX_TIMEOUT, 1000), MAX_TIMEOUT);

    const headers = {};
    for (const [k, v] of Object.entries(req.headers || {})) {
      const name = String(k).trim();
      if (!name || BLOCKED_HEADERS.has(name.toLowerCase()) || !/^[!#$%&'*+.^_`|~\w-]+$/.test(name)) continue;
      headers[name] = String(v).replace(/[\r\n]+/g, ' ');
    }
    if (body) headers['Content-Length'] = Buffer.byteLength(body);

    const started = process.hrtime.bigint();
    const lib = url.protocol === 'https:' ? https : http;
    const r = lib.request(url, { method, headers, timeout, rejectUnauthorized: !req.insecure }, (res) => {
      const chunks = [];
      let size = 0;
      let truncated = false;
      res.on('data', (c) => {
        size += c.length;
        if (size <= MAX_BODY) chunks.push(c); else truncated = true;
      });
      res.on('end', () => resolve({
        url: url.href,
        status: res.statusCode,
        statusText: res.statusMessage || '',
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
        size,
        truncated,
        durationMs: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      }));
      res.on('error', (e) => fail(502, explain(e, url)));
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error(`No response from ${url.host} within ${Math.round(timeout / 1000)} s.`), { code: 'TIMEOUT' })));
    r.on('error', (e) => fail(e.code === 'TIMEOUT' ? 504 : 502, e.code === 'TIMEOUT' ? e.message : explain(e, url)));
    r.end(body);
  });
}

module.exports = { invoke, config };
