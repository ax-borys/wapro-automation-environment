import { describe, expect, it } from 'vitest';
import { getAllOffers } from './get-all-offers';
import { getOffersById } from './get-offers';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import {
   bearer,
   freshToken,
   jsonResponse,
   makeUser,
   mockFetch,
   offersPage,
} from '../../test/helpers';

function seedUsers() {
   const tokens = { alice: freshToken('alice'), bob: freshToken('bob') };
   store.getState().setUser(makeUser('alice', { accessToken: tokens.alice }));
   store.getState().setUser(makeUser('bob', { accessToken: tokens.bob }));
   return tokens;
}

/** Each seller account owns different offers on Allegro. */
function offersByAccount(
   tokens: Record<string, string>,
   owned: Record<string, string[]>,
) {
   return (request: Request) => {
      const owner = Object.keys(tokens).find(
         (name) => tokens[name] === bearer(request),
      );
      if (!owner) return jsonResponse({ errors: [{ code: 'Forbidden' }] }, 403);

      const requested = new URL(request.url).searchParams.getAll('offer.id');
      const ids = owned[owner].filter(
         (id) => !requested.length || requested.includes(id),
      );
      return offersPage(ids);
   };
}

describe('getAllOffers', () => {
   it("returns every user's offers plus one delivery offer", async () => {
      const tokens = seedUsers();
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ['a1', 'a2'], bob: ['b1'] }),
      );

      const offers = await getAllOffers();

      expect(offers.map((o) => o.externalId).sort()).toEqual([
         'a1',
         'a2',
         'b1',
         'delivery',
      ]);
      expect(offers.filter((o) => o.externalId === 'delivery')).toHaveLength(1);
      expect(requests.map(({ request }) => bearer(request)).sort()).toEqual(
         [tokens.alice, tokens.bob].sort(),
      );
   });

   it('maps offers and switches the image to the 128px version', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: [] }));

      const offers = await getAllOffers();

      expect(offers).toContainEqual({
         externalId: 'a1',
         src: 'allegro',
         title: 'Offer a1',
         imgSrc: 'https://a.allegroimg.com/s128b/a1.jpg',
      });
   });

   it('returns only the delivery offer when there are no users', async () => {
      const { fetchMock } = mockFetch(() => offersPage([]));

      await expect(getAllOffers()).resolves.toEqual([
         {
            externalId: 'delivery',
            src: 'allegro',
            imgSrc: 'placeholder',
            title: 'Delivery',
         },
      ]);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it("rejects when one user's request fails", async () => {
      const tokens = seedUsers();
      mockFetch((request) =>
         bearer(request) === tokens.bob
            ? jsonResponse({ errors: [] }, 403)
            : offersPage(['a1']),
      );

      await expect(getAllOffers()).rejects.toBeInstanceOf(AllegroError);
   });
});

describe('getOffersById', () => {
   it("asks every user's account for the ids, each with that user's own token", async () => {
      const tokens = seedUsers();
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ['a1', 'a2'], bob: ['b1'] }),
      );

      const offers = await getOffersById(['a1', 'b1']);

      expect(offers.map((o) => o.externalId).sort()).toEqual(['a1', 'b1']);
      expect(requests.map(({ request }) => bearer(request)).sort()).toEqual(
         [tokens.alice, tokens.bob].sort(),
      );
      for (const { request } of requests) {
         const url = new URL(request.url);
         expect(url.origin + url.pathname).toBe(
            'https://api.allegro.pl/sale/offers',
         );
         expect(url.searchParams.getAll('offer.id')).toEqual(['a1', 'b1']);
         expect(url.searchParams.get('limit')).toBe('1000');
      }
   });

   it('does not add the delivery offer', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: [] }));

      const offers = await getOffersById(['a1']);

      expect(offers.map((o) => o.externalId)).toEqual(['a1']);
   });

   it('returns nothing for ids no account owns', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: ['b1'] }));

      await expect(getOffersById(['zzz'])).resolves.toEqual([]);
   });
});
