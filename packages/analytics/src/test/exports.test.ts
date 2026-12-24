import { servicesWithoutSchema } from '@wae/test';
import * as analytics from '../index';

it('exports an input schema for every service', () => {
   expect(servicesWithoutSchema(analytics)).toEqual([]);
});
