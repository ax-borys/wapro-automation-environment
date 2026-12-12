// Only 'true' turns it on: Boolean('false') would be true as well.
const mockingServiceMode = process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';

export const requestDeviceCode = mockingServiceMode
   ? (await import('./device-flow.mock')).requestDeviceCode
   : (await import('./request-device-code')).requestDeviceCode;

export const requestAuthTokens = mockingServiceMode
   ? (await import('./device-flow.mock')).requestAuthTokens
   : (await import('./request-auth-tokens')).requestAuthTokens;
