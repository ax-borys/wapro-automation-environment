// Dev-only route: the `.dev.tsx` extension is registered only for `next dev`
// (see next.config.ts), so production builds never include /lab.
import { OrderCardLab } from './_lab/order-card-lab';

export default function OrderCardLabPage() {
   return <OrderCardLab />;
}
