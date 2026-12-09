import { speechKey, speechScript } from '../_shared/speech-match.ts';
import { createClient } from '@supabase/supabase-js';
import { serverConfig } from '../_shared/config.ts';
import { translate, synthesize, transcribe, transcribeReview, judgeSpeech } from '../_shared/provider.ts';
import { readAudioUpload } from '../_shared/audio-upload.ts';
import { normalizeExpression, type Preview, type SpeechReview } from '../../../packages/contracts/index.ts';
import { localDay, projectStudy } from '../../../packages/domain/index.ts';

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
const uuid = (v: unknown) => {
  if (typeof v !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)) throw new Error('invalid_request');
  return v;
};
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
  const requestId = crypto.randomUUID();
  try {
    const config = serverConfig();
    const authorization = req.headers.get('Authorization') ?? '';
    const userClient = createClient(config.url, config.anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return reply({ error: 'unauthorized' }, 401);
    const admin = createClient(config.url, config.serviceKey, { auth: { persistSession: false } });
    const { data: profile, error: profileError } = await userClient.from('profiles').select('*').single();
    if (profileError || !profile) return reply({ error: 'onboarding_required' }, 409);

    if (req.headers.get('Content-Type')?.startsWith('multipart/form-data')) {
      const upload = await readAudioUpload(req);
      if (upload.action === 'speech') {
        const cardId = uuid(upload.cardId);
        const card = await userClient.from('card_variants').select('answer').eq('id', cardId).eq('target_language', profile.target_language).single();
        if (card.error || !card.data) return reply({ error: 'card_not_found' }, 404);
        try {
          const { transcript, confident } = await transcribeReview(config, upload.audio, profile.target_language);
          const expression = speechKey(transcript);
          if (!confident || !expression) {
            return reply({ result: 'retry', reason: 'unclear_audio' } satisfies SpeechReview);
          }

          const script = speechScript(transcript, profile.target_language);
          if (script === 'other') return reply({ result: 'retry', reason: 'wrong_language' } satisfies SpeechReview);
          if (script === 'target' && expression === speechKey(card.data.answer)) {
            return reply({ result: 'success', transcript } satisfies SpeechReview);
          }

          const version = `v5:${config.transcriptionModel}:${config.speechModel}`;
          const cached = await admin.from('speech_answers').select('card_id').eq('card_id', cardId).eq('version', version).eq('expression', expression).maybeSingle();
          if (cached.data) return reply({ result: 'success', transcript } satisfies SpeechReview);
          const result = await judgeSpeech(config, card.data.answer, transcript, profile.target_language);
          if (result === 'wrong_language') return reply({ result: 'retry', reason: result } satisfies SpeechReview);
          if (result === 'retry') return reply({ result } satisfies SpeechReview);
          // Cache errors must not change a valid result. Only accepted answers are reused.
          if (result === 'success') await admin.from('speech_answers').upsert({ card_id: cardId, version, expression });
          return reply({ result, transcript } satisfies SpeechReview);
        } catch (error) {
          const reason = error instanceof Error && ['speech_not_recognized', 'invalid_expression'].includes(error.message)
            ? 'unclear_audio' : 'unavailable';
          return reply({ result: 'retry', reason } satisfies SpeechReview);
        }
      }
      const gate = await admin.rpc('allow_translation', { p_user: user.id });
      if (gate.error?.message === 'quota_exhausted') return reply({ error: 'quota_exhausted' }, 409);
      if (gate.error) throw new Error('server_unavailable');
      if (!gate.data) return reply({ error: 'too_many_requests' }, 429);
      return reply({ source: await transcribe(config, upload.audio, profile.source_language) });
    }
    const raw = await req.text();
    if (raw.length > 4096) return reply({ error: 'invalid_request' }, 400);
    const body = JSON.parse(raw);

    async function cleanupAudio() {
      const pending = await admin.from('audio_cleanup').select('object_path').eq('user_id', user!.id).lte('ready_at', new Date().toISOString()).limit(100);
      if (pending.error || !pending.data.length) return;
      const paths = pending.data.map(row => row.object_path);
      const removed = await admin.storage.from('card-audio').remove(paths);
      if (!removed.error) await admin.from('audio_cleanup').delete().in('object_path', paths);
    }
    // Failed physical cleanup remains durable and is retried on later API requests.
    await cleanupAudio();
    if (body.action === 'delete') {
      if (body.all !== undefined && body.all !== true) return reply({ error: 'invalid_request' }, 400);
      const all = body.all === true;
      if (all && body.cardId !== undefined) return reply({ error: 'invalid_request' }, 400);
      const deleted = await userClient.rpc('delete_cards', { p_request: uuid(body.requestId), p_card: all ? null : uuid(body.cardId), p_all: all });
      if (deleted.error) throw new Error(deleted.error.message === 'invalid_request' ? 'invalid_request' : 'server_unavailable');
      await cleanupAudio();
      return reply({ deleted: deleted.data });
    }

    if (body.action === 'preview') {
      const source = normalizeExpression(body.source);
      const gate = await admin.rpc('allow_translation', { p_user: user.id });
      if (gate.error?.message === 'quota_exhausted') return reply({ error: 'quota_exhausted' }, 409);
      if (gate.error) throw new Error('server_unavailable');
      if (!gate.data) return reply({ error: 'too_many_requests' }, 429);
      const translated = await translate(config, source, profile.source_language, profile.target_language);
      if ('clarification' in translated) return reply(translated);
      const preview = await admin.from('translation_previews').insert({ user_id: user.id, source,
        answer: translated.answer, alternatives: translated.alternatives, target_language: profile.target_language,
      }).select('id,expires_at').single();
      if (preview.error) throw new Error('server_unavailable');
      return reply({ token: preview.data.id, source, ...translated, expiresAt: preview.data.expires_at } satisfies Preview);
    }
    if (body.action === 'progress') {
      const cardId = uuid(body.cardId);
      const card = await userClient.from('card_variants').select('created_day,review_restart_day').eq('id', cardId).single();
      if (card.error) return reply({ error: 'card_not_found' }, 404);
      // Page all events; the Data API's default row limit is not a history cutoff.
      const events = [];
      for (let offset = 0; ; offset += 1000) {
        const page = await userClient.from('study_events').select('id,day,success,exposed').eq('card_id', cardId).order('created_at').order('id').range(offset, offset + 999);
        if (page.error) throw new Error('server_unavailable');
        events.push(...page.data);
        if (page.data.length < 1000) break;
      }
      const today = localDay(new Date(), profile.timezone);
      return reply(projectStudy({ createdDay: card.data.created_day, restartDay: card.data.review_restart_day }, events, today));
    }
    if (body.action === 'listen') {
      const cardId = uuid(body.cardId);
      if (body.trackExposure !== undefined && typeof body.trackExposure !== 'boolean') return reply({ error: 'invalid_request' }, 400);
      const card = await userClient.from('card_variants').select('answer').eq('id', cardId).eq('target_language', profile.target_language).single();
      if (card.error) return reply({ error: 'card_not_found' }, 404);
      if (body.trackExposure !== false) {
        const exposed = await userClient.rpc('expose_answer', { p_card: cardId });
        if (exposed.error) throw new Error('server_unavailable');
      }
      const lease = crypto.randomUUID();
      const claim = await admin.rpc('claim_audio', { p_user: user.id, p_card: cardId, p_lease: lease });
      if (claim.error) throw new Error('server_unavailable');
      let path = claim.data.object_path;
      if (!path && claim.data.lease_id !== lease) return reply({ pending: true }, 202);
      if (!path) {
        try {
          const audio = await synthesize(config, card.data.answer);
          path = `${user.id}/${cardId}/${lease}.mp3`;
          const upload = await admin.storage.from('card-audio').upload(path, audio, { contentType: 'audio/mpeg', upsert: false });
          if (upload.error) throw new Error('server_unavailable');
          const completed = await admin.from('media_assets').update({ object_path: path }).eq('card_id', cardId).eq('lease_id', lease).select('card_id');
          // A transport error can follow a committed UPDATE. Preserve the uploaded file.
          if (completed.error) throw new Error('server_unavailable');
          if (!completed.data?.length) {
            await admin.storage.from('card-audio').remove([path]);
            throw new Error('card_not_found');
          }
        } catch (error) {
          await admin.from('media_assets').delete().eq('card_id', cardId).eq('lease_id', lease).is('object_path', null);
          throw error;
        }
      }
      const signed = await admin.storage.from('card-audio').createSignedUrl(path, 120);
      if (signed.error) throw new Error('server_unavailable');
      return reply({ url: signed.data.signedUrl });
    }
    return reply({ error: 'invalid_request' }, 400);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'server_unavailable';
    const exposed = ['invalid_request', 'invalid_expression', 'invalid_audio', 'speech_not_recognized', 'stt_not_configured', 'fixture_phrase_only', 'tts_not_configured', 'provider_unavailable', 'server_not_configured', 'invalid_translation'].includes(code) ? code : 'server_unavailable';
    console.error(JSON.stringify({ requestId, error: exposed }));
    return reply({ error: exposed, requestId }, exposed.startsWith('invalid_') ? 400 : 503);
  }
});
