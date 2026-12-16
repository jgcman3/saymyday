import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { speechAudioKey, synthesize } from '../supabase/functions/_shared/provider';

const connection = vi.hoisted(() => ({
  messages: [] as unknown[],
  status: 'completed',
  closed: vi.fn(),
}));
vi.mock('ws', () => ({
  default: class extends EventEmitter {
    constructor() {
      super();
      queueMicrotask(() => this.receive({ type: 'session.created' }));
    }
    receive(event: object) { this.emit('message', JSON.stringify(event)); }
    send(message: string) {
      connection.messages.push(JSON.parse(message));
      this.receive({ type: 'response.output_audio.delta', delta: 'AQI=' });
      this.receive({ type: 'response.output_audio.delta', delta: 'AwQ=' });
      this.receive({ type: 'response.done', response: { status: connection.status } });
    }
    close() { connection.closed('closed'); }
    terminate() { connection.closed('terminated'); }
  },
}));

const config = {
  fixture: false, apiKey: 'key', ttsModel: 'gpt-realtime-2.1-mini', voice: 'alloy',
} as Parameters<typeof synthesize>[0];

it('fills a WAV file with the audio returned by a complete Realtime response', async () => {
  connection.status = 'completed';
  const answer = '请问这个座位有人吗？';
  const result = await synthesize(config, answer, 'zh');
  expect(result).toMatchObject({ extension: 'wav', contentType: 'audio/wav' });
  expect(connection.messages.at(-1)).toMatchObject({
    type: 'response.create',
    response: {
      instructions: expect.stringContaining('standard Mandarin Chinese'),
      input: [{ content: [{ type: 'input_text', text: answer }] }],
    },
  });
  expect(new TextDecoder().decode(new Uint8Array(result.bytes, 0, 4))).toBe('RIFF');
  expect(new DataView(result.bytes).getUint32(24, true)).toBe(24000);
  expect(new DataView(result.bytes).getUint32(40, true)).toBe(4);
  expect([...new Uint8Array(result.bytes, 44)]).toEqual([1, 2, 3, 4]);
  expect(connection.closed).toHaveBeenLastCalledWith('closed');
});

it('never returns partial audio from an incomplete response', async () => {
  connection.status = 'incomplete';
  await expect(synthesize(config, 'Good morning.', 'en')).rejects.toThrow('provider_unavailable');
  expect(connection.closed).toHaveBeenLastCalledWith('terminated');
});

it('separates cached audio by model, voice and language', async () => {
  const key = await speechAudioKey(config, 'OK.', 'en');
  expect(await speechAudioKey(config, 'OK.', 'en')).toBe(key);
  expect(await speechAudioKey(config, 'OK.', 'ja')).not.toBe(key);
  expect(await speechAudioKey({ ...config, voice: 'coral' }, 'OK.', 'en')).not.toBe(key);
  expect(await speechAudioKey({ ...config, ttsModel: 'gpt-4o-mini-tts' }, 'OK.', 'en')).not.toBe(key);
});
