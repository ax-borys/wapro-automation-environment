import type { User } from '../../store/store';
import { loginOfTokens } from './jwt';

/** The seller an account belongs to, or null when it never had one. */
export const sellerOf = ({
   allegroLogin,
   accessToken,
   refreshToken,
}: User): string | null =>
   // Accounts stored before the login was kept still have it in their tokens.
   allegroLogin ?? loginOfTokens(accessToken, refreshToken);
