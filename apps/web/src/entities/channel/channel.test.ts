import type { Channel } from '@wae/contract';
import { useOrdersStore } from '@/entities/order/orders.store';
import { delivery, fullOrder, product } from '@/entities/order/utils/fixtures';
import type { DeliveryMethodModel } from './api';
import {
   changeChannelWindows,
   fetchChannels,
   fetchDeliveryMethods,
   mapDeliveryMethod,
   syncOrders,
} from './api';
import { useChannelsStore } from './channels.store';
import { linkDeliveryMethod, loadDeliveryMethods } from './delivery-methods';
import { loadChannels, saveChannelWindows, syncChannels } from './load-channels';

vi.mock('./api');

const at = new Date('2026-12-01T10:00:00Z');

const channel = (id: string, overrides: Partial<Channel> = {}): Channel => ({
   id,
   type: 'ALLEGRO',
   externalId: id,
   name: id,
   syncCursor: null,
   lastSyncedAt: null,
   connectedAt: at,
   cancellationWindow: 0,
   retryWindow: 0,
   shippingWindow: 0,
   disabledAt: null,
   createdAt: at,
   updatedAt: at,
   ...overrides,
});

const channels = () => useChannelsStore.getState().channels;

beforeEach(() => {
   vi.resetAllMocks();
   useChannelsStore.setState({ channels: null });
});

/** Two loads: the later one also has a new channel. */
function loadTwice() {
   const [older, newer] = [
      Promise.withResolvers<Array<Channel>>(),
      Promise.withResolvers<Array<Channel>>(),
   ];

   vi.mocked(fetchChannels)
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise);

   return { older, newer, loading: [loadChannels(), loadChannels()] };
}

describe('the channels', () => {
   const windows = {
      channelId: 'a',
      cancellationWindow: '1m',
      retryWindow: '0',
      shippingWindow: '0',
   };
   const saved = channel('a', { cancellationWindow: 60 });

   beforeEach(() => {
      vi.mocked(changeChannelWindows).mockResolvedValueOnce(saved);
   });

   it('have the settings that staff saved', async () => {
      const other = channel('b');

      useChannelsStore.setState({ channels: [channel('a'), other] });
      await saveChannelWindows(windows);

      expect(channels()).toEqual([saved, other]);
   });

   it('keep them when an answer was on its way', async () => {
      const answer = Promise.withResolvers<Array<Channel>>();

      vi.mocked(fetchChannels).mockReturnValueOnce(answer.promise);

      const loading = loadChannels();

      await saveChannelWindows(windows);
      answer.resolve([channel('a')]);
      await loading;

      expect(channels()).toEqual([saved]);
   });

   it('keep a new one when an older answer arrives last', async () => {
      const { older, newer, loading } = loadTwice();

      newer.resolve([channel('a'), channel('new')]);
      await loading[1];
      older.resolve([channel('a')]);
      await loading[0];

      expect(channels()).toEqual([channel('a'), channel('new')]);
   });

   it('are those of an older answer when the later load failed', async () => {
      const { older, newer, loading } = loadTwice();

      newer.reject(new Error('No.'));
      await expect(loading[1]).rejects.toThrow('No.');
      older.resolve([channel('a')]);
      await loading[0];

      expect(channels()).toEqual([channel('a')]);
   });

   it('are loaded again after a sync', async () => {
      const results = [{ channel: 'a', error: null }];
      const synced = channel('a', { lastSyncedAt: at });

      vi.mocked(syncOrders).mockResolvedValueOnce(results);
      vi.mocked(fetchChannels).mockResolvedValueOnce([synced]);

      expect(await syncChannels(vi.fn())).toEqual(results);
      expect(channels()).toEqual([synced]);
   });
});

const courier = (productId: string | null): DeliveryMethodModel => ({
   id: 'courier',
   channelId: 'channel',
   externalId: 'courier',
   name: 'Courier',
   productId,
   product: productId === null ? null : product(productId),
   channel: { name: 'main' },
   createdAt: at,
   updatedAt: at,
});

const productOfOrder = () =>
   useOrdersStore.getState().orders.order.original.positions[0]
      .deliveryMethod?.product?.id;

it('gives the results of a sync when the channels can’t be loaded', async () => {
   const results = [{ channel: 'a', error: 'No answer.' }];
   const error = new Error('No.');
   const onReloadError = vi.fn();

   useChannelsStore.setState({ channels: [channel('a')] });
   vi.mocked(syncOrders).mockResolvedValueOnce(results);
   vi.mocked(fetchChannels).mockRejectedValueOnce(error);

   expect(await syncChannels(onReloadError)).toEqual(results);
   expect(onReloadError).toHaveBeenCalledExactlyOnceWith(error);
   expect(channels()).toEqual([channel('a')]);
});

describe('the delivery methods', () => {
   beforeEach(() => {
      useOrdersStore.setState({ orders: {} });
      useOrdersStore
         .getState()
         .saveOrders([fullOrder({ positions: [delivery(1000, null)] })]);
   });

   it('show a colleague’s product in the orders that use them', async () => {
      vi.mocked(fetchDeliveryMethods).mockResolvedValueOnce([courier('new')]);

      expect(await loadDeliveryMethods()).toEqual([courier('new')]);
      expect(productOfOrder()).toBe('new');
   });

   it('keep a product chosen while the answer was on its way', async () => {
      const answer = Promise.withResolvers<Array<DeliveryMethodModel>>();

      vi.mocked(fetchDeliveryMethods).mockReturnValueOnce(answer.promise);
      vi.mocked(mapDeliveryMethod).mockResolvedValueOnce(courier('mine'));

      const loading = loadDeliveryMethods();

      await linkDeliveryMethod({
         deliveryMethodId: 'courier',
         productId: 'mine',
      });
      answer.resolve([courier(null)]);

      expect(await loading).toEqual([courier('mine')]);
      expect(productOfOrder()).toBe('mine');
   });
});
