export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'ROUND_ACTIVE'
  | 'GAME_OVER';

export type PlayerRole = 'human' | 'zombie';

export type InfectionReason = 'initial' | 'touch' | 'no_touch';

export interface GameConfig {
  initialZombies: number;
  totalRounds: number;
  roundDurationSec: number;
  cureWindowSec: number;
  revealDurationSec: number;
  minTouchesPerRound: number;
  maxTouchesPerRound: number;
  initialCures: number;
}

export interface TouchRecord {
  id: string;
  round: number;
  aId: string;
  aName: string;
  bId: string;
  bName: string;
  timestamp: number;
}

export interface CureRecord {
  id: string;
  round: number;
  playerId: string;
  playerName: string;
  timestamp: number;
}

export interface PendingTouchRequest {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  createdAt: number;
  expiresAt: number;
}

export interface InfectionEdge {
  round: number;
  fromId: string | null;
  fromName: string | null;
  toId: string;
  toName: string;
  reason: InfectionReason;
  cured: boolean;
}

export interface RoundPublicSummary {
  round: number;
  touchCount: number;
  humanCount: number;
  zombieCount: number;
  newlyInfectedCount: number;
  curedCount: number;
}

export interface WinnerResult {
  winningTeam: 'human' | 'zombie';
  topHumanWinners: Array<{ id: string; name: string; score: number }>;
  zombieMvps: Array<{
    id: string;
    name: string;
    infectCount: number;
    isInitialZombie: boolean;
  }>;
  totalHumansLeft: number;
  totalZombies: number;
}

export interface PublicPlayerSummary {
  id: string;
  name: string;
  connected: boolean;
  isBot: boolean;
  touchesThisRound: number;
  totalTouches: number;
  usedCureCount: number;
  joinedAt: number;
}

export interface FinalPlayerSummary extends PublicPlayerSummary {
  role: PlayerRole;
  isInitialZombie: boolean;
  score: number;
  infectCount: number;
  curesLeft: number;
  infectedRound: number | null;
  infectedReason: InfectionReason | null;
}

export interface LiveCounts {
  humanCount: number;
  zombieCount: number;
}

export interface BoardState {
  phase: GamePhase;
  round: number;
  config: GameConfig;
  timerRemainingSec: number;
  timerPaused: boolean;
  players: PublicPlayerSummary[];
  liveCounts: LiveCounts | null;
  roundSummaries: RoundPublicSummary[];
  currentRoundTouches: TouchRecord[];
  allTouches: TouchRecord[];
  cureRecords: CureRecord[];
  totalTouches: number;
  winners: WinnerResult | null;
  finalPlayers: FinalPlayerSummary[] | null;
  infectionHistory: InfectionEdge[] | null;
  announceBanner: string | null;
}

export interface HostState extends BoardState {
  hostSecretPlayers: FinalPlayerSummary[];
  pendingRequestCount: number;
}

export interface PlayerSelfInfo {
  id: string;
  name: string;
  reconnectCode: string;
  touchCode: string;
  role: PlayerRole;
  isInitialZombie: boolean;
  score: number | null;
  curesLeft: number;
  touchesThisRound: number;
  touchedPartnerNames: string[];
  touchedPartnerIds: string[];
}

export interface PlayerState {
  phase: GamePhase;
  round: number;
  config: GameConfig;
  timerRemainingSec: number;
  timerPaused: boolean;
  me: PlayerSelfInfo | null;
  incomingRequests: PendingTouchRequest[];
  outgoingRequest: PendingTouchRequest | null;
  liveCounts: LiveCounts | null;
  roundSummaries: RoundPublicSummary[];
  winners: WinnerResult | null;
  finalPlayers: FinalPlayerSummary[] | null;
  infectionHistory: InfectionEdge[] | null;
  notice: string | null;
}

export type SoundCueType =
  | 'join'
  | 'phase_start'
  | 'tick_urgent'
  | 'settle_alarm'
  | 'cure'
  | 'gameover';

export type ClientMessage =
  | { type: 'AUTH_HOST'; hostKey: string }
  | { type: 'SUBSCRIBE_BOARD' }
  | { type: 'JOIN_PLAYER'; name: string }
  | { type: 'RECONNECT_PLAYER'; playerId?: string; reconnectCode: string }
  | { type: 'REQUEST_TOUCH'; targetTouchCode: string }
  | { type: 'RESPOND_TOUCH'; requestId: string; accept: boolean }
  | { type: 'CANCEL_TOUCH_REQUEST'; requestId: string }
  | { type: 'USE_CURE' }
  | { type: 'HOST_UPDATE_CONFIG'; config: Partial<GameConfig> }
  | { type: 'HOST_ADD_BOTS'; count: number }
  | { type: 'HOST_KICK_PLAYER'; playerId: string }
  | { type: 'HOST_START_GAME' }
  | { type: 'HOST_TOGGLE_PAUSE' }
  | { type: 'HOST_EXTEND_TIMER'; seconds: number }
  | { type: 'HOST_ADVANCE_PHASE' }
  | { type: 'HOST_RESET_ROUND_KEEP_PLAYERS' }
  | { type: 'HOST_RESET_ALL' }
  | { type: 'HOST_SIMULATE_BOT_TOUCHES' };

export type ServerMessage =
  | { type: 'HOST_STATE'; payload: HostState }
  | { type: 'BOARD_STATE'; payload: BoardState }
  | {
      type: 'PLAYER_STATE';
      payload: PlayerState;
      session?: { playerId: string; reconnectCode: string };
    }
  | { type: 'HOST_AUTH_RESULT'; ok: boolean; error?: string }
  | { type: 'ERROR'; message: string }
  | { type: 'SFX_CUE'; cue: SoundCueType }
  | { type: 'TUNNEL_UPDATED' };
