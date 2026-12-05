type Store = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> };
/** SecureStore can reject large social-auth sessions. Commit the manifest only after all chunks. */
export function createSecureStorage(store: Store) {
  async function cleanup(key: string, manifest: string | null) {
    if (!manifest) return;
    const { generation, count } = JSON.parse(manifest);
    await Promise.all(Array.from({ length: count }, (_, i) => store.removeItem(`${key}.${generation}.${i}`)));
  }
  return {
    async getItem(key: string) {
      const manifest = await store.getItem(key);
      if (!manifest) return null;
      const { generation, count } = JSON.parse(manifest);
      const parts = await Promise.all(Array.from({ length: count }, (_, i) => store.getItem(`${key}.${generation}.${i}`)));
      return parts.some(p => p === null) ? null : parts.join('');
    },
    async setItem(key: string, value: string) {
      const old = await store.getItem(key);
      const generation = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // 400 UTF-16 units stay below historical 2 KiB native limits even for non-ASCII text.
      const chunks = value.match(/[\s\S]{1,400}/g) ?? [''];
      const manifest = JSON.stringify({ generation, count: chunks.length });
      try {
        for (const [i, chunk] of chunks.entries()) await store.setItem(`${key}.${generation}.${i}`, chunk);
        await store.setItem(key, manifest);
      } catch (error) {
        await cleanup(key, manifest);
        throw error;
      }
      await cleanup(key, old);
    },
    async removeItem(key: string) {
      const manifest = await store.getItem(key);
      await store.removeItem(key);
      await cleanup(key, manifest);
    },
  };
}
