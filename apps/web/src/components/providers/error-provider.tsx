'use client';
import React, { useState } from 'react';
import { WarningCircleIcon } from '@phosphor-icons/react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogTitle,
} from '../ui/app-dialog';
import type { ErrorModel, ErrorState } from '@/entities/error';
import { errorContext, setErrorContext } from '@/entities/error';
import { useRetained } from '@/hooks/use-retained';

function ErrorDialog({
   error,
   onClose,
}: {
   error: ErrorModel | null;
   onClose?: () => void;
}) {
   const shown = useRetained(error);

   return (
      <AppDialog
         open={!!error}
         onOpenChange={(open) => (!open ? onClose?.() : null)}
         closeOnOutsideClick
      >
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle className="text-destructive">
                  <WarningCircleIcon /> Error occurred:{' '}
                  {shown?.provider ?? 'application'}
               </AppDialogTitle>
               <AppDialogDescription className="sr-only">
                  Details of the error
               </AppDialogDescription>
            </AppDialogHeader>
            <p className="text-primary/80 bg-muted p-2 rounded-md">
               {shown?.message}
            </p>
            <AppDialogFooter>
               <AppDialogCancel>Close</AppDialogCancel>
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}

export function ErrorProvider({ children }: { children: React.ReactNode }) {
   const [error, setError] = useState<ErrorState>(null);

   return (
      <errorContext.Provider value={error}>
         <setErrorContext.Provider value={setError}>
            {children}
            <ErrorDialog error={error} onClose={() => setError(null)} />
         </setErrorContext.Provider>
      </errorContext.Provider>
   );
}
