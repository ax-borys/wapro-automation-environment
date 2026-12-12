import type { User } from '../../store/store';
import { store } from '../../store/store';
import type { AllegroApiRefreshTokenResponse } from '../api/request-auth-tokens';
import { decodeAllegroToken } from './jwt';

/** Stores freshly issued tokens and clears any earlier authorization problem. */
export function saveTokens(
   userName: User['name'],
   tokens: Pick<
      AllegroApiRefreshTokenResponse,
      'access_token' | 'refresh_token'
   >,
) {
   const state = store.getState();
   const login =
      decodeAllegroToken(tokens.access_token)?.user_name ??
      decodeAllegroToken(tokens.refresh_token)?.user_name ??
      state.getUserByName(userName)?.allegroLogin ??
      null;

   state.setAccessToken(userName, tokens.access_token);
   state.setRefreshToken(userName, tokens.refresh_token);
   state.setAllegroLogin(userName, login);
   state.setAuthProblem(userName, null);
}
