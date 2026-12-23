// Dev-only route: the `.dev.tsx` extension is registered only for `next dev`
// (see next.config.ts), so production builds never include /lab.
import { Suspense } from 'react';
import { HomeLab } from './_lab/home-lab';

export default function HomeLabPage() {
   return (
      <Suspense>
         <HomeLab />
      </Suspense>
   );
}
