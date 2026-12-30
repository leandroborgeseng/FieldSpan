// Runs inside the web container; tests the real same-origin Next.js proxy.
// HTTPS termination itself is tested separately after assigning a Coolify domain.
import assert from 'node:assert/strict';
const base = 'http://127.0.0.1:3000';
const { TEST_APP_ORIGIN, TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD } = process.env;
assert.ok(TEST_APP_ORIGIN && TEST_ADMIN_EMAIL && TEST_ADMIN_PASSWORD);
const home = await fetch(base);
assert.equal(home.status, 200);
assert.match(await home.text(), /Fieldspan/i);
const health = await fetch(base + '/api/health');
assert.equal(health.status, 200);
assert.equal((await health.json()).status, 'ok');

const loginBody = JSON.stringify({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD });
const wrongOrigin = await fetch(base + '/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://wrong.example.test' },
  body: loginBody,
});
assert.equal(wrongOrigin.status, 403);
const login = await fetch(base + '/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: TEST_APP_ORIGIN },
  body: loginBody,
});
assert.equal(login.status, 201, 'Login through the web proxy failed');
assert.equal((await login.json()).ok, true);
const cookies = login.headers.getSetCookie();
assert.equal(cookies.length, 2);
for (const cookie of cookies) {
  assert.match(cookie, /; Secure/i);
  assert.match(cookie, /; HttpOnly/i);
  assert.match(cookie, /; SameSite=Strict/i);
}
const cookie = cookies.map(value => value.split(';')[0]).join('; ');
const me = await fetch(base + '/api/auth/me', { headers: { Cookie: cookie } });
assert.equal(me.status, 200);
const actor = await me.json();
assert.equal(actor.email, TEST_ADMIN_EMAIL.toLowerCase());
assert.equal(actor.role, 'ADMIN');
console.log('Container smoke: web, proxied DB health, origin check, login, secure cookies and authenticated API passed.');
