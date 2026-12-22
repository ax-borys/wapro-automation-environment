/** Only 'true' turns it on: Boolean('false') would be true as well. */
export const isAllegroMocked =
   process.env.ALLEGRO_MOCKING_SERVICE_MODE === 'true';
