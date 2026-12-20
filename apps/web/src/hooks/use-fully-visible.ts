import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

/**
 * Ids of the elements that are completely inside the scroll area `rootRef`.
 * Elements are found by `attribute`, whose value is the id. Pass the rendered
 * ids: the elements are looked up again whenever they change.
 */
export function useFullyVisible(
   rootRef: RefObject<HTMLElement | null>,
   attribute: `data-${string}`,
   ids: Array<string>,
): ReadonlySet<string> {
   const [visible, setVisible] = useState<ReadonlySet<string>>(new Set());
   const idsKey = ids.join();

   useEffect(() => {
      const root = rootRef.current;

      if (!root || !idsKey) {
         return;
      }

      const observer = new IntersectionObserver(
         (entries) =>
            setVisible((prev) => {
               const next = new Set(prev);

               for (const entry of entries) {
                  const id = entry.target.getAttribute(attribute);

                  if (!id) {
                     continue;
                  }

                  // 0.99, not 1: sub-pixel rounding can keep a fully shown
                  // element just under 1.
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
         .querySelectorAll(`[${attribute}]`)
         .forEach((el) => observer.observe(el));

      return () => observer.disconnect();
   }, [rootRef, attribute, idsKey]);

   return visible;
}
