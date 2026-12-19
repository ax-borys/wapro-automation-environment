'use client';

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { demoOrders } from './demo-orders';
import type { LabOrder } from './demo-orders';
import { V01Refined } from './variants/v01-refined';
import { V02Stepper } from './variants/v02-stepper';
import { V03Split } from './variants/v03-split';
import { V04Compact } from './variants/v04-compact';
import { V05QuickEntry } from './variants/v05-quick-entry';
import { V06StatusRail } from './variants/v06-status-rail';
import { V07ReceiptPreview } from './variants/v07-receipt-preview';
import { V08ProblemsFirst } from './variants/v08-problems-first';
import { V09Tile } from './variants/v09-tile';
import { V10DocumentFirst } from './variants/v10-document-first';

type Variant = {
   id: string;
   name: string;
   idea: string;
   Card: React.ComponentType<{ order: LabOrder }>;
   layout?: 'list' | 'grid' | 'dense';
};

const variants: Array<Variant> = [
   { id: '01', name: 'Refined', idea: 'Today’s layout, with one status chip, quiet document numbers, labelled actions and per-line VAT totals.', Card: V01Refined },
   { id: '02', name: 'Stepper', idea: 'A three-step checklist (link offers → number → record). The next step is highlighted.', Card: V02Stepper },
   { id: '03', name: 'Split', idea: 'Items on the left; status, totals, number and the record button in a fixed right column.', Card: V03Split },
   { id: '04', name: 'Compact row', idea: 'One dense line per order with inline number entry; expand for the item table.', Card: V04Compact, layout: 'dense' },
   { id: '05', name: 'Quick entry', idea: 'A big number field: type, press Enter, and it saves and records in one go.', Card: V05QuickEntry },
   { id: '06', name: 'Status rail', idea: 'Coloured edge plus a status line with the next step. Finished orders shrink to one line.', Card: V06StatusRail },
   { id: '07', name: 'Receipt preview', idea: 'Shows the document as it will be recorded, with VAT by rate and the number.', Card: V07ReceiptPreview },
   { id: '08', name: 'Problems first', idea: 'A banner lists what blocks recording, each with its fix in place.', Card: V08ProblemsFirst },
   { id: '09', name: 'Tile', idea: 'Narrow cards for a grid view. Gross total is the headline.', Card: V09Tile, layout: 'grid' },
   { id: '10', name: 'Document first', idea: 'Receipt/invoice switch and buyer on the card; number and record next to it.', Card: V10DocumentFirst },
];

export function OrderCardLab() {
   const [current, setCurrent] = useState(variants[0].id);

   return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
         <Tabs value={current} onValueChange={setCurrent} className="gap-0">
            <div className="sticky top-0 z-10 flex flex-col gap-3 border-b bg-background/95 px-6 py-4 backdrop-blur">
               <div className="flex items-baseline gap-3">
                  <h1 className="text-lg font-semibold">OrderCard lab</h1>
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                     dev only
                  </span>
                  <span className="text-sm text-muted-foreground">
                     Demo data · actions are simulated locally
                  </span>
               </div>
               <TabsList className="h-auto flex-wrap justify-start">
                  {variants.map((v) => (
                     <TabsTrigger key={v.id} value={v.id} className="flex-none">
                        <span className="font-mono text-xs text-muted-foreground">{v.id}</span>
                        {v.name}
                     </TabsTrigger>
                  ))}
               </TabsList>
            </div>

            {variants.map(({ id, name, idea, Card, layout = 'list' }) => (
               <TabsContent key={id} value={id} className="px-6 py-6">
                  <div className="mb-5 max-w-3xl">
                     <h2 className="font-medium">
                        {id} — {name}
                     </h2>
                     <p className="text-sm text-muted-foreground">{idea}</p>
                  </div>
                  <div
                     className={cn(
                        layout === 'grid'
                           ? 'grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4'
                           : layout === 'dense'
                             ? 'flex flex-col gap-2'
                             : 'flex max-w-6xl flex-col gap-4',
                     )}
                  >
                     {demoOrders.map((order) => (
                        <Card key={order.id} order={order} />
                     ))}
                  </div>
               </TabsContent>
            ))}
         </Tabs>
      </div>
   );
}
