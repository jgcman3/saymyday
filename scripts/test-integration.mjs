import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
const env = JSON.parse(execFileSync('node_modules/.bin/supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(env.API_URL, 'http://127.0.0.1:56321', 'Integration tests must only use the local stack');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
const users = [];
const clients = [];
try {
  for (let attempt = 0; attempt < 30; attempt++) {
    const ready = await fetch(`${env.API_URL}/functions/v1/api`, { method: 'OPTIONS' }).then(r => r.status === 200).catch(() => false);
    if (ready) break;
    if (attempt === 29) throw new Error('Local Edge Functions did not become ready');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  for (let i = 0; i < 2; i++) {
    const email = `integration-${crypto.randomUUID()}@test.invalid`, password = crypto.randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error); users.push(created.data.user.id);
    const client = createClient(env.API_URL, env.ANON_KEY, options);
    assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
    assert.ifError((await client.rpc('onboard', { p_source: 'ko', p_target: 'en', p_timezone: 'Asia/Seoul' })).error);
    clients.push(client);
  }
  const [one, two] = clients;
  const recording = () => {
    const body = new FormData();
    body.set('audio', new Blob([new Uint8Array(128)], { type: 'audio/webm' }), 'speech.webm');
    body.set('durationMs', '1500');
    return body;
  };
  const anonymousRecording = await fetch(`${env.API_URL}/functions/v1/api`, { method: 'POST', body: recording(), headers: { apikey: env.ANON_KEY } });
  assert.equal(anonymousRecording.status, 401);
  const fixtureRecording = await one.functions.invoke('api', { body: recording() });
  assert.equal(fixtureRecording.error?.context?.status, 503);
  assert.equal((await fixtureRecording.error.context.json()).error, 'stt_not_configured');
  assert.equal((await one.from('card_variants').select('*')).data.length, 0);
  assert.equal((await one.from('profiles').select('signup_remaining').single()).data.signup_remaining, 30);
  const preview = await one.functions.invoke('api', { body: { action: 'preview', source: '커피 한 잔 주세요.' } });
  assert.ifError(preview.error); assert.equal(preview.data.answer, 'Could I have a coffee, please?');
  const request = crypto.randomUUID();
  const saved = await Promise.all(Array.from({ length: 5 }, () => one.rpc('save_card', { p_preview: preview.data.token, p_request: request })));
  saved.forEach(s => assert.ifError(s.error));
  assert.equal(new Set(saved.map(s => s.data)).size, 1);
  const cardId = saved[0].data;
  assert.equal((await one.from('profiles').select('signup_remaining').single()).data.signup_remaining, 29);
  assert.equal((await two.from('card_variants').select('*')).data.length, 0);
  assert.ok((await two.rpc('expose_answer', { p_card: cardId })).error);
  assert.ifError((await one.rpc('expose_answer', { p_card: cardId })).error);
  const eventId = crypto.randomUUID();
  for (let i = 0; i < 2; i++) assert.ifError((await one.rpc('record_study', { p_card: cardId, p_event: eventId, p_success: true })).error);
  const events = await one.from('study_events').select('*');
  assert.equal(events.data.length, 1); assert.equal(events.data[0].exposed, true);
  const projection = await one.functions.invoke('api', { body: { action: 'progress', cardId } });
  assert.ifError(projection.error); assert.deepEqual(projection.data.successDays, []);
  // Distinct confirmations race for the last signup credits. The database is authoritative.
  const previews = await admin.from('translation_previews').insert(Array.from({ length: 35 }, (_, i) => ({ user_id: users[0], source: `문장 ${i}`, answer: `Phrase ${i}`, target_language: 'en' }))).select('id');
  assert.ifError(previews.error);
  const race = await Promise.all(previews.data.map(p => one.rpc('save_card', { p_preview: p.id, p_request: crypto.randomUUID() })));
  assert.equal(race.filter(r => !r.error).length, 29);
  assert.equal(race.filter(r => r.error?.message === 'quota_exhausted').length, 6);
  const p = (await one.from('profiles').select('*').single()).data;
  assert.equal(p.signup_remaining, 0); assert.ok(p.exhausted_day);
  const blocked = await one.functions.invoke('api', { body: { action: 'preview', source: '커피 한 잔 주세요.' } });
  assert.equal(blocked.error?.context?.status, 409);
  const blockedRecording = await one.functions.invoke('api', { body: recording() });
  assert.equal(blockedRecording.error?.context?.status, 409);
  const yesterday = new Date(`${p.exhausted_day}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  assert.ifError((await admin.from('profiles').update({ exhausted_day: yesterday.toISOString().slice(0, 10) }).eq('id', users[0])).error);
  const daily = await admin.from('translation_previews').insert(Array.from({ length: 12 }, (_, i) => ({ user_id: users[0], source: `다음날 ${i}`, answer: `Tomorrow ${i}`, target_language: 'en' }))).select('id');
  assert.ifError(daily.error);
  const dailyRace = await Promise.all(daily.data.map(p => one.rpc('save_card', { p_preview: p.id, p_request: crypto.randomUUID() })));
  assert.equal(dailyRace.filter(r => !r.error).length, 10);
  const claimOne = crypto.randomUUID(), claimTwo = crypto.randomUUID();
  const claims = await Promise.all([claimOne, claimTwo].map(lease => admin.rpc('claim_audio', { p_user: users[0], p_card: cardId, p_lease: lease })));
  claims.forEach(c => assert.ifError(c.error));
  assert.equal(claims[0].data.lease_id, claims[1].data.lease_id);
  console.log('Integration PASS: authenticated preview, signup/daily quota races, quota preview guard, isolation, first-answer exposure, idempotent event, server projection, single audio lease.');
} finally {
  for (const id of users) { const result = await admin.auth.admin.deleteUser(id); assert.ifError(result.error); }
}
