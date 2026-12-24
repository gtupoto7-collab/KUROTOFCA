const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3088;
const SECRET_PASS = 'ADMIRALERROR';

app.use(express.static(path.join(__dirname, 'public')));

const clients = new Map(); // ws -> { user: string }
let history = [];

function broadcast(obj, exceptWs = null) {
  const str = JSON.stringify(obj);
  for (const [client] of clients) {
    if (client !== exceptWs && client.readyState === 1) {
      client.send(str);
    }
  }
}

function broadcastOnline() {
  broadcast({ type: 'online', count: clients.size });
}

wss.on('connection', (ws) => {
  let authed = false;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!authed) {
      if (data.type === 'auth' && data.pass === SECRET_PASS) {
        authed = true;
        const user = (data.user || 'ADMIRAL').toString().trim().slice(0, 20) || 'ADMIRAL';
        clients.set(ws, { user });
        ws.send(JSON.stringify({
          type: 'auth_ok',
          online: clients.size,
          history: history.slice(-60)
        }));
        broadcastOnline();
        broadcast({
          type: 'system',
          text: `NODE LINKED // ${user} ONLINE [${clients.size}]`
        });
      } else {
        ws.send(JSON.stringify({ type: 'auth_fail' }));
      }
      return;
    }

    const meta = clients.get(ws) || { user: 'AGENT' };

    if (data.type === 'nick' && typeof data.user === 'string') {
      const nextUser = data.user.trim().slice(0, 20) || 'AGENT';
      const prev = meta.user;
      meta.user = nextUser;
      clients.set(ws, meta);
      if (prev !== nextUser) {
        broadcast({ type: 'system', text: `CALLSIGN ${prev} -> ${nextUser}` });
      }
      return;
    }

    if (data.type === 'typing') {
      broadcast({ type: 'typing', user: meta.user, active: Boolean(data.active) }, ws);
      return;
    }

    if (data.type === 'clear_all') {
      history = [];
      broadcast({ type: 'cleared', by: meta.user });
      return;
    }

    if (data.type === 'msg' && typeof data.text === 'string' && data.text.trim()) {
      const text = data.text.trim().slice(0, 1200);
      if (text === '/clear') {
        history = [];
        broadcast({ type: 'cleared', by: meta.user });
        return;
      }
      const payload = {
        type: 'msg',
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user: meta.user,
        text,
        time: new Date().toLocaleTimeString('bg-BG', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      };
      history.push(payload);
      if (history.length > 120) history = history.slice(-120);
      broadcast(payload);
    }
  });

  ws.on('close', () => {
    if (!authed) return;
    const meta = clients.get(ws);
    clients.delete(ws);
    broadcastOnline();
    if (meta) {
      broadcast({
        type: 'system',
        text: `NODE DROPPED // ${meta.user} OFFLINE [${clients.size}]`
      });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`KUROTOFCA VIP HUD ready on http://0.0.0.0:${PORT}`);
});
