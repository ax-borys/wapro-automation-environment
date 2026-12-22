import { servicesWithoutSchema } from '@wae/test';
import * as offer from '../index';

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(offer)).toEqual([]);
});
