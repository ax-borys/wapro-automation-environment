'use client';

import { useState } from 'react';
import {
   ArrowClockwiseIcon,
   PlugsIcon,
   PlusIcon,
   WarningIcon,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import {
   Empty,
   EmptyContent,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '@/components/ui/empty';
import { ItemGroup } from '@/components/ui/item';
import { PageSection } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAllegroAccounts } from '@/entities/allegro-account';
import type { AllegroAccountsController } from '@/entities/allegro-account';
import { useError } from '@/entities/error';
import { ConnectAllegroAccountDialog } from '@/components/features/connect-allegro-account';
import { DisconnectAllegroAccountDialog } from '@/components/features/disconnect-allegro-account';
import { AccountItem } from './account-item';

export function AllegroAccounts() {
   const controller = useAllegroAccounts();
   const { accounts } = controller;
   const { raiseError } = useError();

   const [connectOpen, setConnectOpen] = useState(false);
   const [followed, setFollowed] = useState<string | null>(null);
   const [toDisconnect, setToDisconnect] = useState<string | null>(null);

   const openConnect = (name: string | null) => {
      setFollowed(name);
      setConnectOpen(true);
   };

   const reconnect = async (name: string) => {
      try {
         await controller.reauthorize(name);
         openConnect(name);
      } catch (error) {
         raiseError(error);
      }
   };

   const list = accounts ?? [];
   const needAttention = list.filter(
      (a) => a.status === 'REAUTHORIZATION_REQUIRED',
   ).length;

   return (
      <>
         <PageSection
            title="Allegro accounts"
            description="Seller accounts whose orders Automata pulls. Access is approved on Allegro, so Automata never sees a password."
            action={
               list.length ? (
                  <Button
                     className="shrink-0"
                     onClick={() => openConnect(null)}
                  >
                     <PlusIcon /> Connect account
                  </Button>
               ) : null
            }
         >
            {needAttention ? (
               <div
                  role="alert"
                  className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
               >
                  <WarningIcon className="size-5 shrink-0 text-destructive" />
                  <div className="flex flex-col gap-0.5">
                     <span className="font-medium">
                        {needAttention === 1
                           ? '1 account needs reconnecting'
                           : `${needAttention} accounts need reconnecting`}
                     </span>
                     <span className="text-muted-foreground">
                        New orders of these accounts aren’t loaded until they
                        are connected again.
                     </span>
                  </div>
               </div>
            ) : null}

            <AccountsBody
               controller={controller}
               onConnect={() => openConnect(null)}
               onShowCode={openConnect}
               onReconnect={reconnect}
               onDisconnect={setToDisconnect}
            />
         </PageSection>

         <ConnectAllegroAccountDialog
            controller={controller}
            open={connectOpen}
            onOpenChange={setConnectOpen}
            accountName={followed}
         />
         <DisconnectAllegroAccountDialog
            accountName={toDisconnect}
            onOpenChange={(open) => !open && setToDisconnect(null)}
            onDisconnect={controller.disconnect}
         />
      </>
   );
}

/** The list, or what to show while it loads, fails or is empty. */
function AccountsBody({
   controller,
   onConnect,
   onShowCode,
   onReconnect,
   onDisconnect,
}: {
   controller: AllegroAccountsController;
   onConnect: () => void;
   onShowCode: (name: string) => void;
   onReconnect: (name: string) => Promise<void>;
   onDisconnect: (name: string) => void;
}) {
   const { accounts, isLoading, loadError, reload } = controller;

   if (isLoading) {
      return (
         <ItemGroup aria-busy="true" aria-label="Loading accounts">
            {[0, 1].map((i) => (
               <Skeleton key={i} className="h-[74px] w-full rounded-md" />
            ))}
         </ItemGroup>
      );
   }

   if (loadError || !accounts) {
      return (
         <Empty className="border">
            <EmptyHeader>
               <EmptyMedia variant="icon">
                  <WarningIcon />
               </EmptyMedia>
               <EmptyTitle>Couldn’t load accounts</EmptyTitle>
               <EmptyDescription>
                  The Automata server didn’t answer. Check that it’s running,
                  then try again.
               </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
               <Button variant="outline" onClick={reload}>
                  <ArrowClockwiseIcon /> Try again
               </Button>
            </EmptyContent>
         </Empty>
      );
   }

   if (!accounts.length) {
      return (
         <Empty className="border">
            <EmptyHeader>
               <EmptyMedia variant="icon">
                  <PlugsIcon />
               </EmptyMedia>
               <EmptyTitle>No Allegro accounts yet</EmptyTitle>
               <EmptyDescription>
                  Connect a seller account to start pulling its orders. It takes
                  a minute: you approve access on Allegro.
               </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
               <Button onClick={onConnect}>
                  <PlusIcon /> Connect account
               </Button>
            </EmptyContent>
         </Empty>
      );
   }

   const connected = accounts.filter((a) => a.status === 'CONNECTED').length;

   return (
      <div className="flex flex-col gap-2">
         <p className="text-xs text-muted-foreground">
            {connected} of {accounts.length} connected
         </p>
         <ItemGroup className="gap-2">
            {accounts.map((account) => (
               <AccountItem
                  key={account.name}
                  account={account}
                  checkFailing={controller.isCheckFailing(account.name)}
                  onShowCode={() => onShowCode(account.name)}
                  onReconnect={() => onReconnect(account.name)}
                  onDisconnect={() => onDisconnect(account.name)}
               />
            ))}
         </ItemGroup>
      </div>
   );
}
