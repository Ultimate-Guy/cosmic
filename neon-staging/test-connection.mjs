import assert from 'node:assert/strict';
import {checkConnection} from './check-connection.mjs';
const url = 'postgresql://user:fake-secret@ep-fake-pooler.us-east-2.aws.neon.tech/db?sslmode=require';
let calls = 0;
const fake = (received, options) => {
  assert.equal(received, url);
  assert.ok(options.fetchOptions.signal instanceof AbortSignal);
  return async (parts, ...values) => {
    calls++;
    assert.equal(parts.join(''), 'SELECT 1 AS ok');
    assert.deepEqual(values, []);
    return [{ok: 1}];
  };
};
await checkConnection(url, fake);
assert.equal(calls, 1);
for (const invalid of ['', 'https://example.com', 'postgresql://user:fake-secret@evil.example/db?sslmode=require', 'postgresql://user:fake-secret@ep-fake.us-east-2.aws.neon.tech/db']) {
  await assert.rejects(() => checkConnection(invalid, fake), /^Error: Neon staging check failed\./);
}
await assert.rejects(() => checkConnection(url, () => {throw new Error('fake-secret') }), error => !error.message.includes('fake-secret'));
await assert.rejects(() => checkConnection(url, () => async () => [{ok: 0}]), /Neon staging check failed/);
console.log('Neon staging probe: local mock passed; errors are redacted and no real database was contacted.');
