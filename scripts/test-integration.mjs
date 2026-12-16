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
    assert.ifError((await client.rpc('complete_signup', { p_source: 'ko', p_target: 'en', p_timezone: 'Asia/Seoul',
      p_name: 'Integration learner' })).error);
    clients.push(client);
  }
  const [one, two] = clients;
  async function registrationStatus(client) {
    const result = await client.rpc('today_registration_status').single();
    assert.ifError(result.error);
    return result.data;
  }
  const recording = () => {
    const body = new FormData();
    body.set('audio', new Blob([new Uint8Array(128)], { type: 'audio/webm' }), 'speech.webm');
    body.set('durationMs', '1500');
    return body;
  };
  const anonymousRecording = await fetch(`${env.API_URL}/functions/v1/api`, { method: 'POST', body: recording(), headers: { apikey: env.ANON_KEY } });
  assert.equal(anonymousRecording.status, 401);
  const speech = recording();
  speech.set('action', 'speech');
  for (const body of [recording(), speech, { action: 'preview', source: '테스트' }, { action: 'listen', cardId: crypto.randomUUID() }]) {
    const denied = await one.functions.invoke('api', { body });
    assert.equal(denied.error?.context?.status, 403);
    assert.equal((await denied.error.context.json()).error, 'ai_consent_required');
  }
  assert.ifError((await one.rpc('set_ai_consent', { p_version: 1, p_allow: true })).error);
  const offer = await two.rpc('today_expressions');
  assert.ifError(offer.error);
  assert.equal(offer.data.expressions.length, 10);
  const example = await two.rpc('save_daily_expressions', {
    p_day: offer.data.day, p_target_language: offer.data.targetLanguage, p_ids: [offer.data.expressions[0].id],
  });
  assert.ifError(example.error);
  assert.ok(offer.data.expressions.every(item => /[가-힣]/u.test(item.usage?.description)));
  const savedExpression = await two.from('card_variants').select('answer_usage').single();
  assert.ifError(savedExpression.error);
  assert.deepEqual(savedExpression.data.answer_usage, offer.data.expressions[0].usage);
  assert.ifError((await two.rpc('advance_starter', { p_step: 0, p_finish: true })).error);
  const starter = await two.from('profiles').select('ai_consent_version,starter_step,onboarding_welcome_pending').single();
  assert.deepEqual(starter.data, { ai_consent_version: null, starter_step: null, onboarding_welcome_pending: true });
  const fixtureRecording = await one.functions.invoke('api', { body: recording() });
  assert.equal(fixtureRecording.error?.context?.status, 503);
  assert.equal((await fixtureRecording.error.context.json()).error, 'stt_not_configured');
  assert.equal((await one.from('card_variants').select('*')).data.length, 0);
  assert.equal((await registrationStatus(one)).daily_limit, 5);
  assert.equal((await registrationStatus(one)).signup_remaining, 30);
  const preview = await one.functions.invoke('api', { body: { action: 'preview', source: '커피 한 잔 주세요.' } });
  assert.ifError(preview.error); assert.equal(preview.data.answer, 'Could I have a coffee, please?');
  assert.equal(preview.data.usage.length, 1 + preview.data.alternatives.length);
  assert.ok(preview.data.usage.every(item => item.tone && item.description));
  const request = crypto.randomUUID();
  const saved = await Promise.all(Array.from({ length: 5 }, () => one.rpc('save_card', { p_preview: preview.data.token, p_request: request })));
  saved.forEach(s => assert.ifError(s.error));
  assert.equal(new Set(saved.map(s => s.data)).size, 1);
  const cardId = saved[0].data;
  const stored = await one.from('card_variants').select('answer_usage').eq('id', cardId).single();
  assert.ifError(stored.error);
  assert.deepEqual(stored.data.answer_usage, preview.data.usage[0]);
  assert.equal((await registrationStatus(one)).registered, 1);
  assert.equal((await two.from('card_variants').select('*').eq('id', cardId)).data.length, 0);
  assert.ok((await two.rpc('expose_answer', { p_card: cardId })).error);
  assert.ifError((await one.rpc('expose_answer', { p_card: cardId })).error);
  const eventId = crypto.randomUUID();
  for (let i = 0; i < 2; i++) {
    const attempt = await one.rpc('record_study_event', { p_card: cardId, p_event: eventId, p_success: true, p_spoken: true }).single();
    assert.ifError(attempt.error);
    assert.equal(attempt.data.id, eventId);
    assert.equal(attempt.data.exposed, true);
    assert.equal(attempt.data.spoken, true);
  }
  const events = await one.from('study_events').select('*');
  assert.equal(events.data.length, 1); assert.equal(events.data[0].exposed, true);
  assert.equal((await one.functions.invoke('api', { body: { action: 'progress', cardId } })).error?.context?.status, 400);
  assert.ifError((await admin.from('profiles').update({ signup_remaining: 0 }).eq('id', users[0])).error);
  const previews = await admin.from('translation_previews').insert(Array.from({ length: 9 }, (_, i) => ({ user_id: users[0], source: `문장 ${i}`, answer: `Phrase ${i}`, target_language: 'en' }))).select('id');
  assert.ifError(previews.error);
  const race = await Promise.all(previews.data.map(p => one.rpc('save_card', { p_preview: p.id, p_request: crypto.randomUUID() })));
  assert.equal(race.filter(r => !r.error).length, 4);
  assert.equal(race.filter(r => r.error?.message === 'quota_exhausted').length, 5);
  const beforeUnlock = await registrationStatus(one);
  assert.equal(beforeUnlock.registered, 5);
  const blocked = await one.functions.invoke('api', { body: { action: 'preview', source: '커피 한 잔 주세요.' } });
  assert.equal(blocked.error?.context?.status, 409);
  const blockedRecording = await one.functions.invoke('api', { body: recording() });
  assert.equal(blockedRecording.error?.context?.status, 409);
  const previousDays = [2, 1].map(offset => {
    const date = new Date(`${beforeUnlock.day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - offset);
    return { user_id: users[0], day: date.toISOString().slice(0, 10), practiced: 1 };
  });
  assert.ifError((await admin.from('daily_progress').insert(previousDays)).error);
  assert.equal((await registrationStatus(one)).daily_limit, 6);
  assert.equal((await registrationStatus(two)).daily_limit, 5);
  const reopened = await one.functions.invoke('api', { body: { action: 'preview', source: '커피 한 잔 주세요.' } });
  assert.ifError(reopened.error);
  const unlockedPreviews = previews.data.filter((_, index) => race[index].error);
  const unlockedRace = await Promise.all(unlockedPreviews.map(p => one.rpc('save_card', { p_preview: p.id, p_request: crypto.randomUUID() })));
  assert.equal(unlockedRace.filter(r => !r.error).length, 1);
  assert.equal(unlockedRace.filter(r => r.error?.message === 'quota_exhausted').length, 4);
  const claimOne = crypto.randomUUID(), claimTwo = crypto.randomUUID();
  const claims = await Promise.all([claimOne, claimTwo].map(lease => admin.rpc('claim_audio', { p_user: users[0], p_card: cardId, p_lease: lease })));
  claims.forEach(c => assert.ifError(c.error));
  assert.equal(claims[0].data.lease_id, claims[1].data.lease_id);
  assert.ifError((await one.rpc('set_ai_consent', { p_version: 1, p_allow: false })).error);
  const revoked = await one.functions.invoke('api', { body: { action: 'listen', cardId } });
  assert.equal(revoked.error?.context?.status, 403);
  const history = await one.from('study_events').select('id,exposed').eq('id', eventId).single();
  assert.ifError(history.error);
  assert.deepEqual(history.data, { id: eventId, exposed: true });
  console.log('Integration PASS: consent and withdrawal, authenticated preview, daily quota races, same-day streak unlock, quota preview guard, isolation, first-answer exposure, idempotent event, post-withdrawal history, single audio lease.');
} finally {
  for (const id of users) { const result = await admin.auth.admin.deleteUser(id); assert.ifError(result.error); }
}
