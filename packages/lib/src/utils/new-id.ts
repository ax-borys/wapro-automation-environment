/** The 12 bits a UUIDv7 has for ids of the same millisecond. */
const MAX_SEQUENCE = 4095;

let lastTime = 0;
let sequence = 0;

const hex = (value: number, length: number) =>
   value.toString(16).padStart(length, '0');

/**
 * A new row id: UUIDv7, made by the app and never by the database. Ids made
 * by one process sort in the order they were made, also within a millisecond.
 * Works in the browser too, so a form can make the id of what it creates.
 */
export function newId(): string {
   const now = Date.now();

   if (now > lastTime) {
      lastTime = now;
      sequence = 0;
   } else if (++sequence > MAX_SEQUENCE) {
      // Too many ids in one millisecond: borrow the next one.
      lastTime += 1;
      sequence = 0;
   }

   const time = hex(lastTime, 12);
   const random = crypto.getRandomValues(new Uint8Array(8));

   // The two highest bits are the UUID variant.
   random[0] = (random[0] & 0x3f) | 0x80;

   const tail = Array.from(random, (byte) => hex(byte, 2)).join('');

   return [
      time.slice(0, 8),
      time.slice(8),
      `7${hex(sequence, 3)}`,
      tail.slice(0, 4),
      tail.slice(4),
   ].join('-');
}
