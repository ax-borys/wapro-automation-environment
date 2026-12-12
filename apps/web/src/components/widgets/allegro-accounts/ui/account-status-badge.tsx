import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { STATUS_LABEL } from '@/entities/allegro-account';
import type { AllegroAccountStatus } from '@/entities/allegro-account';

const DOT: Record<AllegroAccountStatus, string> = {
   CONNECTED: 'bg-emerald-500',
   AUTHORIZATION_PENDING: 'bg-amber-500 animate-pulse',
   REAUTHORIZATION_REQUIRED: 'bg-destructive',
};

export function AccountStatusBadge({
   status,
}: {
   status: AllegroAccountStatus;
}) {
   return (
      <Badge
         variant={
            status === 'REAUTHORIZATION_REQUIRED' ? 'destructive' : 'outline'
         }
         className="gap-1.5"
      >
         <span className={cn('size-1.5 rounded-full', DOT[status])} />
         {STATUS_LABEL[status]}
      </Badge>
   );
}
