import { describe, expect, it } from 'vitest';
import { call, callJson, cookieFrom, env, freshIp, INVITE, randomBase64, signUp } from './helpers';
import { generateVaultKeys } from '../../src/lib/crypto';

describe('router', () => {
  it('answers the health check', async () => {
    const { status, body, res } = await callJson('/api/health');
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('404s unknown paths and 405s unknown methods', async () => {
    expect(await callJson('/api/nope')).toMatchObject({ status: 404, body: { error: 'not_found' } });
    expect(await callJson('/api/health', { method: 'DELETE' })).toMatchObject({
      status: 405,
      body: { error: 'method_not_allowed' },
    });
  });

  it('refuses writes without the CSRF header', async () => {
    const { status, body } = await callJson('/api/auth/params', { body: { username: 'someone' }, noCsrf: true });
    expect(status).toBe(403);
    expect(body).toEqual({ error: 'csrf' });
  });

  it('rejects malformed JSON and oversized bodies', async () => {
    expect(await callJson('/api/auth/params', { rawBody: '{nope' })).toMatchObject({
      status: 400,
      body: { error: 'invalid_json' },
    });
    expect(await callJson('/api/auth/params', { rawBody: '[1]' })).toMatchObject({
      status: 400,
      body: { error: 'invalid_json' },
    });
    const big = JSON.stringify({ username: 'x'.repeat(17 * 1024) });
    expect(await callJson('/api/auth/params', { rawBody: big })).toMatchObject({
      status: 413,
      body: { error: 'payload_too_large' },
    });
  });
});

describe('sign-up', () => {
  it('creates an account and a session cookie', async () => {
    const account = await signUp({ username: 'ada.lovelace' });
    expect(account.userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(account.cookie).toMatch(/^sk_session=[A-Za-z0-9_-]{43}$/);

    const user = await env.DB.prepare('SELECT username, auth_verifier FROM users WHERE id = ?')
      .bind(account.userId)
      .first<{ username: string; auth_verifier: string }>();
    expect(user?.username).toBe('ada.lovelace');
    // Only a peppered HMAC of the auth key is stored, never the key itself.
    expect(user?.auth_verifier).not.toBe(account.authKey);
    expect(user?.auth_verifier).toMatch(/^[A-Za-z0-9+/]{43}=$/);
  });

  it('sets a __Host- Secure cookie over https', async () => {
    const keys = await generateVaultKeys();
    const res = await call('/api/auth/signup', {
      origin: 'https://campus-desk.test',
      ip: freshIp(),
      body: {
        username: 'secure-user',
        inviteCode: INVITE,
        salt: randomBase64(16),
        iterations: 600_000,
        authKey: randomBase64(32),
        keyBundle: { iv: randomBase64(12), ciphertext: randomBase64(48) },
        signPublicKey: keys.signPublicKey,
      },
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('Set-Cookie') ?? '';
    expect(cookie).toMatch(/^__Host-sk_session=/);
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');
  });

  it('normalizes usernames and refuses a taken one', async () => {
    await signUp({ username: 'grace' });
    const keys = await generateVaultKeys();
    const { status, body } = await callJson('/api/auth/signup', {
      ip: freshIp(),
      body: {
        username: '  GRACE ',
        inviteCode: INVITE,
        salt: randomBase64(16),
        iterations: 600_000,
        authKey: randomBase64(32),
        keyBundle: { iv: randomBase64(12), ciphertext: randomBase64(48) },
        signPublicKey: keys.signPublicKey,
      },
    });
    expect(status).toBe(409);
    expect(body).toEqual({ error: 'username_taken' });
  });

  it('checks the invite code, username and payload', async () => {
    const keys = await generateVaultKeys();
    const valid = {
      username: 'valid-name',
      inviteCode: 'second-invite',
      salt: randomBase64(16),
      iterations: 600_000,
      authKey: randomBase64(32),
      keyBundle: { iv: randomBase64(12), ciphertext: randomBase64(48) },
      signPublicKey: keys.signPublicKey,
    };
    const attempt = (patch: Record<string, unknown>) =>
      callJson('/api/auth/signup', { ip: freshIp(), body: { ...valid, ...patch } });

    expect((await attempt({ inviteCode: 'wrong' })).body).toEqual({ error: 'invalid_invite' });
    expect((await attempt({ username: 'ab' })).body).toEqual({ error: 'invalid_username' });
    expect((await attempt({ username: '-leading' })).body).toEqual({ error: 'invalid_username' });
    expect((await attempt({ authKey: randomBase64(31) })).body).toEqual({ error: 'invalid_payload' });
    expect((await attempt({ salt: 'not base64!' })).body).toEqual({ error: 'invalid_payload' });
    expect((await attempt({ iterations: 1000 })).body).toEqual({ error: 'invalid_payload' });
    expect((await attempt({ iterations: 600_000.5 })).body).toEqual({ error: 'invalid_payload' });
    expect((await attempt({ keyBundle: null })).body).toEqual({ error: 'invalid_payload' });
    expect((await attempt({ signPublicKey: randomBase64(31) })).body).toEqual({ error: 'invalid_payload' });

    // The second code in the comma-separated list works (spaces trimmed).
    expect((await attempt({})).status).toBe(200);
  });

  it('is closed when no invite codes are configured', async () => {
    const { default: worker } = await import('../../worker/index');
    const res = await worker.fetch(
      new Request('http://campus-desk.test/api/auth/signup', {
        method: 'POST',
        headers: { 'X-Requested-With': 'study-kanban', 'CF-Connecting-IP': freshIp() },
        body: JSON.stringify({ username: 'nobody', inviteCode: '' }),
      }),
      { ...env, INVITE_CODES: undefined }
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'signup_disabled' });
  });

  it('refuses to run with a short SERVER_SECRET', async () => {
    const { default: worker } = await import('../../worker/index');
    const res = await worker.fetch(
      new Request('http://campus-desk.test/api/auth/params', {
        method: 'POST',
        headers: { 'X-Requested-With': 'study-kanban', 'CF-Connecting-IP': freshIp() },
        body: JSON.stringify({ username: 'nobody' }),
      }),
      { ...env, SERVER_SECRET: 'short' }
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server_misconfigured' });
  });

  it('allows five sign-ups per IP and hour', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i++) await signUp({ ip, username: `burst${i}` });
    const { status, body, res } = await callJson<{ error: string; retryAfter: number }>('/api/auth/signup', {
      ip,
      body: { username: 'burst5', inviteCode: INVITE },
    });
    expect(status).toBe(429);
    expect(body.error).toBe('rate_limited');
    expect(body.retryAfter).toBeGreaterThan(3500);
    expect(res.headers.get('Retry-After')).toBe(String(body.retryAfter));
  });
});

describe('KDF params', () => {
  it('returns the stored salt for a known user', async () => {
    const account = await signUp();
    const row = await env.DB.prepare('SELECT kdf_salt FROM users WHERE id = ?').bind(account.userId).first<{ kdf_salt: string }>();
    const { status, body } = await callJson('/api/auth/params', { body: { username: account.username.toUpperCase() } });
    expect(status).toBe(200);
    expect(body).toEqual({ salt: row?.kdf_salt, iterations: 600_000 });
  });

  it('returns a stable decoy for unknown users', async () => {
    const first = await callJson<{ salt: string; iterations: number }>('/api/auth/params', { body: { username: 'ghost' } });
    const again = await callJson<{ salt: string; iterations: number }>('/api/auth/params', { body: { username: 'ghost' } });
    const other = await callJson<{ salt: string }>('/api/auth/params', { body: { username: 'phantom' } });
    expect(first.status).toBe(200);
    expect(first.body.iterations).toBe(600_000);
    expect(first.body.salt).toMatch(/^[A-Za-z0-9+/]{22}==$/); // 16 bytes
    expect(again.body.salt).toBe(first.body.salt);
    expect(other.body.salt).not.toBe(first.body.salt);
  });
});

describe('login and sessions', () => {
  it('logs in with the right auth key and returns the account', async () => {
    const account = await signUp();
    const { status, body, res } = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: account.authKey },
    });
    expect(status).toBe(200);
    expect(body).toMatchObject({
      userId: account.userId,
      username: account.username,
      iterations: 600_000,
      signPublicKey: account.keys.signPublicKey,
    });
    expect(body.keyBundle).toMatchObject({ iv: expect.any(String), ciphertext: expect.any(String) });
    expect(cookieFrom(res)).not.toBe(account.cookie);
  });

  it('answers a wrong key and an unknown user the same way', async () => {
    const account = await signUp();
    const wrong = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: randomBase64(32) },
    });
    const unknown = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: 'nobody-here', authKey: randomBase64(32) },
    });
    expect(wrong).toMatchObject({ status: 403, body: { error: 'invalid_credentials' } });
    expect(unknown).toMatchObject({ status: 403, body: { error: 'invalid_credentials' } });
  });

  it('locks a username after 20 failed attempts, even with the right key', async () => {
    const account = await signUp();
    for (let i = 0; i < 20; i++) {
      const { status } = await callJson('/api/auth/login', {
        ip: freshIp(),
        body: { username: account.username, authKey: randomBase64(32) },
      });
      expect(status).toBe(403);
    }
    const { status, body } = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: account.authKey },
    });
    expect(status).toBe(429);
    expect(body).toMatchObject({ error: 'rate_limited' });
  });

  it('rotates the session on login and retires the old one', async () => {
    const account = await signUp();
    const { res } = await callJson('/api/auth/login', {
      ip: freshIp(),
      cookie: account.cookie,
      body: { username: account.username, authKey: account.authKey },
    });
    const fresh = cookieFrom(res);
    expect((await call('/api/vault', { cookie: account.cookie })).status).toBe(401);
    expect((await call('/api/vault', { cookie: fresh })).status).toBe(404); // signed in, empty vault
  });

  it('resume returns a share bound to the session', async () => {
    const account = await signUp();
    const first = await callJson<{ share: string }>('/api/auth/resume', { body: {}, cookie: account.cookie });
    const second = await callJson<{ share: string }>('/api/auth/resume', { body: {}, cookie: account.cookie });
    expect(first.status).toBe(200);
    expect(first.body.share).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(second.body.share).toBe(first.body.share);
    // A brand-new session is not renewed yet, so no new cookie.
    expect(first.res.headers.get('Set-Cookie')).toBeNull();

    const { res } = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: account.authKey },
    });
    const other = await callJson<{ share: string }>('/api/auth/resume', { body: {}, cookie: cookieFrom(res) });
    expect(other.body.share).not.toBe(first.body.share);
  });

  it('resume renews a session older than a day', async () => {
    const account = await signUp();
    await env.DB.prepare('UPDATE sessions SET expires_at = expires_at - ? WHERE user_id = ?')
      .bind(2 * 24 * 60 * 60 * 1000, account.userId)
      .run();
    const { status, res } = await callJson('/api/auth/resume', { body: {}, cookie: account.cookie });
    expect(status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toMatch(/Max-Age=2592000/);
    const row = await env.DB.prepare('SELECT expires_at FROM sessions WHERE user_id = ?')
      .bind(account.userId)
      .first<{ expires_at: number }>();
    expect(row!.expires_at).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
  });

  it('treats an expired session as signed out and deletes it', async () => {
    const account = await signUp();
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').bind(Date.now() - 1, account.userId).run();
    expect(await callJson('/api/auth/resume', { body: {}, cookie: account.cookie })).toMatchObject({
      status: 401,
      body: { error: 'unauthenticated' },
    });
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').bind(account.userId).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });

  it('401s without a cookie or with a forged one', async () => {
    expect((await call('/api/vault')).status).toBe(401);
    expect((await call('/api/vault', { cookie: 'sk_session=forged' })).status).toBe(401);
    expect((await call('/api/auth/resume', { body: {} })).status).toBe(401);
  });

  it('logout clears the cookie and ends the session', async () => {
    const account = await signUp();
    const { status, res } = await callJson('/api/auth/logout', { body: {}, cookie: account.cookie });
    expect(status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toMatch(/^sk_session=; .*Max-Age=0/);
    expect((await call('/api/vault', { cookie: account.cookie })).status).toBe(401);
    // Logging out twice (or without a session) still succeeds.
    expect((await call('/api/auth/logout', { body: {} })).status).toBe(200);
  });
});

describe('password change and account deletion', () => {
  it('changes the password, keeps this session and ends the others', async () => {
    const account = await signUp();
    const { res } = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: account.authKey },
    });
    const otherDevice = cookieFrom(res);
    const newAuthKey = randomBase64(32);
    const newBundle = { iv: randomBase64(12), ciphertext: randomBase64(96) };
    const newSalt = randomBase64(16);

    const changed = await callJson('/api/auth/password', {
      cookie: account.cookie,
      ip: freshIp(),
      body: { authKey: account.authKey, newAuthKey, salt: newSalt, iterations: 700_000, keyBundle: newBundle },
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ salt: newSalt, iterations: 700_000, keyBundle: newBundle });

    expect((await call('/api/vault', { cookie: account.cookie })).status).toBe(404);
    expect((await call('/api/vault', { cookie: otherDevice })).status).toBe(401);

    const oldLogin = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: account.authKey },
    });
    expect(oldLogin.status).toBe(403);
    const newLogin = await callJson('/api/auth/login', {
      ip: freshIp(),
      body: { username: account.username, authKey: newAuthKey },
    });
    expect(newLogin.status).toBe(200);
  });

  it('needs the current password to change it', async () => {
    const account = await signUp();
    const { status, body } = await callJson('/api/auth/password', {
      cookie: account.cookie,
      ip: freshIp(),
      body: {
        authKey: randomBase64(32),
        newAuthKey: randomBase64(32),
        salt: randomBase64(16),
        iterations: 600_000,
        keyBundle: { iv: randomBase64(12), ciphertext: randomBase64(48) },
      },
    });
    expect(status).toBe(403);
    expect(body).toEqual({ error: 'invalid_credentials' });
  });

  it('deletes the account with all of its data', async () => {
    const account = await signUp();
    await env.DB.prepare(
      `INSERT INTO vault_entries (user_id, seq, kind, prev_hash, hash, iv, ciphertext, sig, size, created_at)
       VALUES (?, 1, 'snapshot', 'genesis', 'h', 'iv', 'ct', 'sig', 2, 0)`
    )
      .bind(account.userId)
      .run();

    const wrong = await callJson('/api/auth/delete', { cookie: account.cookie, ip: freshIp(), body: { authKey: randomBase64(32) } });
    expect(wrong.status).toBe(403);

    const { status, res } = await callJson('/api/auth/delete', {
      cookie: account.cookie,
      ip: freshIp(),
      body: { authKey: account.authKey },
    });
    expect(status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toMatch(/Max-Age=0/);
    for (const table of ['users WHERE id', 'sessions WHERE user_id', 'vault_entries WHERE user_id']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} = ?`).bind(account.userId).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    // The name is free again.
    await signUp({ username: account.username });
  });
});
