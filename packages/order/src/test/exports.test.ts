import { servicesWithoutSchema } from '@wae/test';
import * as order from '../index';

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(order)).toEqual([]);
});
