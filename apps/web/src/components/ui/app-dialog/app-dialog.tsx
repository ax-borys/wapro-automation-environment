'use client';

import React, {
   createContext,
   useCallback,
   useContext,
   useEffect,
   useMemo,
   useRef,
   useState,
} from 'react';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { Kbd } from '../kbd';
import { Spinner } from '../spinner';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
   DialogTrigger,
} from '../dialog';

/**
 * Runs on submit. May be async: the dialog shows it is busy until it settles.
 * Return `false` to keep the dialog open (e.g. invalid input, or the next step
 * of a flow); anything else closes it.
 */
// Any return value is allowed: only `false` (or a promise of it) is looked at.
// oxlint-disable-next-line quality/no-unknown-returns
export type AppDialogSubmitHandler = () => unknown;

type SubmitEntry = { run: () => void; disabled: boolean };

type AppDialogContextValue = {
   pending: boolean;
   closeOnOutsideClick: boolean;
   onClosed?: () => void;
   /** Closes as a cancel: runs `onCancel`. Ignored while submitting. */
   cancel: () => void;
   /** Runs `handler` (or the dialog's `onSubmit`) and closes unless it returns false. */
   submit: (handler?: AppDialogSubmitHandler) => Promise<void>;
   /** The submit button registers itself, so F10 presses it. */
   setSubmitEntry: (entry: SubmitEntry | null) => void;
   /** The rendered content, so F10 only acts on the topmost open dialog. */
   setContent: (element: HTMLElement | null) => void;
};

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

export function useAppDialog() {
   const context = useContext(AppDialogContext);

   if (!context) {
      throw new Error('useAppDialog must be used inside <AppDialog>.');
   }

   return context;
}

/**
 * The app's dialog: icon title, content, muted footer with
 * `Cancel [Esc]` and `Save [F10]`.
 *
 * - Open state is controlled (`open` + `onOpenChange`) or not (`defaultOpen`).
 * - Esc, the close button and `AppDialogCancel` cancel: `onCancel`, then close.
 * - F10 and `AppDialogSubmit` submit: awaits `onSubmit` (or the button's own
 *   handler) and closes, unless it returned `false`. Errors keep the dialog open
 *   and go to `onSubmitError`.
 * - `onClosed` runs once the close animation ends: reset forms there.
 * - Clicking outside does not close it, so typed input is not lost by accident.
 */
export function AppDialog({
   open: openProp,
   defaultOpen = false,
   onOpenChange,
   onSubmit,
   onCancel,
   onClosed,
   onSubmitError,
   closeOnOutsideClick = false,
   children,
}: {
   open?: boolean;
   defaultOpen?: boolean;
   onOpenChange?: (open: boolean) => void;
   onSubmit?: AppDialogSubmitHandler;
   onCancel?: () => void;
   onClosed?: () => void;
   onSubmitError?: (error: unknown) => void;
   closeOnOutsideClick?: boolean;
   children: React.ReactNode;
}) {
   const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
   const [pending, setPending] = useState(false);
   const open = openProp ?? uncontrolledOpen;

   const pendingRef = useRef(false);
   const submitEntryRef = useRef<SubmitEntry | null>(null);
   const contentRef = useRef<HTMLElement | null>(null);

   // Latest props, so the handlers below stay stable.
   const propsRef = useRef({ onOpenChange, onSubmit, onCancel, onSubmitError });
   useEffect(() => {
      propsRef.current = { onOpenChange, onSubmit, onCancel, onSubmitError };
   });

   const setOpen = useCallback(
      (next: boolean) => {
         if (openProp === undefined) {
            setUncontrolledOpen(next);
         }
         propsRef.current.onOpenChange?.(next);
      },
      [openProp],
   );

   const cancel = useCallback(() => {
      if (pendingRef.current) {
         return;
      }

      propsRef.current.onCancel?.();
      setOpen(false);
   }, [setOpen]);

   const submit = useCallback(
      async (handler?: AppDialogSubmitHandler) => {
         if (pendingRef.current) {
            return;
         }

         pendingRef.current = true;
         setPending(true);

         try {
            const result = await (handler ?? propsRef.current.onSubmit)?.();

            if (result !== false) {
               setOpen(false);
            }
         } catch (error) {
            if (!propsRef.current.onSubmitError) {
               throw error;
            }

            propsRef.current.onSubmitError(error);
         } finally {
            pendingRef.current = false;
            setPending(false);
         }
      },
      [setOpen],
   );

   useEffect(() => {
      if (!open) {
         return;
      }

      const onKeyDown = (e: KeyboardEvent) => {
         if (e.key !== 'F10') {
            return;
         }

         e.preventDefault();

         // Another dialog (e.g. an error) is open on top of this one.
         const openDialogs = [
            ...document.querySelectorAll(
               '[data-slot="dialog-content"][data-state="open"]',
            ),
         ];
         if (openDialogs.at(-1) !== contentRef.current) {
            return;
         }

         const entry = submitEntryRef.current;
         if (entry && !entry.disabled) {
            entry.run();
         }
      };

      window.addEventListener('keydown', onKeyDown, { capture: true });

      return () =>
         window.removeEventListener('keydown', onKeyDown, { capture: true });
   }, [open]);

   const context = useMemo<AppDialogContextValue>(
      () => ({
         pending,
         closeOnOutsideClick,
         onClosed,
         cancel,
         submit,
         setSubmitEntry: (entry) => {
            submitEntryRef.current = entry;
         },
         setContent: (element) => {
            contentRef.current = element;
         },
      }),
      [pending, closeOnOutsideClick, onClosed, cancel, submit],
   );

   return (
      <AppDialogContext.Provider value={context}>
         <Dialog
            open={open}
            onOpenChange={(next) => (next ? setOpen(true) : cancel())}
         >
            {children}
         </Dialog>
      </AppDialogContext.Provider>
   );
}

export const AppDialogTrigger = DialogTrigger;

export function AppDialogContent({
   onAnimationEnd,
   onInteractOutside,
   onEscapeKeyDown,
   ...props
}: React.ComponentProps<typeof DialogContent>) {
   const { onClosed, closeOnOutsideClick, pending, setContent } =
      useAppDialog();

   return (
      <DialogContent
         ref={setContent}
         onInteractOutside={(e) => {
            onInteractOutside?.(e);
            if (!closeOnOutsideClick || pending) {
               e.preventDefault();
            }
         }}
         onEscapeKeyDown={(e) => {
            onEscapeKeyDown?.(e);
            if (pending) {
               e.preventDefault();
            }
         }}
         onAnimationEnd={(e) => {
            onAnimationEnd?.(e);
            if (
               e.target === e.currentTarget &&
               e.currentTarget.dataset.state === 'closed'
            ) {
               onClosed?.();
            }
         }}
         {...props}
      />
   );
}

export const AppDialogHeader = DialogHeader;

export function AppDialogTitle({
   className,
   ...props
}: React.ComponentProps<typeof DialogTitle>) {
   return (
      <DialogTitle
         className={cn('flex items-center gap-2 text-lg', className)}
         {...props}
      />
   );
}

export const AppDialogDescription = DialogDescription;

export function AppDialogFooter({
   className,
   ...props
}: React.ComponentProps<typeof DialogFooter>) {
   return (
      <DialogFooter
         className={cn(
            '-mx-6 px-6 -mb-6 py-6 rounded-b-xl border-t border-border bg-muted/50',
            className,
         )}
         {...props}
      />
   );
}

/** Cancels and closes. Label defaults to "Cancel"; use "Close" where nothing is lost. */
export function AppDialogCancel({
   children = 'Cancel',
   onClick,
   ...props
}: React.ComponentProps<typeof Button>) {
   const { cancel, pending } = useAppDialog();

   return (
      <Button
         type="button"
         variant="outline"
         tabIndex={-1}
         disabled={pending}
         {...props}
         onClick={(e) => {
            onClick?.(e);
            cancel();
         }}
      >
         {children}
         <Kbd>Esc</Kbd>
      </Button>
   );
}

/**
 * Submits the dialog; F10 presses it. Runs its own `onSubmit` if given, else the
 * dialog's. Shows a spinner while the submit is running.
 */
export function AppDialogSubmit({
   children = 'Save',
   onSubmit,
   disabled = false,
   ...props
}: Omit<React.ComponentProps<typeof Button>, 'onClick' | 'onSubmit'> & {
   onSubmit?: AppDialogSubmitHandler;
}) {
   const { submit, pending, setSubmitEntry } = useAppDialog();
   const run = () => void submit(onSubmit);

   useEffect(() => {
      setSubmitEntry({ run, disabled: disabled || pending });

      return () => setSubmitEntry(null);
   });

   return (
      <Button
         type="button"
         tabIndex={-1}
         disabled={disabled || pending}
         {...props}
         onClick={run}
      >
         {pending ? <Spinner /> : null}
         {children}
         <Kbd>F10</Kbd>
      </Button>
   );
}
