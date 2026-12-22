'use client';

import type { Channel } from '@wae/contract';
import { toDuration } from '@wae/lib';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
   Field,
   FieldDescription,
   FieldGroup,
   FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageSection } from '@/components/ui/page';
import { changeChannelWindows, fetchChannels } from '@/entities/channel';
import { useError } from '@/entities/error';
import { useLoaded } from '@/hooks/use-loaded';

const windows = [
   {
      name: 'cancellationWindow',
      label: 'Cancellation can be taken back',
      description: 'The channel’s own only. 0d = never.',
   },
   {
      name: 'retryWindow',
      label: 'Retry orders that failed',
      description: 'After that, only a change brings it back.',
   },
   {
      name: 'shippingWindow',
      label: 'Watch shipped orders',
      description: 'For new parcels and removed items.',
   },
] as const;

const windowsOf = (channel: Channel) => ({
   cancellationWindow: toDuration(channel.cancellationWindow),
   retryWindow: toDuration(channel.retryWindow),
   shippingWindow: toDuration(channel.shippingWindow),
});

/** How long Automata keeps watching orders, per connected account. */
export function ChannelWindows() {
   const { data: channels, setData } = useLoaded(fetchChannels);
   const connected = channels?.filter((c) => c.disabledAt === null) ?? [];

   // An account becomes a channel with its first sync.
   if (!channels || !connected.length) {
      return null;
   }

   return (
      <PageSection
         title="How long orders are watched"
         description="Write a number with a unit: 30m, 12h, 3d or 1w."
      >
         {connected.map((channel) => (
            <WindowsForm
               key={channel.id}
               channel={channel}
               onSaved={(saved) =>
                  setData(channels.map((c) => (c.id === saved.id ? saved : c)))
               }
            />
         ))}
      </PageSection>
   );
}

function WindowsForm({
   channel,
   onSaved,
}: {
   channel: Channel;
   onSaved: (channel: Channel) => void;
}) {
   const { raiseError } = useError();
   const saved = windowsOf(channel);
   const [values, setValues] = useState(saved);
   const [isSaving, setIsSaving] = useState(false);
   const isChanged = windows.some(({ name }) => values[name] !== saved[name]);

   const save = async () => {
      setIsSaving(true);

      try {
         const changed = await changeChannelWindows({
            channelId: channel.id,
            ...values,
         });

         setValues(windowsOf(changed));
         onSaved(changed);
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
                        setValues({ ...values, [name]: e.target.value })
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
