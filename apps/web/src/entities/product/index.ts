import type { Product } from '@wae/contract';
import { productSchema } from '@wae/contract';
import { useCallback, useState } from 'react';
import * as v from 'valibot';
import { useError } from '@/entities/error';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

/** WAPRO's products, copied to WAE first, so the list is up to date. */
const fetchProducts = () => ask(client.product.$get(), v.array(productSchema));

/** Loads on demand: each call asks WAPRO, so do it when a picker opens. */
export function useProducts() {
   const [products, setProducts] = useState<Array<Product>>([]);
   const { raiseError } = useError();

   const load = useCallback(() => {
      fetchProducts().then(setProducts, raiseError);
   }, [raiseError]);

   return { products, load };
}
