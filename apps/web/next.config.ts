import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const defaultPageExtensions = ['tsx', 'ts', 'jsx', 'js'];

const createNextConfig = (phase: string): NextConfig => ({
   output: 'standalone',
   // `page.dev.tsx` routes (e.g. /lab) exist only under `next dev`; builds never see them.
   pageExtensions:
      phase === PHASE_DEVELOPMENT_SERVER
         ? ['dev.tsx', ...defaultPageExtensions]
         : defaultPageExtensions,
   images: {
      remotePatterns: [
         {
            protocol: 'https',
            hostname: '*.allegroimg.com',
         },
         {
            protocol: 'http',
            hostname: 'localhost',
            pathname: '/public/**',
            port: '8082',
         },
         {
            protocol: 'https',
            // The pictures of the mocked Allegro.
            hostname: 'placehold.co',
         },
      ],
      dangerouslyAllowLocalIP: true,
   },
   async rewrites() {
      return [
         {
            source: '/api/:path*',
            destination: `${process.env.API_URL ?? 'http://localhost:8082'}/:path*`,
         },
      ];
   },
});

export default createNextConfig;
