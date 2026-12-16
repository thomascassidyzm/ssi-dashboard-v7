import { describe, it, expect } from 'vitest';
const fs = require('fs'); const os = require('os'); const path = require('path');
const { signRequest } = require('./sign-request.cjs');
const { createAgentAdminVerifier } = require('../../services/shared/agent-admin-identity.cjs');

describe('signRequest (granted-key fallback)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grant-'));
  const base = path.join(dir, 'agent-admin.key');
  fs.writeFileSync(base, JSON.stringify({ secret: 'x'.repeat(40), scopes: ['takes:read'] }));
  fs.writeFileSync(path.join(dir, 'agent-admin-kai.key'), JSON.stringify({ secret: 'y'.repeat(40), scopes: ['admin:all'], agentIdPrefix: 'kai' }));
  it('signs with the named granted key and refuses a foreign agent id', () => {
    expect(typeof signRequest({ agentId: 'kai-t', method: 'GET', path: '/api/x', key: 'kai' }, base)).toBe('string');
    expect(() => signRequest({ agentId: 'bob', method: 'GET', path: '/api/x', key: 'kai' }, base)).toThrow(/kai-/);
  });
  it('produces a header the door verifies', () => {
    const header = signRequest({ agentId: 'test-agent', method: 'GET', path: '/api/x' }, base);
    const v = createAgentAdminVerifier({ keyFile: base, logger: { warn() {}, log() {} } });
    const r = v.check({ method: 'GET', originalUrl: '/api/x', path: '/api/x', headers: { 'x-agent-admin': header }, body: undefined, socket: { remoteAddress: '127.0.0.1' } }, null);
    expect(r.ok === undefined ? r : r.ok).toBeTruthy();
  });
});
