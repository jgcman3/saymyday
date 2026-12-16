import { afterEach, expect, it, vi } from 'vitest';
import { transcribe, transcribeReview } from '../supabase/functions/_shared/provider';
import { readAudioUpload } from '../supabase/functions/_shared/audio-upload';

const config = { fixture: false, apiKey: 'test', transcriptionModel: 'gpt-transcribe' } as Parameters<typeof transcribe>[0];
const audio = new File([new Uint8Array(128)], 'speech.webm', { type: 'audio/webm' });
afterEach(() => vi.unstubAllGlobals());

it('sends audio and the account language to the provider, returning normalized original text', async () => {
  let sent: FormData | undefined;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    sent = init.body as FormData;
    return Response.json({ text: '  커피 한 잔 주세요.  ', languages: [{ code: 'ko' }] });
  });
  expect(await transcribe(config, audio, 'ko')).toBe('커피 한 잔 주세요.');
  expect(sent?.get('languages[]')).toBe('ko');
  expect(sent?.has('language')).toBe(false);
  expect(sent?.get('file')).toBeInstanceOf(File);
});
it('does not fabricate speech in fixture mode or accept an empty transcript', async () => {
  await expect(transcribe({ ...config, fixture: true }, audio, 'ko')).rejects.toThrow('stt_not_configured');
  vi.stubGlobal('fetch', async () => Response.json({ text: '  ' }));
  await expect(transcribe(config, audio, 'ko')).rejects.toThrow('speech_not_recognized');
});
it('uses reliable language detection for review while leaving the transcript unchanged for grading', async () => {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = init.body as FormData;
    expect(body.get('languages[]')).toBe('en');
    expect(body.has('include[]')).toBe(false);
    return Response.json({ text: 'Can I put this back here?', languages: [{ code: 'en' }] });
  });
  await expect(transcribeReview(config, audio, 'en')).resolves.toEqual({
    transcript: 'Can I put this back here?', confident: true,
  });
});
it('retries when the provider returned text without reliably detecting speech', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ text: 'You.', languages: [] }));
  await expect(transcribeReview(config, audio, 'en')).rejects.toThrow('speech_not_recognized');
});
it('accepts multipart recording and rejects non-audio, oversized bodies, and invalid duration', async () => {
  const request = (file: File, duration = '1200') => {
    const data = new FormData(); data.set('audio', file); data.set('durationMs', duration);
    return new Request('http://localhost', { method: 'POST', body: data });
  };
  expect((await readAudioUpload(request(audio))).audio.type).toBe('audio/webm');
  await expect(readAudioUpload(request(new File(['text'], 'x.txt', { type: 'text/plain' })))).rejects.toThrow('invalid_audio');
  await expect(readAudioUpload(request(audio, 'NaN'))).rejects.toThrow('invalid_audio');
  await expect(readAudioUpload(request(audio, '31000'))).rejects.toThrow('invalid_audio');
  await expect(readAudioUpload(request(new File([new Uint8Array(2_100_000)], 'x.webm', { type: 'audio/webm' })))).rejects.toThrow('invalid_audio');
});
