'use client';

import type { Channel } from '@wae/contract';
import { formatWindow } from '@wae/kernel';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
   Field,
   FieldDescription,
   FieldGroup,
   FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageSection } from '@/components/ui/page';
import {
   connectedChannels,
   loadChannels,
   saveChannelWindows,
   useChannelsStore,
} from '@/entities/channel';
import { useError } from '@/entities/error';

const windows = [
   {
      name: 'cancellationWindow',
      label: 'Cancellation can be taken back',
      description: 'Only a cancellation made on the channel.',
   },
   {
      name: 'retryWindow',
      label: 'Dismiss orders that failed',
      description: 'Only ones that never got into Automata.',
   },
   {
      name: 'shippingWindow',
      label: 'Watch shipped orders',
      description: 'Once every item has a parcel.',
   },
] as const;

const windowsOf = (channel: Channel) => ({
   cancellationWindow: formatWindow(channel.cancellationWindow),
   retryWindow: formatWindow(channel.retryWindow),
   shippingWindow: formatWindow(channel.shippingWindow),
});

/** How long Automata keeps watching orders, per connected account. */
export function ChannelWindows() {
   const channels = useChannelsStore((s) => s.channels);
   const { raiseError } = useError();

   useEffect(() => {
      loadChannels().catch(raiseError);
   }, [raiseError]);

   const connected = connectedChannels(channels ?? []);

   // An account has a channel once its seller has confirmed it.
   if (!connected.length) {
      return null;
   }

   return (
      <PageSection
         title="How long orders are watched"
         description="Write a number with a unit: 30m, 12h or 3d. 0 ends at once, -1 never ends."
      >
         {connected.map((channel) => (
            <WindowsForm key={channel.id} channel={channel} />
         ))}
      </PageSection>
   );
}

function WindowsForm({ channel }: { channel: Channel }) {
   const { raiseError } = useError();
   const saved = windowsOf(channel);
   // Only what staff typed: the rest follows the channel.
   const [typed, setTyped] = useState<Partial<typeof saved>>({});
   const values = { ...saved, ...typed };
   const [isSaving, setIsSaving] = useState(false);
   const isChanged = windows.some(({ name }) => values[name] !== saved[name]);

   const save = async () => {
      setIsSaving(true);

      try {
         await saveChannelWindows({ channelId: channel.id, ...values });
         setTyped({});
      } catch (error) {
         raiseError(error);
      } finally {
         setIsSaving(false);
      }
   };

   return (
      <form
         className="flex flex-col gap-4 rounded-lg border p-4"
         onSubmit={(e) => {
            e.preventDefault();
            void save();
         }}
      >
         <h2 className="font-medium">{channel.name}</h2>
         <FieldGroup className="grid gap-4 sm:grid-cols-3">
            {windows.map(({ name, label, description }) => (
               <Field key={name}>
                  <FieldLabel htmlFor={`${channel.id}-${name}`}>
                     {label}
                  </FieldLabel>
                  <Input
                     id={`${channel.id}-${name}`}
                     autoComplete="off"
                     value={values[name]}
                     onChange={(e) =>
                        setTyped({ ...typed, [name]: e.target.value })
                     }
                  />
                  <FieldDescription>{description}</FieldDescription>
               </Field>
            ))}
         </FieldGroup>
         <Button
            type="submit"
            className="self-end"
            disabled={!isChanged || isSaving}
         >
            Save
         </Button>
      </form>
   );
}
