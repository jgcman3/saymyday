import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { api, cardAudioUrl } from './supabase';

// Saved variants have immutable answers and UUIDs. Keep private recordings out
// of the document/backup directory, and never persist a signed storage URL.
const maxBytes = 64 * 1024 * 1024;
const webFiles = new Map<string, string>();
const downloads = new Map<string, Promise<string | undefined>>();
const formats = ['wav', 'mp3'] as const;

function folder(owner: string) {
  return new Directory(Paths.cache, 'answer-audio', owner);
}

function trimCache(dir: Directory, keep: string) {
  try {
    let size = dir.size ?? 0;
    if (size <= maxBytes) return;
    const files = dir.list().filter((f): f is File => f instanceof File && f.uri !== keep && !f.name.endsWith('.part'))
      .map(file => ({ file, info: file.info() }))
      .sort((a, b) => (a.info.modificationTime ?? 0) - (b.info.modificationTime ?? 0));
    for (const { file, info } of files) {
      if (size <= maxBytes * 0.8) break;
      file.delete();
      size -= info.size ?? 0;
    }
  } catch { /* The OS can evict cache files independently. */ }
}

function removeWebFile(key: string) {
  const uri = webFiles.get(key);
  if (uri) URL.revokeObjectURL(uri);
  webFiles.delete(key);
}

export function clearAnswerAudio(owner: string, id?: string) {
  const prefix = owner + '/';
  for (const key of downloads.keys()) {
    if (id ? key === prefix + id : key.startsWith(prefix)) downloads.delete(key);
  }
  if (Platform.OS === 'web') {
    for (const key of webFiles.keys()) {
      if (id ? key === prefix + id : key.startsWith(prefix)) removeWebFile(key);
    }
    return;
  }
  try {
    const dir = folder(owner);
    if (!dir.exists) return;
    if (!id) { dir.delete(); return; }
    for (const format of formats) {
      const file = new File(dir, id + '.' + format);
      if (file.exists) file.delete();
    }
  } catch { /* A missing cache must not block deletion or logout. */ }
}

export function answerAudio(owner: string, id: string): Promise<string | undefined> {
  const key = owner + '/' + id;
  const pending = downloads.get(key);
  if (pending) return pending;
  const active = () => downloads.get(key) === request;
  const request: Promise<string | undefined> = resolveAudio(key, owner, id, active).finally(() => {
    if (active()) downloads.delete(key);
  });
  downloads.set(key, request);
  return request;
}

async function resolveAudio(key: string, owner: string, id: string, active: () => boolean) {
  if (Platform.OS === 'web') {
    const cached = webFiles.get(key);
    if (cached) return cached;
  } else {
    try {
      for (const format of formats) {
        const file = new File(folder(owner), id + '.' + format);
        if (file.exists && file.size > 44) return file.uri;
      }
    } catch { /* Fall back to the server if the cache is inaccessible. */ }
  }

  // Review exposure is recorded separately on playback, including cache hits.
  const result = await api<{ pending?: boolean; url?: string }>({ action: 'listen', cardId: id, trackExposure: false });
  if (!active() || result.pending || !result.url) return;
  const remote = cardAudioUrl(result.url);
  let temp: File | undefined;
  try {
    if (Platform.OS === 'web') {
      const response = await fetch(remote);
      if (!response.ok) throw new Error('audio_download_failed');
      const blob = await response.blob();
      if (!active()) return;
      if (blob.size <= 44) throw new Error('invalid_audio');
      const uri = URL.createObjectURL(blob);
      webFiles.set(key, uri);
      if (webFiles.size > 32) removeWebFile(webFiles.keys().next().value!);
      return uri;
    }
    const dir = folder(owner);
    dir.create({ idempotent: true, intermediates: true });
    const format = new URL(remote).pathname.endsWith('.mp3') ? 'mp3' : 'wav';
    const file = new File(dir, id + '.' + format);
    temp = new File(dir, id + '-' + Date.now() + '.part');
    await File.downloadFileAsync(remote, temp);
    if (!active()) return;
    if (temp.size <= 44) throw new Error('invalid_audio');
    temp.moveSync(file, { overwrite: true });
    temp = undefined;
    setTimeout(() => trimCache(dir, file.uri), 500);
    return file.uri;
  } catch {
    // Storage pressure must not make the first listen fail.
    return active() ? remote : undefined;
  } finally {
    try { if (temp?.exists) temp.delete(); } catch { /* Already removed. */ }
  }
}
