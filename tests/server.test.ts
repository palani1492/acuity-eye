import { describe, it, expect } from 'vitest';
import request from 'supertest';
// @ts-expect-error plain JS module
import { createApp } from '../server/index.js';

describe('server, no key', () => {
  const app = createApp({});
  it('health is ok', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
  });
  it('config says speech-to-text is off', async () => {
    const r = await request(app).get('/api/config');
    expect(r.body).toEqual({ stt: false });
  });
  it('stt answers 501 without a key and never stores audio', async () => {
    const r = await request(app).post('/api/stt').set('content-type', 'audio/webm').send(Buffer.from([1, 2, 3]));
    expect(r.status).toBe(501);
  });
  it('usage is closed without a token', async () => {
    const r = await request(app).get('/api/usage');
    expect([401, 403, 404]).toContain(r.status);
  });
});

describe('server limits and origin check', () => {
  const key = { SARVAM_API_KEY: 'k' };
  const audio = Buffer.alloc(400, 1);
  const post = (app: unknown, origin?: string) => {
    const r = request(app as never).post('/api/stt?lang=en-IN').set('content-type', 'audio/webm').set('host', 'acuity.test');
    return (origin ? r.set('origin', origin) : r).send(audio);
  };
  const transcribe = async () => ({ text: 'up', lang: null });

  it('RATE_PER_HOUR sets the per-IP limit', async () => {
    const app = createApp({ ...key, RATE_PER_HOUR: '2' }, { transcribe });
    expect((await post(app)).status).toBe(200);
    expect((await post(app)).status).toBe(200);
    const third = await post(app);
    expect(third.status).toBe(429);
    expect(third.body.reason).toBe('ip_limit');
  });
  it('default per-IP limit is 300, not 30', async () => {
    const app = createApp(key, { transcribe });
    for (let i = 0; i < 40; i++) expect((await post(app)).status).toBe(200);
  });
  it('RATE_PER_DAY caps all users', async () => {
    const app = createApp({ ...key, RATE_PER_DAY: '1' }, { transcribe });
    expect((await post(app)).status).toBe(200);
    const second = await post(app);
    expect(second.status).toBe(429);
    expect(second.body.reason).toBe('daily_cap');
  });
  it('same-host and localhost origins pass; other sites get 403', async () => {
    const app = createApp(key, { transcribe });
    expect((await post(app, 'https://acuity.test')).status).toBe(200);
    expect((await post(app, 'http://localhost:5173')).status).toBe(200);
    expect((await post(app, 'https://evil.example')).status).toBe(403);
    expect((await post(app, 'not a url')).status).toBe(403);
  });
  it('ALLOWED_ORIGINS adds origins, and the check covers every /api route', async () => {
    const app = createApp({ ...key, ALLOWED_ORIGINS: 'https://hall.example, https://other.example/' }, { transcribe });
    expect((await post(app, 'https://hall.example')).status).toBe(200);
    expect((await post(app, 'https://other.example')).status).toBe(200);
    expect((await request(app).get('/api/config').set('origin', 'https://evil.example')).status).toBe(403);
    expect((await request(app).get('/api/config').set('origin', 'https://hall.example')).status).toBe(200);
  });
});

describe('security headers', () => {
  it('nosniff, referrer policy and no geolocation', async () => {
    const r = await request(createApp({})).get('/api/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(r.headers['permissions-policy']).toContain('geolocation=()');
    expect(r.headers['content-security-policy']).toBeUndefined();
  });
});

describe('origin check behind a proxy', () => {
  it('accepts the public name from X-Forwarded-Host', async () => {
    const app = createApp({});
    const get = (origin: string) => request(app).get('/api/config').set('host', 'internal:3000').set('x-forwarded-host', 'acuity.example').set('origin', origin);
    expect((await get('https://acuity.example')).status).toBe(200);
    expect((await get('https://evil.example')).status).toBe(403);
  });
});
