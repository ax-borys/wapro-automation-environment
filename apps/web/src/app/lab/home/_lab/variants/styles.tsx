'use client';

// The fifth round: ten looks of one page.
import type { Style } from '../both-ways';
import { BothWays } from '../both-ways';
import type { HomeData } from '../demo-home';

const styled = (name: string, style: Style) => {
   const Home = ({ data }: { data: HomeData }) => (
      <BothWays data={data} style={style} />
   );

   Home.displayName = name;

   return Home;
};

const PILLS = '[&_[data-heat]]:rounded-full';

export const S31Crown = styled('S31Crown', {
   blocks: 'tint',
   winner: 'crown',
   className:
      '[--ink:var(--color-indigo-600)] dark:[--ink:var(--color-indigo-400)]',
});

export const S32Medals = styled('S32Medals', {
   blocks: 'tint',
   winner: 'medals',
});

export const S33Race = styled('S33Race', {
   blocks: 'tint',
   winner: 'race',
   className:
      '[--ink:var(--color-blue-600)] dark:[--ink:var(--color-blue-400)]',
});

export const S34Ink = styled('S34Ink', {
   blocks: 'solid',
   winner: 'ring',
   workClassName:
      'dark bg-neutral-800 text-foreground [&_ul.grid]:bg-neutral-800',
});

export const S35Calm = styled('S35Calm', {
   blocks: 'calm',
   winner: 'plain',
});

/** Every number in the monospaced font, corners almost square. */
export const S36Mono = styled('S36Mono', {
   blocks: 'quiet',
   winner: 'inverse',
   className:
      'rounded-sm [--ink:var(--color-emerald-700)] dark:[--ink:var(--color-emerald-400)] [&_.tabular-nums]:font-mono [&_.tracking-tight]:font-mono [&_[data-heat]]:rounded-none',
});

export const S37Solid = styled('S37Solid', {
   blocks: 'solid',
   winner: 'solid',
});

/** The only one that isn't seamless: rounded tiles with room between them. */
export const S38Round = styled('S38Round', {
   blocks: 'tint',
   winner: 'float',
   className: `gap-2.5 overflow-visible rounded-none border-0 bg-transparent [--ink:var(--color-teal-600)] dark:[--ink:var(--color-teal-400)] [&_section]:rounded-2xl [&_section]:border [&_section>a]:rounded-2xl ${PILLS}`,
   halfClassName: 'gap-2.5 bg-transparent [&_ol>li]:min-h-7',
});

export const S39Night = styled('S39Night', {
   blocks: 'tint',
   winner: 'glow',
   pageClassName: 'dark bg-background text-foreground',
   className: '[--ink:var(--color-emerald-400)]',
});

export const S40Party = styled('S40Party', {
   blocks: 'quiet',
   winner: 'confetti',
   className: `rounded-2xl [--ink:var(--color-sky-600)] dark:[--ink:var(--color-sky-400)] ${PILLS}`,
});
