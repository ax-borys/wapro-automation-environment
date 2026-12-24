import type { Channel } from '@wae/contract';
import { create } from 'zustand';
import { createLatest } from '@/lib/latest';

type ChannelsStore = {
   /** Connected and disabled ones. null = not loaded yet. */
   channels: Array<Channel> | null;
   setChannels: (channels: Array<Channel>) => void;
   /** Replaces a channel whose settings staff saved. */
   saveChannel: (channel: Channel) => void;
};

/** Which data of a channel is the latest: loaded, or saved here. */
export const latestChannels = createLatest<Channel>();

export const useChannelsStore = create<ChannelsStore>()((set) => ({
   channels: null,
   setChannels: (channels) => set({ channels }),
   saveChannel: (saved) => {
      latestChannels.change(saved.id, saved);
      set(({ channels }) => ({
         channels:
            channels?.map((channel) =>
               channel.id === saved.id ? saved : channel,
            ) ?? null,
      }));
   },
}));
