'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { HomeData, ScenarioId } from './demo-home';
import { scenarios } from './demo-home';
import { B00First } from './variants/b00-first';
import { B01Answers } from './variants/b01-answers';
import { B02Control } from './variants/b02-control';
import { B03Centre } from './variants/b03-centre';
import { B04Colour } from './variants/b04-colour';
import { B05BestSeller } from './variants/b05-best-seller';
import { B06Soft } from './variants/b06-soft';
import { B07Night } from './variants/b07-night';
import { B08Seamless } from './variants/b08-seamless';
import { B09Names } from './variants/b09-names';
import { B10Way } from './variants/b10-way';
import { C11Full } from './variants/c11-full';
import { C12Journey } from './variants/c12-journey';
import { C13Preview } from './variants/c13-preview';
import { C14Lit } from './variants/c14-lit';
import { C15Winner } from './variants/c15-winner';
import { C16Stage } from './variants/c16-stage';
import { C17Halves } from './variants/c17-halves';
import { C18Columns } from './variants/c18-columns';
import { C19Line } from './variants/c19-line';
import { C20Next } from './variants/c20-next';
import { D21LinkedHalves } from './variants/d21-linked-halves';
import { D22Stops } from './variants/d22-stops';
import { D23LinkedSheet } from './variants/d23-linked-sheet';
import { D24Both } from './variants/d24-both';
import { D25WayOfBlocks } from './variants/d25-way-of-blocks';
import { D26Quiet } from './variants/d26-quiet';
import { D27Thirds } from './variants/d27-thirds';
import { D28Table } from './variants/d28-table';
import { D29Ink } from './variants/d29-ink';
import { D30Spine } from './variants/d30-spine';
import {
   S31Crown,
   S32Medals,
   S33Race,
   S34Ink,
   S35Calm,
   S36Mono,
   S37Solid,
   S38Round,
   S39Night,
   S40Party,
} from './variants/styles';

type Variant = {
   name: string;
   idea: string;
   Home: React.ComponentType<{ data: HomeData }>;
};

/** The number of a variation never changes, so rounds can be compared. */
const variants: Array<Variant> = [
   { name: 'First', idea: 'The bento from the first round, to compare with.', Home: B00First },
   { name: 'Answers', idea: 'Wrong, missing and to do on top, then everything that sells. One switch sets the period.', Home: B01Answers },
   { name: 'Control', idea: 'A dark column with everything that needs you, and the sales beside it.', Home: B02Control },
   { name: 'Centre', idea: 'Sales in the middle, trouble on the left, what earns it on the right.', Home: B03Centre },
   { name: 'Colour', idea: 'Colour means one thing: red is broken, amber is missing, blue is work, green is done.', Home: B04Colour },
   { name: 'Best seller', idea: 'The offers that earn the most, like products on a shelf.', Home: B05BestSeller },
   { name: 'Soft', idea: 'No lines: quiet surfaces, large numbers, and colour only where it says something.', Home: B06Soft },
   { name: 'Night', idea: 'Always dark. Nine checks in fixed places, lit when they need you.', Home: B07Night },
   { name: 'Seamless', idea: 'One sheet split by hairlines, with the most numbers. One switch sets the period.', Home: B08Seamless },
   { name: 'Names', idea: 'Names instead of counts: the orders that have waited longest.', Home: B09Names },
   { name: 'Way', idea: 'The way of an order across the top, with each problem where it stops it.', Home: B10Way },
   { name: 'Full sheet', idea: 'Everything you liked on one sheet: numbers, nine checks, names, winner, and the charts.', Home: C11Full },
   { name: 'Journey', idea: 'The way of an order is the first row, and what it earned is below.', Home: C12Journey },
   { name: 'Preview', idea: 'Nine checks in one line. Point at one to see who is behind it, click to go there.', Home: C13Preview },
   { name: 'Lit', idea: 'The nine checks are the largest part of the sheet, in full colour.', Home: C14Lit },
   { name: 'Winner', idea: 'The best offer opens the page, with the runners-up beside it.', Home: C15Winner },
   { name: 'Stage', idea: 'One large chart at a time, picked with tabs, so the rest stays calm.', Home: C16Stage },
   { name: 'Halves', idea: 'Work on the left, the shop on the right.', Home: C17Halves },
   { name: 'Columns', idea: 'Three columns, each cut where its own content ends.', Home: C18Columns },
   { name: 'Line', idea: 'The way goes down the page, with the names stuck at each stop.', Home: C19Line },
   { name: 'Next step', idea: 'The page says what to do next, and one click starts it.', Home: C20Next },
   { name: 'Linked halves', idea: 'Halves, where the list follows the block you point at.', Home: D21LinkedHalves },
   { name: 'Stops', idea: 'The line on the left chooses, the list beside it answers, the shop is on the right.', Home: D22Stops },
   { name: 'Linked sheet', idea: 'Full sheet, with a wide list beside the blocks that follows them.', Home: D23LinkedSheet },
   { name: 'Both ways', idea: 'Point at a block to change the list, or at a number to change the chart.', Home: D24Both },
   { name: 'Way of blocks', idea: 'The nine blocks stand on the way of an order, where each one stops it.', Home: D25WayOfBlocks },
   { name: 'Quiet', idea: 'Halves with almost no colour, so the one red block can’t be missed.', Home: D26Quiet },
   { name: 'Thirds', idea: 'Work, money and offers: a column for each question.', Home: D27Thirds },
   { name: 'Table', idea: 'The work as a table: who, what, how much, how long, and what to do.', Home: D28Table },
   { name: 'Ink', idea: 'Halves in two tones: work is dark, the shop is light.', Home: D29Ink },
   { name: 'Spine', idea: 'Every stop has its own row: the work on the left, its numbers beside it.', Home: D30Spine },
   { name: 'Crown', idea: 'Both ways as it was. The winner is gold with a crown, and a light passes over it now and then.', Home: S31Crown },
   { name: 'Medals', idea: 'Black charts. Gold, silver and bronze for the first three; the gold medal turns once.', Home: S32Medals },
   { name: 'Race', idea: 'Bars behind the offers show how far each one is from the winner. They grow once.', Home: S33Race },
   { name: 'Ink', idea: 'The work side is dark. A gold border turns slowly around the winner.', Home: S34Ink },
   { name: 'Calm', idea: 'Colour only for what’s wrong. The winner has a small crown and nothing moves.', Home: S35Calm },
   { name: 'Mono', idea: 'Numbers in a monospaced font, square corners. The winner is the one inverted row.', Home: S36Mono },
   { name: 'Solid', idea: 'Full colours. The winner is a gold band, and its number counts up.', Home: S37Solid },
   { name: 'Round', idea: 'Separate rounded tiles instead of one sheet. The crown floats above the winner.', Home: S38Round },
   { name: 'Night', idea: 'Always dark with green charts. The winner glows.', Home: S39Night },
   { name: 'Party', idea: 'White blocks with coloured signs. Confetti for the winner, and again when you point at it.', Home: S40Party },
];

/** Where each round starts in the list. */
const rounds = [
   { name: 'Round 2', from: 0, to: 11 },
   { name: 'Round 3', from: 11, to: 21 },
   { name: 'Round 4', from: 21, to: 31 },
   { name: 'Round 5', from: 31, to: variants.length },
];

const isScenario = (value: string | null): value is ScenarioId =>
   value !== null && value in scenarios;

/** The choice is in the address, so a variation can be linked and reloaded. */
function useChoice() {
   const pathname = usePathname();
   const params = useSearchParams();
   const scenario = params.get('data');
   const index = Number(params.get('v') ?? 31);

   const choose = (change: { v?: string; data?: string }) => {
      const next = new URLSearchParams({
         ...Object.fromEntries(params),
         ...change,
      });

      window.history.replaceState(null, '', `${pathname}?${next}`);
   };

   return {
      index: variants[index] ? index : 31,
      scenario: isScenario(scenario) ? scenario : 'busy',
      choose,
   } as const;
}

export function HomeLab() {
   const { index, scenario, choose } = useChoice();
   const variant = variants[index];
   const round = rounds.find(({ to }) => index < to) ?? rounds[0];

   return (
      <div className="flex min-h-0 flex-1 flex-col">
         <div className="flex flex-col gap-1.5 border-b bg-muted/40 px-4 py-1.5">
            <Tabs value={String(index)} onValueChange={(v) => choose({ v })}>
               <TabsList
                  aria-label="Variation"
                  className="h-auto! flex-wrap justify-start"
               >
                  {variants.slice(round.from, round.to).map(({ name }, i) => (
                     <TabsTrigger
                        key={round.from + i}
                        value={String(round.from + i)}
                        className="h-6.5 flex-none"
                     >
                        <span className="text-xs text-muted-foreground tabular-nums">
                           {round.from + i}
                        </span>
                        {name}
                     </TabsTrigger>
                  ))}
               </TabsList>
            </Tabs>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
               <Tabs
                  value={String(round.from)}
                  onValueChange={(v) => choose({ v })}
               >
                  <TabsList aria-label="Round" className="h-8!">
                     {rounds.map(({ name, from }) => (
                        <TabsTrigger key={name} value={String(from)}>
                           {name}
                        </TabsTrigger>
                     ))}
                  </TabsList>
               </Tabs>
               <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  {variant.idea}
               </p>
               <Tabs
                  value={scenario}
                  onValueChange={(data) => choose({ data })}
               >
                  <TabsList aria-label="Demo data" className="h-8!">
                     {Object.entries(scenarios).map(([id, { name }]) => (
                        <TabsTrigger key={id} value={id}>
                           {name}
                        </TabsTrigger>
                     ))}
                  </TabsList>
               </Tabs>
            </div>
         </div>
         {/* Relative, so hidden texts for screen readers scroll with it. */}
         <div className="relative min-h-0 flex-1 overflow-y-auto">
            <variant.Home
               key={`${index}-${scenario}`}
               data={scenarios[scenario].data}
            />
         </div>
      </div>
   );
}
