import { isAllegroMocked } from '../is-mocked';

export const obtainAccessToken = isAllegroMocked
   ? (await import('./services/obtain-auth-tokens.mock')).obtainAccessToken
   : (await import('./services/obtain-auth-tokens')).obtainAccessToken;
