import * as v from 'valibot';

// Error bodies come from app.onError, which the route types do not describe,
// so tests parse them instead of casting.
const errorBodySchema = v.object({
   data: v.null(),
   error: v.looseObject({
      code: v.string(),
      message: v.string(),
      source: v.string(),
   }),
});

export function parseErrorBody(body: unknown) {
   return v.parse(errorBodySchema, body);
}
