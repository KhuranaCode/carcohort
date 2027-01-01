import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

process.env.DB_PATH = path.join(os.tmpdir(), `carcohort-test-${process.pid}.json`);
fs.rmSync(process.env.DB_PATH, { force: true });

const { createApp } = await import('./index.js');

let server, base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(process.env.DB_PATH, { force: true }); });

test('bootstrap returns catalogue and seeded groups', async () => {
  const r = await fetch(`${base}/api/bootstrap`);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.cars.length, 19);
  assert.equal(body.groups.length, 9);
  assert.ok(body.groups[0].members > 0);
});

test('join increments members once per name (idempotent)', async () => {
  const j = async () => (await fetch(`${base}/api/groups/creta-mumbai/join`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test Buyer' }),
  })).json();
  const a = (await j()).group.members;
  const b = (await j()).group.members;
  assert.equal(b, a); // second join by same name does not double-count
});

test('leave removes the member again', async () => {
  const before1 = (await (await fetch(`${base}/api/bootstrap`)).json()).groups.find((g) => g.id === 'creta-mumbai').members;
  await fetch(`${base}/api/groups/creta-mumbai/leave`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test Buyer' }),
  });
  const after1 = (await (await fetch(`${base}/api/bootstrap`)).json()).groups.find((g) => g.id === 'creta-mumbai').members;
  assert.equal(after1, before1 - 1);
});

test('dealer offer validation and persistence', async () => {
  const bad = await fetch(`${base}/api/groups/creta-mumbai/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dealer: 'Test Motors', onRoad: 500 }),
  });
  assert.equal(bad.status, 400);
  const noVariant = await fetch(`${base}/api/groups/creta-mumbai/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dealer: 'Test Motors', onRoad: 1690000 }),
  });
  assert.equal(noVariant.status, 400);
  const good = await fetch(`${base}/api/groups/creta-mumbai/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dealer: 'Test Motors', variant: 'SX Petrol', onRoad: 1699000, inclusions: ['free mats'], validTill: '2026-11-06' }),
  });
  assert.equal(good.status, 201);
  const { offer } = await good.json();
  const groups = (await (await fetch(`${base}/api/bootstrap`)).json()).groups;
  assert.ok(groups.find((g) => g.id === 'creta-mumbai').offers.some((o) => o.id === offer.id));
});

test('reservation requires a real group and offer', async () => {
  const missing = await fetch(`${base}/api/reserve`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ groupId: 'nope', offerId: 'nope', name: 'X' }),
  });
  assert.equal(missing.status, 404);
  const ok = await fetch(`${base}/api/reserve`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ groupId: 'creta-mumbai', offerId: 'o1', name: 'Test Buyer' }),
  });
  assert.equal(ok.status, 201);
});

test('unknown group returns 404', async () => {
  const r = await fetch(`${base}/api/groups/nope/join`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'X' }),
  });
  assert.equal(r.status, 404);
});

test('buyer quote request validates and matches an existing group', async () => {
  const bad = await fetch(`${base}/api/requests`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test', carId: 'creta', variant: 'mid', city: 'Mumbai', budget: 50, deliveryBy: '2026-12-15' }),
  });
  assert.equal(bad.status, 400);
  const ok = await fetch(`${base}/api/requests`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test Buyer', carId: 'creta', variant: 'mid', city: 'Mumbai', budget: 1700000, deliveryBy: '2026-12-15' }),
  });
  assert.equal(ok.status, 201);
  const body = await ok.json();
  assert.equal(body.groupId, 'creta-mumbai');
  assert.equal(body.created, false);
  const boot = await (await fetch(`${base}/api/bootstrap?name=${encodeURIComponent('Test Buyer')}`)).json();
  assert.equal(boot.requests.length, 1);
  assert.equal(boot.requests[0].deliveryBy, '2026-12-15');
});

test('unmatched request actually creates a new group (exact variant/budget/date carried)', async () => {
  const r = await fetch(`${base}/api/requests`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Scooter Buyer', carId: 'activa', variant: 'top', city: 'Pune', budget: 95000, deliveryBy: '2026-12-20' }),
  });
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.equal(body.created, true);
  assert.ok(body.groupId);
  const boot = await (await fetch(`${base}/api/bootstrap`)).json();
  const g = boot.groups.find((x) => x.id === body.groupId);
  assert.ok(g, 'new group appears in bootstrap');
  assert.equal(g.carId, 'activa');
  assert.equal(g.city, 'Pune');
  assert.equal(g.members, 1);
  assert.equal(g.deliveryBy, '2026-12-20');
  // and it can receive dealer offers like any other group
  const o = await fetch(`${base}/api/groups/${body.groupId}/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dealer: 'Test Honda', variant: 'DLX Drum', onRoad: 98000, inclusions: [], validTill: '2026-12-01' }),
  });
  assert.equal(o.status, 201);
  const ob = await o.json();
  assert.equal(ob.offer.variant, 'DLX Drum');
});

test('dates must be real calendar dates, not just YYYY-MM-DD shapes', async () => {
  const req = (deliveryBy) => fetch(`${base}/api/requests`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Date Probe', carId: 'creta', variant: 'mid', city: 'Mumbai', budget: 1700000, deliveryBy }),
  });
  // 30 Feb, month 13, 29 Feb in a non-leap year and 31 April are all impossible days.
  for (const deliveryBy of ['2026-02-30', '2026-13-05', '2027-02-29', '2026-04-31']) {
    const r = await req(deliveryBy);
    assert.equal(r.status, 400, `${deliveryBy} must be rejected`);
  }
  const leap = await req('2028-02-29');
  assert.equal(leap.status, 201, '29 Feb 2028 is a real date and must be accepted');
  const offer = (validTill) => fetch(`${base}/api/groups/creta-mumbai/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dealer: 'Date Motors', variant: 'SX(O) Petrol DCT', onRoad: 1700000, validTill }),
  });
  const badOffer = await offer('2026-02-30');
  assert.equal(badOffer.status, 400, 'an offer expiry that is not a real date must be rejected, not silently dropped');
  const okOffer = await offer('2028-02-29');
  assert.equal(okOffer.status, 201);
  assert.equal((await okOffer.json()).offer.validTill, '2028-02-29');
});

test('city must be one of the app\'s cities, and case or padding cannot split a group', async () => {
  const req = (city) => fetch(`${base}/api/requests`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'City Probe', carId: 'creta', variant: 'mid', city, budget: 1700000, deliveryBy: '2027-03-01' }),
  });
  const unknown = await req('Atlantis');
  assert.equal(unknown.status, 400, 'a city outside CITIES must be rejected');
  const lower = await req('mumbai');
  assert.equal(lower.status, 201);
  const lowerBody = await lower.json();
  assert.equal(lowerBody.request.city, 'Mumbai', 'the canonical city name is stored');
  assert.equal(lowerBody.groupId, 'creta-mumbai', 'a lowercase city joins the existing Mumbai group');
  assert.equal(lowerBody.created, false, 'no second Mumbai group is created');
  const padded = await req('  Pune  ');
  assert.equal(padded.status, 201);
  assert.equal((await padded.json()).request.city, 'Pune');
});

test('bootstrap does not expose other people\'s requests or reservations', async () => {
  const anon = await (await fetch(`${base}/api/bootstrap`)).json();
  assert.deepEqual(anon.requests, []);
  assert.deepEqual(anon.reservations, []);
  const other = await (await fetch(`${base}/api/bootstrap?name=Someone+Else`)).json();
  assert.deepEqual(other.requests, []);
});

test('security headers are set and x-powered-by is off', async () => {
  const r = await fetch(`${base}/api/health`);
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('oversized and malformed JSON bodies are rejected without a stack trace', async () => {
  const big = await fetch(`${base}/api/groups/creta-mumbai/join`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'x'.repeat(20000) }),
  });
  assert.equal(big.status, 413);
  const bad = await fetch(`${base}/api/groups/creta-mumbai/join`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{not json',
  });
  assert.equal(bad.status, 400);
  assert.doesNotMatch(await bad.text(), /at .*\.js|node_modules/);
});

test('offer breakdown must add up; expired offers cannot be reserved', async () => {
  const post = (body) => fetch(`${base}/api/groups/creta-mumbai/offers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const base0 = { dealer: 'Itemised Motors', variant: 'SX', inclusions: [], validTill: '2099-01-01' };
  const bad = await post({ ...base0, onRoad: 1700000, breakdown: { exShowroom: 1400000, rto: 150000, insurance: 60000, other: 10000 } });
  assert.equal(bad.status, 400);
  const good = await post({ ...base0, onRoad: 1620000, breakdown: { exShowroom: 1400000, rto: 150000, insurance: 60000, other: 10000 } });
  assert.equal(good.status, 201);
  assert.equal((await good.json()).offer.breakdown.rto, 150000);
  const old = await post({ ...base0, dealer: 'Old Motors', onRoad: 1650000, validTill: '2020-01-01' });
  assert.equal(old.status, 201);
  const oldOffer = (await old.json()).offer;
  const res = await fetch(`${base}/api/reserve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ groupId: 'creta-mumbai', offerId: oldOffer.id, name: 'Late Buyer' }) });
  assert.equal(res.status, 409);
});

test('write rate limit returns 429 (keep this test last)', async () => {
  let last = 0;
  for (let i = 0; i < 60; i++) {
    const r = await fetch(`${base}/api/groups/creta-mumbai/leave`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'rl' }),
    });
    last = r.status;
    if (last === 429) break;
  }
  assert.equal(last, 429);
});
