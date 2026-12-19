'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import {
   ArrowsClockwiseIcon,
   DotsThreeIcon,
   KeyIcon,
   LinkBreakIcon,
   StorefrontIcon,
} from '@phosphor-icons/react';
import {
   Item,
   ItemActions,
   ItemContent,
   ItemDescription,
   ItemMedia,
   ItemTitle,
} from '@/components/ui/item';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { PROBLEM_MESSAGE } from '@/entities/allegro-account';
import type { AllegroAccount } from '@/entities/allegro-account';
import { useNow } from '@/hooks/use-now';
import { timeLeft } from '@/lib/time-left';
import { cn } from '@/lib/utils';
import { AccountStatusBadge } from './account-status-badge';

type Props = {
   account: AllegroAccount;
   checkFailing: boolean;
   onShowCode: () => void;
   onReconnect: () => Promise<void>;
   onDisconnect: () => void;
};

export function AccountItem({
   account,
   checkFailing,
   onShowCode,
   onReconnect,
   onDisconnect,
}: Props) {
   const [reconnecting, setReconnecting] = useState(false);
   const pending = account.status === 'AUTHORIZATION_PENDING';
   const needsReconnect = account.status === 'REAUTHORIZATION_REQUIRED';
   const now = useNow(pending);

   const reconnect = async () => {
      setReconnecting(true);
      try {
         await onReconnect();
      } finally {
         setReconnecting(false);
      }
   };

   return (
      <Item
         variant="outline"
         role="listitem"
         className={cn(needsReconnect && 'border-destructive/40')}
      >
         <ItemMedia
            className={cn(
               'flex size-10 items-center justify-center rounded-lg bg-muted',
               needsReconnect && 'bg-destructive/10 text-destructive',
            )}
         >
            <StorefrontIcon className="size-5" />
         </ItemMedia>
         <ItemContent className="min-w-0">
            <ItemTitle className="flex-wrap">
               <span className="truncate">{account.name}</span>
               <AccountStatusBadge status={account.status} />
            </ItemTitle>
            <ItemDescription>
               <AccountDetails
                  account={account}
                  now={now}
                  checkFailing={checkFailing}
               />
            </ItemDescription>
         </ItemContent>
         <ItemActions>
            {pending ? (
               <Button size="sm" variant="outline" onClick={onShowCode}>
                  <KeyIcon /> Show code
               </Button>
            ) : needsReconnect ? (
               <Button size="sm" onClick={reconnect} disabled={reconnecting}>
                  {reconnecting ? <Spinner /> : <ArrowsClockwiseIcon />}
                  Reconnect
               </Button>
            ) : null}
            <DropdownMenu>
               <DropdownMenuTrigger asChild>
                  <Button
                     size="icon-sm"
                     variant="ghost"
                     aria-label={`More actions for ${account.name}`}
                  >
                     <DotsThreeIcon weight="bold" />
                  </Button>
               </DropdownMenuTrigger>
               <DropdownMenuContent align="end">
                  {account.status === 'CONNECTED' ? (
                     <>
                        <DropdownMenuItem onSelect={reconnect}>
                           <ArrowsClockwiseIcon /> Reconnect
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                     </>
                  ) : null}
                  <DropdownMenuItem
                     variant="destructive"
                     onSelect={onDisconnect}
                  >
                     <LinkBreakIcon /> Disconnect
                  </DropdownMenuItem>
               </DropdownMenuContent>
            </DropdownMenu>
         </ItemActions>
      </Item>
   );
}

function AccountDetails({
   account,
   now,
   checkFailing,
}: {
   account: AllegroAccount;
   now: number;
   checkFailing: boolean;
}) {
   const login = account.allegroLogin ? (
      <>
         Allegro account{' '}
         <span className="font-medium text-foreground">
            {account.allegroLogin}
         </span>
      </>
   ) : null;

   switch (account.status) {
      case 'CONNECTED':
         return (
            <>
               {login}
               {login && account.connectedUntil ? ' · ' : null}
               {account.connectedUntil
                  ? `Connected until ${format(new Date(account.connectedUntil), 'd MMM yyyy')}`
                  : null}
            </>
         );
      case 'AUTHORIZATION_PENDING': {
         const left = timeLeft(account.authorization.expiresAt, now);
         return (
            <>
               {checkFailing
                  ? 'Can’t reach Allegro right now. Trying again…'
                  : 'Approve access on Allegro to finish connecting.'}
               {left ? ` Code expires in ${left}.` : null}
            </>
         );
      }
      case 'REAUTHORIZATION_REQUIRED':
         return (
            <span className="text-destructive">
               {PROBLEM_MESSAGE[account.problem]} Reconnect to restore it.
            </span>
         );
   }
}
