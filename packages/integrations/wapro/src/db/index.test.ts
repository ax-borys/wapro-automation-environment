import net from 'node:net';
import { expect, it, vi } from 'vitest';
import { checkWapro, initDb } from './index';

it('starts without WAPRO, and says so when WAPRO is needed', async () => {
   vi.spyOn(console, 'error').mockReturnValue();
   // Takes the connection and hangs up at once.
   const server = net.createServer((socket) => socket.destroy());
   await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
   });
   const address = server.address();
   const port = typeof address === 'object' ? address?.port : undefined;

   initDb({
      server: '127.0.0.1',
      port,
      user: 'user',
      password: 'password',
      database: 'database',
   });

   // Every try connects again.
   for (const _try of [1, 2]) {
      await expect(checkWapro()).rejects.toThrow("isn't answering");
   }

   server.close();
});
