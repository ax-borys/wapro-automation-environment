// Only 'true' turns it on: Boolean('false') would be true as well.
const mockingServiceMode = process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';

export const obtainAccessToken = mockingServiceMode
   ? (await import('./services/obtain-auth-tokens.mock')).obtainAccessToken
   : (await import('./services/obtain-auth-tokens')).obtainAccessToken;
