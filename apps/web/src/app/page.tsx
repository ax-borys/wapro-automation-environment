import { Page } from '@/components/ui/page';
import { BestOffers } from '@/components/widgets/best-offers';
import { BuyingHours } from '@/components/widgets/buying-hours';
import { DeliveryShare } from '@/components/widgets/delivery-share';
import { OverviewBoard } from '@/components/widgets/overview-board';
import { OverviewHeader } from '@/components/widgets/overview-header';
import { SalesOverview } from '@/components/widgets/sales-overview';
import { WorkOverview } from '@/components/widgets/work-overview';

/** Work on the left, the shop on the right. It fills the screen from xl on. */
export default function HomePage() {
   return (
      <Page className="min-h-full max-w-none gap-3 p-4">
         <OverviewHeader />
         <OverviewBoard className="flex-1 xl:grid-cols-12">
            <WorkOverview className="xl:col-span-5" />
            <div className="grid grid-cols-6 gap-px xl:col-span-7 xl:grid-rows-[auto_auto_minmax(22rem,1.5fr)_minmax(14rem,1fr)]">
               <SalesOverview
                  figureClassName="col-span-3 sm:col-span-2"
                  chartClassName="col-span-6 xl:col-span-3"
               />
               <BestOffers className="col-span-6 xl:col-span-3" />
               <BuyingHours className="col-span-6 xl:col-span-3" />
               <DeliveryShare className="col-span-6 xl:col-span-3" />
            </div>
         </OverviewBoard>
      </Page>
   );
}
