import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import app from './src/app.js';
import { setupTerminalWs } from './src/services/wsService.js';
import { setupMultiplayerWs, isValidMultiplayerOrigin } from './src/services/multiplayerWs.js';
import { startTrmnlScheduler } from './src/services/trmnlService.js';
import db from './src/db/db.js';
import { refreshShopLinksIfStale } from './src/services/shopLinks.js';

const PORT = process.env.PORT || 3001;
const server = createServer(app);

// ─── WebSocket servers (noServer mode for path-based routing) ────────────────
const terminalWss = new WebSocketServer({ noServer: true });
setupTerminalWs(terminalWss);

const multiplayerWss = new WebSocketServer({ noServer: true });
setupMultiplayerWs(multiplayerWss);

// Route upgrade requests to the correct WebSocket server by path
server.on('upgrade', (request, socket, head) => {
  const { pathname } = new URL(request.url, `http://${request.headers.host}`);

  if (pathname === '/ws/terminal') {
    terminalWss.handleUpgrade(request, socket, head, (ws) => {
      terminalWss.emit('connection', ws, request);
    });
  } else if (pathname === '/ws/multiplayer') {
    // Reject invalid origins before accepting the WebSocket
    if (!isValidMultiplayerOrigin(request)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    multiplayerWss.handleUpgrade(request, socket, head, (ws) => {
      multiplayerWss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Keep TRMNL's copy of the data current without waiting for a parent to open
// the Dashboard — the panel is on a wall, nobody is loading a page for it.
startTrmnlScheduler();
// Badge links to the Curiosity Untamed shop: read the shop when they're over a week old.
refreshShopLinksIfStale(db);
setInterval(() => refreshShopLinksIfStale(db), 24 * 3600 * 1000).unref();

server.listen(PORT, () => {
  console.log(`Family Dashboard server running on port ${PORT}`);
});
