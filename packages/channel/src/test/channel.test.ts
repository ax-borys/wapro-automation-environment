import { channelsTable, db, deliveryMethodsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel, seedProduct, servicesWithoutSchema } from '@wae/test';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import * as channel from '../index';

const account = {
   type: 'ALLEGRO',
   externalId: 'seller',
   name: 'Main',
} as const;

const save = (input: typeof account) =>
   db.transaction((tx) => channel.saveChannel(tx, input));

const windows = (cancellationWindow: string) => ({
   channelId: newId(),
   cancellationWindow,
   retryWindow: '3d',
   shippingWindow: '3d',
});

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(channel)).toEqual([]);
});

describe('saveChannel()', () => {
   it('keeps one channel per account, with its cursor', async () => {
      const first = await save(account);

      await db.transaction(async (tx) => {
         await channel.saveSyncCursor(tx, {
            channelId: first.id,
            syncCursor: 'cursor-1',
         });
         await channel.disableChannel(tx, account);
      });

      expect(await save(account)).toMatchObject({
         id: first.id,
         syncCursor: 'cursor-1',
         disabledAt: null,
      });
      expect(await db.transaction(channel.getChannels)).toHaveLength(1);
   });
});

const LONG_AGO = new Date('2026-12-01T10:00:00Z');

/** The account's channel, as an earlier sync left it. */
const before = (disabledAt: Date | null) =>
   seedChannel({
      externalId: account.externalId,
      name: 'Old name',
      syncCursor: 'cursor-1',
      lastSyncedAt: LONG_AGO,
      connectedAt: LONG_AGO,
      shippingWindow: 7,
      disabledAt,
   });

const connect = () =>
   db.transaction((tx) => channel.connectChannel(tx, account));

describe('when a channel was connected', () => {
   it.each([
      ['connectChannel()', connect],
      ['saveChannel()', () => save(account)],
   ])('%s: a new one, now', async (_, call) => {
      const startedAt = Date.now();

      const saved = await call();

      expect(saved).toMatchObject({
         ...account,
         lastSyncedAt: null,
         disabledAt: null,
      });
      expect(saved.connectedAt.getTime()).toBeGreaterThanOrEqual(startedAt);
   });

   it.each([
      ['connectChannel(): a disabled one, now', connect, LONG_AGO],
      ['connectChannel(): an enabled one, now', connect, null],
      ['saveChannel(): a disabled one, now', () => save(account), LONG_AGO],
   ])('%s', async (_, call, disabledAt) => {
      const old = await before(disabledAt);
      const startedAt = Date.now();

      const saved = await call();

      expect(saved).toEqual({
         ...old,
         name: account.name,
         disabledAt: null,
         connectedAt: expect.any(Date),
         updatedAt: expect.any(Date),
      });
      expect(saved.connectedAt.getTime()).toBeGreaterThanOrEqual(startedAt);
      expect(await db.select().from(channelsTable)).toHaveLength(1);
   });

   it('saveChannel(): an enabled one, as before', async () => {
      const old = await before(null);

      expect(await save(account)).toEqual({
         ...old,
         name: account.name,
         updatedAt: expect.any(Date),
      });
   });
});

describe('changeChannelWindows()', () => {
   it('reads durations into seconds', async () => {
      const { id } = await seedChannel();
      const input = v.parse(channel.changeChannelWindowsInputSchema, {
         ...windows('0d'),
         retryWindow: '12h',
         channelId: id,
      });
      const changed = await db.transaction((tx) =>
         channel.changeChannelWindows(tx, input),
      );

      expect(changed).toMatchObject({
         cancellationWindow: 0,
         retryWindow: 43_200,
      });
   });

   it('saves windows that never end', async () => {
      const { id } = await seedChannel();
      const input = v.parse(channel.changeChannelWindowsInputSchema, {
         ...windows('-1'),
         channelId: id,
      });

      expect(
         await db.transaction((tx) => channel.changeChannelWindows(tx, input)),
      ).toMatchObject({ cancellationWindow: -1 });
   });

   it.each(['', '3', 'soon', '-1d', '1.5h'])('refuses "%s"', (duration) => {
      expect(
         v.is(channel.changeChannelWindowsInputSchema, windows(duration)),
      ).toBe(false);
   });
});

describe('mapDeliveryMethod()', () => {
   it('maps a delivery to a product, and removes it again', async () => {
      const { id: channelId } = await seedChannel();
      const product = await seedProduct();
      const deliveryMethodId = newId();

      await db.insert(deliveryMethodsTable).values({
         id: deliveryMethodId,
         channelId,
         externalId: 'courier',
         name: 'Courier',
      });

      const map = (productId: string | null) =>
         db.transaction((tx) =>
            channel.mapDeliveryMethod(tx, { deliveryMethodId, productId }),
         );

      expect(await map(product.id)).toMatchObject({
         channel: { name: 'Allegro' },
         product: { name: 'Product #1' },
      });
      expect(await map(null)).toMatchObject({ product: null });
      await expect(map(newId())).rejects.toThrow('There is no product');
   });
});
