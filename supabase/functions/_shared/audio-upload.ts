/** Bound the body while reading it, including requests without Content-Length. */
export async function readAudioUpload(req: Request) {
  const maxBytes = 2_097_152;
  const reader = req.body?.getReader();
  if (!reader) throw new Error('invalid_audio');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new Error('invalid_audio'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const data = await new Response(bytes, { headers: { 'Content-Type': req.headers.get('Content-Type') ?? '' } }).formData();
  const audio = data.get('audio');
  const duration = Number(data.get('durationMs'));
  const types = ['audio/webm', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/ogg', 'audio/wav', 'audio/mpeg'];
  if (!(audio instanceof File) || !audio.size || !types.includes(audio.type.split(';')[0]) || !Number.isFinite(duration) || duration < 300 || duration > 30_000) throw new Error('invalid_audio');
  return { audio, action: data.get('action'), cardId: data.get('cardId') };
}
