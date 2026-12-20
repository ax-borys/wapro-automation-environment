'use client';

import { cn } from '@/lib/utils';
import { enableMapSet } from 'immer';
import React, { useImperativeHandle, useLayoutEffect, useRef } from 'react';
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

/**
 * Scroll area that remembers its position per `cacheKey`. Pass a `ref` to scroll
 * it from outside: those scrolls are remembered too.
 */
export function CachedScrollWrapper({
   ref,
   className,
   cacheKey,
   onScroll,
   ...props
}: Omit<React.ComponentProps<'div'>, 'ref'> & {
   cacheKey: string;
   ref?: React.Ref<HTMLDivElement | null>;
}) {
   const wrapperRef = useRef<HTMLDivElement>(null);

   useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(
      ref,
      () => wrapperRef.current,
      [],
   );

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
