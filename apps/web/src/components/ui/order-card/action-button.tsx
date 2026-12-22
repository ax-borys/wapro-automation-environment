import type React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { Kbd } from '../kbd';
import { Marker, MarkerContent, MarkerIcon } from '../marker';

type Appearance = { icon: React.ReactNode; label: React.ReactNode };

export function OrderCardActionButton({
   isPending,
   idle,
   pending,
   shortcut,
   ...props
}: Omit<React.ComponentProps<typeof Button>, 'children'> & {
   isPending: boolean;
   idle: Appearance;
   pending: Appearance;
   /**
    * Keyboard shortcut badge. Its space is always kept, so the label doesn't
    * jump when the shortcut moves to or from this button.
    */
   shortcut?: { key: string; active: boolean };
}) {
   if (isPending) {
      return (
         <Button variant="secondary" disabled className={props.className}>
            <Marker role="status">
               <MarkerIcon className="animate-spin">{pending.icon}</MarkerIcon>
               <MarkerContent className="shimmer">
                  {pending.label}
               </MarkerContent>
            </Marker>
         </Button>
      );
   }

   return (
      <Button
         aria-keyshortcuts={shortcut?.active ? shortcut.key : undefined}
         {...props}
      >
         {idle.icon}
         {idle.label}
         {shortcut ? (
            <Kbd
               aria-hidden
               className={cn(
                  'ml-1 bg-primary-foreground/15 text-primary-foreground',
                  !shortcut.active && 'invisible',
               )}
            >
               {shortcut.key}
            </Kbd>
         ) : null}
      </Button>
   );
}
