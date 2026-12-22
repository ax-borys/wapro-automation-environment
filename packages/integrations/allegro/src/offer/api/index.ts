export type { QueryParams } from './fetch-offers';

// Only 'true' turns it on: Boolean('false') would be true as well.
const mockingServiceMode = process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';

export const fetchOffers = mockingServiceMode
   ? (await import('../../mock/allegro')).fetchOffers
   : (await import('./fetch-offers')).fetchOffers;
