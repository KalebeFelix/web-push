'use client';

import { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = '/api'; // Usa proxy do Next.js

export default function Home() {
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [notificationData, setNotificationData] = useState({
    title: '',
    body: '',
    url: '/'
  });
  const [stats, setStats] = useState({
    total: 0,
    enviados: 0,
    falhas: 0,
    removidos: 0
  });

  useEffect(() => {
    checkSupport();
  }, []);

  const checkSupport = async () => {
    // Verifica suporte
    const swSupported = 'serviceWorker' in navigator;
    const pushSupported = 'PushManager' in window;
    const notificationSupported = 'Notification' in window;
    
    console.log('Suporte:', { swSupported, pushSupported, notificationSupported });
    
    setIsSupported(swSupported && pushSupported);
    
    if (swSupported && notificationSupported) {
      setPermission(Notification.permission);
      
      try {
        // Tenta registrar o Service Worker
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('SW Registrado:', registration);
        
        // Verifica inscrição existente
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          setSubscription(sub);
          setIsSubscribed(true);
        }
      } catch (error) {
        console.error('Erro ao registrar SW:', error);
      }
    }
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const subscribe = async () => {
    try {
      setLoading(true);

      // Solicita permissão
      if (permission !== 'granted') {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== 'granted') {
          alert('Permissão negada');
          return;
        }
      }

      // Pega chave pública do servidor
      const response = await axios.get(`${API_URL}/vapid-public-key`);
      const publicKey = response.data.publicKey;
      
      console.log('Chave pública recebida:', publicKey);

      // Registra SW se necessário
      const registration = await navigator.serviceWorker.ready;
      
      // Converte a chave
      const convertedKey = urlBase64ToUint8Array(publicKey);

      // Cria subscription
      const pushSubscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey
      });

      console.log('Push subscription criada:', pushSubscription);

      // Envia para o servidor
      await axios.post(`${API_URL}/subscribe`, pushSubscription.toJSON());

      setSubscription(pushSubscription);
      setIsSubscribed(true);
      
      alert('✅ Inscrito com sucesso!');
    } catch (error: any) {
      console.error('Erro detalhado:', error);
      
      let mensagem = 'Erro ao inscrever';
      if (error.message?.includes('network')) {
        mensagem = 'Erro de rede. Verifique se o backend está rodando.';
      } else if (error.message?.includes('permission')) {
        mensagem = 'Permissão negada.';
      } else if (error.name === 'AbortError') {
        mensagem = 'Erro no serviço de push. Tente novamente.';
      }
      
      alert(`❌ ${mensagem}`);
    } finally {
      setLoading(false);
    }
  };

  const unsubscribe = async () => {
    try {
      setLoading(true);
      
      if (subscription) {
        await subscription.unsubscribe();
        setSubscription(null);
        setIsSubscribed(false);
        alert('✅ Inscrição removida!');
      }
    } catch (error) {
      console.error('Erro ao cancelar inscrição:', error);
      alert('❌ Erro ao cancelar inscrição.');
    } finally {
      setLoading(false);
    }
  };

  const sendNotification = async () => {
    try {
      setLoading(true);
      
      const response = await axios.post(`${API_URL}/send-notification`, notificationData);
      setStats(response.data.results || {});
      
      alert(`✅ Notificação enviada!`);
    } catch (error: any) {
      console.error('Erro ao enviar:', error);
      alert(`❌ Erro: ${error.response?.data?.error || error.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (!isSupported) {
    return (
      <main className="min-h-screen p-8">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold text-red-600 mb-4">
            ❌ Web Push não suportado
          </h1>
          <p>Seu navegador não suporta notificações push.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-8 bg-gray-50">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-center">
          🔔 Teste de Web Push
        </h1>

        {/* Status */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Status</h2>
          <div className="space-y-2">
            <p>
              <span className="font-medium">Service Worker:</span>{' '}
              <span className="text-green-600">✓ Registrado</span>
            </p>
            <p>
              <span className="font-medium">Permissão:</span>{' '}
              {permission === 'granted' ? (
                <span className="text-green-600">✓ Permitida</span>
              ) : permission === 'denied' ? (
                <span className="text-red-600">✗ Negada</span>
              ) : (
                <span className="text-yellow-600">○ Não solicitada</span>
              )}
            </p>
            <p>
              <span className="font-medium">Inscrição:</span>{' '}
              {isSubscribed ? (
                <span className="text-green-600">✓ Ativa</span>
              ) : (
                <span className="text-gray-500">○ Inativa</span>
              )}
            </p>
          </div>

          <div className="mt-4">
            {!isSubscribed ? (
              <button
                onClick={subscribe}
                disabled={loading}
                className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded disabled:opacity-50"
              >
                {loading ? 'Carregando...' : '📱 Inscrever-se'}
              </button>
            ) : (
              <button
                onClick={unsubscribe}
                disabled={loading}
                className="bg-red-500 hover:bg-red-600 text-white px-6 py-2 rounded disabled:opacity-50"
              >
                {loading ? 'Carregando...' : '❌ Cancelar inscrição'}
              </button>
            )}
          </div>
        </div>

        {/* Enviar Notificação */}
        {permission === 'granted' && (
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">📨 Enviar Notificação</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Título</label>
                <input
                  type="text"
                  value={notificationData.title}
                  onChange={(e) => setNotificationData({ ...notificationData, title: e.target.value })}
                  className="w-full border rounded p-2"
                  placeholder="Título da notificação"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Mensagem</label>
                <textarea
                  value={notificationData.body}
                  onChange={(e) => setNotificationData({ ...notificationData, body: e.target.value })}
                  className="w-full border rounded p-2"
                  rows={3}
                  placeholder="Conteúdo da notificação"
                />
              </div>

              <button
                onClick={sendNotification}
                disabled={loading || !isSubscribed}
                className="w-full bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded disabled:opacity-50 text-lg font-semibold"
              >
                {loading ? 'Enviando...' : '🚀 Enviar Notificação'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}