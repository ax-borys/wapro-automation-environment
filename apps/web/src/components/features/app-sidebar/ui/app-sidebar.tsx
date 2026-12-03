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
   NotebookIcon,
   PlugsIcon,
   StorefrontIcon,
   SunIcon,
} from '@phosphor-icons/react';
import { ChevronRight } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';

export function AppSidebar() {
   const theme = useTheme();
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
            <SidebarGroup>
               <SidebarGroupLabel>Platfrom</SidebarGroupLabel>
               <SidebarGroupContent>
                  <SidebarMenu>
                     <Collapsible defaultOpen>
                        <SidebarMenuItem>
                           <CollapsibleTrigger asChild>
                              <SidebarMenuButton className="flex">
                                 <NotebookIcon />
                                 <span>Orders</span>
                                 <ChevronRight className="ml-auto" />
                              </SidebarMenuButton>
                           </CollapsibleTrigger>
                           <CollapsibleContent>
                              <SidebarMenuSub>
                                 <SidebarMenuSubItem>
                                    <SidebarMenuSubButton asChild>
                                       <Link href="/orders/pending">
                                          Pending
                                       </Link>
                                    </SidebarMenuSubButton>
                                 </SidebarMenuSubItem>
                                 <SidebarMenuSubItem>
                                    <SidebarMenuSubButton asChild>
                                       <Link href="/orders/repository">
                                          Repository
                                       </Link>
                                    </SidebarMenuSubButton>
                                 </SidebarMenuSubItem>
                              </SidebarMenuSub>
                           </CollapsibleContent>
                        </SidebarMenuItem>
                     </Collapsible>
                  </SidebarMenu>
               </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
               <SidebarGroupLabel>Integrations</SidebarGroupLabel>
               <SidebarGroupContent>
                  <SidebarMenu>
                     <Collapsible defaultOpen>
                        <SidebarMenuItem>
                           <CollapsibleTrigger asChild>
                              <SidebarMenuButton className="flex">
                                 <StorefrontIcon />
                                 <span>Allegro</span>
                                 <ChevronRight className="ml-auto" />
                              </SidebarMenuButton>
                           </CollapsibleTrigger>
                           <CollapsibleContent>
                              <SidebarMenuSub>
                                 <SidebarMenuSubItem>
                                    <SidebarMenuSubButton asChild>
                                       <Link href="/integrations/allegro/offers">
                                          Offers
                                       </Link>
                                    </SidebarMenuSubButton>
                                 </SidebarMenuSubItem>
                              </SidebarMenuSub>
                              <SidebarMenuSub>
                                 <SidebarMenuSubItem>
                                    <SidebarMenuSubButton asChild>
                                       <Link href="/integrations/allegro/configuration">
                                          Configuration
                                       </Link>
                                    </SidebarMenuSubButton>
                                 </SidebarMenuSubItem>
                              </SidebarMenuSub>
                           </CollapsibleContent>
                        </SidebarMenuItem>
                     </Collapsible>
                  </SidebarMenu>
               </SidebarGroupContent>
            </SidebarGroup>
         </SidebarContent>
         <SidebarFooter />
      </Sidebar>
   );
}
