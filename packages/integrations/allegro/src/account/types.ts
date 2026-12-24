import type { AuthProblem } from '../store/store';

export type AllegroAccountStatus =
   /** Has tokens Allegro accepts; orders are pulled. */
   | 'CONNECTED'
   /** Waiting for the seller to confirm the code on allegro.pl. */
   | 'AUTHORIZATION_PENDING'
   /** Can't get tokens any more; must be connected again. */
   | 'REAUTHORIZATION_REQUIRED';

export type AllegroAccountProblem =
   | AuthProblem
   /** Tokens expired by date (the refresh token lives about 3 months). */
   | 'TOKENS_EXPIRED'
   /** Never authorized and no code is waiting. */
   | 'NOT_AUTHORIZED';

/** What the seller needs to confirm on allegro.pl. */
export type AllegroAuthorization = {
   userCode: string;
   verificationUri: string;
   verificationUriComplete: string;
   expiresAt: string | null;
   /** Seconds to wait between status checks. */
   interval: number;
};

type AllegroAccountBase = {
   name: string;
   /** Seller the account is linked to (the tokens' `user_name` claim), once known. */
   allegroLogin: string | null;
   /** ISO date until which the account stays connected without the seller. */
   connectedUntil: string | null;
};

/** `authorization` is set only while pending, `problem` only when reauthorization is required. */
export type AllegroAccount = AllegroAccountBase &
   (
      | { status: 'CONNECTED'; authorization: null; problem: null }
      | {
           status: 'AUTHORIZATION_PENDING';
           authorization: AllegroAuthorization;
           problem: null;
        }
      | {
           status: 'REAUTHORIZATION_REQUIRED';
           authorization: null;
           /** Why the account must be connected again. */
           problem: AllegroAccountProblem;
        }
   );

/** What one check of an account's code found out. */
export type CheckedAuthorization = {
   account: AllegroAccount;
   /**
    * This check connected the account: its own seller approved the code. A
    * CONNECTED account may only have its old tokens still.
    */
   approved: boolean;
};
