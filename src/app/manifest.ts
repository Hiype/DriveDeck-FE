import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'DriveDeck',
    short_name: 'DriveDeck',
    description: 'Collaborative car listing discovery and group swiping PWA.',
    theme_color: '#0B0D11',
    background_color: '#0B0D11',
    display: 'standalone',
    orientation: 'portrait',
    start_url: '/',
    scope: '/',
    share_target: {
      action: '/',
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: {
        title: 'shared_title',
        text: 'shared_text',
        url: 'shared_url',
      },
    },
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
