'use client';

import { LinkBreakIcon } from '@phosphor-icons/react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
} from '@/components/ui/app-dialog';
import { useError } from '@/entities/error';
import { useRetained } from '@/hooks/use-retained';

type Props = {
   accountName: string | null;
   onOpenChange: (open: boolean) => void;
   onDisconnect: (name: string) => Promise<void>;
};

export function DisconnectAllegroAccountDialog({
   accountName,
   onOpenChange,
   onDisconnect,
}: Props) {
   const { raiseError } = useError();
   const shownName = useRetained(accountName);

   return (
      <AppDialog
         open={!!accountName}
         onOpenChange={onOpenChange}
         onSubmit={() => (accountName ? onDisconnect(accountName) : undefined)}
         onSubmitError={raiseError}
      >
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <LinkBreakIcon /> Disconnect {shownName}?
               </AppDialogTitle>
               <AppDialogDescription>
                  Automata stops pulling orders from this account and forgets
                  its access. Orders already pulled stay. If you connect it
                  again, syncing starts over from the configured start date.
               </AppDialogDescription>
            </AppDialogHeader>
            <p className="text-xs text-muted-foreground">
               To also remove Automata on Allegro’s side, unlink the app in the
               Allegro account settings.
            </p>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit variant="destructive">
                  Disconnect
               </AppDialogSubmit>
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
