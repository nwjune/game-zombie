import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage, SoundCueType } from '../shared/zombieTypes';
import { ZombieGameEngine } from './gameEngine';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const SNAPSHOT_PATH = path.resolve(__dirname, '..', 'data', 'zombie-state.json');
const PORT = Number(process.env.PORT || 3002);
const HOST_KEY =
  process.env.HOST_KEY?.trim() || String(Math.floor(100000 + Math.random() * 900000));

type ClientRole =
  | { kind: 'host' }
  | { kind: 'board' }
  | { kind: 'player'; playerId: string | null };

const engine = new ZombieGameEngine();
const clients = new Map<WebSocket, ClientRole>();
const authFailMap = new Map<WebSocket, { fails: number; lockedUntil: number }>();

let runtimeTunnelUrl: string | null = null;

function loadSnapshotIfExists() {
  try {
    if (fs.existsSync(SNAPSHOT_PATH)) {
      const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf8');
      if (engine.importSnapshot(raw)) {
        console.log('[ZOMBIE 30] Restored snapshot from data/zombie-state.json');
      }
    }
  } catch {
    // ignore corrupt snapshot
  }
}

function saveSnapshot() {
  try {
    fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
    fs.writeFileSync(SNAPSHOT_PATH, engine.exportSnapshot(), 'utf8');
  } catch {
    // ignore snapshot write errors
  }
}

loadSnapshotIfExists();

function getLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sendStateToClient(
  ws: WebSocket,
  meta: ClientRole,
  session?: { playerId: string; reconnectCode: string },
  notice?: string | null
) {
  if (meta.kind === 'host') {
    send(ws, { type: 'HOST_STATE', payload: engine.getHostView() });
  } else if (meta.kind === 'board') {
    send(ws, { type: 'BOARD_STATE', payload: engine.getBoardView() });
  } else {
    send(ws, {
      type: 'PLAYER_STATE',
      payload: engine.getPlayerView(meta.playerId, notice ?? null),
      ...(session ? { session } : {}),
    });
  }
}

function broadcastAll(persist = true) {
  if (persist) {
    saveSnapshot();
  }
  for (const [ws, meta] of clients.entries()) {
    sendStateToClient(ws, meta);
  }
}

function broadcastCue(cue: SoundCueType) {
  for (const [ws, meta] of clients.entries()) {
    if (meta.kind === 'board' || meta.kind === 'host') {
      send(ws, { type: 'SFX_CUE', cue });
    }
  }
}

function broadcastTunnelUpdated() {
  for (const [ws, meta] of clients.entries()) {
    if (meta.kind === 'board' || meta.kind === 'host') {
      send(ws, { type: 'TUNNEL_UPDATED' });
    }
  }
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 16 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

  if (reqUrl.pathname === '/api/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        ok: true,
        phase: engine.getPhase(),
        playerCount: engine.getPlayerCount(),
        port: PORT,
        tunnelActive: Boolean(runtimeTunnelUrl),
      })
    );
    return;
  }

  if (reqUrl.pathname === '/api/tunnel-url' && req.method === 'POST') {
    if (!isLoopbackAddress(req.socket.remoteAddress)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Loopback only' }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : null;
      if (rawUrl && !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/?$/i.test(rawUrl)) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid tunnel URL' }));
        return;
      }
      runtimeTunnelUrl = rawUrl ? rawUrl.replace(/\/+$/, '') : null;
      console.log(
        runtimeTunnelUrl
          ? `[ZOMBIE 30] Public tunnel registered: ${runtimeTunnelUrl}`
          : '[ZOMBIE 30] Public tunnel cleared'
      );
      broadcastTunnelUpdated();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, tunnelUrl: runtimeTunnelUrl }));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
    }
    return;
  }

  // /api/network-info에는 절대 HOST_KEY를 노출하지 않는다.
  if (reqUrl.pathname === '/api/network-info') {
    const lanIp = getLanIp();
    const forwardedPort = reqUrl.searchParams.get('port');
    const targetPort = forwardedPort || String(PORT);
    const reqHost = req.headers.host || '';
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const isProxiedTunnel =
      forwardedProto === 'https' || reqHost.endsWith('.trycloudflare.com');
    const isPublicTunnel =
      Boolean(process.env.PUBLIC_URL?.trim()) ||
      Boolean(runtimeTunnelUrl) ||
      isProxiedTunnel;

    const baseUrl = process.env.PUBLIC_URL?.trim()
      ? process.env.PUBLIC_URL.trim().replace(/\/+$/, '')
      : isProxiedTunnel && reqHost
        ? `https://${reqHost}`
        : runtimeTunnelUrl
          ? runtimeTunnelUrl.replace(/\/+$/, '')
          : `http://${lanIp}:${targetPort}`;

    const playUrl = `${baseUrl}/play`;
    const boardUrl = `${baseUrl}/board`;
    const hostUrl = `${baseUrl}/host`;
    const qrDataUrl = await QRCode.toDataURL(playUrl, {
      width: 300,
      margin: 1,
      color: { dark: '#090d12', light: '#ffffff' },
    });

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(
      JSON.stringify({
        lanIp,
        port: targetPort,
        baseUrl,
        playUrl,
        boardUrl,
        hostUrl,
        qrDataUrl,
        mode: isPublicTunnel ? 'tunnel' : 'lan',
      })
    );
    return;
  }

  // 정적 파일 서빙 (dist/)
  const safeRel = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, safeRel);
  const inDist = candidate.startsWith(DIST_DIR);

  if (inDist && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(candidate).pipe(res);
    return;
  }

  const indexFile = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(indexFile).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Zombie Game 30 server is running. Run "npm.cmd run build" or use Vite dev server.');
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  clients.set(ws, { kind: 'player', playerId: null });

  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      send(ws, { type: 'ERROR', message: '잘못된 메시지 형식입니다.' });
      return;
    }

    const meta = clients.get(ws);
    if (!meta) return;

    if (msg.type === 'AUTH_HOST') {
      const now = Date.now();
      const limit = authFailMap.get(ws);
      if (limit && limit.lockedUntil > now) {
        const waitSec = Math.ceil((limit.lockedUntil - now) / 1000);
        send(ws, {
          type: 'HOST_AUTH_RESULT',
          ok: false,
          error: `인증 시도가 너무 많습니다. ${waitSec}초 후 다시 시도하세요.`,
        });
        return;
      }
      if (msg.hostKey.trim() === HOST_KEY) {
        authFailMap.delete(ws);
        const hostMeta: ClientRole = { kind: 'host' };
        clients.set(ws, hostMeta);
        send(ws, { type: 'HOST_AUTH_RESULT', ok: true });
        sendStateToClient(ws, hostMeta);
      } else {
        const fails = (limit?.fails ?? 0) + 1;
        authFailMap.set(ws, {
          fails,
          lockedUntil: fails >= 5 ? now + 15_000 : 0,
        });
        send(ws, {
          type: 'HOST_AUTH_RESULT',
          ok: false,
          error: 'HOST KEY가 일치하지 않습니다.',
        });
      }
      return;
    }

    if (msg.type === 'SUBSCRIBE_BOARD') {
      const boardMeta: ClientRole = { kind: 'board' };
      clients.set(ws, boardMeta);
      sendStateToClient(ws, boardMeta);
      return;
    }

    if (msg.type === 'JOIN_PLAYER') {
      const res = engine.joinPlayer(msg.name);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      const nextMeta: ClientRole = { kind: 'player', playerId: res.playerId };
      clients.set(ws, nextMeta);
      sendStateToClient(ws, nextMeta, {
        playerId: res.playerId,
        reconnectCode: res.reconnectCode,
      });
      broadcastAll();
      broadcastCue('join');
      return;
    }

    if (msg.type === 'RECONNECT_PLAYER') {
      const res = engine.reconnectPlayer(msg.reconnectCode, msg.playerId);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        sendStateToClient(ws, { kind: 'player', playerId: null });
        return;
      }
      const nextMeta: ClientRole = { kind: 'player', playerId: res.playerId };
      clients.set(ws, nextMeta);
      sendStateToClient(ws, nextMeta, {
        playerId: res.playerId,
        reconnectCode: res.reconnectCode,
      });
      broadcastAll(false);
      return;
    }

    if (msg.type === 'REQUEST_TOUCH') {
      if (meta.kind !== 'player' || !meta.playerId) {
        send(ws, { type: 'ERROR', message: '먼저 게임에 입장해 주세요.' });
        return;
      }
      const res = engine.requestTouch(meta.playerId, msg.targetTouchCode);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll(false);
      return;
    }

    if (msg.type === 'CANCEL_TOUCH_REQUEST') {
      if (meta.kind !== 'player' || !meta.playerId) return;
      const res = engine.cancelTouchRequest(meta.playerId, msg.requestId);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll(false);
      return;
    }

    if (msg.type === 'RESPOND_TOUCH') {
      if (meta.kind !== 'player' || !meta.playerId) {
        send(ws, { type: 'ERROR', message: '먼저 게임에 입장해 주세요.' });
        return;
      }
      const res = engine.respondTouch(meta.playerId, msg.requestId, msg.accept);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll(res.accepted);
      return;
    }

    if (msg.type === 'USE_CURE') {
      if (meta.kind !== 'player' || !meta.playerId) {
        send(ws, { type: 'ERROR', message: '먼저 게임에 입장해 주세요.' });
        return;
      }
      const res = engine.useCure(meta.playerId);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      sendStateToClient(ws, meta, undefined, '치료제를 사용했습니다.');
      return;
    }

    // 호스트 전용 명령 검증
    if (meta.kind !== 'host') {
      send(ws, { type: 'ERROR', message: '교사(호스트) 인증이 필요한 작업입니다.' });
      return;
    }

    if (msg.type === 'HOST_UPDATE_CONFIG') {
      const res = engine.updateConfig(msg.config);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_ADD_BOTS') {
      const res = engine.addBots(msg.count);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_KICK_PLAYER') {
      const res = engine.kickPlayer(msg.playerId);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      for (const [clientWs, clientMeta] of clients.entries()) {
        if (clientMeta.kind === 'player' && clientMeta.playerId === msg.playerId) {
          clients.set(clientWs, { kind: 'player', playerId: null });
          send(clientWs, { type: 'ERROR', message: '진행자에 의해 대기실에서 내보내졌습니다.' });
        }
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_START_GAME') {
      const res = engine.startGame();
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      broadcastCue(res.cue);
      return;
    }

    if (msg.type === 'HOST_TOGGLE_PAUSE') {
      const res = engine.togglePause();
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_EXTEND_TIMER') {
      const res = engine.extendTimer(msg.seconds);
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_ADVANCE_PHASE') {
      const res = engine.advancePhase();
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      broadcastCue(res.cue);
      return;
    }

    if (msg.type === 'HOST_SIMULATE_BOT_TOUCHES') {
      const res = engine.simulateBotTouches();
      if (!res.ok) {
        send(ws, { type: 'ERROR', message: res.error });
        return;
      }
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_RESET_ROUND_KEEP_PLAYERS') {
      engine.resetRoundKeepPlayers();
      broadcastAll();
      return;
    }

    if (msg.type === 'HOST_RESET_ALL') {
      engine.resetAll();
      for (const [clientWs, clientMeta] of clients.entries()) {
        if (clientMeta.kind === 'player') {
          clients.set(clientWs, { kind: 'player', playerId: null });
        }
      }
      broadcastAll();
      return;
    }
  });

  ws.on('close', () => {
    const meta = clients.get(ws);
    clients.delete(ws);
    authFailMap.delete(ws);
    if (meta?.kind === 'player' && meta.playerId) {
      engine.setPlayerConnected(meta.playerId, false);
      broadcastAll(false);
    }
  });
});

setInterval(() => {
  const { changed, cue } = engine.tick();
  if (changed) {
    broadcastAll(cue !== undefined && cue !== 'tick_urgent');
  }
  if (cue) {
    broadcastCue(cue);
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log('==================================================');
  console.log('  ZOMBIE GAME 30 : SPEED EDITION SERVER');
  console.log('==================================================');
  console.log(`  [HOST KEY]   ${HOST_KEY}`);
  console.log(`  [LOCAL]      http://127.0.0.1:${PORT}`);
  console.log(`  [LAN ACCESS] http://${lanIp}:${PORT}`);
  console.log(`  [BOARD]      http://127.0.0.1:${PORT}/board`);
  console.log(`  [HOST]       http://127.0.0.1:${PORT}/host`);
  console.log(`  [PLAYER]     http://${lanIp}:${PORT}/play`);
  console.log('==================================================');
});
