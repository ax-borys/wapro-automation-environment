# The error dialog only says "Validation failed." instead of what to write

Status: planned, `docs/spec/review-fixes.md`
Found: 2026-12-24, by a code review, tested

**What happens:** staff type a duration that WAE doesn't understand, e.g. "3 days", as a channel's window, for tracking an order or for dismissing it automatically. The dialog says "Validation failed.", not "Write a duration like 30m, 12h or 3d, 0 for at once or -1 for never.". The same goes for any other form that shows a rejected input in this dialog.

**Until it's fixed:** write durations like 30m, 12h or 3d.

**Why:** the API sends the text in `details.issues`, but `toErrorModel()` (`apps/web/src/entities/error/hooks/use-error.ts`) parses the error with `errorModelSchema`, which has no `details`.

**Fix:** take the message from `errorMessage()` (`apps/web/src/entities/error/utils/error-message.ts`), which prefers the first issue's text.
