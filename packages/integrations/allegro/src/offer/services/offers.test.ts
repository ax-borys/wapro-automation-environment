import { describe, expect, it } from 'vitest';
import { getOffersById } from './get-offers';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import { bearer, jsonResponse, mockFetch } from '@wae/test';
import { freshToken, makeUser, offersPage } from '../../testing';

const getOffers = (name: string, offerIds: Array<string>) =>
   getOffersById({ name, allegroLogin: name }, offerIds);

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

describe('getOffersById', () => {
   it("asks only the given user's account, with that user's token", async () => {
      const tokens = seedUsers();
      const { requests } = mockFetch(
         offersByAccount(tokens, { alice: ['a1', 'a2'], bob: ['b1'] }),
      );

      const offers = await getOffers('alice', ['a1', 'a2']);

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

      await getOffers('alice', ['a1', 'a1', 'a1']);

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

      const offers = await getOffers('alice', ids);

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

      await expect(getOffers('alice', [])).resolves.toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('maps offers and switches the image to the 128px version', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: [] }));

      const offers = await getOffers('alice', ['a1']);

      expect(offers).toEqual([
         {
            externalId: 'a1',
            title: 'Offer a1',
            imgSrc: 'https://a.allegroimg.com/s128b/a1.jpg',
         },
      ]);
   });

   it('rejects when the request fails', async () => {
      seedUsers();
      mockFetch(() => jsonResponse({ errors: [] }, 403));

      await expect(getOffers('alice', ['a1'])).rejects.toBeInstanceOf(
         AllegroError,
      );
   });

   it('returns nothing for ids the account does not own', async () => {
      const tokens = seedUsers();
      mockFetch(offersByAccount(tokens, { alice: ['a1'], bob: ['b1'] }));

      await expect(getOffers('alice', ['b1'])).resolves.toEqual([]);
   });

   it('rejects with INVALID_REFERENCE for an unknown user', async () => {
      seedUsers();
      mockFetch(() => offersPage([]));

      await expect(getOffers('ghost', ['a1'])).rejects.toSatisfy(
         (error: AllegroError) => error.code === 'INVALID_REFERENCE',
      );
   });
});
