import { afterEach, expect, it, vi } from 'vitest';
import { confidentSpeech, speechKey, speechScript } from '../supabase/functions/_shared/speech-match';
import { judgeSpeech, transcribeReview } from '../supabase/functions/_shared/provider';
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
it('keeps confidence checks on spoken words and skips separately generated terminal punctuation', () => {
  const questionMark = { token: '?', logprob: -4 };
  expect(confidentSpeech([{ token: 'What', logprob: -0.1 }, questionMark])).toBe(true);
  expect(confidentSpeech([{ token: "n't", logprob: -3 }, questionMark])).toBe(false);
  expect(confidentSpeech([{ token: '1', logprob: 0 }, { token: '.', logprob: -3 }, { token: '5', logprob: 0 }])).toBe(false);
  expect(confidentSpeech([questionMark])).toBe(false);
});
it('rejects clearly foreign scripts while leaving shared writing systems and numbers to the judge', () => {
  expect(speechScript('커피 한 잔 주세요.', 'en')).toBe('other');
  expect(speechScript('커피 한 잔 주세요.', 'ja')).toBe('other');
  expect(speechScript('커피 한 잔 주세요.', 'ko')).toBe('target');
  expect(speechScript('コーヒーをください。', 'ko')).toBe('other');
  expect(speechScript('コーヒーをください。', 'ja')).toBe('target');
  expect(speechScript('May I have a coffee?', 'en')).toBe('target');
  expect(speechScript('Please 커피 한 잔 주세요.', 'en')).toBe('ambiguous');
  expect(speechScript('日曜日', 'ja')).toBe('ambiguous');
  expect(speechScript('OK', 'ko')).toBe('ambiguous');
  expect(speechScript('42', 'en')).toBe('ambiguous');
});
it('hints the target language and preserves the returned transcript for validation', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = init.body as FormData;
    expect(body.get('language')).toBe('en');
    expect(body.get('prompt')).toBeNull();
    expect(body.get('include[]')).toBe('logprobs');
    return Response.json({ text: ' 커피 한 잔 주세요.  ', logprobs: [{ logprob: -4 }] });
  });
  await expect(transcribeReview(config, new File(['audio'], 'a.webm'), 'en')).resolves.toEqual({
    transcript: '커피 한 잔 주세요.',
    confident: false,
  });
});
it('bounds judgment output and rejects invalid judgments rather than recording failure', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.max_completion_tokens).toBe(80);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].content).toContain('"Give me a coffee, please." and "I would like a cup of coffee." are success.');
    expect(body.messages[0].content).toContain('"Give me two coffees, please." and "Give me a tea, please." are failure.');
    expect(body.messages[0].content).toContain('"What day is it?" is success');
    expect(body.messages[0].content).toContain('"What day is tomorrow?" changes the day and is failure.');
    return Response.json({ choices: [{ message: { content: '{"result":"success"}' } }] });
  });
  expect(await judgeSpeech(config, 'Could I have a coffee, please?', 'Give me a coffee, please.', 'en')).toBe('success');
  vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: '{"result":"maybe"}' } }] }));
  await expect(judgeSpeech(config, 'Hello.', 'Hi.', 'en')).rejects.toThrow('provider_unavailable');
});
it('requires the language check before comparing meaning and accepts a wrong-language judgment', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.messages[0].content).toContain('First check that the transcript itself is in the target language.');
    expect(JSON.parse(body.messages[1].content)).toEqual({
      language: 'en',
      answer: 'Could I have a coffee, please?',
      spoken: 'Keopi han jan juseyo.',
    });
    return Response.json({ choices: [{ message: { content: '{"result":"wrong_language"}' } }] });
  });
  await expect(judgeSpeech(config, 'Could I have a coffee, please?', 'Keopi han jan juseyo.', 'en')).resolves.toBe('wrong_language');
});
