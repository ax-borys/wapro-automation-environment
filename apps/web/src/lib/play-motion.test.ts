import { motionTo } from './motion';
import { playMotion } from './play-motion';
import { prefersReducedMotion } from './prefers-reduced-motion';

vi.mock('./prefers-reduced-motion');

const draw = vi.fn();
let page: EventTarget & { hidden: boolean };
let frames: Array<FrameRequestCallback>;

/** Runs a frame at that moment, for every motion that waits for one. */
const frameAt = (now: number) => frames.splice(0).forEach((run) => run(now));

/** Runs frames of a screen for so long. Gives the moment of the last one. */
function framesFor(ms: number, from: number, everyMs = 1000 / 60): number {
   const count = Math.round(ms / everyMs);

   for (let i = 1; i <= count; i += 1) {
      frameAt(from + i * everyMs);
   }

   return from + count * everyMs;
}

/** 0 to 100, which takes 600 ms. */
const play = (drawTo = draw) =>
   playMotion(
      motionTo({ a: 100 }, new Map([['a', 0]]), { isWhole: true }),
      drawTo,
   );

beforeEach(() => {
   draw.mockClear();
   vi.mocked(prefersReducedMotion).mockReturnValue(false);
   frames = [];
   page = Object.assign(new EventTarget(), { hidden: false });
   vi.stubGlobal('document', page);
   vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
      frames.push(run),
   );
   vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
   });
});

afterEach(() => {
   vi.unstubAllGlobals();
});

describe('playMotion()', () => {
   it('draws from the old value to the new one', () => {
      play();
      expect(draw).toHaveBeenLastCalledWith({ a: 0 });

      // Its time starts with the first frame, however late that is.
      frameAt(1000);
      expect(draw).toHaveBeenLastCalledWith({ a: 0 });
      framesFor(150, 1000);
      expect(draw).toHaveBeenLastCalledWith({ a: 78 });
      framesFor(450, 1150);
      expect(draw).toHaveBeenLastCalledWith({ a: 100 });
      expect(frames).toEqual([]);
   });

   it.each([60, 30])('takes its whole time on a screen with %i Hz', (hertz) => {
      play();
      frameAt(1000);

      framesFor(600 - 1000 / hertz, 1000, 1000 / hertz);
      expect(frames).toHaveLength(1);

      frameAt(1601);
      expect(frames).toEqual([]);
      expect(draw).toHaveBeenLastCalledWith({ a: 100 });
   });

   it('waits for a late frame at the start', () => {
      play();
      frameAt(1000);
      frameAt(1550);

      // As far as after 40 ms, not after 550.
      expect(draw).toHaveBeenLastCalledWith({ a: 28 });

      framesFor(550, 1550);
      expect(frames).toHaveLength(1);
      framesFor(50, 2100);
      expect(draw).toHaveBeenLastCalledWith({ a: 100 });
      expect(frames).toEqual([]);
   });

   it('waits for a late frame in the middle, in step with the others', () => {
      const other = vi.fn();

      play();
      play(other);
      frameAt(1000);
      framesFor(100, 1000);
      frameAt(1400);

      // As far as after 140 ms, not after 400.
      expect(draw).toHaveBeenLastCalledWith({ a: 75 });

      framesFor(500, 1400);
      expect(draw).toHaveBeenLastCalledWith({ a: 100 });
      expect(draw.mock.calls).toEqual(other.mock.calls);
   });

   it('stops where it is', () => {
      const stop = play();

      frameAt(1000);
      framesFor(150, 1000);
      stop();
      page.dispatchEvent(new Event('visibilitychange'));

      expect(frames).toEqual([]);
      expect(draw).toHaveBeenLastCalledWith({ a: 78 });
   });

   it('ends at once when the tab gets hidden', () => {
      play();
      frameAt(1000);
      page.dispatchEvent(new Event('visibilitychange'));

      expect(draw).toHaveBeenLastCalledWith({ a: 100 });
      expect(frames).toEqual([]);
   });

   it.each([
      [
         'staff want less motion',
         () => vi.mocked(prefersReducedMotion).mockReturnValue(true),
      ],
      [
         'the tab is hidden',
         () => {
            page.hidden = true;
         },
      ],
   ])('draws only the end when %s', (_, given) => {
      given();
      play();

      expect(draw).toHaveBeenCalledExactlyOnceWith({ a: 100 });
      expect(frames).toEqual([]);
   });
});
