import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLive } from '../src/lib/live.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
function setup() {
  const box = {};
  const store = {
    getItem: (k) => box[k] ?? null,
    setItem: (k, v) => { box[k] = v; Object.defineProperty(store, k, { value: v, enumerable: true, configurable: true }); },
    removeItem: (k) => { delete box[k]; delete store[k]; },
  };
  for (const k of ['getItem', 'setItem', 'removeItem']) Object.defineProperty(store, k, { enumerable: false });
  const clock = { t: 1000 };
  const live = createLive({ keep: [/^\/list$/], quiet: [/ping$/], storage: () => store, now: () => clock.t });
  let told = 0;
  live.subscribe(() => { told += 1; });
  const server = { body: { n: 1 }, calls: 0, fail: null };
  const get = (path = '/list', token = 'secret-token') => live.get(path, token, async () => { server.calls += 1; if (server.fail) throw server.fail; return structuredClone(server.body); });
  return { live, box, clock, server, get, told: () => told };
}

test('the last answer is given at once, and a change is announced after', async () => {
  const s = setup();
  await s.get();
  s.server.body = { n: 2 };
  s.clock.t += 10_000;
  assert.deepEqual(await s.get(), { n: 1 });
  await tick();
  assert.equal(s.told(), 1);
  assert.deepEqual(await s.get(), { n: 2 });
  assert.equal(s.server.calls, 2); // the new answer is fresh, so looking again asks nothing
});

test('no change: nothing is announced', async () => {
  const s = setup();
  await s.get(); s.clock.t += 10_000; await s.get(); await tick();
  assert.equal(s.told(), 0);
});

test('after something is saved the server is asked, and an older answer on its way is not kept', async () => {
  const s = setup();
  await s.get();
  const late = s.live.get('/list', 'secret-token', async () => ({ n: 'x' }));
  s.live.changed('/things/ping');
  assert.equal(Object.keys(s.box).length, 1);
  s.live.changed('/things');
  await late;
  s.server.body = { n: 3 };
  assert.deepEqual(await s.get(), { n: 3 });
});

test('losing access drops the copy; losing the connection keeps it', async () => {
  const s = setup();
  await s.get(); s.clock.t += 10_000;
  s.server.fail = new TypeError('offline');
  assert.deepEqual(await s.get(), { n: 1 }); await tick();
  assert.equal(s.told(), 0);
  s.server.fail = Object.assign(new Error('no'), { status: 403 });
  await s.get(); await tick();
  assert.equal(s.told(), 1);
  await assert.rejects(s.get());
});

test('other addresses and other people never share a copy, and no token is written down', async () => {
  const s = setup();
  await s.get('/money'); assert.equal(Object.keys(s.box).length, 0);
  await s.get(); await s.get('/list', 'someone-else');
  assert.equal(s.server.calls, 3);
  assert.ok(!JSON.stringify(s.box).includes('secret-token'));
  s.live.clear(); assert.equal(Object.keys(s.box).length, 0);
});
