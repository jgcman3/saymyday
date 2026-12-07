import { afterEach, expect, it, vi } from 'vitest';
import { startBrowserRecording } from '../apps/mobile/src/lib/browser-recording';

afterEach(() => vi.unstubAllGlobals());
it('releases the microphone when the browser cannot start recording', () => {
  const stop = vi.fn();
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported() { return true; }
    start() { throw new Error('cannot_start'); }
  });
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  expect(() => startBrowserRecording(stream, () => {})).toThrow('cannot_start');
  expect(stop).toHaveBeenCalledOnce();
});
it('waits for final audio data before resolving stop and releases all microphone tracks', async () => {
  const stopTrack = vi.fn();
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported() { return true; }
    state = 'inactive'; mimeType = 'audio/webm';
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(['audio']) }); this.onstop?.(); });
    }
  });
  const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
  const recording = startBrowserRecording(stream, () => {});
  const result = await recording.stop();
  expect(await result.blob.text()).toBe('audio');
  expect(result.blob.type).toBe('audio/webm');
  expect(stopTrack).toHaveBeenCalledOnce();
  URL.revokeObjectURL(result.uri);
});
