'use client';

import { cn } from '@/lib/utils';
import { enableMapSet } from 'immer';
import React, { useLayoutEffect, useRef } from 'react';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

enableMapSet();

type ScrollStore = {
   scrollPositions: Map<string, number>;
   getPosition: (key: string) => number | undefined;
   setPosition: (key: string, value: number) => void;
};

export const useScrollStore = create<ScrollStore>()(
   immer((set, get) => ({
      scrollPositions: new Map(),
      getPosition: (key) => get().scrollPositions.get(key),
      setPosition: (key, value) =>
         set((draft) => {
            draft.scrollPositions.set(key, value);
         }),
   })),
);

export function CachedScrollWrapper({
   className,
   cacheKey,
   onScroll,
   ...props
}: React.ComponentProps<'div'> & { cacheKey: string }) {
   const wrapperRef = useRef<HTMLDivElement>(null);

   // Restore once per key, before paint. Read imperatively so we don't subscribe.
   useLayoutEffect(() => {
      const el = wrapperRef.current;
      if (!el) {
         return;
      }
      el.scrollTop = useScrollStore.getState().getPosition(cacheKey) ?? 0;
   }, [cacheKey]);

   return (
      <div
         {...props}
         ref={wrapperRef}
         className={cn(className)}
         onScroll={(e) => {
            useScrollStore
               .getState()
               .setPosition(cacheKey, e.currentTarget.scrollTop);
            onScroll?.(e);
         }}
      />
   );
}
