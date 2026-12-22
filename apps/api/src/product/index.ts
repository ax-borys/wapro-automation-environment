import { db } from '@wae/db';
import { getAllProducts } from '@wae/offer';
import { Hono } from 'hono';
import { ok } from '../helpers/ok';
import { syncWaproProducts } from './sync-wapro-products';

export const product = new Hono().get('/', async (c) => {
   await syncWaproProducts();

   return c.json(ok(await db.transaction(getAllProducts)));
});
