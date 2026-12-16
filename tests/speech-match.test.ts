import { afterEach, expect, it, vi } from 'vitest';
import { confidentSpeech, englishPronunciationCandidate, speechKey, speechScript } from '../supabase/functions/_shared/speech-match';
import { judgeSpeech, synthesize, transcribe, transcribeReview, translate } from '../supabase/functions/_shared/provider';
const config = { fixture: false, apiKey: 'test', speechModel: 'gpt-6-luna', translationModel: 'gpt-6-luna', transcriptionModel: 'gpt-4o-mini-transcribe' } as Parameters<typeof judgeSpeech>[0];
const coffee = { source: '커피 한 잔 주세요.', sourceLanguage: 'ko', answer: 'Could I have a coffee, please?', language: 'en' } as const;
const judgment = (fields: object) => Response.json({ choices: [{ message: { content:
  JSON.stringify({ spokenLanguage: 'en', ...fields }),
} }] });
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
  expect(speechScript('请给我一杯咖啡。', 'zh')).toBe('target');
  expect(speechScript('ありがとう。', 'zh')).toBe('other');
  expect(speechScript('OK', 'ko')).toBe('ambiguous');
  expect(speechScript('42', 'en')).toBe('ambiguous');
});
it('accepts a Mandarin paraphrase as a correct Chinese answer', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.response_format.json_schema.schema.properties.spokenLanguage.enum).toContain('zh');
    return judgment({ spokenLanguage: 'zh', comparison: 'same_meaning' });
  });
  await expect(judgeSpeech(config, { ...coffee, language: 'zh', answer: '请给我一杯咖啡。', spoken: '麻烦给我一杯咖啡。' }))
    .resolves.toEqual({ result: 'success' });
});
it('requests Mandarin pronunciation from a text-to-speech model that accepts instructions', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://api.openai.com/v1/audio/speech');
    expect(JSON.parse(init.body as string)).toMatchObject({
      input: '学生。', instructions: 'Speak in standard Mandarin Chinese.',
    });
    return new Response(new Uint8Array([1, 2, 3]));
  });
  const result = await synthesize({ ...config, ttsModel: 'gpt-4o-mini-tts', voice: 'coral' }, '学生。', 'zh');
  expect(result).toMatchObject({ contentType: 'audio/mpeg', extension: 'mp3' });
  expect(result.bytes.byteLength).toBe(3);
});
it('hints the target language and preserves the returned transcript for validation', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = init.body as FormData;
    expect(body.get('language')).toBe('en');
    expect(body.get('prompt')).toContain('including grammar mistakes');
    expect(body.get('include[]')).toBe('logprobs');
    return Response.json({ text: ' 커피 한 잔 주세요.  ', logprobs: [{ logprob: -4 }] });
  });
  await expect(transcribeReview(config, new File(['audio'], 'a.webm'), 'en')).resolves.toEqual({
    transcript: '커피 한 잔 주세요.',
    confident: false,
  });
});
it('transcribes in the source language and requests answers in the learning language', async () => {
  const source = 'Good morning.';
  const answer = '좋은 아침이에요.';
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/transcriptions')) {
      const body = init.body as FormData;
      expect(body.get('language')).toBe('en');
      expect(body.get('prompt')).toContain('as spoken');
      return Response.json({ text: source });
    }
    const { messages } = JSON.parse(init.body as string);
    expect(messages[0].content).toContain('from en to ko');
    expect(messages[1].content).toBe(source);
    return Response.json({ choices: [{ message: { content: JSON.stringify({
      answers: ['おはようございます。', answer], note: '', needsClarification: false,
    }) } }] });
  });
  const original = await transcribe(config, new File(['audio'], 'a.webm'), 'en');
  expect(original).toBe(source);
  expect(speechScript(answer, 'en')).toBe('other');
  await expect(translate(config, original, 'en', 'ko')).resolves.toEqual({ answer, alternatives: [], note: '' });
});
it('bounds judgment output and rejects invalid judgments rather than recording failure', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.max_completion_tokens).toBe(320);
    expect(body.reasoning_effort).toBe('none');
    expect(body.temperature).toBe(0);
    expect(body.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } });
    expect(body.messages[0].content).toContain('문법이 맞고 그 상황에서 통하는 회화 표현이어야 정답');
    expect(body.response_format.json_schema.schema.properties.comparison.enum).toEqual([
      'same_meaning', 'grammar_error', 'usage_error', 'missing_detail', 'changed_detail', 'unclear_transcript',
    ]);
    return judgment({ comparison: 'same_meaning' });
  });
  expect(await judgeSpeech(config, { ...coffee, spoken: 'Give me a coffee, please.' })).toEqual({ result: 'success' });
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'maybe' }));
  await expect(judgeSpeech(config, { ...coffee, spoken: 'Hello.' })).rejects.toThrow('provider_unavailable');
});
it('explains a changed detail using actual excerpts in the expected and spoken order', async () => {
  const spoken = 'Give me two coffees, please.';
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(JSON.parse(body.messages.at(-1).content)).toEqual({ ...coffee, spoken });
    return judgment({ comparison: 'changed_detail', expected: '한 잔', heard: 'two coffees' });
  });
  await expect(judgeSpeech(config, { ...coffee, spoken }))
    .resolves.toEqual({ result: 'failure', explanation: '‘한 잔’에 해당하는 부분에 ‘two coffees’ 표현이 나왔어요.' });
});
it('names a missing condition without attributing a different condition to the learner', async () => {
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'missing_detail', expected: '따뜻한', heard: null }));
  await expect(judgeSpeech(config, { ...coffee, source: '따뜻한 물 주세요.', answer: 'Warm water, please.', spoken: 'Water, please.' }))
    .resolves.toEqual({ result: 'failure', explanation: '‘따뜻한’에 해당하는 내용이 답변에 빠졌어요.' });
});
it('explains a missing detail in the learner’s own language', async () => {
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'missing_detail', expected: 'warm', heard: null }));
  await expect(judgeSpeech(config, { source: 'ماء دافئ، من فضلك.', sourceLanguage: 'ar', language: 'en',
    answer: 'Warm water, please.', spoken: 'Water, please.' }))
    .resolves.toEqual({ result: 'failure', explanation: 'لم تتضمن إجابتك التفصيل «warm».' });
});
it.each([
  { comparison: 'changed_detail', expected: 'two coffees', heard: '한 잔' },
  { comparison: 'changed_detail', expected: '한 잔', heard: 'three coffees' },
  { comparison: 'changed_detail', expected: 'coffee', heard: 'Coffee' },
  { comparison: 'missing_detail', expected: 'coffee', heard: null },
])('retries when the reported difference cannot be supported by the actual text (%o)', async difference => {
  vi.stubGlobal('fetch', async () => judgment(difference));
  await expect(judgeSpeech(config, { ...coffee, spoken: 'Coffee, please.' })).resolves.toEqual({ result: 'retry', reason: 'unconfirmed_meaning' });
});
it('uses the detected language even if the model found the same meaning', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    expect(body.messages[0].content).toContain('로마자로 적은 한국어와 일본어는 각각 한국어와 일본어입니다.');
    expect(JSON.parse(body.messages.at(-1).content)).toEqual({ ...coffee, spoken: 'Keopi han jan juseyo.' });
    return judgment({ spokenLanguage: 'ko', comparison: 'same_meaning' });
  });
  await expect(judgeSpeech(config, { ...coffee, spoken: 'Keopi han jan juseyo.' })).resolves.toEqual({ result: 'wrong_language' });
});
it('distinguishes uncertain transcription from a clear change in meaning', async () => {
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'unclear_transcript' }));
  await expect(judgeSpeech(config, { ...coffee, source: '내일 다시 연락할게요.', answer: "I'll get in touch again tomorrow.",
    spoken: 'Uh… I… th…' })).resolves.toEqual({ result: 'retry', reason: 'unclear_transcript' });
});
it('proposes a single close-sounding English word while preserving every other word', () => {
  expect(englishPronunciationCandidate('Can I put my bag here?', 'Can I put this back there?'))
    .toEqual({ transcript: 'Can I put this bag there?', word: 'bag' });
  expect(englishPronunciationCandidate('Call me a cab.', 'Can you call me a cap?'))
    .toEqual({ transcript: 'Can you call me a cab?', word: 'cab' });
  expect(englishPronunciationCandidate('Put the bag and the cap here.', 'Put the back and the cab here?')).toBeUndefined();
  expect(englishPronunciationCandidate('One coffee, please.', 'Two coffees, please.')).toBeUndefined();
  expect(englishPronunciationCandidate('Can I put my bag here?', 'Can I put my bag back here?')).toBeUndefined();
});

it('recognizes a similar pronunciation when its candidate conveys the full intended meaning', async () => {
  const placement = { ...coffee, source: '이 자리에 가방을 놓아도 될까요?', answer: 'Is it okay if I leave my bag here?' };
  const spoken = 'Can I put this back here?';
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { messages, response_format: format } = JSON.parse(init.body as string);
    expect(JSON.parse(messages.at(-1).content)).toEqual({ ...placement, spoken, pronunciationCandidate: 'Can I put this bag here?' });
    expect(format.json_schema.schema.properties.candidateCorrect.type).toBe('boolean');
    return judgment({ comparison: 'changed_detail', expected: 'my bag', heard: 'this back', candidateCorrect: true });
  });
  await expect(judgeSpeech(config, { ...placement, spoken })).resolves.toEqual({
    result: 'success', pronunciation: { word: 'bag', transcript: 'Can I put this bag here?' },
  });
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'same_meaning' }));
  await expect(judgeSpeech(config, { ...placement, spoken: 'Can I put this bag here?' })).resolves.toEqual({ result: 'success' });
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'changed_detail', expected: 'here', heard: 'there' }));
  await expect(judgeSpeech(config, { ...placement, spoken: 'Can I put this back there?' })).resolves.toMatchObject({ result: 'failure' });
});

it('fails a grammar error even when the supplied pronunciation candidate exactly matches the reference', async () => {
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'grammar_error', expected: 'Can I put', heard: 'Can I puts', candidateCorrect: false }));
  const result = await judgeSpeech(config, { ...coffee, source: '여기에 가방을 놓아도 될까요?',
    answer: 'Can I puts this bag here?', spoken: 'Can I puts this back here?' });
  expect(result).toMatchObject({ result: 'failure', reason: 'grammar' });
});

it('fails an incorrect expression in context even when the intended meaning can be guessed', async () => {
  vi.stubGlobal('fetch', async () => judgment({ comparison: 'usage_error', expected: 'Please make it mild.', heard: "Don't be spicy." }));
  const result = await judgeSpeech(config, { ...coffee, source: '맵지 않게 해 주세요.',
    answer: 'Could you make it mild, please?', spoken: "Don't be spicy." });
  expect(result).toMatchObject({ result: 'failure', reason: 'usage' });
});
