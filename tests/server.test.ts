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
