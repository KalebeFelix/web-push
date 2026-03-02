// Nome do cache
const CACHE_NAME = 'webpush-test-v1';

// Intercepta fetch para evitar erros de CORS
self.addEventListener('fetch', (event) => {
  // Não faz nada, apenas previne erros
  event.respondWith(fetch(event.request));
});

// Evento de instalação
self.addEventListener('install', (event) => {
  console.log('🔧 Service Worker instalado');
  self.skipWaiting();
});

// Evento de ativação
self.addEventListener('activate', (event) => {
  console.log('✅ Service Worker ativado');
  event.waitUntil(clients.claim());
});

// Evento de push (receber notificação)
self.addEventListener('push', (event) => {
  console.log('📩 Push recebido:', event);

  let data = {};
  
  try {
    data = event.data?.json() || {
      title: 'WebPush Test',
      body: 'Notificação recebida!',
      url: '/'
    };
  } catch (e) {
    data = {
      title: 'WebPush Test',
      body: event.data?.text() || 'Notificação recebida!',
      url: '/'
    };
  }

  const options = {
    body: data.body,
    icon: data.icon || '/icon.png',
    badge: '/badge.png',
    data: {
      url: data.url,
      timestamp: data.timestamp || Date.now()
    },
    actions: [
      {
        action: 'open',
        title: 'Abrir'
      },
      {
        action: 'close',
        title: 'Fechar'
      }
    ],
    vibrate: [200, 100, 200]
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Evento de clique na notificação
self.addEventListener('notificationclick', (event) => {
  console.log('🔔 Notificação clicada:', event);
  
  event.notification.close();

  if (event.action === 'close') {
    return;
  }

  const urlToOpen = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow(urlToOpen);
    })
  );
});