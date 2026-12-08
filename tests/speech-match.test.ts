import { afterEach, expect, it, vi } from 'vitest';
import { confidentSpeech, speechKey } from '../supabase/functions/_shared/speech-match';
import { judgeSpeech, transcribe } from '../supabase/functions/_shared/provider';
const config = { fixture: false, apiKey: 'test', speechModel: 'gpt-4o-mini', transcriptionModel: 'gpt-4o-mini-transcribe' } as Parameters<typeof judgeSpeech>[0];
afterEach(() => vi.unstubAllGlobals());
it('normalizes safe variations but preserves negation, decimals and word boundaries', () => {
  expect(speechKey(' I’d like a coffee! ')).toBe(speechKey("i'd like a coffee."));
  expect(speechKey('1.5')).not.toBe(speechKey('15'));
  expect(speechKey("can't")).not.toBe(speechKey('cant'));
  expect(speechKey('a part')).not.toBe(speechKey('apart'));
});
it('fails closed for absent or uncertain recognition confidence', () => {
  expect(confidentSpeech(undefined)).toBe(false);
  expect(confidentSpeech([])).toBe(false);
  expect(confidentSpeech([{ logprob: -3 }])).toBe(false);
  expect(confidentSpeech([{ logprob: -0.1 }])).toBe(true);
});
it('requests confidence without suggesting the reference answer and retries uncertain audio', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = init.body as FormData;
    expect(body.get('language')).toBe('en');
    expect(body.get('prompt')).toBeNull();
    expect(body.get('include[]')).toBe('logprobs');
    return Response.json({ text: 'hello', logprobs: [{ logprob: -4 }] });
  });
  await expect(transcribe(config, new File(['audio'], 'a.webm'), 'en', true)).rejects.toThrow('speech_not_recognized');
});
it('bounds judgment output and rejects invalid judgments rather than recording failure', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.max_completion_tokens).toBe(80);
    expect(body.messages).toHaveLength(2);
    return Response.json({ choices: [{ message: { content: '{"result":"success"}' } }] });
  });
  expect(await judgeSpeech(config, 'Hello.', 'Hi.', 'en')).toBe('success');
  vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: '{"result":"maybe"}' } }] }));
  await expect(judgeSpeech(config, 'Hello.', 'Hi.', 'en')).rejects.toThrow('provider_unavailable');
});
