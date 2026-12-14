const SHARE_CACHE = 'qa-base-share-v1';
const SHARE_KEY = '/__qa_shared_screenshot__';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'POST') return;

  const url = new URL(request.url);
  const isSharePost =
    url.origin === self.location.origin &&
    (url.searchParams.has('share-target') ||
      url.pathname === '/share-target' ||
      url.pathname === '/' ||
      url.pathname === '/index.html');

  if (!isSharePost) return;

  event.respondWith(
    (async () => {
      try {
        const formData = await request.formData();
        let file = formData.get('media');

        if (!file || typeof file.arrayBuffer !== 'function') {
          for (const [, val] of formData.entries()) {
            if (val && typeof val.arrayBuffer === 'function' && val.size > 0) {
              file = val;
              break;
            }
          }
        }

        if (file && typeof file.arrayBuffer === 'function') {
          const buffer = await file.arrayBuffer();
          const cache = await caches.open(SHARE_CACHE);
          await cache.put(
            new Request(SHARE_KEY),
            new Response(buffer, {
              headers: {
                'Content-Type': file.type || 'image/png',
                'X-File-Name': encodeURIComponent(file.name || 'screenshot.png'),
                'Cache-Control': 'no-store'
              }
            })
          );
        }
      } catch (err) {
        console.error('[QA BASE SW] 공유 이미지 수신 실패:', err);
      }

      return Response.redirect('/?shared-layout=1&ts=' + Date.now(), 303);
    })()
  );
});