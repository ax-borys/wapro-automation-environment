# @wae/error

Defines errors shared by services, integrations and the HTTP layer. The API chooses how to send them to clients.

## Core concepts

The outer code determines the HTTP status. A cause can preserve an upstream status or validation failure separately. `source` identifies the app or an upstream provider. Retry hints live on the error object.

## How it works

Throw the returned error from a shortcut. [API error handling](../../apps/api/src/helpers/format-error.ts) formats known errors, maps Hono exceptions and wraps unexpected errors as `INTERNAL`. Formatting follows causes recursively and omits retry hints. The dashboard can read the first validation issue from `details.issues`.

## Requirements

Use Valibot for schemas and issues. Hono supplies status types. No transaction, environment or initialization is required.

## API

### Codes and HTTP

`ErrorCodes` is the readonly list below. `ErrorCodeEnum` is its Valibot picklist and `ErrorCode` its string union. `ERROR_CODE_STATUS` maps codes to numbers. `HandledStatusCodes` is the union of those numbers.

| Code | HTTP |
| --- | --- |
| `VALIDATION`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` | 400, 401, 403, 404 respectively |
| `CONFLICT`, `INVALID_REFERENCE`, `UNPROCESSABLE`, `RATE_LIMITED` | 409, 422, 422, 429 respectively |
| `INTERNAL`, `UNAVAILABLE`, `UPSTREAM_TIMEOUT` | 500, 502, 504 respectively |

`codeToStatus(code: ErrorCode): HandledStatusCodes` falls back to 500. `statusToCode(status: number): ErrorCode` maps back with 422 → `UNPROCESSABLE`, 503 → `UNAVAILABLE` and unknown statuses → `INTERNAL`.

### Errors and formatting

| Export | Signature or shape |
| --- | --- |
| `BaseError` | Abstract `Error` with constructor `(code, message, cause?: Error, details?, options?)`, `status`, `source`, `name`, `toString()` and abstract `format()`. Options allow `retryable?: boolean` and `retryAfter?: number`. |
| `AppError<D>`, `AppErrorFormatted<D>` | Same arguments, record details `D` defaulting to undefined. Source `app`. Second type is the formatted result. |
| `UpstreamError<D>`, `UpstreamErrorFormatted<D>` | `(code, provider, message, cause?, details?, options?)`. Provider `allegro` or `wapro` is included in the formatted result. Source `upstream`. Supplied options require `retryAfter`. |
| `ValidationError<S>`, `ValidationErrorFormatted<S>` | `(message, cause?: ValiError<S>, details?: { issues })` for a sync or async Valibot schema. App error with code `VALIDATION` and typed issues. |
| `FormattedBaseError`, `InferErrorFormat<T>` | Minimum `{ code, message, source, cause?, details? }` and exact return type of a given error's `format()`. |
| `formatCause(value: unknown): FormattedCause` | Formats a `BaseError`, keeps `{ name, message, cause? }` for plain errors, returns undefined otherwise. Use acyclic causes. |
| `businessRuleViolation`, `invalidReference`, `conflict` | Each takes `(msg: string, cause?: BaseError, details?: AppError['details'])` and returns an `AppError` with `UNPROCESSABLE`, `INVALID_REFERENCE` or `CONFLICT` respectively. Use `AppError<D>` directly for custom details. |

## How to use

```ts
import { conflict } from '@wae/error';

function checkInvoice(saved: string, requested: string) {
   if (saved !== requested) throw conflict('The order already has another invoice.');
}
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/error`.
