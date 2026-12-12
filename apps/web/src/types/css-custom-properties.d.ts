import 'react';

// Lets `style` set CSS custom properties (e.g. { '--sidebar-width': '18rem' })
// without casting to CSSProperties.
declare module 'react' {
   interface CSSProperties {
      [key: `--${string}`]: string | number | undefined;
   }
}
