import type { Channel } from '@wae/contract';
import { create } from 'zustand';
import { createLatest, createLatestList } from '@/lib/latest';

type ChannelsStore = {
   /** Connected and disabled ones. null = not loaded yet. */
   channels: Array<Channel> | null;
   /** When the channels were asked for. null = not loaded yet. */
   loadedAt: Date | null;
   setChannels: (channels: Array<Channel>, loadedAt: Date) => void;
   /** Replaces a channel whose settings staff saved. */
   saveChannel: (channel: Channel) => void;
};

/** Which data of a channel is the latest: loaded, or saved here. */
export const latestChannels = createLatest<Channel>();

/** Which load says what channels there are. */
export const latestChannelList = createLatestList();

export const useChannelsStore = create<ChannelsStore>()((set) => ({
   channels: null,
   loadedAt: null,
   setChannels: (channels, loadedAt) => set({ channels, loadedAt }),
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
