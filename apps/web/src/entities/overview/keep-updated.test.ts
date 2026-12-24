import { keepUpdated } from './keep-updated';

const MINUTE = 60_000;

const update = vi.fn(() => Promise.resolve());
let page: EventTarget & { hidden: boolean };
let stop: () => void;

function setHidden(hidden: boolean) {
   page.hidden = hidden;
   page.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
   vi.useFakeTimers();
   update.mockClear();
   page = Object.assign(new EventTarget(), { hidden: false });
   vi.stubGlobal('document', page);
   stop = keepUpdated(update);
});

afterEach(() => {
   stop();
   vi.unstubAllGlobals();
   vi.useRealTimers();
});

describe('keepUpdated()', () => {
   it('updates now and every 5 minutes, until it’s stopped', () => {
      expect(update).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(5 * MINUTE);
      expect(update).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(5 * MINUTE);
      expect(update).toHaveBeenCalledTimes(3);

      stop();
      setHidden(true);
      vi.advanceTimersByTime(20 * MINUTE);
      setHidden(false);
      expect(update).toHaveBeenCalledTimes(3);
   });

   it('updates when the tab was hidden for more than a minute', () => {
      setHidden(true);
      vi.advanceTimersByTime(MINUTE);
      setHidden(false);
      expect(update).toHaveBeenCalledTimes(1);

      setHidden(true);
      vi.advanceTimersByTime(MINUTE + 1);
      setHidden(false);
      expect(update).toHaveBeenCalledTimes(2);

      // The 5 minutes start again.
      vi.advanceTimersByTime(5 * MINUTE - 1);
      expect(update).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(1);
      expect(update).toHaveBeenCalledTimes(3);
   });

   it('never updates while the tab is hidden, but makes up for it', () => {
      vi.advanceTimersByTime(4.5 * MINUTE);
      setHidden(true);
      vi.advanceTimersByTime(MINUTE);
      expect(update).toHaveBeenCalledTimes(1);

      setHidden(false);
      expect(update).toHaveBeenCalledTimes(2);
   });
});
