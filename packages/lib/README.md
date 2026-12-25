# @wae/lib

Shared TypeScript helpers for collections, numbers, dates, text and runtime configuration. Business decisions belong in the kernel.

## How it works

Most helpers return new values. `assignKey` mutates its target. `newId` keeps a clock and sequence in module state so ids sort in creation order within that instance. It advances the logical millisecond when the sequence fills.

## Requirements

There are no runtime package dependencies. `newId` needs Web Crypto. `requiredEnv` reads Node's `process.env`. Supply valid dates, integer counts and safe numeric amounts.

## API

### Collections

| Export | Result |
| --- | --- |
| `assignKey(target, source, key)` | Copies one keyed value between objects of the same type and returns the target. |
| `objectKeys<T>(obj): (keyof T)[]` | Typed `Object.keys`. Use when the type covers all runtime keys. Only enumerable own string keys are returned. |
| `isUnique(values): boolean` | Checks for duplicates using a Set. Objects compare by identity. |
| `uniqueBy(values, keyOf): T[]` | Last value per key in order of first appearance. |
| `chunk(items, size): T[][]` | Ordered slices. Throws `RangeError` unless size is a positive integer. |
| `DateRange`, `chunkRanges(dates, { minGap, maxRanges }): DateRange[]` | Sorts dates and returns `{ from: Date, to: Date }` spans. Gaps strictly below `minGap` milliseconds stay together. Joins the closest remaining spans until within the limit. Throws `RangeError` unless `maxRanges` is a positive integer. |
| `CompareEntityKeys<T>` | Array of keys of `Partial<T>`. |
| `createShallowCompareEntity(keys)` | Returns `(a, b, transform?) => boolean` comparing selected values with `Object.is`. Optional `transform({ key, value, object })` runs on both sides. |

### Numbers and text

| Export | Result |
| --- | --- |
| `distributeNumber(total, parts): number[]` | Splits a nonnegative integer into a positive integer number of shares. Earlier shares get any remainder. Validate arguments first. |
| `median(values): number \| null` | Middle value or mean of the middle two after sorting a copy. Null for empty input. |
| `formatGrosze(grosze): string` | Polish amount with grouped thousands, comma, two decimal places and zł. |
| `toAmountInput(grosze): string` | Amount with comma and two decimal places for a form. |
| `parseAmount(text): number \| null` | Removes whitespace. Accepts unsigned digits with an optional comma or dot and one or two decimal places. Returns grosze or null for bad syntax. |
| `normalizeText(text): string` | Trims and lowercases. |

### Time, ids and configuration

| Export | Result |
| --- | --- |
| `Duration`, `isDuration(text): text is Duration` | Numeric text with one suffix `s`, `m`, `h` or `d`. The runtime guard requires digits only before the suffix. |
| `toSeconds(duration: Duration): number` | Converts those units to seconds. Invalid syntax throws `RangeError`. |
| `toDuration(seconds): Duration` | Largest whole unit for nonnegative whole seconds, falling back to seconds. |
| `toIsoDate(date: Date): string` | Local `YYYY-MM-DD` in the host time zone. Use the kernel for Polish shop days. |
| `newId(): string` | Sortable UUIDv7. Keep the same id when retrying the same creation. |
| `runtimeError(msg: string, details?: string[])` | Returns an Error named `RUNTIME_ERROR` with optional details. |
| `requiredEnv(name: string): string` | Returns the environment string. Throws a runtime error for an absent or empty variable. |

## How to use

The refund form can keep the id with its draft. The adapter groups tracking dates in milliseconds.

```ts
import { chunkRanges, newId, parseAmount, toSeconds } from '@wae/lib';

const draft = { id: newId(), amount: parseAmount('12,50') };
const rangesFor = (dates: Date[]) =>
   chunkRanges(dates, { minGap: toSeconds('6h') * 1000, maxRanges: 10 });
```

Run the package tests from the workspace root with `pnpm vitest run --project @wae/lib`.
