import { askWapro } from '../db';
import { productsTable } from '../db/schema';

export const getProducts = () =>
   askWapro((db) => db.select().from(productsTable));
