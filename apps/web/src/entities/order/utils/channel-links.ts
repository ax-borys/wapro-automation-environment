import type { Channel } from '@wae/contract';

/** Where staff see an order or an offer on its channel. null = no such page. */
const links: Record<
   Channel['type'],
   { order: (id: string) => string; offer: (id: string) => string } | null
> = {
   ALLEGRO: {
      order: (id) => `https://salescenter.allegro.com/orders?query=${id}`,
      offer: (id) =>
         `https://salescenter.allegro.com/my-assortment?limit=20&phrase=${id}&sellingMode.format=BUY_NOW&context.marketplace=allegro-pl`,
   },
   SHOP: null,
};

export const orderUrl = (type: Channel['type'], externalId: string) =>
   links[type]?.order(externalId);

export const offerUrl = (type: Channel['type'], externalId: string) =>
   links[type]?.offer(externalId);
