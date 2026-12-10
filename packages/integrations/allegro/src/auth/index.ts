const mockingServiceMode = Boolean(process.env.ALLEGRO_MOCKING_SERVICE_MODE);

export const obtainAccessToken = mockingServiceMode
   ? (await import('./services/obtain-auth-tokens.mock')).obtainAccessToken
   : (await import('./services/obtain-auth-tokens')).obtainAccessToken;
