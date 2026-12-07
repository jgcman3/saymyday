export function startBrowserRecording(stream: MediaStream, onError: () => void) {
  const release = () => stream.getTracks().forEach(track => track.stop());
  try {
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
    const media = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 64000 });
    const chunks: Blob[] = [];
    media.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise<{ uri: string; blob: Blob }>((resolve, reject) => {
      media.onstop = () => {
        release();
        const blob = new Blob(chunks, { type: media.mimeType });
        resolve({ uri: URL.createObjectURL(blob), blob });
      };
      media.onerror = () => { release(); reject(new Error('recording_failed')); };
    });
    // Device errors can arrive before the user releases the button.
    void stopped.catch(onError);
    media.start();
    return { stop: () => { if (media.state !== 'inactive') media.stop(); return stopped; } };
  } catch (error) { release(); throw error; }
}
