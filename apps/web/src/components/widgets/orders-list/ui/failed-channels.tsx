import { WarningIcon } from '@phosphor-icons/react';
import type { FailedChannel } from '../model/use-pull-orders';

/** The channels whose new orders couldn't be loaded, and why. */
export function FailedChannels({
   channels,
}: {
   channels: Array<FailedChannel>;
}) {
   return channels.length ? (
      <div
         role="alert"
         className="flex shrink-0 items-start gap-2 border-b border-destructive/40 bg-destructive/5 px-6 py-2 text-sm"
      >
         <WarningIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
         <ul>
            {channels.map(({ channel, error }) => (
               <li key={channel}>
                  {channel}: new orders couldn’t be loaded. {error}
               </li>
            ))}
         </ul>
      </div>
   ) : null;
}
