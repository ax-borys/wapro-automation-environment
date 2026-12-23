import assert from 'node:assert';
import type { GenericSchema, InferOutput } from 'valibot';
import * as v from 'valibot';
import { statusToCode } from '@wae/error';
import { AllegroError, contractMismatch } from '../error/';
import { fetchInTime, fetchWithinLimit } from './rate-limit';

type Body = { isJson: true; value: unknown } | { isJson: false; value: string };

async function readBody(response: Response): Promise<Body> {
   const text = await response.text();

   try {
      return { isJson: true, value: JSON.parse(text) };
   } catch {
      return { isJson: false, value: text };
   }
}

// A field of the wrong type is dropped instead of failing the whole body.
const optionalText = v.fallback(v.optional(v.string()), undefined);

const allegroErrorBodySchema = v.object({
   error: optionalText,
   error_description: optionalText,
   errors: v.fallback(
      v.optional(
         v.array(
            v.fallback(
               v.object({
                  userMessage: optionalText,
                  message: optionalText,
                  code: optionalText,
               }),
               {},
            ),
         ),
      ),
      undefined,
   ),
});

/**
 * A short message from an Allegro error body. The auth endpoints answer with
 * `{ error, error_description }`, the REST API with `{ errors: [{ code, message, userMessage }] }`.
 */
export function describeAllegroError(status: number, body: unknown): string {
   const parsed = v.safeParse(allegroErrorBodySchema, body);

   if (parsed.success) {
      const { error, error_description: description, errors } = parsed.output;

      if (error) {
         return description ? `${error}: ${description}` : error;
      }

      const first = errors?.[0];
      const text = first?.userMessage || first?.message || first?.code;

      if (text) {
         return text;
      }
   }

   return `Allegro answered with status ${status}.`;
}

/** Signing in is another host, and a person waits for it: no pause there. */
const isRestApi = (request: Request) =>
   new URL(request.url).hostname === 'api.allegro.pl';

/** Sends the request, and turns an error status into an AllegroError. */
async function send(
   errorSchema: GenericSchema,
   request: Request,
   message: string,
): Promise<{ status: number; body: Body }> {
   let response: Response;
   let body: Body;

   try {
      response = await (isRestApi(request)
         ? fetchWithinLimit(request)
         : fetchInTime(request));
      body = await readBody(response);
   } catch (error) {
      throw new AllegroError(
         'UPSTREAM_TIMEOUT',
         message,
         error instanceof Error ? error : new Error(String(error)),
      );
   }

   if (!response.ok) {
      const knownErrorShape = v.safeParse(errorSchema, body.value);

      throw new AllegroError(
         'UNAVAILABLE',
         message,
         new AllegroError(
            statusToCode(response.status),
            describeAllegroError(response.status, body.value),
            undefined,
            {
               originalStatus: response.status,
               body: body.value,
               ...(!knownErrorShape.success && {
                  issues: knownErrorShape.issues,
               }),
            },
         ),
      );
   }

   return { status: response.status, body };
}

/**
 * Sends a request Allegro answers with nothing but a status. Fails the way
 * fetchWithValidation() does.
 */
export async function sendWithoutAnswer(
   request: Request,
   generalErrorMessage: string,
): Promise<void> {
   await send(v.any(), request, generalErrorMessage);
}

/**
 * Sends a request to Allegro and validates the answer.
 *
 * Every failure is an AllegroError whose `message` is `generalErrorMessage` and whose
 * `cause` says what happened:
 * - Allegro answered with an error status: code UNAVAILABLE (502); the cause carries
 *   Allegro's status (`originalStatus`), its body and a code mapped from that status.
 * - Allegro answered 2xx with a body that is not JSON or does not match `schema`:
 *   code UNAVAILABLE (502); the cause carries the status and the validation issues.
 * - Allegro could not be reached, or took over 30 s: code UPSTREAM_TIMEOUT (504);
 *   the cause is the network error.
 * A 429 of the REST API is waited out and tried once more before it fails.
 */
export async function fetchWithValidation<
   TSchema extends GenericSchema,
   TErrorSchema extends GenericSchema,
>(
   schema: TSchema,
   errorSchema: TErrorSchema,
   request: Request,
   generalErrorMessage?: string,
): Promise<InferOutput<TSchema>>;
export async function fetchWithValidation<
   TSchema extends GenericSchema,
   TErrorSchema extends GenericSchema,
>(
   schema: TSchema,
   errorSchema: TErrorSchema,
   url: string,
   options: RequestInit,
   generalErrorMessage?: string,
): Promise<InferOutput<TSchema>>;
export async function fetchWithValidation<
   TSchema extends GenericSchema,
   TErrorSchema extends GenericSchema,
>(
   schema: TSchema,
   errorSchema: TErrorSchema,
   requestOrUrl: Request | string,
   optionsOrGeneralErrorMessage?: RequestInit | string,
   possibleGeneralErrorMessage?: string,
): Promise<InferOutput<TSchema>> {
   let request: Request;
   let generalErrorMessage: string | undefined;

   if (requestOrUrl instanceof Request) {
      request = requestOrUrl.clone();
      generalErrorMessage =
         typeof optionsOrGeneralErrorMessage === 'string'
            ? optionsOrGeneralErrorMessage
            : undefined;
   } else {
      assert(typeof optionsOrGeneralErrorMessage === 'object');

      request = new Request(requestOrUrl, optionsOrGeneralErrorMessage);
      generalErrorMessage = possibleGeneralErrorMessage;
   }

   const message = generalErrorMessage || 'Request to Allegro failed.';

   const { status, body } = await send(errorSchema, request, message);

   if (!body.isJson) {
      throw new AllegroError(
         'UNAVAILABLE',
         message,
         contractMismatch('Allegro answered with a body that is not JSON.', {
            originalStatus: status,
            body: body.value,
         }),
      );
   }

   const parsed = v.safeParse(schema, body.value);

   if (!parsed.success) {
      throw new AllegroError(
         'UNAVAILABLE',
         message,
         contractMismatch(
            'Allegro answered with data in an unexpected shape. Its API may have changed.',
            { originalStatus: status, issues: parsed.issues },
         ),
      );
   }

   return parsed.output;
}
