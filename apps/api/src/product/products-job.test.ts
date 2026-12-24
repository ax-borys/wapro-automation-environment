import { db, productsTable } from '@wae/db';
import { getProducts, WaproError } from '@wae/wapro';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startProductsJob } from './products-job';

vi.mock('@wae/wapro', { spy: true });

const QUARTER_MS = 15 * 60 * 1000;

beforeEach(() => {
   vi.mocked(getProducts).mockClear();
   vi.useFakeTimers();
});

afterEach(() => {
   vi.useRealTimers();
});

it('copies the products at once, and 15 minutes after a failed run again', async () => {
   const log = vi.spyOn(console, 'error').mockReturnValue();

   vi.mocked(getProducts).mockRejectedValueOnce(
      new WaproError('UPSTREAM_TIMEOUT', "WAPRO isn't answering."),
   );

   void startProductsJob();
   await vi.advanceTimersByTimeAsync(QUARTER_MS - 1);
   expect(getProducts).toHaveBeenCalledTimes(1);
   expect(log).toHaveBeenCalledTimes(1);
   expect(await db.select().from(productsTable)).toEqual([]);

   await vi.advanceTimersByTimeAsync(1);
   expect(getProducts).toHaveBeenCalledTimes(2);
   await vi.waitFor(async () => {
      expect(await db.select().from(productsTable)).not.toEqual([]);
   });
   expect(log).toHaveBeenCalledTimes(1);
});
