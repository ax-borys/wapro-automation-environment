import { describe, expect, it } from 'vitest';
import { getAllOffers } from './get-all-offers';
import { getOffersById } from './get-offers';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import { bearer, jsonResponse, mockFetch } from '@wae/test';
import { freshToken, makeUser, offersPage } from '../../testing';

function seedUsers() {
   const tokens = { alice: freshToken('alice'), bob: freshToken('bob') };
   store.getState().setUser(makeUser('alice', { accessToken: tokens.alice }));
   store.getState().setUser(makeUser('bob', { accessToken: tokens.bob }));
   return tokens;
}

/** Each seller account owns different offers on Allegro. */
function offersByAccount(
   tokens: Record<string, string>,
   owned: Record<string, Array<string>>,
) {
   return (request: Request) => {
      const owner = Object.keys(tokens).find(
         (name) => tokens[name] === bearer(request),
      );
      if (!owner) {
         return jsonResponse({ errors: [{ code: 'Forbidden' }] }, 403);
      }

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
      expect(requests.map(({ request }) => bearer(request))).toEqual(
         expect.arrayContaining([tokens.alice, tokens.bob]),
      );
      expect(requests).toHaveLength(2);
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
   it("asks only the given user's account, with that user's token", async () => {
      const tokens = seedUsers();
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ['a1', 'a2'], bob: ['b1'] }),
      );

      const offers = await getOffersById('alice', ['a1', 'a2']);

      expect(offers.map((o) => o.externalId)).toEqual(['a1', 'a2']);
      expect(requests).toHaveLength(1);

      const url = new URL(requests[0].request.url);
      expect(bearer(requests[0].request)).toBe(tokens.alice);
      expect(url.origin + url.pathname).toBe(
         'https://api.allegro.pl/sale/offers',
      );
      expect(url.searchParams.getAll('offer.id')).toEqual(['a1', 'a2']);
      expect(url.searchParams.get('limit')).toBe('1000');
   });

   it('sends each id once', async () => {
      const tokens = seedUsers();
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ['a1'], bob: [] }),
      );

      await getOffersById('alice', ['a1', 'a1', 'a1']);

      expect(
         new URL(requests[0].request.url).searchParams.getAll('offer.id'),
      ).toEqual(['a1']);
   });

   it('splits many ids into requests of 100', async () => {
      const tokens = seedUsers();
      const ids = Array.from({ length: 250 }, (_, i) => `a${i}`);
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ids, bob: [] }),
      );

      const offers = await getOffersById('alice', ids);

      expect(offers).toHaveLength(250);
      expect(
         requests.map(
            ({ request }) =>
               new URL(request.url).searchParams.getAll('offer.id').length,
         ),
      ).toEqual([100, 100, 50]);
   });

   it('does not call Allegro when there are no ids', async () => {
      seedUsers();
      const { fetchMock } = mockFetch(() => offersPage([]));

      await expect(getOffersById('alice', [])).resolves.toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('does not add the delivery offer', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: [] }));

      const offers = await getOffersById('alice', ['a1']);

      expect(offers.map((o) => o.externalId)).toEqual(['a1']);
   });

   it('returns nothing for ids the account does not own', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: ['b1'] }));

      await expect(getOffersById('alice', ['b1'])).resolves.toEqual([]);
   });

   it('rejects with INVALID_REFERENCE for an unknown user', async () => {
      seedUsers();
      mockFetch(() => offersPage([]));

      await expect(getOffersById('ghost', ['a1'])).rejects.toSatisfy(
         (error: AllegroError) => error.code === 'INVALID_REFERENCE',
      );
   });
});
