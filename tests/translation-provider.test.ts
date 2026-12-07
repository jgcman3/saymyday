import { afterEach, expect, it, vi } from 'vitest';
import { translate } from '../supabase/functions/_shared/provider';
const config = { fixture: false, apiKey: 'test-openai-key', translationModel: 'gpt-4o-mini' } as Parameters<typeof translate>[0];
afterEach(() => vi.unstubAllGlobals());

it('sends translation to OpenAI and normalizes the answer', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-openai-key');
    const body = JSON.parse(init.body as string);
    expect(body.messages[1]).toEqual({ role: 'user', content: '회의를 내일로 미룰까요?' });
    return Response.json({ choices: [{ message: { content: JSON.stringify({ answer: ' Shall we postpone the meeting until tomorrow? ', note: '', needsClarification: false }) } }] });
  });
  expect(await translate(config, '회의를 내일로 미룰까요?', 'ko', 'en')).toEqual({ answer: 'Shall we postpone the meeting until tomorrow?', note: '' });
});
it('rejects missing translation results', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ choices: [] }));
  await expect(translate(config, '안녕', 'ko', 'en')).rejects.toThrow('invalid_translation');
});
it('returns clarification instead of an answer when context is missing', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ answer: '', note: '어떤 의미인지 알려 주세요.', needsClarification: true }) } }] }));
  expect(await translate(config, '그거', 'ko', 'en')).toEqual({ clarification: '어떤 의미인지 알려 주세요.' });
});
