import type { Channel, Overview } from '@wae/contract';
import { fetchChannels } from '@/entities/channel/api';
import { useChannelsStore } from '@/entities/channel/channels.store';
import { fetchAttention, fetchWorklist } from '@/entities/order/api/orders';
import { useOrdersStore } from '@/entities/order/orders.store';
import { fullOrder } from '@/entities/order/utils/fixtures';
import { useWorkListStore } from '@/entities/order/work-list.store';
import { fetchOverview } from './api';
import { AT, overviewFixture } from './fixture';
import { useOverviewStore } from './overview.store';
import { updateFailureOf } from './update-failure';
import { updateOverview } from './update-overview';

vi.mock('./api');
vi.mock('@/entities/channel/api');
vi.mock('@/entities/order/api/orders');

const minutesLater = (minutes: number) =>
   new Date(AT.getTime() + minutes * 60_000);

const answerOf = (minutes: number): Overview => ({
   ...overviewFixture,
   calculatedAt: minutesLater(minutes),
});

/** What the page says about the last update. */
const failure = () => {
   const state = useOverviewStore.getState();

   return updateFailureOf(state.failure, [
      state.overview?.calculatedAt ?? null,
      useWorkListStore.getState().loadedAt,
      useChannelsStore.getState().loadedAt,
   ]);
};

/** Runs an update that starts so many minutes after AT. */
function updateAt(minutes: number) {
   vi.setSystemTime(minutesLater(minutes));

   return updateOverview();
}

const error = new Error('No.');

beforeEach(() => {
   vi.useFakeTimers({ toFake: ['Date'], now: AT });
   vi.resetAllMocks();
   vi.mocked(fetchOverview).mockResolvedValue(answerOf(0));
   vi.mocked(fetchWorklist).mockResolvedValue([fullOrder()]);
   vi.mocked(fetchAttention).mockResolvedValue({ toRefund: [], failures: [] });
   vi.mocked(fetchChannels).mockResolvedValue([]);
   useOverviewStore.setState({ overview: null, failure: null });
   useOrdersStore.setState({ orders: {} });
   useWorkListStore.setState({ workList: null, loadedAt: null });
   useChannelsStore.setState({ channels: null, loadedAt: null });
});

afterEach(() => {
   vi.useRealTimers();
});

describe('updateOverview()', () => {
   it('loads all three parts', async () => {
      await updateOverview();

      expect(useOverviewStore.getState()).toMatchObject({
         overview: answerOf(0),
         isUpdating: false,
         failure: null,
      });
      expect(useWorkListStore.getState().workList?.orderIds).toEqual(['order']);
      expect(useChannelsStore.getState().channels).toEqual([]);
   });

   it('shows each part as soon as it is there', async () => {
      const channels = Promise.withResolvers<Array<Channel>>();

      vi.mocked(fetchChannels).mockReturnValueOnce(channels.promise);

      const updating = updateOverview();

      await vi.waitFor(() =>
         expect(useOverviewStore.getState().overview).not.toBeNull(),
      );
      expect(useOverviewStore.getState().isUpdating).toBe(true);

      channels.resolve([]);
      await updating;
      expect(useOverviewStore.getState().isUpdating).toBe(false);
   });

   it('runs one update at a time', async () => {
      await Promise.all([updateOverview(), updateOverview()]);
      expect(fetchOverview).toHaveBeenCalledTimes(1);

      await updateOverview();
      expect(fetchOverview).toHaveBeenCalledTimes(2);
   });

   it('ignores an answer for an earlier moment', async () => {
      vi.mocked(fetchOverview).mockResolvedValueOnce(answerOf(5));
      await updateOverview();
      await updateOverview();

      expect(useOverviewStore.getState().overview).toEqual(answerOf(5));
      expect(failure()).toBeNull();
   });

   it('keeps the numbers when it fails, until the next success', async () => {
      await updateAt(0);

      vi.mocked(fetchOverview).mockRejectedValueOnce(error);
      await updateAt(5);

      expect(useOverviewStore.getState().overview).toEqual(answerOf(0));
      expect(failure()).toEqual({ error, shownFrom: AT });

      vi.mocked(fetchOverview).mockResolvedValueOnce(answerOf(10));
      await updateAt(10);

      expect(useOverviewStore.getState().overview).toEqual(answerOf(10));
      expect(failure()).toBeNull();
   });

   it.each([
      ['work list', fetchWorklist],
      ['channels', fetchChannels],
   ])('tells how old the %s are when only they fail', async (_, failing) => {
      vi.mocked(fetchOverview).mockResolvedValueOnce(answerOf(1));
      await updateAt(1);

      vi.mocked(fetchOverview).mockResolvedValueOnce(answerOf(5));
      vi.mocked(failing).mockRejectedValueOnce(error);
      await updateAt(5);

      expect(useOverviewStore.getState().overview).toEqual(answerOf(5));
      expect(failure()).toEqual({ error, shownFrom: minutesLater(1) });
   });

   it.each([
      ['numbers', fetchOverview],
      ['work list', fetchAttention],
      ['channels', fetchChannels],
   ])('has nothing to show when the first %s fail', async (_, failing) => {
      vi.mocked(failing).mockRejectedValueOnce(error);
      await updateOverview();

      expect(failure()).toEqual({ error, shownFrom: null });
   });
});
