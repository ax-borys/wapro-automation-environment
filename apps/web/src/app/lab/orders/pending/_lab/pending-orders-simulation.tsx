'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
   ArrowCounterClockwiseIcon,
   MagnifyingGlassIcon,
   ReceiptIcon,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Toolbar, ToolbarPaginationPanel } from '@/components/ui/toolbar';
import {
   Empty,
   EmptyDescription,
   EmptyHeader,
   EmptyMedia,
   EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';
import { SplitCard } from '@/app/lab/order-card/_lab/variants/v03-split';
import {
   getDocumentNumber,
   getStage,
   recipientName,
} from '@/app/lab/order-card/_lab/shared';
import type { LabOrder } from '@/app/lab/order-card/_lab/demo-orders';
import { usePendingOrdersSimulation } from './use-pending-orders-simulation';

type DocumentFilter = 'ALL' | LabOrder['documentType'];

// Smaller than the real list's 20 so the 20 demo orders span two pages.
const PAGE_SIZE = 10;

/** Smoothly centres `el` inside the scroll container, unless the user prefers reduced motion. */
function centerIn(container: HTMLElement, el: HTMLElement) {
   const offset =
      el.getBoundingClientRect().top - container.getBoundingClientRect().top;
   const free = container.clientHeight - el.offsetHeight;
   // A card taller than the viewport is aligned to the top so its header stays visible.
   const top = container.scrollTop + offset - Math.max(free / 2, 0);
   const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   container.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
}

const matches = (order: LabOrder, query: string) => {
   const q = query.trim().toLowerCase();
   if (!q) {
      return true;
   }
   return [
      order.externalId,
      recipientName(order),
      ...order.positions.map((p) => p.title),
   ].some((text) => text.toLowerCase().includes(q));
};

const isOpen = (o: LabOrder) => ['needs-number', 'ready'].includes(getStage(o));

export function PendingOrdersSimulation() {
   const sim = usePendingOrdersSimulation();
   const [filter, setFilter] = useState<DocumentFilter>('ALL');
   const [query, setQuery] = useState('');
   const [page, setPage] = useState(0);
   const scroller = useRef<HTMLDivElement>(null);

   const visible = useMemo(
      () =>
         sim.orders.filter(
            (o) =>
               (filter === 'ALL' || o.documentType === filter) &&
               matches(o, query),
         ),
      [sim.orders, filter, query],
   );
   const visibleIds = visible.map((o) => o.id);

   const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
   const pageIndex = Math.min(page, pageCount - 1);
   const pageOrders = visible.slice(
      pageIndex * PAGE_SIZE,
      (pageIndex + 1) * PAGE_SIZE,
   );
   const pageIds = pageOrders.map((o) => o.id);

   const goToPage = (index: number) => {
      setPage(index);
      scroller.current?.scrollTo({ top: 0 });
   };

   /** Brings the next order on this page that still needs work to the middle. */
   const centerNextAfter = useEffectEvent((id: string) => {
      const index = pageOrders.findIndex((o) => o.id === id);
      const next = pageOrders
         .slice(index + 1)
         .find(
            (o) =>
               !['recorded', 'recording', 'cancelled'].includes(getStage(o)),
         );
      const container = scroller.current;
      const el =
         next &&
         container?.querySelector<HTMLElement>(`[data-order-id="${next.id}"]`);
      if (container && el) {
         centerIn(container, el);
      }
   });

   // The order whose Record button was clicked last; we scroll once it's actually recorded.
   const awaitingId = useRef<string | null>(null);

   useEffect(() => {
      const id = awaitingId.current;
      if (!id) {
         return;
      }
      const order = sim.orders.find((o) => o.id === id);
      const stage = order ? getStage(order) : null;
      if (stage === 'recording' || stage === 'ready') {
         return;
      }
      // Recorded: move on. Anything else (reset, cancelled) just stops waiting.
      if (stage === 'recorded') {
         centerNextAfter(id);
      }
      awaitingId.current = null;
   }, [sim.orders]);

   const recordAndFollow = (order: LabOrder) => {
      sim.toLab(order, visibleIds).record();
      awaitingId.current = order.id;
   };

   // Cards fully inside the scroll area; F10 only acts on one of these.
   const [fullyVisible, setFullyVisible] = useState<ReadonlySet<string>>(
      new Set(),
   );
   const pageKey = pageIds.join();

   useEffect(() => {
      const root = scroller.current;
      if (!root || sim.phase !== 'ready') {
         return;
      }
      const observer = new IntersectionObserver(
         (entries) =>
            setFullyVisible((prev) => {
               const next = new Set(prev);
               for (const entry of entries) {
                  const id = entry.target.getAttribute('data-order-id');
                  if (!id) {
                     continue;
                  }
                  // 0.99, not 1: sub-pixel rounding can keep a fully shown card just under 1.
                  if (entry.intersectionRatio >= 0.99) {
                     next.add(id);
                  } else {
                     next.delete(id);
                  }
               }
               return next;
            }),
         { root, threshold: [0.99, 1] },
      );
      root
         .querySelectorAll('[data-order-id]')
         .forEach((el) => observer.observe(el));
      return () => observer.disconnect();
   }, [pageKey, sim.phase]);

   // The card whose number field has focus, so F10 can save the typed number and record.
   const [focusedId, setFocusedId] = useState<string | null>(null);

   const focusedOrder = pageOrders.find((o) => o.id === focusedId);
   /**
    * F10 target: the focused card if it's fully visible and open, otherwise the
    * first fully visible card that is ready to record.
    */
   const f10Target =
      focusedOrder && fullyVisible.has(focusedOrder.id) && isOpen(focusedOrder)
         ? focusedOrder
         : pageOrders.find(
              (o) => fullyVisible.has(o.id) && getStage(o) === 'ready',
           );

   const onF10 = useEffectEvent((e: KeyboardEvent) => {
      if (e.key !== 'F10' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
         return;
      }
      // Stops the browser's own F10 (menu bar on Windows/Linux).
      e.preventDefault();
      if (e.repeat || !f10Target) {
         return;
      }

      const active = document.activeElement;
      if (f10Target.id === focusedId && active instanceof HTMLInputElement) {
         const typed = active.value.trim();
         if (!typed && !getDocumentNumber(f10Target)) {
            return;
         }
         if (typed && typed !== String(getDocumentNumber(f10Target) ?? '')) {
            sim.toLab(f10Target, visibleIds).setNumber(typed);
         }
      }
      recordAndFollow(f10Target);
   });

   useEffect(() => {
      window.addEventListener('keydown', onF10);
      return () => window.removeEventListener('keydown', onF10);
   }, []);

   const recorded = sim.orders.filter((o) => getStage(o) === 'recorded').length;
   const counts = {
      ALL: sim.orders.length,
      RECEIPT: sim.orders.filter((o) => o.documentType === 'RECEIPT').length,
      INVOICE: sim.orders.filter((o) => o.documentType === 'INVOICE').length,
   };

   // Like the real list, "select all" covers the current page.
   const selectedVisible = pageOrders.filter((o) => sim.selected.has(o.id));
   const allSelected =
      pageOrders.length > 0 && selectedVisible.length === pageOrders.length;
   const readySelected = selectedVisible.filter((o) => getStage(o) === 'ready');

   return (
      <div className="flex min-h-0 flex-1 flex-col">
         <div className="flex flex-wrap items-center gap-3 border-b px-4 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none">
               <Checkbox
                  checked={allSelected}
                  disabled={sim.phase !== 'ready'}
                  onCheckedChange={() =>
                     sim.setSelected(
                        allSelected
                           ? new Set(
                                [...sim.selected].filter(
                                   (id) => !pageIds.includes(id),
                                ),
                             )
                           : new Set([...sim.selected, ...pageIds]),
                     )
                  }
               />
               {selectedVisible.length
                  ? `${selectedVisible.length} selected`
                  : `Select all (${pageOrders.length})`}
            </label>
            {selectedVisible.length ? (
               <Button
                  size="sm"
                  variant="outline"
                  disabled={!readySelected.length}
                  onClick={() => sim.record(readySelected.map((o) => o.id))}
               >
                  <ReceiptIcon /> Record selected
                  {readySelected.length !== selectedVisible.length ? (
                     <span className="text-muted-foreground">
                        ({readySelected.length} ready)
                     </span>
                  ) : null}
               </Button>
            ) : null}

            <div className="relative mx-auto w-full max-w-sm">
               <MagnifyingGlassIcon className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
               <Input
                  value={query}
                  onChange={(e) => {
                     setQuery(e.target.value);
                     goToPage(0);
                  }}
                  placeholder="Search order, buyer or product"
                  className="h-8 pl-8"
               />
            </div>

            <div
               role="radiogroup"
               aria-label="Document type"
               className="inline-flex rounded-lg bg-muted p-0.5"
            >
               {(['ALL', 'RECEIPT', 'INVOICE'] as const).map((value) => (
                  <button
                     key={value}
                     type="button"
                     role="radio"
                     aria-checked={filter === value}
                     onClick={() => {
                        setFilter(value);
                        goToPage(0);
                     }}
                     className={cn(
                        'h-7 cursor-pointer rounded-md px-2.5 text-sm font-medium text-muted-foreground',
                        filter === value &&
                           'bg-background text-foreground shadow-sm',
                     )}
                  >
                     {value === 'ALL'
                        ? 'All'
                        : value === 'RECEIPT'
                          ? 'Receipts'
                          : 'Invoices'}{' '}
                     <span className="text-xs tabular-nums opacity-70">
                        {counts[value]}
                     </span>
                  </button>
               ))}
            </div>

            <span className="text-sm text-muted-foreground tabular-nums">
               {recorded}/{sim.orders.length} recorded
            </span>
            <Button
               size="sm"
               variant="ghost"
               onClick={sim.reset}
               title="Start the simulation again"
            >
               <ArrowCounterClockwiseIcon /> Reset
            </Button>
         </div>

         <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
            {sim.phase !== 'ready' ? (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyMedia variant="icon">
                        <Spinner />
                     </EmptyMedia>
                     <EmptyTitle className="shimmer">
                        {sim.phase === 'offers'
                           ? 'Loading offers…'
                           : 'Loading orders…'}
                     </EmptyTitle>
                     <EmptyDescription>
                        Simulated: offers load first, then the pending orders.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : visible.length ? (
               <div className="flex max-w-6xl flex-col gap-4 p-4">
                  {pageOrders.map((order) => {
                     const lab = sim.toLab(order, visibleIds);
                     return (
                        <div
                           key={order.id}
                           data-order-id={order.id}
                           onFocus={(e) =>
                              setFocusedId(
                                 e.target instanceof HTMLInputElement
                                    ? order.id
                                    : null,
                              )
                           }
                           onBlur={(e) => {
                              if (!e.currentTarget.contains(e.relatedTarget)) {
                                 setFocusedId(null);
                              }
                           }}
                        >
                           <SplitCard
                              lab={{
                                 ...lab,
                                 record: () => recordAndFollow(order),
                              }}
                              recordShortcut={{
                                 key: 'F10',
                                 active: f10Target?.id === order.id,
                              }}
                           />
                        </div>
                     );
                  })}
               </div>
            ) : (
               <Empty className="w-full">
                  <EmptyHeader>
                     <EmptyTitle>No orders found</EmptyTitle>
                     <EmptyDescription>
                        No orders match the search or filter.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            )}
         </div>

         <Toolbar className="w-full shrink-0 border-t border-border bg-background">
            <ToolbarPaginationPanel
               className="mx-auto gap-2"
               onNext={() => goToPage(pageIndex + 1)}
               onPrevious={() => goToPage(pageIndex - 1)}
               isNextPageAvailable={pageIndex + 1 < pageCount}
               isPreviousPageAvailable={pageIndex > 0}
               onPage={goToPage}
               totalPageCount={pageCount}
               currentPageIndex={pageIndex}
               onReset={() => goToPage(0)}
            />
         </Toolbar>
      </div>
   );
}
