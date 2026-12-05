const registry = require('./environments.json');
function validateEnvironment(environment, url) {
  if (!['local', 'development', 'production'].includes(environment)) throw new Error('APP_ENV must be explicit');
  const endpoint = new URL(url);
  if (environment === 'local') {
    if (!['localhost', '127.0.0.1', '10.0.2.2'].includes(endpoint.hostname) && !/^192\.168\./.test(endpoint.hostname) && !/^10\./.test(endpoint.hostname)) throw new Error('Local build must use a local server');
    return { ...registry.development, scheme: 'sayyourway-local', applicationId: 'com.sayyourway.app.local' };
  }
  const selected = registry[environment];
  if (!selected.projectRef || registry.development.projectRef === registry.production.projectRef) throw new Error('Configure two distinct Supabase project references in config/environments.json');
  if (url !== `https://${selected.projectRef}.supabase.co`) throw new Error('Supabase URL does not match build environment');
  return selected;
}
module.exports = { validateEnvironment };
