import { overviewSchema } from '@wae/contract';
import { ask } from '@/lib/ask';
import { client } from '@/lib/client';

export const fetchOverview = () => ask(client.overview.$get(), overviewSchema);
