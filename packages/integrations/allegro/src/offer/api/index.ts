import { isAllegroMocked } from '../../is-mocked';

export type { QueryParams } from './fetch-offers';

export const fetchOffers = isAllegroMocked
   ? (await import('../../mock/allegro')).fetchOffers
   : (await import('./fetch-offers')).fetchOffers;
