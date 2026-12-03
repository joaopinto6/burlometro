const FONT = 'https://cdn.jsdelivr.net/npm/@fontsource-variable/atkinson-hyperlegible-next@5/files/atkinson-hyperlegible-next-latin-wght-normal.woff2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open('site').then((cache) => cache.addAll(['/', '/style.css', '/app.js', '/logo.svg', FONT])));
});

self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.pathname === '/partilhar') {
    event.respondWith(receiveShare(request));
  } else if (url.pathname.startsWith('/api/')) {
    // straight to the server: an old count would be wrong
  } else if (request.method === 'GET' && (url.origin === location.origin || request.url === FONT)) {
    event.respondWith(networkFirst(request));
  }
});

// Always the newest version when online, the saved one when offline
async function networkFirst(request) {
  const cache = await caches.open('site');
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

// Something shared from another app: keep it until the page picks it up (see app.js)
async function receiveShare(request) {
  const form = await request.formData();
  const cache = await caches.open('shared');
  const text = ['title', 'text', 'url'].map((name) => form.get(name)).filter(Boolean).join('\n');
  await cache.put('/shared-text', new Response(text));
  const image = form.get('image');
  if (image?.size) await cache.put('/shared-image', new Response(image));
  return Response.redirect('/?partilhado', 303);
}
