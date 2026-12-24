import { toSeconds } from '@wae/lib';
import { keepRunning } from '../helpers/keep-running';
import { syncWaproProducts } from './sync-wapro-products';

const PAUSE_MS = toSeconds('15m') * 1000;

/** Keeps the stock up to date: GET /overview never asks WAPRO for it. */
export const startProductsJob = (): Promise<never> =>
   keepRunning("Copying WAPRO's products", syncWaproProducts, PAUSE_MS);
