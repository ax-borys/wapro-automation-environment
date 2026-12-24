import { db } from '@wae/db';
import { Hono } from 'hono';
import { ok } from '../helpers/ok';
import { getOverview } from './get-overview';

/** What the home page shows. Reads only our own database. */
export const overview = new Hono().get('/', async (c) =>
   c.json(
      ok(
         // The time is taken inside: the transaction may first wait for others,
         // and what they save mustn't be newer than it.
         await db.transaction((tx) => getOverview(tx, new Date())),
      ),
   ),
);
