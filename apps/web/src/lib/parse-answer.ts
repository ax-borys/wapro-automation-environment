import * as v from 'valibot';

/** Every date the API sends is under a key like `createdAt`, or `until`. */
const DATE_KEY = /(?:At|^until)$/;

const isoSchema = v.pipe(v.string(), v.isoTimestamp());
const answerSchema = v.object({ data: v.unknown(), error: v.unknown() });

/** An API answer with real dates, or null when it isn't one. */
export function parseAnswer(text: string) {
   try {
      return v.parse(
         answerSchema,
         JSON.parse(text, (key, value: unknown) =>
            DATE_KEY.test(key) && v.is(isoSchema, value)
               ? new Date(value)
               : value,
         ),
      );
   } catch {
      // While the API is down, the proxy answers with a page instead of JSON.
      return null;
   }
}
