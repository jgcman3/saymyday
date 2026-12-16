import { speechKey, speechScript } from '../_shared/speech-match.ts';
import { createClient } from '@supabase/supabase-js';
import { prepareAppleRevocation } from '../_shared/apple-revocation.ts';
import { appleSignInConfig, serverConfig, serviceConfig } from '../_shared/config.ts';
import { translate, synthesize, speechAudioKey, transcribe, transcribeReview, judgeSpeech } from '../_shared/provider.ts';
import { readAudioUpload } from '../_shared/audio-upload.ts';
import { aiConsentVersion, normalizeExpression, type Preview, type SpeechReview } from '../../../packages/contracts/index.ts';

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
    const service = serviceConfig();
    const authorization = req.headers.get('Authorization') ?? '';
    const userClient = createClient(service.url, service.anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return reply({ error: 'unauthorized' }, 401);
    const admin = createClient(service.url, service.serviceKey, { auth: { persistSession: false } });
    const multipart = req.headers.get('Content-Type')?.startsWith('multipart/form-data');
    const raw = multipart ? '' : await req.text();
    if (raw.length > 4096) return reply({ error: 'invalid_request' }, 400);
    const body = multipart ? null : JSON.parse(raw);

    if (body?.action === 'delete_account') {
      if (body.confirm !== true) return reply({ error: 'invalid_request' }, 400);
      const apple = user.identities?.find(identity => identity.provider === 'apple');
      const revocation = await prepareAppleRevocation(apple?.id, body.appleCode, appleSignInConfig(service.environment));
      if (revocation.status === 'mismatch') return reply({ error: 'apple_account_mismatch' }, 409);
      const canDelete = await admin.rpc('begin_account_deletion', { p_user: user.id });
      if (canDelete.error) throw new Error('server_unavailable');
      if (!canDelete.data) return reply({ error: 'deletion_waiting_for_audio' }, 409);
      for (;;) {
        const paths = await admin.rpc('account_audio_paths', { p_user: user.id });
        if (paths.error) throw new Error('server_unavailable');
        if (!paths.data.length) break;
        const removed = await admin.storage.from('card-audio').remove(paths.data);
        if (removed.error) throw new Error('server_unavailable');
      }
      const appleRevocation = revocation.status === 'ready' ? await revocation.revoke() : revocation.status;
      const deleted = await admin.auth.admin.deleteUser(user.id);
      if (deleted.error && deleted.error.code !== 'user_not_found') throw new Error('server_unavailable');
      return reply({ deleted: true, appleRevocation });
    }

    const { data: profile, error: profileError } = await userClient.from('profiles')
      .select('account_deletion_requested_at,ai_consent_version,source_language,target_language').single();
    if (profileError || !profile) return reply({ error: 'onboarding_required' }, 409);
    if (profile.account_deletion_requested_at) return reply({ error: 'account_deletion_in_progress' }, 409);
    if ((multipart || body?.action === 'preview' || body?.action === 'listen')
      && profile.ai_consent_version !== aiConsentVersion) {
      return reply({ error: 'ai_consent_required' }, 403);
    }
    const config = serverConfig(service);

    if (multipart) {
      const upload = await readAudioUpload(req);
      if (upload.action === 'speech') {
        const cardId = uuid(upload.cardId);
        const card = await userClient.from('card_variants').select('answer,phrases!inner(source)')
          .eq('id', cardId).eq('target_language', profile.target_language)
          .single<{ answer: string; phrases: { source: string } }>();
        if (card.error || !card.data) return reply({ error: 'card_not_found' }, 404);
        try {
          const { transcript, confident } = await transcribeReview(config, upload.audio, profile.target_language);
          const expression = speechKey(transcript);
          if (!confident || !expression) {
            return reply({ result: 'retry', reason: 'unclear_audio' } satisfies SpeechReview);
          }

          const script = speechScript(transcript, profile.target_language);
          if (script === 'other') return reply({ result: 'retry', reason: 'wrong_language' } satisfies SpeechReview);
          const exact = expression === speechKey(card.data.answer);
          const version = `v11:${config.transcriptionModel}:${config.speechModel}`;
          const cached = await admin.from('speech_answers').select('card_id').eq('card_id', cardId).eq('version', version).eq('expression', expression).maybeSingle();
          if (cached.data) return reply({ result: 'success', transcript, acceptedAs: exact ? undefined : 'same_meaning' } satisfies SpeechReview);
          const judgment = await judgeSpeech(config, {
            source: card.data.phrases.source, sourceLanguage: profile.source_language,
            answer: card.data.answer, spoken: transcript, language: profile.target_language,
          });
          if (judgment.result === 'wrong_language') return reply({ result: 'retry', reason: judgment.result } satisfies SpeechReview);
          if (judgment.result === 'retry') {
            const { reason } = judgment;
            return reply((reason === 'unclear_language' ? { result: 'retry', reason } : { result: 'retry', reason, transcript }) satisfies SpeechReview);
          }
          if (judgment.result === 'failure') return reply({ ...judgment, transcript } satisfies SpeechReview);
          if (judgment.pronunciation) {
            return reply({ result: 'success', transcript: judgment.pronunciation.transcript,
              acceptedAs: 'similar_pronunciation', acceptedWord: judgment.pronunciation.word,
            } satisfies SpeechReview);
          }
          await admin.from('speech_answers').upsert({ card_id: cardId, version, expression });
          return reply({ result: 'success', transcript, acceptedAs: exact ? undefined : 'same_meaning' } satisfies SpeechReview);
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
    async function cleanupAudio() {
      const pending = await admin.from('audio_cleanup').select('object_path').eq('user_id', user!.id).lte('ready_at', new Date().toISOString()).limit(100);
      if (pending.error || !pending.data.length) return;
      const paths = pending.data.map(row => row.object_path);
      const removed = await admin.storage.from('card-audio').remove(paths);
      if (!removed.error) await admin.from('audio_cleanup').delete().in('object_path', paths);
    }
    if (body.action === 'delete') {
      if (body.all !== undefined && body.all !== true) return reply({ error: 'invalid_request' }, 400);
      const all = body.all === true;
      if (all && body.cardId !== undefined) return reply({ error: 'invalid_request' }, 400);
      const deleted = await userClient.rpc('delete_cards', { p_request: uuid(body.requestId), p_card: all ? null : uuid(body.cardId), p_all: all });
      if (deleted.error) throw new Error(deleted.error.message === 'invalid_request' ? 'invalid_request' : 'server_unavailable');
      await cleanupAudio();
      return reply({ deleted: deleted.data });
    }

    // The queue is durable. Do not delay a preview or playback for unrelated file deletions.
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil(promise: Promise<void>): void } }).EdgeRuntime;
    if (runtime) runtime.waitUntil(cleanupAudio().catch(() => {}));
    else await cleanupAudio();

    if (body.action === 'preview') {
      const source = normalizeExpression(body.source);
      if (speechScript(source, profile.source_language) === 'other') return reply({ error: 'source_language_mismatch' }, 422);
      const gate = await admin.rpc('allow_translation', { p_user: user.id });
      if (gate.error?.message === 'quota_exhausted') return reply({ error: 'quota_exhausted' }, 409);
      if (gate.error) throw new Error('server_unavailable');
      if (!gate.data) return reply({ error: 'too_many_requests' }, 429);
      const translated = await translate(config, source, profile.source_language, profile.target_language);
      if ('clarification' in translated) return reply(translated);
      const preview = await admin.from('translation_previews').insert({ user_id: user.id, source,
        answer: translated.answer, alternatives: translated.alternatives, choice_usage: translated.usage,
        target_language: profile.target_language,
      }).select('id,expires_at').single();
      if (preview.error) throw new Error('server_unavailable');
      return reply({ token: preview.data.id, source, ...translated, expiresAt: preview.data.expires_at } satisfies Preview);
    }
    if (body.action === 'listen') {
      const cardId = uuid(body.cardId);
      if (body.trackExposure !== undefined && typeof body.trackExposure !== 'boolean') return reply({ error: 'invalid_request' }, 400);
      const card = await userClient.from('card_variants').select('answer,daily_expression_saves(card_id)')
        .eq('id', cardId).eq('target_language', profile.target_language)
        .single<{ answer: string; daily_expression_saves: { card_id: string } | null }>();
      if (card.error) return reply({ error: 'card_not_found' }, 404);
      if (body.trackExposure !== false) {
        const exposed = await userClient.rpc('expose_answer', { p_card: cardId });
        if (exposed.error) throw new Error('server_unavailable');
      }
      const lease = crypto.randomUUID();
      const sharedKey = card.data.daily_expression_saves?.card_id
        ? await speechAudioKey(config, card.data.answer, profile.target_language) : undefined;
      const claim = sharedKey
        ? await admin.rpc('claim_daily_expression_audio', { p_key: sharedKey, p_lease: lease })
        : await admin.rpc('claim_audio', { p_user: user.id, p_card: cardId, p_lease: lease });
      if (claim.error) throw new Error('server_unavailable');
      let path = claim.data.object_path;
      if (!path && claim.data.lease_id !== lease) return reply({ pending: true }, 202);
      if (!path) {
        const table = sharedKey ? 'daily_expression_audio' : 'media_assets';
        const idColumn = sharedKey ? 'cache_key' : 'card_id';
        const id = sharedKey ?? cardId;
        try {
          const audio = await synthesize(config, card.data.answer, profile.target_language);
          if (Date.parse(claim.data.lease_until) <= Date.now()) return reply({ pending: true }, 202);
          path = sharedKey ? `daily-expressions/${sharedKey}/${lease}.${audio.extension}` : `${user.id}/${cardId}/${lease}.${audio.extension}`;
          const upload = await admin.storage.from('card-audio').upload(path, audio.bytes, { contentType: audio.contentType, upsert: false });
          if (upload.error) throw new Error('server_unavailable');
          const asset = sharedKey ? { object_path: path, play_requests: 1 } : { object_path: path };
          const completed = await admin.from(table).update(asset).eq(idColumn, id).eq('lease_id', lease).select(idColumn);
          // A transport error can follow a committed UPDATE. Preserve the uploaded file.
          if (completed.error) throw new Error('server_unavailable');
          if (!completed.data?.length) {
            await admin.storage.from('card-audio').remove([path]);
            throw new Error('card_not_found');
          }
        } catch (error) {
          await admin.from(table).delete().eq(idColumn, id).eq('lease_id', lease).is('object_path', null);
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
