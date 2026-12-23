import { cn } from '@/lib/utils';

/** A scrolling page with a readable width. */
export function Page({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div className="relative min-h-0 flex-1 overflow-y-auto">
         <div
            className={cn(
               'mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-8',
               className,
            )}
            {...props}
         />
      </div>
   );
}

/** A titled part of a page, with its main action on the right. */
export function PageSection({
   title,
   description,
   action,
   children,
}: {
   title: string;
   description: string;
   action?: React.ReactNode;
   children: React.ReactNode;
}) {
   return (
      <section className="flex flex-col gap-4">
         <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-64 flex-1 flex-col gap-1">
               <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
               <p className="text-sm text-muted-foreground">{description}</p>
            </div>
            {action}
         </div>
         {children}
      </section>
   );
}
