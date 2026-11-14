import type { MetadataRoute } from 'next';

/** Web app manifest: what makes the site installable to a phone's home screen. Served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Lightning',
    short_name: 'Lightning',
    description: 'Check in to your run and find your clan.',
    // The home route sends runners to their runs and organisers to their events.
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#C62E2E',
    theme_color: '#C62E2E',
    lang: 'en',
    categories: ['sports', 'fitness', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'My runs', short_name: 'My runs', url: '/me', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Organiser dashboard', short_name: 'Dashboard', url: '/events', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
  };
}
