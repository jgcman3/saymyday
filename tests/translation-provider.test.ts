import { afterEach, expect, it, vi } from 'vitest';
import { translate } from '../supabase/functions/_shared/provider';
const config = { fixture: false, apiKey: 'test-openai-key', translationModel: 'gpt-6-luna' } as Parameters<typeof translate>[0];
afterEach(() => vi.unstubAllGlobals());

it('sends translation to OpenAI and keeps the first three distinct, valid answers', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-openai-key');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'gpt-6-luna', reasoning_effort: 'none' });
    expect(body.messages[1]).toEqual({ role: 'user', content: '회의를 내일로 미룰까요?' });
    const answers = [
      ' Shall we postpone the meeting until tomorrow? ',
      'SHALL WE POSTPONE THE MEETING UNTIL TOMORROW.',
      null,
      'Could we move the meeting to tomorrow?',
      'How about postponing the meeting until tomorrow?',
      'What if we reschedule the meeting for tomorrow?',
    ];
    return Response.json({ choices: [{ message: { content: JSON.stringify({ answers, note: '', needsClarification: false }) } }] });
  });
  expect(await translate(config, '회의를 내일로 미룰까요?', 'ko', 'en')).toEqual({
    answer: 'Shall we postpone the meeting until tomorrow?',
    alternatives: ['Could we move the meeting to tomorrow?', 'How about postponing the meeting until tomorrow?'],
    note: '',
  });
});
it('accepts a translation with a single natural answer', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ answers: ['Hello.'], note: '', needsClarification: false }) } }] }));
  expect(await translate(config, '안녕하세요.', 'ko', 'en')).toEqual({ answer: 'Hello.', alternatives: [], note: '' });
});
it('requests Simplified Chinese and accepts a Mandarin answer', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { messages } = JSON.parse(init.body as string);
    expect(messages[0].content).toContain('from ko to zh');
    expect(messages[0].content).toContain('Simplified Chinese');
    return Response.json({ choices: [{ message: { content: JSON.stringify({
      answers: ['おはようございます。', '早上好。'], note: '', needsClarification: false,
    }) } }] });
  });
  expect(await translate(config, '좋은 아침이에요.', 'ko', 'zh')).toEqual({ answer: '早上好。', alternatives: [], note: '' });
});
it('rejects missing translation results', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ choices: [] }));
  await expect(translate(config, '안녕', 'ko', 'en')).rejects.toThrow('invalid_translation');
});
it('returns clarification instead of an answer when context is missing', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ answers: [], note: '어떤 의미인지 알려 주세요.', needsClarification: true }) } }] }));
  expect(await translate(config, '그거', 'ko', 'en')).toEqual({ clarification: '어떤 의미인지 알려 주세요.' });
});

it('keeps the right usage guidance when invalid and duplicate options are removed in a single request', async () => {
  const answers = [
    { text: 'ここに座ってもいいですか？', tone: '다른 언어' },
    { text: ' Can I sit here? ', tone: ' 편한 질문 ', description: '옆자리가 비었는지 가볍게 물어요.' },
    { text: 'CAN I SIT HERE!', tone: '중복' },
    { text: 'Would you mind if I sat here?', tone: '조심스러운 질문', description: '상대방이 불편하지 않을지 먼저 살펴요.' },
    { text: 'Is it okay if I sit here?', tone: 123, description: 'x'.repeat(201) },
    { text: 'May I sit here?', tone: '격식 있는 질문' },
  ];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const { messages } = JSON.parse(init.body as string);
    expect(messages[0].content).toContain('native speaker');
    expect(messages[0].content).toContain('own language (ko)');
    return Response.json({ choices: [{ message: { content: JSON.stringify({ answers, note: '', needsClarification: false }) } }] });
  });
  vi.stubGlobal('fetch', fetch);
  expect(await translate(config, '여기 앉아도 될까요?', 'ko', 'en')).toEqual({
    answer: 'Can I sit here?',
    alternatives: ['Would you mind if I sat here?', 'Is it okay if I sit here?'],
    usage: [
      { tone: '편한 질문', description: '옆자리가 비었는지 가볍게 물어요.' },
      { tone: '조심스러운 질문', description: '상대방이 불편하지 않을지 먼저 살펴요.' },
      { tone: '', description: '' },
    ],
    note: '',
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
