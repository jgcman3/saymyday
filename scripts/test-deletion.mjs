import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
const env = JSON.parse(execFileSync('node_modules/.bin/supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(env.API_URL, 'http://127.0.0.1:56321');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
const users = [], clients = [], objects = [];
async function save(client, owner, source) {
  const preview = await admin.from('translation_previews').insert({ user_id: owner, source, answer: source, target_language: 'en' }).select('id').single();
  assert.ifError(preview.error);
  const result = await client.rpc('save_card', { p_preview: preview.data.id, p_request: crypto.randomUUID() });
  assert.ifError(result.error); return result.data;
}
try {
  for (let i = 0; i < 2; i++) {
    const email = `delete-${crypto.randomUUID()}@test.invalid`, password = crypto.randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error); users.push(created.data.user.id);
    const client = createClient(env.API_URL, env.ANON_KEY, options);
    assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
    assert.ifError((await client.rpc('complete_signup', { p_source: 'ko', p_target: 'en', p_timezone: 'Asia/Seoul',
      p_name: 'Deletion test learner' })).error); clients.push(client);
  }
  const [one, two] = clients;
  const a = await save(one, users[0], 'first'), b = await save(one, users[0], 'second');
  const other = await save(two, users[1], 'other');
  const foreign = await two.rpc('delete_cards', { p_request: crypto.randomUUID(), p_card: a, p_all: false });
  assert.ifError(foreign.error); assert.equal(foreign.data, 0);
  assert.ifError((await one.rpc('record_study', { p_card: a, p_event: crypto.randomUUID(), p_success: true })).error);
  assert.ifError((await one.rpc('expose_answer', { p_card: a })).error);
  const lease = crypto.randomUUID(), path = `${users[0]}/${a}/${lease}.mp3`; objects.push(path);
  assert.ifError((await admin.storage.from('card-audio').upload(path, new Uint8Array([1, 2, 3]), { contentType: 'audio/mpeg' })).error);
  assert.ifError((await admin.from('media_assets').insert({ card_id: a, user_id: users[0], lease_id: lease, object_path: path })).error);
  const deleted = await one.functions.invoke('api', { body: { action: 'delete', requestId: crypto.randomUUID(), cardId: a } });
  assert.ifError(deleted.error); assert.equal(deleted.data.deleted, 1);
  for (const table of ['study_events', 'answer_exposures', 'media_assets']) assert.equal((await admin.from(table).select('*').eq('card_id', a)).data.length, 0);
  assert.ok((await admin.storage.from('card-audio').download(path)).error);
  assert.equal((await one.rpc('today_registration_status').single()).data.registered, 2);
  const request = crypto.randomUUID();
  const all = await one.rpc('delete_cards', { p_request: request, p_card: null, p_all: true });
  assert.ifError(all.error); assert.equal(all.data, 1);
  const c = await save(one, users[0], 'after deletion');
  const retry = await one.rpc('delete_cards', { p_request: request, p_card: null, p_all: true });
  assert.ifError(retry.error); assert.equal(retry.data, 1);
  assert.deepEqual((await one.from('card_variants').select('id')).data.map(x => x.id), [c]);
  assert.deepEqual((await two.from('card_variants').select('id')).data.map(x => x.id), [other]);
  assert.equal((await admin.from('quota_ledger').select('card_id').eq('user_id', users[0])).data.length, 3);
  assert.equal((await admin.from('phrases').select('id').eq('user_id', users[0])).data.length, 1);
  assert.ok((await one.rpc('delete_cards', { p_request: crypto.randomUUID(), p_card: b, p_all: true })).error);
  console.log('Deletion PASS: owner isolation, permanent cascade, audio removal, unchanged allowance, whole collection, retry cannot delete newly added cards.');
} finally {
  if (objects.length) await admin.storage.from('card-audio').remove(objects);
  for (const id of users) assert.ifError((await admin.auth.admin.deleteUser(id)).error);
}
