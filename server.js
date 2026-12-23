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

const clients = new Set();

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
        clients.add(ws);
        ws.send(JSON.stringify({ type: 'auth_ok', online: clients.size }));
        broadcast({ type: 'system', text: '>>> ВРЪЗКАТА Е УСТАНОВЕНА [ONLINE: ' + clients.size + ']' });
      } else {
        ws.send(JSON.stringify({ type: 'auth_fail' }));
      }
      return;
    }

    if (data.type === 'msg' && typeof data.text === 'string' && data.text.trim()) {
      const payload = {
        type: 'msg',
        user: (data.user || 'АГЕНТ').slice(0, 20),
        text: data.text.trim().slice(0, 1000),
        time: new Date().toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      broadcast(payload);
    }
  });

  ws.on('close', () => {
    if (clients.delete(ws)) {
      broadcast({ type: 'system', text: '>>> ЕДИН АГЕНТ ИЗЛЕЗЕ [ONLINE: ' + clients.size + ']' });
    }
  });
});

function broadcast(obj) {
  const str = JSON.stringify(obj);
  for (const client of clients) {
    if (client.readyState === 1) client.send(str);
  }
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`KUR OT OVCA 4D VIP CHAT ready on http://0.0.0.0:${PORT}`);
});
