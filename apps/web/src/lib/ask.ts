import * as v from 'valibot';
import { ApiError } from '@/entities/error';
import { parseAnswer } from './parse-answer';

const noAnswer = () =>
   new ApiError({
      code: 'UNAVAILABLE',
      source: 'app',
      message: 'The Automata server didn’t answer. Check that it’s running.',
   });

/** A Hono client's response; only what is read from it. */
type Answer = Pick<Response, 'ok' | 'text'>;

/**
 * The data of an API answer, checked and with real dates. Throws an ApiError
 * when the API refuses, or doesn't answer at all.
 */
export async function ask<TSchema extends v.GenericSchema>(
   request: Promise<Answer>,
   schema: TSchema,
): Promise<v.InferOutput<TSchema>> {
   const response = await request.catch(() => null);
   const answer = response && parseAnswer(await response.text());

   if (!response || !answer) {
      throw noAnswer();
   }

   if (!response.ok) {
      throw new ApiError(answer.error);
   }

   return v.parse(schema, answer.data);
}
