import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepRunning } from './keep-running';

beforeEach(() => {
   vi.useFakeTimers();
});

afterEach(() => {
   vi.useRealTimers();
});

it('waits for a run to end, then for the pause', async () => {
   const work = vi.fn(
      () =>
         new Promise<void>((resolve) => {
            setTimeout(resolve, 50);
         }),
   );

   void keepRunning('Work', work, 100);
   await vi.advanceTimersByTimeAsync(149);
   expect(work).toHaveBeenCalledTimes(1);

   await vi.advanceTimersByTimeAsync(1);
   expect(work).toHaveBeenCalledTimes(2);
});

it('logs a failed run and goes on', async () => {
   const log = vi.spyOn(console, 'error').mockReturnValue();
   const problem = new Error('Down');
   const work = vi.fn().mockResolvedValue(null).mockRejectedValueOnce(problem);

   void keepRunning('Work', work, 100);
   await vi.advanceTimersByTimeAsync(100);

   expect(log).toHaveBeenCalledExactlyOnceWith('Work failed:', problem);
   expect(work).toHaveBeenCalledTimes(2);
});
