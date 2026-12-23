'use client';
import { Button } from '@/components/ui/button';
import {
   Collapsible,
   CollapsibleContent,
   CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Logo } from '@/components/ui/logo';
import {
   Sidebar,
   SidebarContent,
   SidebarFooter,
   SidebarGroup,
   SidebarGroupContent,
   SidebarGroupLabel,
   SidebarHeader,
   SidebarMenu,
   SidebarMenuButton,
   SidebarMenuItem,
   SidebarMenuSub,
   SidebarMenuSubButton,
   SidebarMenuSubItem,
} from '@/components/ui/sidebar';
import {
   CompassToolIcon,
   FlaskIcon,
   HouseIcon,
   NotebookIcon,
   StorefrontIcon,
   SunIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { fetchMocked } from '@/entities/mock';
import { ChevronRight } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type MenuItem = {
   label: string;
   icon: Icon;
   links: Array<readonly [href: string, name: string]>;
};

type MenuLinkItem = { label: string; icon: Icon; href: string };

const groups: Array<{
   label: string;
   menus: Array<MenuItem | MenuLinkItem>;
}> = [
   {
      label: 'Platform',
      menus: [
         { label: 'Home', icon: HouseIcon, href: '/' },
         {
            label: 'Orders',
            icon: NotebookIcon,
            links: [
               ['/orders/pending', 'Pending'],
               ['/orders/attention', 'Needs attention'],
               ['/orders/repository', 'Repository'],
            ],
         },
      ],
   },
   {
      label: 'Integrations',
      menus: [
         {
            label: 'Allegro',
            icon: StorefrontIcon,
            links: [
               ['/integrations/allegro/offers', 'Offers'],
               ['/integrations/allegro/delivery-methods', 'Delivery methods'],
               ['/integrations/allegro/configuration', 'Configuration'],
            ],
         },
      ],
   },
   // The lab's pages exist only under `next dev`, see next.config.ts.
   ...(process.env.NODE_ENV === 'development'
      ? [
           {
              label: 'Development',
              menus: [
                 {
                    label: 'Lab',
                    icon: CompassToolIcon,
                    links: [
                       ['/lab/home', 'Home page'],
                       ['/lab/order-card', 'Order card'],
                       ['/lab/orders/pending', 'Pending orders'],
                    ] satisfies MenuItem['links'],
                 },
              ],
           },
        ]
      : []),
];

/** Whether to offer the test page. If the API is down, pages say so. */
function useMocked() {
   const [mocked, setMocked] = useState<{ allegro: boolean } | null>(null);

   useEffect(() => {
      fetchMocked().then(setMocked, () => {});
   }, []);

   return mocked;
}

export function AppSidebar() {
   const theme = useTheme();
   const mocked = useMocked();

   return (
      <Sidebar collapsible="icon">
         <SidebarHeader className="">
            <div className="flex items-center h-8 w-full overflow-hidden">
               <Button className="size-8 grow-0" asChild>
                  <Link href="/">
                     <Logo className="size-5" />
                  </Link>
               </Button>
               <div className="ml-3 h-full flex flex-col gap-3.5 justify-center space-x-3 tracking-wide mr-auto">
                  <span className="font-bold text-base leading-0">
                     Automata
                  </span>
                  <span className="text-xs leading-0 text-muted-foreground self-center translate-x-2">
                     v0.1.0 (alpha)
                  </span>
               </div>
               <Button
                  variant={'outline'}
                  className="ml-7 size-8"
                  onClick={() =>
                     theme.resolvedTheme === 'light'
                        ? theme.setTheme('dark')
                        : theme.setTheme('light')
                  }
               >
                  <SunIcon weight="bold" />
               </Button>
            </div>
         </SidebarHeader>
         <SidebarContent>
            {groups.map(({ label, menus }) => (
               <SidebarGroup key={label}>
                  <SidebarGroupLabel>{label}</SidebarGroupLabel>
                  <SidebarGroupContent>
                     <SidebarMenu>
                        {menus.map((menu) =>
                           'href' in menu ? (
                              <MenuLink key={menu.label} {...menu} />
                           ) : (
                              <Menu key={menu.label} {...menu} />
                           ),
                        )}
                     </SidebarMenu>
                  </SidebarGroupContent>
               </SidebarGroup>
            ))}
            {mocked?.allegro ? (
               <SidebarGroup>
                  <SidebarGroupLabel>Testing</SidebarGroupLabel>
                  <SidebarGroupContent>
                     <SidebarMenu>
                        <MenuLink
                           label="Test orders"
                           icon={FlaskIcon}
                           href="/mock"
                        />
                     </SidebarMenu>
                  </SidebarGroupContent>
               </SidebarGroup>
            ) : null}
         </SidebarContent>
         <SidebarFooter />
      </Sidebar>
   );
}

function MenuLink({ label, icon: Icon, href }: MenuLinkItem) {
   return (
      <SidebarMenuItem>
         <SidebarMenuButton asChild>
            <Link href={href}>
               <Icon />
               <span>{label}</span>
            </Link>
         </SidebarMenuButton>
      </SidebarMenuItem>
   );
}

function Menu({ label, icon: Icon, links }: MenuItem) {
   return (
      <Collapsible defaultOpen>
         <SidebarMenuItem>
            <CollapsibleTrigger asChild>
               <SidebarMenuButton className="flex">
                  <Icon />
                  <span>{label}</span>
                  <ChevronRight className="ml-auto" />
               </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent>
               <SidebarMenuSub>
                  {links.map(([href, name]) => (
                     <SidebarMenuSubItem key={href}>
                        <SidebarMenuSubButton asChild>
                           <Link href={href}>{name}</Link>
                        </SidebarMenuSubButton>
                     </SidebarMenuSubItem>
                  ))}
               </SidebarMenuSub>
            </CollapsibleContent>
         </SidebarMenuItem>
      </Collapsible>
   );
}
