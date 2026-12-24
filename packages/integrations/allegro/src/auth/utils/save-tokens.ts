import type { User } from '../../store/store';
import { store } from '../../store/store';
import type { AllegroApiRefreshTokenResponse } from '../api/request-auth-tokens';
import { loginOfTokens } from './jwt';
import { sellerOf } from './seller-of';

/** Stores freshly issued tokens and clears any earlier authorization problem. */
export function saveTokens(
   userName: User['name'],
   tokens: Pick<
      AllegroApiRefreshTokenResponse,
      'access_token' | 'refresh_token'
   >,
) {
   const state = store.getState();
   const user = state.getUserByName(userName);
   const login =
      loginOfTokens(tokens.access_token, tokens.refresh_token) ??
      (user ? sellerOf(user) : null);

   state.setAccessToken(userName, tokens.access_token);
   state.setRefreshToken(userName, tokens.refresh_token);
   state.setAllegroLogin(userName, login);
   state.setAuthProblem(userName, null);
}
