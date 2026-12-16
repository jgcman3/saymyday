import { beforeEach, expect, it, vi } from 'vitest';
import { answerAudio, clearAnswerAudio } from '../apps/mobile/src/lib/answer-audio';

const { files, api, download } = vi.hoisted(() => ({
  files: new Map<string, number>(),
  api: vi.fn(),
  download: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('../apps/mobile/src/lib/supabase', () => ({ api, cardAudioUrl: (path: string) => path }));
vi.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(...parts: string[]) { this.uri = parts.join('/'); }
    get exists() { return true; }
    get size() { return 1; }
    create() {}
    delete() { for (const key of files.keys()) if (key.startsWith(this.uri + '/')) files.delete(key); }
  }
  class File {
    uri: string;
    constructor(dir: Directory, name: string) { this.uri = dir.uri + '/' + name; }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri) ?? 0; }
    delete() { files.delete(this.uri); }
    moveSync(dest: File) { files.set(dest.uri, this.size); this.delete(); this.uri = dest.uri; }
    static downloadFileAsync = download;
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});

const url = 'https://example.test/storage/card-audio/test.wav?token=short-lived';
beforeEach(() => {
  files.clear();
  api.mockReset().mockResolvedValue({ url });
  download.mockReset().mockImplementation(async (_url, file) => files.set(file.uri, 1024));
});

it('downloads once per account and immutable card, then replays a device file without API or signed URL', async () => {
  const first = answerAudio('a', 'card');
  expect(answerAudio('a', 'card')).toBe(first);
  expect(await first).toBe('cache/answer-audio/a/card.wav');
  expect(await answerAudio('a', 'card')).toBe(await first);
  expect(api).toHaveBeenCalledExactlyOnceWith({ action: 'listen', cardId: 'card', trackExposure: false });
  expect(download).toHaveBeenCalledTimes(1);
  await answerAudio('b', 'card');
  expect(download).toHaveBeenCalledTimes(2);
  await answerAudio('a', 'other');
  clearAnswerAudio('a', 'card');
  expect([...files.keys()].sort()).toEqual(['cache/answer-audio/a/other.wav', 'cache/answer-audio/b/card.wav']);
  clearAnswerAudio('a');
  expect([...files.keys()]).toEqual(['cache/answer-audio/b/card.wav']);
});

it('never caches pending results or partial downloads and recovers after eviction', async () => {
  api.mockResolvedValueOnce({ pending: true });
  expect(await answerAudio('a', 'card')).toBeUndefined();
  download.mockImplementationOnce(async (_url, file) => { files.set(file.uri, 5); throw Error('full'); });
  expect(await answerAudio('a', 'card')).toBe(url);
  expect(files.size).toBe(0);
  api.mockResolvedValue({ url: 'https://example.test/voice.mp3?token=test' });
  expect(await answerAudio('a', 'card')).toMatch(/card\.mp3$/);
  files.clear();
  expect(await answerAudio('a', 'card')).toMatch(/card\.mp3$/);
  expect(download).toHaveBeenCalledTimes(3);
});

it('discards audio arriving after consent withdrawal or sign-out', async () => {
  download.mockImplementationOnce(async (_url, file) => {
    clearAnswerAudio('a');
    files.set(file.uri, 1000);
  });
  expect(await answerAudio('a', 'card')).toBeUndefined();
  expect(files.size).toBe(0);
});
