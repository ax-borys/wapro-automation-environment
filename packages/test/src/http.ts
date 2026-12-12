import { vi } from 'vitest';

export const jsonResponse = (body: unknown, status = 200) =>
   new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
   });

/** The bearer token a request was sent with. */
export const bearer = (request: Request) =>
   request.headers.get('Authorization')?.replace(/^Bearer /, '');

/** An `application/x-www-form-urlencoded` body as an object. */
export const formBody = (body: string) =>
   Object.fromEntries(new URLSearchParams(body));

type Handler = (request: Request) => Response | Promise<Response>;

/**
 * Replaces global fetch. Every request goes through `handler`, and each one is kept
 * (with its body read up front) so tests can assert on what was sent.
 */
export function mockFetch(handler: Handler) {
   const requests: Array<{ request: Request; body: string }> = [];

   const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
         const request = new Request(input, init);
         const body = await request.clone().text();

         requests.push({ request, body });

         return handler(request);
      },
   );

   vi.stubGlobal('fetch', fetchMock);

   return { fetchMock, requests };
}
