import { AllegroAccounts } from '@/components/widgets/allegro-accounts';
import { ChannelWindows } from '@/components/widgets/channel-windows';
import { Page } from '@/components/ui/page';

export default function ConfigurationPage() {
   return (
      <Page>
         <AllegroAccounts />
         <ChannelWindows />
      </Page>
   );
}
