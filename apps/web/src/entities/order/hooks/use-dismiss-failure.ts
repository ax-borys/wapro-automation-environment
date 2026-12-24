import { useError } from '@/entities/error';
import { dismissFailure } from '../api/orders';
import { showDismissal } from '../show-dismissal';

/**
 * Accepts WAE's copy of an order the channel's last change couldn't be saved
 * for. A refusal opens the error dialog.
 */
export function useDismissFailure() {
   const { raiseError } = useError();

   return async (failureId: string): Promise<void> => {
      try {
         await dismissFailure(failureId);
         showDismissal(failureId);
      } catch (error) {
         raiseError(error);
      }
   };
}
