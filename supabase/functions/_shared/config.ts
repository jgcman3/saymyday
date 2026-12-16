import registry from '../../../config/environments.json' with { type: 'json' };
const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error('server_not_configured');
  return value;
};

/** The only module that reads server secrets. Each Supabase project owns its secrets. */
export function serviceConfig() {
  const environment = required('APP_ENV');
  if (!['local', 'development', 'production'].includes(environment)) throw new Error('server_not_configured');
  const url = required('SUPABASE_URL');
  if (environment === 'local') {
    const hostname = new URL(url).hostname;
    if (!['localhost', '127.0.0.1', 'kong', 'host.docker.internal'].includes(hostname) && !hostname.startsWith('supabase_kong_')) throw new Error('environment_mismatch');
  } else {
    const ref = registry[environment as 'development' | 'production'].projectRef;
    if (!ref || registry.development.projectRef === registry.production.projectRef || url !== `https://${ref}.supabase.co`) throw new Error('environment_mismatch');
  }
  return { environment, url, anonKey: required('SUPABASE_ANON_KEY'), serviceKey: required('SUPABASE_SERVICE_ROLE_KEY') };
}

export function serverConfig(service = serviceConfig()) {
  const provider = required('AI_PROVIDER');
  if (!['fixture', 'openai'].includes(provider)) throw new Error('server_not_configured');
  const fixture = provider === 'fixture';
  if (fixture && service.environment !== 'local') throw new Error('fixture_not_allowed');
  return {
    ...service, fixture,
    apiKey: fixture ? '' : required('AI_API_KEY'),
    translationModel: fixture ? '' : required('AI_TRANSLATION_MODEL'),
    speechModel: Deno.env.get('AI_SPEECH_MODEL') || 'gpt-6-luna',
    transcriptionModel: Deno.env.get('AI_TRANSCRIPTION_MODEL') || 'gpt-transcribe',
    ttsModel: Deno.env.get('AI_TTS_MODEL') || '',
    voice: Deno.env.get('AI_TTS_VOICE') || '',
  };
}

export function appleSignInConfig(environment: string) {
  if (environment !== 'production' && environment !== 'development') return null;
  const teamId = Deno.env.get('APPLE_SIGN_IN_TEAM_ID');
  const keyId = Deno.env.get('APPLE_SIGN_IN_KEY_ID');
  const privateKey = Deno.env.get('APPLE_SIGN_IN_PRIVATE_KEY_B64');
  if (!teamId || !keyId || !privateKey) return null;
  return { clientId: registry[environment].applicationId, teamId, keyId, privateKey };
}
