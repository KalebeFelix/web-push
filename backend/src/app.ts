import express, { Request, Response } from 'express';
import cors from 'cors';
import webpush from 'web-push';

const app = express();
const PORT = process.env.PORT || 3001;

// Configuração do WebPush
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

// Middlewares
app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());

// Store subscriptions (em produção, use banco de dados)
const subscriptions: webpush.PushSubscription[] = [];

// Rota para obter a chave pública VAPID
app.get('/api/vapid-public-key', (req: Request, res: Response) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// Rota para salvar subscription
app.post('/api/subscribe', (req: Request, res: Response) => {
  try {
    const subscription = req.body;

    if (!subscription?.endpoint || 
        !subscription?.keys?.p256dh || 
        !subscription?.keys?.auth) {
      return res.status(400).json({ 
        error: 'Subscription inválida' 
      });
    }

    // Verifica se já existe
    const exists = subscriptions.some(s => s.endpoint === subscription.endpoint);
    if (!exists) {
      subscriptions.push(subscription);
      console.log('📱 Nova subscription:', subscription.endpoint);
    }

    res.status(201).json({ 
      success: true, 
      total: subscriptions.length 
    });
  } catch (error) {
    console.error('Erro ao salvar subscription:', error);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// Rota para enviar notificação
app.post('/api/send-notification', async (req: Request, res: Response) => {
  try {
    const { title, body, url, icon } = req.body;

    if (subscriptions.length === 0) {
      return res.status(400).json({ 
        error: 'Nenhum dispositivo cadastrado' 
      });
    }

    const payload = JSON.stringify({
      title: title || 'WebPush Test',
      body: body || 'Notificação enviada do servidor!',
      url: url || '/',
      icon: icon || '/icon.png',
      timestamp: Date.now()
    });

    const results = await Promise.allSettled(
      subscriptions.map(sub => 
        webpush.sendNotification(sub, payload)
      )
    );

    // Remove subscriptions inválidas
    let removed = 0;
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        const error: any = result.reason;
        if (error.statusCode === 410 || error.statusCode === 404) {
          console.log('❌ Removendo subscription expirada:', subscriptions[index].endpoint);
          subscriptions.splice(index, 1);
          removed++;
        } else {
          console.error('❌ Erro ao enviar:', error.body || error.message);
        }
      }
    });

    const success = results.filter(r => r.status === 'fulfilled').length;

    res.json({
      success: true,
      results: {
        enviados: success,
        falhas: results.length - success,
        removidos: removed,
        totalAtual: subscriptions.length
      }
    });

  } catch (error: any) {
    console.error('Erro ao enviar notificação:', error);
    res.status(500).json({ 
      error: error?.message || 'Erro ao enviar notificação' 
    });
  }
});

// Rota para listar subscriptions (apenas para debug)
app.get('/api/subscriptions', (req: Request, res: Response) => {
  res.json({
    total: subscriptions.length,
    endpoints: subscriptions.map(s => s.endpoint)
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log('📝 Chave pública VAPID:', process.env.VAPID_PUBLIC_KEY?.substring(0, 50) + '...');
});