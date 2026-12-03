import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const entries = new Set();
mock.module('@netlify/blobs', {
  namedExports: {
    getStore: () => ({
      list: async () => ({ blobs: [...entries].map((key) => ({ key })) }),
      set: async (key) => entries.add(key),
      delete: async (key) => entries.delete(key),
    }),
  },
});
globalThis.Netlify = { env: { get: () => 'test' } };
const { default: api } = await import('./netlify/functions/api.mjs');

const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Los_Angeles' });
const answer = { explanation: 'x', signs: [], advice: 'y', risk: 90 };
const gemini = { status: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }) };
let calls;

async function ask({ ip = '1.1.1.1', message = 'olá', reply = gemini } = {}) {
  calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response(reply.body, { status: reply.status }); };
  const request = new Request('http://x/api/analyze', { method: 'POST', body: JSON.stringify({ message }) });
  const response = await api(request, { ip, waitUntil: () => {} });
  return { status: response.status, ...await response.json() };
}
const use = (count, ip) => { for (let i = 0; i < count; i += 1) entries.add(`${day}/${ip}/${i}`); };

beforeEach(() => entries.clear());

test('counts down for everyone', async () => {
  const first = await ask();
  assert.equal(first.risk, 90);
  assert.equal(first.quota.remaining, 499);
  assert.equal((await ask({ ip: '2.2.2.2' })).quota.remaining, 498);
});

test('stops at the daily limit', async () => {
  use(500, 'others');
  assert.equal((await ask()).status, 429);
  assert.equal(calls, 0);
});

test('one person cannot use the whole day', async () => {
  use(30, '1.1.1.1');
  assert.equal((await ask()).status, 429);
  assert.equal((await ask({ ip: '1.1.1.10' })).status, 200);
});

test('past days leave only their total', async () => {
  entries.add('total/2019-12-31/40').add('2020-01-01/1.1.1.1/a').add('2020-01-01/2.2.2.2/b').add('2020-01-01/google-limit');
  const first = await ask();
  assert.equal(first.quota.remaining, 499);
  assert.equal(first.quota.total, 43);
  await new Promise(setImmediate);
  assert.deepEqual([...entries].filter((key) => !key.startsWith(day)).sort(), ['total/2019-12-31/40', 'total/2020-01-01/2']);
  assert.equal((await ask()).quota.total, 44);
});

test('a failed analysis does not count', async () => {
  const { quota } = await ask({ reply: { status: 500, body: '' } });
  assert.deepEqual([quota.remaining, quota.total], [500, 0]);
  assert.equal(entries.size, 0);
});

test("Google's daily limit empties the count, a busy minute does not", async () => {
  assert.equal((await ask({ reply: { status: 429, body: 'RequestsPerMinute' } })).quota.remaining, 500);
  assert.equal((await ask({ reply: { status: 429, body: 'RequestsPerDay' } })).quota.remaining, 0);
  assert.equal((await ask()).status, 429);
  assert.equal(calls, 0);
});

test('tries again when Gemini is overloaded', async (t) => {
  t.mock.method(globalThis, 'setTimeout', (callback) => callback());
  assert.equal((await ask({ reply: { status: 503, body: '' } })).status, 502);
  assert.equal(calls, 3);
});

test('an empty message is free', async () => {
  assert.equal((await ask({ message: ' ' })).quota.remaining, 500);
});
