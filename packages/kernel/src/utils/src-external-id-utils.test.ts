import { mapBySrcExternalId } from './src-external-id-utils';

describe('mapBySrcExternalId()', () => {
   it('keeps pairs apart that read the same when glued together', () => {
      // Glued as text, both pairs are 'wapro1x'.
      const a = { src: 'wapro', externalId: '1x' };
      const b = { src: 'wapro1', externalId: 'x' };

      const [map, key] = mapBySrcExternalId([a, b]);

      expect(map.size).toBe(2);
      expect(map.get(key('wapro', '1x'))).toBe(a);
      expect(map.get(key('wapro1', 'x'))).toBe(b);
   });
});
