import * as v from 'valibot';

const receiptNoteSchema = v.object({
   orderId: v.string(),
   channelOrderId: v.string(),
});

/** Whose receipt it is. */
export type ReceiptNote = v.InferOutput<typeof receiptNoteSchema>;

const BORDER = '='.repeat(26);
const LINE = '-'.repeat(26);

/** Staff may write around the block, so it's found by its own lines. */
const SYSTEM_BLOCK =
   /=-+ SYSTEM -+=[\s\S]*?\bBEGIN\s+-{10,}([\s\S]*?)-{10,}\s+END\b/;

/** The block WAE leaves in a receipt's notes, to know the receipt again. */
export function writeReceiptNote({
   orderId,
   channelOrderId,
}: ReceiptNote): string {
   return [
      BORDER,
      '=-------- SYSTEM --------=',
      BORDER,
      '       NEVER REMOVE',
      LINE,
      '          BEGIN',
      LINE,
      JSON.stringify({ orderId, channelOrderId }, null, 2),
      LINE,
      '           END',
      BORDER,
   ]
      .join('\n')
      .replaceAll('\n', '\r\n');
}

/** What the notes' block says, or null when it's missing or damaged. */
export function readReceiptNote(notes: string): ReceiptNote | null {
   const json = SYSTEM_BLOCK.exec(notes)?.[1] ?? '';
   const note = v.safeParse(
      v.pipe(v.string(), v.parseJson(), receiptNoteSchema),
      json,
   );

   return note.success ? note.output : null;
}
