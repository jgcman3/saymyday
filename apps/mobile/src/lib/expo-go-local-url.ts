export function expoGoLocalUrl(apiUrl: string, metroHost?: string): string {
  if (!metroHost) return apiUrl;

  const api = new URL(apiUrl);
  if (api.hostname !== 'localhost' && api.hostname !== '127.0.0.1') return apiUrl;

  // Use only the private LAN host serving the local bundle. Expo tunnels can have public hostnames.
  try {
    const metro = new URL(metroHost.includes('://') ? metroHost : `http://${metroHost}`);
    const octets = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(metro.hostname);
    if (!octets) return apiUrl;
    const first = Number(octets[1]);
    const second = Number(octets[2]);
    if (first === 10 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31)) {
      api.hostname = metro.hostname;
      return api.toString().replace(/\/$/, '');
    }
  } catch { /* Ignore an invalid Metro host. */ }
  return apiUrl;
}
