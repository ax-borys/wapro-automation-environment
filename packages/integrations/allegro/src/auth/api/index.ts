import { isAllegroMocked } from '../../is-mocked';

export const requestDeviceCode = isAllegroMocked
   ? (await import('./device-flow.mock')).requestDeviceCode
   : (await import('./request-device-code')).requestDeviceCode;

export const requestAuthTokens = isAllegroMocked
   ? (await import('./device-flow.mock')).requestAuthTokens
   : (await import('./request-auth-tokens')).requestAuthTokens;
