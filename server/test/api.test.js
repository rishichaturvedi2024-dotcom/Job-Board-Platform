import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../dist/app.js';
import { Store } from '../dist/store.js';

const ANN = 'a'.repeat(32);
const BOB = 'b'.repeat(32);
let server, url, job;

before(async () => {
  server = createApp(new Store(':memory:')).listen(0);
  await new Promise((ready) => server.on('listening', ready));
  url = `http://localhost:${server.address().port}/api`;
  job = (await (await fetch(`${url}/jobs`)).json())[0];
});
after(() => server.close());

const call = (method, path, { as = ANN, body } = {}) =>
  fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as && { 'X-Visitor-Key': as }) },
    body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
  });
const applicant = (over = {}) => ({ jobId: job.id, name: 'Ann', email: 'ann@example.com', ...over });

test('jobs can be filtered and searched without a key', async () => {
  const found = await (await call('GET', `/jobs?jobType=${encodeURIComponent(job.jobType)}&search=engineer`, { as: null })).json();
  assert.ok(found.length > 0);
  assert.ok(found.every((j) => j.jobType === job.jobType && /engineer/i.test(`${j.title} ${j.company}`)));
  assert.equal((await call('GET', '/jobs/nope')).status, 404);
});

test('an application goes from submitted to withdrawn', async () => {
  const sent = await call('POST', '/applications', { body: applicant() });
  assert.equal(sent.status, 201);
  const { id } = await sent.json();
  assert.equal((await call('POST', '/applications', { body: applicant() })).status, 409);
  assert.equal((await call('PATCH', `/applications/${id}`, { body: { status: 'reviewed' } })).status, 200);
  assert.equal((await call('PATCH', `/applications/${id}`, { body: { status: 'hired!' } })).status, 400);
  const [mine] = await (await call('GET', '/applications')).json();
  assert.deepEqual([mine.id, mine.applicantName, mine.status], [id, 'Ann', 'reviewed']);

  // Another visitor sees nothing and can change nothing.
  assert.deepEqual(await (await call('GET', '/applications', { as: BOB })).json(), []);
  assert.equal((await call('PATCH', `/applications/${id}`, { as: BOB, body: { status: 'rejected' } })).status, 404);
  assert.equal((await call('DELETE', `/applications/${id}`, { as: BOB })).status, 404);
  assert.equal((await call('DELETE', `/applications/${id}`)).status, 204);
});

test('invalid applications are refused', async () => {
  for (const wrong of [{ jobId: 'nope' }, { name: ' ' }, { email: 'ann' }, { email: { $gt: '' } }]) {
    assert.equal((await call('POST', '/applications', { body: applicant(wrong) })).status, 400);
  }
  assert.equal((await call('POST', '/applications', { body: '{broken' })).status, 400);
});

test('private routes need a key', async () => {
  for (const as of [null, 'short']) assert.equal((await call('GET', '/applications', { as })).status, 401);
});

test('jobs can be saved once and removed', async () => {
  await call('POST', '/savedJobs', { body: { jobId: job.id } });
  await call('POST', '/savedJobs', { body: { jobId: job.id } });
  assert.equal((await (await call('GET', '/savedJobs')).json()).length, 1);
  await call('DELETE', `/savedJobs/${job.id}`);
  assert.deepEqual(await (await call('GET', '/savedJobs')).json(), []);
});
