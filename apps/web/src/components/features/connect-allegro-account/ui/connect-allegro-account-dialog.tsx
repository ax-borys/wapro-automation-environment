'use client';

import { useEffect, useState } from 'react';
import * as v from 'valibot';
import {
   ArrowSquareOutIcon,
   CheckCircleIcon,
   CheckIcon,
   CopyIcon,
   PlugsIcon,
   WarningCircleIcon,
   XCircleIcon,
} from '@phosphor-icons/react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
   useAppDialog,
} from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
   Field,
   FieldDescription,
   FieldError,
   FieldLabel,
} from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { PROBLEM_MESSAGE } from '@/entities/allegro-account';
import type {
   AllegroAccount,
   AllegroAccountsController,
   AllegroAuthorization,
} from '@/entities/allegro-account';
import { errorMessage, errorModelSchema, useError } from '@/entities/error';
import { useNow } from '@/hooks/use-now';
import { timeLeft } from '@/lib/time-left';

type Props = {
   controller: AllegroAccountsController;
   open: boolean;
   onOpenChange: (open: boolean) => void;
   /** Account to follow; leave null to start by naming a new account. */
   accountName: string | null;
};

/**
 * Walks through connecting an Allegro account: name it, approve access on
 * Allegro, done. The account's state comes from the controller, which keeps
 * checking it, so the dialog only shows where things stand.
 */
export function ConnectAllegroAccountDialog({
   controller,
   open,
   onOpenChange,
   accountName,
}: Props) {
   const [name, setName] = useState<string | null>(accountName);
   const [wasOpen, setWasOpen] = useState(open);
   const { raiseError } = useError();

   // Start from the account asked for each time the dialog opens.
   if (open !== wasOpen) {
      setWasOpen(open);
      if (open) {
         setName(accountName);
      }
   }

   const account = name
      ? controller.accounts?.find((a) => a.name === name)
      : undefined;

   return (
      <AppDialog
         open={open}
         onOpenChange={onOpenChange}
         onSubmitError={raiseError}
      >
         <AppDialogContent>
            {account ? (
               <AccountStep account={account} controller={controller} />
            ) : (
               <NameStep
                  onConnect={async (value) => {
                     const created = await controller.connect(value);
                     setName(created.name);
                  }}
               />
            )}
         </AppDialogContent>
      </AppDialog>
   );
}

/** Where an account being connected stands: waiting, connected or failed. */
function AccountStep({
   account,
   controller,
}: {
   account: AllegroAccount;
   controller: AllegroAccountsController;
}) {
   switch (account.status) {
      case 'AUTHORIZATION_PENDING':
         return (
            <ApproveStep
               accountName={account.name}
               authorization={account.authorization}
               checkFailing={controller.isCheckFailing(account.name)}
            />
         );
      case 'CONNECTED':
         return <ConnectedStep account={account} />;
      case 'REAUTHORIZATION_REQUIRED':
         return (
            <FailedStep
               account={account}
               onRetry={async () => {
                  await controller.reauthorize(account.name);
               }}
            />
         );
   }
}

function NameStep({
   onConnect,
}: {
   onConnect: (name: string) => Promise<void>;
}) {
   const [value, setValue] = useState('');
   const [nameError, setNameError] = useState<string | null>(null);
   const { submit } = useAppDialog();

   // Returns false: the dialog stays open and moves on to the next step.
   const connect = async () => {
      if (!value.trim()) {
         setNameError('Enter a name.');
         return false;
      }

      try {
         await onConnect(value);
      } catch (error) {
         const parsed = v.safeParse(errorModelSchema, error);

         // Problems with the name belong next to the field; anything else
         // (Allegro unreachable, server error) goes to the app's error dialog.
         if (
            !parsed.success ||
            (parsed.output.code !== 'VALIDATION' &&
               parsed.output.code !== 'CONFLICT')
         ) {
            throw error;
         }

         setNameError(errorMessage(error, 'This name cannot be used.'));
      }

      return false;
   };

   return (
      <>
         <AppDialogHeader>
            <AppDialogTitle>
               <PlugsIcon /> Connect an Allegro account
            </AppDialogTitle>
            <AppDialogDescription>
               Name the account, then approve access on Allegro. Automata never
               sees the Allegro password.
            </AppDialogDescription>
         </AppDialogHeader>
         <form
            onSubmit={(e) => {
               e.preventDefault();
               void submit(connect);
            }}
         >
            <Field data-invalid={!!nameError}>
               <FieldLabel htmlFor="allegro-account-name">
                  Account name
               </FieldLabel>
               <Input
                  id="allegro-account-name"
                  placeholder="e.g. main-shop"
                  autoComplete="off"
                  autoFocus
                  maxLength={40}
                  value={value}
                  aria-invalid={!!nameError}
                  onChange={(e) => {
                     setValue(e.target.value);
                     setNameError(null);
                  }}
               />
               {nameError ? (
                  <FieldError>{nameError}</FieldError>
               ) : (
                  <FieldDescription>
                     Only used inside Automata. Letters, digits, spaces, dots,
                     dashes or underscores.
                  </FieldDescription>
               )}
            </Field>
         </form>
         <AppDialogFooter>
            <AppDialogCancel />
            <AppDialogSubmit onSubmit={connect}>Continue</AppDialogSubmit>
         </AppDialogFooter>
      </>
   );
}

function ApproveStep({
   accountName,
   authorization,
   checkFailing,
}: {
   accountName: string;
   authorization: AllegroAuthorization;
   checkFailing: boolean;
}) {
   const now = useNow();
   const left = timeLeft(authorization.expiresAt, now);
   const [copied, setCopied] = useState(false);

   useEffect(() => {
      if (!copied) {
         return;
      }

      const id = setTimeout(() => setCopied(false), 1500);

      return () => clearTimeout(id);
   }, [copied]);

   const copy = async () => {
      try {
         await navigator.clipboard.writeText(authorization.userCode);
         setCopied(true);
      } catch {
         // No clipboard access (e.g. not HTTPS): the code is still selectable.
      }
   };

   return (
      <>
         <AppDialogHeader>
            <AppDialogTitle>
               <PlugsIcon /> Approve access on Allegro
            </AppDialogTitle>
            <AppDialogDescription>
               For{' '}
               <span className="font-medium text-foreground">
                  {accountName}
               </span>
               . Sign in to Allegro as the seller whose orders you want here.
            </AppDialogDescription>
         </AppDialogHeader>

         <ol className="flex flex-col gap-4">
            <li className="flex gap-3">
               <StepNumber>1</StepNumber>
               <div className="flex flex-col gap-2 min-w-0">
                  <span>Open Allegro and sign in to the seller account.</span>
                  <Button asChild size="sm" className="w-fit">
                     <a
                        href={authorization.verificationUriComplete}
                        target="_blank"
                        rel="noopener noreferrer"
                     >
                        Open Allegro <ArrowSquareOutIcon />
                     </a>
                  </Button>
               </div>
            </li>
            <li className="flex gap-3">
               <StepNumber>2</StepNumber>
               <div className="flex flex-col gap-2 min-w-0 flex-1">
                  <span>Check that Allegro shows this code, then approve.</span>
                  <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2">
                     <code className="flex-1 font-mono text-lg font-semibold tracking-[0.2em] select-all">
                        {authorization.userCode}
                     </code>
                     <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={copy}
                        aria-label="Copy code"
                     >
                        {copied ? <CheckIcon /> : <CopyIcon />}
                     </Button>
                  </div>
               </div>
            </li>
         </ol>

         <div
            className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-muted-foreground"
            aria-live="polite"
         >
            {checkFailing ? (
               <>
                  <WarningCircleIcon className="size-4 shrink-0 text-amber-500" />
                  <span>Can’t reach Allegro right now. Trying again…</span>
               </>
            ) : (
               <>
                  <Spinner className="shrink-0" />
                  <span>Waiting for approval…</span>
               </>
            )}
            {left ? (
               <span className="ml-auto tabular-nums text-xs">
                  Code expires in {left}
               </span>
            ) : null}
         </div>

         <AppDialogFooter className="sm:justify-between sm:items-center">
            <p className="text-xs text-muted-foreground">
               You can close this. The account connects within a few minutes
               after you approve, also when this page is closed.
            </p>
            <AppDialogCancel>Close</AppDialogCancel>
         </AppDialogFooter>
      </>
   );
}

function ConnectedStep({ account }: { account: AllegroAccount }) {
   return (
      <>
         <AppDialogHeader>
            <AppDialogTitle>
               <CheckCircleIcon weight="fill" className="text-emerald-500" />
               {account.name} is connected
            </AppDialogTitle>
            <AppDialogDescription>
               {account.allegroLogin ? (
                  <>
                     Linked to the Allegro account{' '}
                     <span className="font-medium text-foreground">
                        {account.allegroLogin}
                     </span>
                     .{' '}
                  </>
               ) : null}
               Its orders now show up in Pending orders.
            </AppDialogDescription>
         </AppDialogHeader>
         <AppDialogFooter>
            <AppDialogSubmit>Done</AppDialogSubmit>
         </AppDialogFooter>
      </>
   );
}

function FailedStep({
   account,
   onRetry,
}: {
   account: Extract<AllegroAccount, { status: 'REAUTHORIZATION_REQUIRED' }>;
   onRetry: () => Promise<void>;
}) {
   return (
      <>
         <AppDialogHeader>
            <AppDialogTitle>
               <XCircleIcon weight="fill" className="text-destructive" />
               Couldn’t connect {account.name}
            </AppDialogTitle>
            <AppDialogDescription>
               {PROBLEM_MESSAGE[account.problem]} Try again to get a new code.
            </AppDialogDescription>
         </AppDialogHeader>
         <AppDialogFooter>
            <AppDialogCancel>Close</AppDialogCancel>
            <AppDialogSubmit
               onSubmit={async () => {
                  await onRetry();
                  return false;
               }}
            >
               Try again
            </AppDialogSubmit>
         </AppDialogFooter>
      </>
   );
}

function StepNumber({ children }: { children: React.ReactNode }) {
   return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
         {children}
      </span>
   );
}
