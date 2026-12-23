import { wait } from '../utils/wait';

/**
 * How many requests to send at once for one account. Allegro refuses too many
 * without saying how many that is, and allows 50 a second for parcels.
 */
export const REQUESTS_AT_ONCE = 5;

const TOO_MANY_REQUESTS = 429;

/** Allegro blocks the whole app, not one account, for a minute. */
const BLOCK_MS = 60_000;

/** Without it a hanging Allegro would hold up syncing for minutes. */
const ANSWER_WITHIN_MS = 30_000;

/** Shared by all accounts and requests, because they share the Client ID. */
let blockedUntil = 0;

async function waitWhileBlocked(): Promise<void> {
   const left = blockedUntil - Date.now();

   if (left > 0) {
      await wait(left);
   }
}

/** fetch() that gives up when the whole answer isn't there in time. */
export const fetchInTime = (request: Request): Promise<Response> =>
   fetch(request, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });

async function send(request: Request): Promise<Response> {
   await waitWhileBlocked();

   const response = await fetchInTime(request);

   if (response.status === TOO_MANY_REQUESTS) {
      blockedUntil = Date.now() + BLOCK_MS;
   }

   return response;
}

/**
 * fetch() for Allegro's REST API. After a 429 every request waits until the
 * block is over, and the refused one is sent once more. A second 429 is
 * returned: whoever asked should stop and try again later.
 */
export async function fetchWithinLimit(request: Request): Promise<Response> {
   // Sending uses up the body, so the first try gets a copy.
   const response = await send(request.clone());

   return response.status === TOO_MANY_REQUESTS ? send(request) : response;
}
