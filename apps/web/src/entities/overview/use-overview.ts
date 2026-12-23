import { mockOverview } from './mock';
import type { Overview } from './types';

/** Made-up numbers until the analytics exist. Only this has to change then. */
export const useOverview = (): Overview => mockOverview;
