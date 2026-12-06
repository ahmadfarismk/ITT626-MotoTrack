// Smoke test: boots the real server on a throwaway database and checks
// the endpoints CI and Docker depend on. Run with `npm test`.
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mototrack-'));

const server = spawn(process.execPath, ['server.js'], {
  cwd: path.join(__dirname, '..'),
  env: {
    ...process.env,
    PORT: String(PORT),
    DB_PATH: path.join(tmp, 'test.db'),
    SESSION_SECRET: 'smoke-test',
    // Keep notifications off even if a local .env has real credentials.
    SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', TELEGRAM_BOT_TOKEN: ''
  },
  stdio: 'inherit'
});

async function waitForHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/healthz`);
      if (res.ok) return res;
    } catch { /* server not up yet */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('server never became healthy');
}

(async () => {
  try {
    const health = await waitForHealth();
    assert.strictEqual((await health.json()).status, 'ok');

    const missing = await fetch(`${BASE}/api/does-not-exist`);
    assert.strictEqual(missing.status, 404);
    assert.ok(missing.headers.get('content-type').includes('application/json'));

    const guarded = await fetch(`${BASE}/api/admin/users`);
    assert.strictEqual(guarded.status, 401, 'admin API must require login');

    const home = await fetch(`${BASE}/`);
    assert.strictEqual(home.status, 200);
    assert.ok((await home.text()).includes('<html'), 'home page should be HTML');

    console.log('\nSmoke test passed');
    process.exitCode = 0;
  } catch (err) {
    console.error('\nSmoke test FAILED:', err.message);
    process.exitCode = 1;
  } finally {
    server.kill();
  }
})();
