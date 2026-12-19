// Dev-only route: the `.dev.tsx` extension is registered only for `next dev`
// (see next.config.ts), so production builds never include /lab.
import { PendingOrdersSimulation } from './_lab/pending-orders-simulation';

export default function PendingOrdersSimulationPage() {
   return <PendingOrdersSimulation />;
}
