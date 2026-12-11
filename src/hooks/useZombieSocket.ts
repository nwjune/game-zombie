import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BoardState,
  ClientMessage,
  HostState,
  PlayerState,
  ServerMessage,
  SoundCueType,
} from '../../shared/zombieTypes';

export interface NetworkInfo {
  lanIp: string;
  port: string;
  baseUrl: string;
  playUrl: string;
  boardUrl: string;
  hostUrl: string;
  qrDataUrl: string;
  mode: 'tunnel' | 'lan';
}

interface UseZombieSocketOptions {
  onOpen?: (send: (msg: ClientMessage) => void) => void;
  onSfxCue?: (cue: SoundCueType) => void;
  onHostAuthResult?: (ok: boolean, error?: string) => void;
  onPlayerSession?: (session: { playerId: string; reconnectCode: string }) => void;
}

export function useZombieSocket(options: UseZombieSocketOptions = {}) {
  const [connected, setConnected] = useState(false);
  const [boardState, setBoardState] = useState<BoardState | null>(null);
  const [hostState, setHostState] = useState<HostState | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const fetchNetworkInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/network-info', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as NetworkInfo;
        setNetworkInfo(data);
      }
    } catch {
      // ignore network-info transient errors
    }
  }, []);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);

  useEffect(() => {
    void fetchNetworkInfo();
  }, [fetchNetworkInfo]);

  useEffect(() => {
    let closedByUnmount = false;
    let retryMs = 800;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByUnmount) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        retryMs = 800;
        setConnected(true);
        optionsRef.current.onOpen?.((msg) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(msg));
          }
        });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerMessage;
          if (msg.type === 'BOARD_STATE') {
            setBoardState(msg.payload);
          } else if (msg.type === 'HOST_STATE') {
            setHostState(msg.payload);
          } else if (msg.type === 'PLAYER_STATE') {
            setPlayerState(msg.payload);
            if (msg.session) {
              optionsRef.current.onPlayerSession?.(msg.session);
            }
          } else if (msg.type === 'HOST_AUTH_RESULT') {
            optionsRef.current.onHostAuthResult?.(msg.ok, msg.error);
          } else if (msg.type === 'ERROR') {
            setErrorMessage(msg.message);
          } else if (msg.type === 'SFX_CUE') {
            optionsRef.current.onSfxCue?.(msg.cue);
          } else if (msg.type === 'TUNNEL_UPDATED') {
            void fetchNetworkInfo();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (closedByUnmount) return;
        reconnectTimer = window.setTimeout(() => {
          retryMs = Math.min(6000, Math.round(retryMs * 1.5));
          connect();
        }, retryMs);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
    };
  }, [fetchNetworkInfo]);

  return {
    connected,
    boardState,
    hostState,
    playerState,
    errorMessage,
    clearError,
    networkInfo,
    refreshNetworkInfo: fetchNetworkInfo,
    send,
  };
}
