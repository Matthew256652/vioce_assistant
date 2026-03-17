const { WebSocketServer } = require('ws');
const { URL } = require('node:url');

class WSGateway {
  constructor({ server, sessionManager, logger, path = '/ws/audio' }) {
    this.logger = logger;
    this.sessionManager = sessionManager;
    this.connections = new Map();

    this.wss = new WebSocketServer({ server, path });
    this.wss.on('connection', (socket, request) => {
      this.handleConnection(socket, request).catch((error) => {
        this.logger.error('ws_connection_error', { message: error.message });
        socket.close();
      });
    });
  }

  async handleConnection(socket, request) {
    const parsed = new URL(request.url, 'http://localhost');
    const callId = parsed.searchParams.get('call_id');

    if (!callId) {
      socket.send(JSON.stringify({ event: 'error', message: 'call_id is required' }));
      socket.close();
      return;
    }

    if (!this.connections.has(callId)) {
      this.connections.set(callId, new Set());
    }

    this.connections.get(callId).add(socket);
    this.logger.info('ws_connected', { active: this.connections.get(callId).size }, callId);

    const queued = await this.sessionManager.drainOutbound(callId).catch(() => []);
    for (const payload of queued) {
      socket.send(JSON.stringify(payload));
    }

    socket.on('close', () => {
      const set = this.connections.get(callId);
      if (!set) {
        return;
      }

      set.delete(socket);
      if (set.size === 0) {
        this.connections.delete(callId);
      }

      this.logger.info('ws_disconnected', { active: set.size }, callId);
    });
  }

  sendToCall(callId, payload) {
    const sockets = this.connections.get(callId);
    if (!sockets || sockets.size === 0) {
      return false;
    }

    const serialized = JSON.stringify(payload);
    for (const socket of sockets) {
      if (socket.readyState === socket.OPEN) {
        socket.send(serialized);
      }
    }

    return true;
  }
}

module.exports = WSGateway;
