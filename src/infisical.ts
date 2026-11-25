/**
 * Reads one Infisical folder (default `/partner-demo`) with a machine identity (Universal Auth),
 * the same way Predyx services do. Environment slug: INFISICAL_ENVIRONMENT, else from DEPLOY_ENV
 * (test -> dev, prod -> prod), else `local`.
 */
export async function loadInfisicalSecrets(env: NodeJS.ProcessEnv): Promise<Record<string, string>> {
  const need = ['INFISICAL_CLIENT_ID', 'INFISICAL_CLIENT_SECRET', 'INFISICAL_PROJECT_ID'].filter((k) => !env[k]?.trim());
  if (need.length) throw new Error(`SECRETS_PROVIDER=infisical needs ${need.join(', ')}`);
  const site = (env.INFISICAL_SITE_URL || 'https://app.infisical.com').replace(/\/$/, '');
  const slug = env.INFISICAL_ENVIRONMENT?.trim() || ({ test: 'dev', prod: 'prod' } as Record<string, string>)[String(env.DEPLOY_ENV)] || 'local';
  const path = env.INFISICAL_SECRET_PATH?.trim() || '/partner-demo';

  const login = await fetch(`${site}/api/v1/auth/universal-auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: env.INFISICAL_CLIENT_ID, clientSecret: env.INFISICAL_CLIENT_SECRET }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!login.ok) throw new Error(`Infisical login failed (${login.status})`);
  const { accessToken, token } = (await login.json()) as { accessToken?: string; token?: string };
  const bearer = accessToken ?? token;
  if (!bearer) throw new Error('Infisical login returned no token');

  const params = new URLSearchParams({ workspaceId: String(env.INFISICAL_PROJECT_ID).trim(), environment: slug, secretPath: path, recursive: 'false' });
  const res = await fetch(`${site}/api/v3/secrets/raw?${params}`, { headers: { Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Infisical read of ${path} (${slug}) failed (${res.status})`);
  const body = (await res.json()) as { secrets?: Array<{ secretKey?: string; secretValue?: string }> };
  const out: Record<string, string> = {};
  for (const s of body.secrets ?? []) if (s.secretKey && s.secretValue != null) out[s.secretKey] = String(s.secretValue);
  return out;
}
