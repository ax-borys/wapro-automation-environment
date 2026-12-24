import { prefersReducedMotion } from './prefers-reduced-motion';

/**
 * Smoothly centres `el` inside its scroll `container`. Unlike `scrollIntoView`,
 * it never scrolls the page itself, and an element taller than the container is
 * aligned to the top so its start stays visible.
 */
export function scrollToCenter(container: HTMLElement, el: HTMLElement) {
   const offset =
      el.getBoundingClientRect().top - container.getBoundingClientRect().top;
   const free = container.clientHeight - el.offsetHeight;

   container.scrollTo({
      top: container.scrollTop + offset - Math.max(free / 2, 0),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
   });
}
