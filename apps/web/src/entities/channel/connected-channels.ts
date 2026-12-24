import type { Channel } from '@wae/contract';

/** The channels WAE syncs. A disconnected one stays, disabled. */
export const connectedChannels = (channels: Array<Channel>): Array<Channel> =>
   channels.filter(({ disabledAt }) => disabledAt === null);
