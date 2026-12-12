import * as v from 'valibot';

/** Name the app keeps an Allegro account under, chosen by the person connecting it. */
export const accountNameSchema = v.pipe(
   v.string('Enter a name.'),
   v.trim(),
   v.nonEmpty('Enter a name.'),
   v.maxLength(40, 'Use at most 40 characters.'),
   v.regex(
      /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u,
      'Use letters, digits, spaces, dots, dashes or underscores, starting with a letter or digit.',
   ),
);

export type AccountName = v.InferOutput<typeof accountNameSchema>;
