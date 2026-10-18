/**
 * Campus Desk API. Every account owns an end-to-end encrypted vault; the
 * server only stores ciphertext, password-derived verifiers and public
 * signing keys. Static assets in ./dist are served by the platform before
 * this Worker runs, so it only sees /api/* (and unknown paths).
 *
 * Auth (cookie session, HttpOnly + SameSite=Strict):
 *   POST /api/auth/params    { username } -> { salt, iterations }
 *   POST /api/auth/signup    { username, inviteCode, salt, iterations, authKey,
 *                              keyBundle, signPublicKey } -> { userId }
 *   POST /api/auth/login     { username, authKey } -> account
 *   POST /api/auth/resume    -> { share }  (renews the session)
 *   POST /api/auth/logout
 *   POST /api/auth/password  { authKey, newAuthKey, salt, iterations, keyBundle }
 *   POST /api/auth/delete    { authKey }
 * Vault (signed hash chain, see shared/protocol.ts and worker/vault.ts):
 *   GET  /api/vault?since=N
 *   PUT  /api/vault          SignedEntry -> { head } | 409 { head }
 *   GET  /api/vault/history?before=N&limit=50
 *   GET  /api/vault/at?seq=N
 * Campus:
 *   GET  /api/mensa          cached Mensa menu, ?mensa=htwg|giessberg (worker/mensa.ts)
 *
 * Every non-GET request must carry `X-Requested-With: study-kanban`. No CORS
 * headers are sent, so browsers only allow that from the app's own origin.
 */
import * as auth from './auth';
import { HttpError, json, type Env } from './http';
import { getMensa } from './mensa';
import { getHistory, getVault, getVaultAt, putVault } from './vault';

type Handler = (request: Request, env: Env) => Promise<Response>;

const ROUTES: Record<string, Partial<Record<string, Handler>>> = {
  '/api/health': { GET: async () => json({ ok: true }) },
  '/api/auth/params': { POST: auth.params },
  '/api/auth/signup': { POST: auth.signup },
  '/api/auth/login': { POST: auth.login },
  '/api/auth/resume': { POST: auth.resume },
  '/api/auth/logout': { POST: auth.logout },
  '/api/auth/password': { POST: auth.changePassword },
  '/api/auth/delete': { POST: auth.deleteAccount },
  '/api/vault': { GET: getVault, PUT: putVault },
  '/api/vault/history': { GET: getHistory },
  '/api/vault/at': { GET: getVaultAt },
  '/api/mensa': { GET: getMensa },
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = ROUTES[pathname];
    if (!route) return json({ error: 'not_found' }, 404);
    const handler = route[request.method];
    if (!handler) return json({ error: 'method_not_allowed' }, 405);
    try {
      if (request.method !== 'GET' && request.headers.get('x-requested-with') !== 'study-kanban') {
        throw new HttpError(403, 'csrf');
      }
      return await handler(request, env);
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ error: err.code, ...err.extra }, err.status, err.headers);
      }
      console.error(err);
      return json({ error: 'internal' }, 500);
    }
  },
};
