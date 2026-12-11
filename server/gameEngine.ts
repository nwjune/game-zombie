import type {
  BoardState,
  CureRecord,
  FinalPlayerSummary,
  GameConfig,
  GamePhase,
  HostState,
  InfectionEdge,
  InfectionReason,
  LiveCounts,
  PendingTouchRequest,
  PlayerRole,
  PlayerState,
  PublicPlayerSummary,
  RoundPublicSummary,
  SoundCueType,
  TouchRecord,
  WinnerResult,
} from '../shared/zombieTypes';

export const DEFAULT_CONFIG: GameConfig = {
  initialZombies: 4,
  totalRounds: 3,
  roundDurationSec: 240,
  cureWindowSec: 300,
  revealDurationSec: 15,
  minTouchesPerRound: 1,
  maxTouchesPerRound: 2,
  initialCures: 1,
};

interface InternalPlayer {
  id: string;
  name: string;
  reconnectCode: string;
  touchCode: string;
  connected: boolean;
  isBot: boolean;
  joinedAt: number;
  role: PlayerRole;
  isInitialZombie: boolean;
  score: number;
  infectCount: number;
  curesLeft: number;
  usedCureCount: number;
  touchesThisRound: number;
  touchedPartnerIds: string[];
  touchedPartnerNames: string[];
  infectedRound: number | null;
  infectedReason: InfectionReason | null;
  infectedAt: number | null;
  cureDeadlineAt: number | null;
}

interface SerializedSnapshot {
  version: 1;
  phase: GamePhase;
  round: number;
  config: GameConfig;
  timerRemainingSec: number;
  timerPaused: boolean;
  players: InternalPlayer[];
  roundStartRoles: Array<[string, PlayerRole]>;
  confirmedCounts: LiveCounts | null;
  roundSummaries: RoundPublicSummary[];
  touches: TouchRecord[];
  cureRecords?: CureRecord[];
  infectionHistory: InfectionEdge[];
  winners: WinnerResult | null;
  announceBanner: string | null;
  currentRoundNewlyInfectedCount: number;
  currentRoundCuredCount: number;
  nextIdSeq: number;
}

const REQUEST_TTL_MS = 30_000;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class ZombieGameEngine {
  private phase: GamePhase = 'LOBBY';
  private round = 0;
  private config: GameConfig = { ...DEFAULT_CONFIG };
  private timerRemainingSec = 0;
  private timerPaused = false;
  private players: Map<string, InternalPlayer> = new Map();
  private roundStartRoles: Map<string, PlayerRole> = new Map();
  private confirmedCounts: LiveCounts | null = null;
  private roundSummaries: RoundPublicSummary[] = [];
  private touches: TouchRecord[] = [];
  private cureRecords: CureRecord[] = [];
  private pendingRequests: PendingTouchRequest[] = [];
  private infectionHistory: InfectionEdge[] = [];
  private winners: WinnerResult | null = null;
  private announceBanner: string | null = null;
  private currentRoundNewlyInfectedCount = 0;
  private currentRoundCuredCount = 0;
  private nextIdSeq = 1;

  private genId(prefix: string): string {
    const seq = this.nextIdSeq++;
    return `${prefix}_${seq}_${Math.random().toString(36).slice(2, 7)}`;
  }

  private generateUnique4DigitCode(existing: Set<string>): string {
    for (let i = 0; i < 500; i++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      if (!existing.has(code)) return code;
    }
    for (let n = 1000; n <= 9999; n++) {
      const code = String(n);
      if (!existing.has(code)) return code;
    }
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  private cleanExpiredRequests(now = Date.now()): boolean {
    const before = this.pendingRequests.length;
    this.pendingRequests = this.pendingRequests.filter((r) => r.expiresAt > now);
    return this.pendingRequests.length !== before;
  }

  private getUniqueName(rawName: string): string {
    const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 12);
    const base = cleaned || '플레이어';
    const existingNames = new Set(Array.from(this.players.values()).map((p) => p.name));
    if (!existingNames.has(base)) return base;

    for (let idx = 2; idx <= 99; idx++) {
      const suffix = `(${idx})`;
      const trimmedBase = base.slice(0, Math.max(1, 12 - suffix.length));
      const candidate = `${trimmedBase}${suffix}`;
      if (!existingNames.has(candidate)) return candidate;
    }
    return `${base.slice(0, 8)}_${Math.floor(10 + Math.random() * 89)}`;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getPlayerCount(): number {
    return this.players.size;
  }

  public joinPlayer(
    rawName: string,
    isBot = false
  ): { ok: true; playerId: string; reconnectCode: string } | { ok: false; error: string } {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: '게임이 이미 시작되어 새로 입장할 수 없습니다. 재접속 코드를 입력하세요.' };
    }
    const trimmed = rawName.trim();
    if (!trimmed) {
      return { ok: false, error: '이름을 입력해 주세요.' };
    }
    if (this.players.size >= 60) {
      return { ok: false, error: '최대 참여 인원(60명)에 도달했습니다.' };
    }

    const usedTouchCodes = new Set(Array.from(this.players.values()).map((p) => p.touchCode));
    const usedReconnectCodes = new Set(Array.from(this.players.values()).map((p) => p.reconnectCode));

    const id = this.genId(isBot ? 'bot' : 'p');
    const name = this.getUniqueName(trimmed);
    const touchCode = this.generateUnique4DigitCode(usedTouchCodes);
    const reconnectCode = this.generateUnique4DigitCode(usedReconnectCodes);

    const player: InternalPlayer = {
      id,
      name,
      reconnectCode,
      touchCode,
      connected: !isBot,
      isBot,
      joinedAt: Date.now(),
      role: 'human',
      isInitialZombie: false,
      score: 0,
      infectCount: 0,
      curesLeft: this.config.initialCures,
      usedCureCount: 0,
      touchesThisRound: 0,
      touchedPartnerIds: [],
      touchedPartnerNames: [],
      infectedRound: null,
      infectedReason: null,
      infectedAt: null,
      cureDeadlineAt: null,
    };

    this.players.set(id, player);
    return { ok: true, playerId: id, reconnectCode };
  }

  public reconnectPlayer(
    reconnectCode: string,
    playerId?: string
  ): { ok: true; playerId: string; reconnectCode: string } | { ok: false; error: string } {
    const code = reconnectCode.trim();
    let found: InternalPlayer | undefined;

    if (playerId && this.players.has(playerId)) {
      const candidate = this.players.get(playerId);
      if (candidate && (!code || candidate.reconnectCode === code)) {
        found = candidate;
      }
    }
    if (!found && code) {
      found = Array.from(this.players.values()).find((p) => p.reconnectCode === code);
    }

    if (!found) {
      return { ok: false, error: '일치하는 재접속 코드를 찾을 수 없습니다.' };
    }
    found.connected = true;
    return { ok: true, playerId: found.id, reconnectCode: found.reconnectCode };
  }

  public setPlayerConnected(playerId: string | null, connected: boolean): void {
    if (!playerId) return;
    const p = this.players.get(playerId);
    if (p && !p.isBot) {
      p.connected = connected;
    }
  }

  public updateConfig(partial: Partial<GameConfig>): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: '로비 상태에서만 게임 규칙을 변경할 수 있습니다.' };
    }
    const next: GameConfig = {
      initialZombies: clamp(partial.initialZombies ?? this.config.initialZombies, 1, 15),
      totalRounds: clamp(partial.totalRounds ?? this.config.totalRounds, 1, 6),
      roundDurationSec: clamp(partial.roundDurationSec ?? this.config.roundDurationSec, 30, 600),
      cureWindowSec: clamp(partial.cureWindowSec ?? this.config.cureWindowSec, 30, 900),
      revealDurationSec: clamp(partial.revealDurationSec ?? this.config.revealDurationSec, 5, 60),
      minTouchesPerRound: clamp(partial.minTouchesPerRound ?? this.config.minTouchesPerRound, 0, 5),
      maxTouchesPerRound: clamp(partial.maxTouchesPerRound ?? this.config.maxTouchesPerRound, 1, 10),
      initialCures: clamp(partial.initialCures ?? this.config.initialCures, 0, 3),
    };
    if (next.maxTouchesPerRound < next.minTouchesPerRound) {
      next.maxTouchesPerRound = next.minTouchesPerRound;
    }
    this.config = next;
    for (const p of this.players.values()) {
      p.curesLeft = next.initialCures;
    }
    return { ok: true };
  }

  public addBots(count: number): { ok: true; added: number } | { ok: false; error: string } {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: '로비 상태에서만 테스트 봇을 추가할 수 있습니다.' };
    }
    const safeCount = clamp(count, 1, 30);
    let added = 0;
    const botIdxStart = Array.from(this.players.values()).filter((p) => p.isBot).length + 1;
    for (let i = 0; i < safeCount; i++) {
      const res = this.joinPlayer(`테스트${botIdxStart + i}`, true);
      if (!res.ok) break;
      added++;
    }
    return { ok: true, added };
  }

  public kickPlayer(playerId: string): { ok: true } | { ok: false; error: string } {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: '게임 진행 중에는 참가자를 내보낼 수 없습니다.' };
    }
    if (!this.players.has(playerId)) {
      return { ok: false, error: '참가자를 찾을 수 없습니다.' };
    }
    this.players.delete(playerId);
    this.pendingRequests = this.pendingRequests.filter(
      (r) => r.fromId !== playerId && r.toId !== playerId
    );
    return { ok: true };
  }

  public startGame(): { ok: true; cue: SoundCueType } | { ok: false; error: string } {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: '이미 게임이 진행 중입니다.' };
    }
    if (this.players.size < 3) {
      return { ok: false, error: '게임을 시작하려면 최소 3명의 참가자가 필요합니다.' };
    }

    const playerList = Array.from(this.players.values());
    const zombieCount = Math.min(this.config.initialZombies, Math.max(1, playerList.length - 1));
    const shuffled = shuffleArray(playerList);
    const initialZombieSet = new Set(shuffled.slice(0, zombieCount).map((p) => p.id));

    this.touches = [];
    this.cureRecords = [];
    this.pendingRequests = [];
    this.roundSummaries = [];
    this.infectionHistory = [];
    this.winners = null;
    this.roundStartRoles.clear();
    this.currentRoundNewlyInfectedCount = 0;
    this.currentRoundCuredCount = 0;

    for (const p of playerList) {
      const isZombie = initialZombieSet.has(p.id);
      p.role = isZombie ? 'zombie' : 'human';
      p.isInitialZombie = isZombie;
      p.score = 0;
      p.infectCount = 0;
      p.curesLeft = this.config.initialCures;
      p.usedCureCount = 0;
      p.touchesThisRound = 0;
      p.touchedPartnerIds = [];
      p.touchedPartnerNames = [];
      p.infectedRound = isZombie ? 0 : null;
      p.infectedReason = isZombie ? 'initial' : null;
      p.infectedAt = null;
      p.cureDeadlineAt = null;

      this.roundStartRoles.set(p.id, p.role);
      if (isZombie) {
        this.infectionHistory.push({
          round: 0,
          fromId: null,
          fromName: null,
          toId: p.id,
          toName: p.name,
          reason: 'initial',
          cured: false,
        });
      }
    }

    this.round = 1;
    this.phase = 'ROLE_REVEAL';
    this.timerRemainingSec = this.config.revealDurationSec;
    this.timerPaused = false;
    this.confirmedCounts = {
      humanCount: playerList.length - zombieCount,
      zombieCount,
    };
    this.announceBanner = '역할 배정 완료! 스마트폰을 길게 눌러 정체를 확인하세요.';

    return { ok: true, cue: 'phase_start' };
  }

  public requestTouch(
    fromId: string,
    rawTargetCode: string,
    now = Date.now()
  ): { ok: true; request: PendingTouchRequest } | { ok: false; error: string } {
    if (this.phase !== 'ROUND_ACTIVE') {
      return { ok: false, error: '터치 요청은 라운드 진행 중에만 가능합니다.' };
    }
    this.cleanExpiredRequests(now);

    const from = this.players.get(fromId);
    if (!from) {
      return { ok: false, error: '참가자 정보를 찾을 수 없습니다.' };
    }
    const targetCode = rawTargetCode.replace(/\D/g, '').slice(0, 4);
    if (targetCode.length !== 4) {
      return { ok: false, error: '상대의 4자리 터치 코드를 정확히 입력하세요.' };
    }

    const to = Array.from(this.players.values()).find((p) => p.touchCode === targetCode);
    if (!to) {
      return { ok: false, error: `코드 ${targetCode}번 참가자를 찾을 수 없습니다.` };
    }
    if (to.id === from.id) {
      return { ok: false, error: '자기 자신과는 터치할 수 없습니다.' };
    }
    if (from.touchedPartnerIds.includes(to.id)) {
      return { ok: false, error: `${to.name}님과는 이미 이번 게임에서 터치했습니다. (중복 터치 불가)` };
    }
    if (from.touchesThisRound >= this.config.maxTouchesPerRound) {
      return {
        ok: false,
        error: `이번 라운드 최대 터치 횟수(${this.config.maxTouchesPerRound}회)를 모두 사용했습니다.`,
      };
    }
    if (to.touchesThisRound >= this.config.maxTouchesPerRound) {
      return {
        ok: false,
        error: `${to.name}님은 이미 이번 라운드 최대 터치 횟수를 채웠습니다.`,
      };
    }

    // 기존에 상대와 주고받은 동일 방향 요청이 있으면 교체
    this.pendingRequests = this.pendingRequests.filter((r) => r.fromId !== from.id);

    const req: PendingTouchRequest = {
      id: this.genId('req'),
      fromId: from.id,
      fromName: from.name,
      toId: to.id,
      toName: to.name,
      createdAt: now,
      expiresAt: now + REQUEST_TTL_MS,
    };
    this.pendingRequests.push(req);
    return { ok: true, request: req };
  }

  public cancelTouchRequest(
    playerId: string,
    requestId: string
  ): { ok: true } | { ok: false; error: string } {
    const idx = this.pendingRequests.findIndex(
      (r) => r.id === requestId && r.fromId === playerId
    );
    if (idx === -1) {
      return { ok: false, error: '취소할 요청을 찾을 수 없습니다.' };
    }
    this.pendingRequests.splice(idx, 1);
    return { ok: true };
  }

  public respondTouch(
    responderId: string,
    requestId: string,
    accept: boolean,
    now = Date.now()
  ): { ok: true; accepted: boolean; touch?: TouchRecord } | { ok: false; error: string } {
    this.cleanExpiredRequests(now);

    const idx = this.pendingRequests.findIndex(
      (r) => r.id === requestId && r.toId === responderId
    );
    if (idx === -1) {
      return { ok: false, error: '터치 요청이 만료되었거나 취소되었습니다.' };
    }

    const req = this.pendingRequests[idx];
    this.pendingRequests.splice(idx, 1);

    if (!accept) {
      return { ok: true, accepted: false };
    }

    if (this.phase !== 'ROUND_ACTIVE') {
      return { ok: false, error: '라운드가 이미 종료되어 터치를 완료할 수 없습니다.' };
    }

    const from = this.players.get(req.fromId);
    const to = this.players.get(req.toId);
    if (!from || !to) {
      return { ok: false, error: '참가자 정보를 찾을 수 없습니다.' };
    }
    if (from.touchedPartnerIds.includes(to.id)) {
      return { ok: false, error: '이미 터치한 상대와는 중복 터치할 수 없습니다.' };
    }
    if (
      from.touchesThisRound >= this.config.maxTouchesPerRound ||
      to.touchesThisRound >= this.config.maxTouchesPerRound
    ) {
      return { ok: false, error: '둘 중 한 명의 이번 라운드 최대 터치 횟수가 초과되었습니다.' };
    }

    const touch = this.applyTouchCompleted(from, to, now);
    return { ok: true, accepted: true, touch };
  }

  private infectByTouch(infector: InternalPlayer, victim: InternalPlayer, now: number): void {
    if (victim.role !== 'human') return;
    victim.role = 'zombie';
    victim.infectedRound = this.round;
    victim.infectedReason = 'touch';
    victim.infectedAt = now;
    victim.cureDeadlineAt = now + this.config.cureWindowSec * 1000;
    infector.infectCount += 1;
    this.currentRoundNewlyInfectedCount += 1;

    this.infectionHistory.push({
      round: this.round,
      fromId: infector.id,
      fromName: infector.name,
      toId: victim.id,
      toName: victim.name,
      reason: 'touch',
      cured: false,
    });
  }

  private applyTouchCompleted(a: InternalPlayer, b: InternalPlayer, now: number): TouchRecord {
    const touch: TouchRecord = {
      id: this.genId('touch'),
      round: this.round,
      aId: a.id,
      aName: a.name,
      bId: b.id,
      bName: b.name,
      timestamp: now,
    };
    this.touches.push(touch);

    a.touchesThisRound += 1;
    b.touchesThisRound += 1;
    a.touchedPartnerIds.push(b.id);
    a.touchedPartnerNames.push(b.name);
    b.touchedPartnerIds.push(a.id);
    b.touchedPartnerNames.push(a.name);

    const aRole = this.roundStartRoles.get(a.id) ?? a.role;
    const bRole = this.roundStartRoles.get(b.id) ?? b.role;

    if (aRole === 'human' && bRole === 'human') {
      a.score += 1;
      b.score += 1;
    } else if (aRole === 'zombie' && bRole === 'human') {
      this.infectByTouch(a, b, now);
    } else if (aRole === 'human' && bRole === 'zombie') {
      this.infectByTouch(b, a, now);
    }

    return touch;
  }

  public simulateBotTouches(): { ok: true; count: number } | { ok: false; error: string } {
    if (this.phase !== 'ROUND_ACTIVE') {
      return { ok: false, error: '라운드 진행 중에만 봇 터치를 실행할 수 있습니다.' };
    }

    const bots = shuffleArray(
      Array.from(this.players.values()).filter(
        (p) => p.isBot && p.touchesThisRound < this.config.maxTouchesPerRound
      )
    );
    let created = 0;
    const now = Date.now();

    for (let i = 0; i < bots.length; i++) {
      const a = bots[i];
      if (a.touchesThisRound >= this.config.maxTouchesPerRound) continue;

      const partner = bots.find(
        (b, j) =>
          j > i &&
          b.touchesThisRound < this.config.maxTouchesPerRound &&
          !a.touchedPartnerIds.includes(b.id)
      );
      if (!partner) continue;

      this.applyTouchCompleted(a, partner, now + created);
      created++;
    }

    return { ok: true, count: created };
  }

  public useCure(playerId: string, now = Date.now()): { ok: true; cue: SoundCueType } | { ok: false; error: string } {
    if (this.phase !== 'ROUND_ACTIVE') {
      return { ok: false, error: '치료제는 라운드 진행 중에만 사용할 수 있습니다.' };
    }
    const p = this.players.get(playerId);
    if (!p) {
      return { ok: false, error: '참가자를 찾을 수 없습니다.' };
    }
    if (p.curesLeft <= 0) {
      return { ok: false, error: '남은 치료제가 없습니다.' };
    }

    p.curesLeft -= 1;
    p.usedCureCount += 1;
    this.cureRecords.push({
      id: this.genId('cure'),
      round: this.round,
      playerId: p.id,
      playerName: p.name,
      timestamp: now,
    });

    // 최초 숙주 좀비는 치료제를 소모해도 인간으로 돌아가지 않으며, 감염 후 제한 시간 내 사용한 경우에만 조용히 회복시킨다.
    const canActuallyCure =
      !p.isInitialZombie &&
      p.role === 'zombie' &&
      p.infectedReason === 'touch' &&
      p.cureDeadlineAt !== null &&
      now <= p.cureDeadlineAt;

    if (canActuallyCure) {
      p.role = 'human';
      p.infectedRound = null;
      p.infectedReason = null;
      p.infectedAt = null;
      p.cureDeadlineAt = null;
      this.roundStartRoles.set(p.id, 'human');

      const edge = [...this.infectionHistory]
        .reverse()
        .find((e) => e.toId === p.id && e.reason === 'touch' && !e.cured);
      if (edge) {
        edge.cured = true;
      }

      this.currentRoundCuredCount += 1;
    }

    return { ok: true, cue: 'cure' };
  }

  private finishCurrentRound(): SoundCueType {
    this.pendingRequests = [];

    const allPlayers = Array.from(this.players.values());
    for (const p of allPlayers) {
      const startRole = this.roundStartRoles.get(p.id) ?? p.role;
      if (
        startRole === 'human' &&
        p.role === 'human' &&
        p.touchesThisRound < this.config.minTouchesPerRound
      ) {
        p.role = 'zombie';
        p.infectedRound = this.round;
        p.infectedReason = 'no_touch';
        p.infectedAt = null;
        p.cureDeadlineAt = null;
        this.currentRoundNewlyInfectedCount += 1;

        this.infectionHistory.push({
          round: this.round,
          fromId: null,
          fromName: null,
          toId: p.id,
          toName: p.name,
          reason: 'no_touch',
          cured: false,
        });
      }
    }

    const humanCount = allPlayers.filter((p) => p.role === 'human').length;
    const zombieCount = allPlayers.length - humanCount;
    const roundTouchCount = this.touches.filter((t) => t.round === this.round).length;

    this.confirmedCounts = { humanCount, zombieCount };
    this.roundSummaries.push({
      round: this.round,
      touchCount: roundTouchCount,
      humanCount,
      zombieCount,
      newlyInfectedCount: this.currentRoundNewlyInfectedCount,
      curedCount: this.currentRoundCuredCount,
    });

    if (humanCount === 0 || this.round >= this.config.totalRounds) {
      return this.enterGameOver();
    }

    this.round += 1;
    this.currentRoundNewlyInfectedCount = 0;
    this.currentRoundCuredCount = 0;
    this.roundStartRoles.clear();

    for (const p of allPlayers) {
      p.touchesThisRound = 0;
      this.roundStartRoles.set(p.id, p.role);
    }

    this.phase = 'ROUND_ACTIVE';
    this.timerRemainingSec = this.config.roundDurationSec;
    this.timerPaused = false;
    this.announceBanner = `${this.round}라운드 시작! 최소 ${this.config.minTouchesPerRound}회 이상 터치하세요.`;
    return 'phase_start';
  }

  private enterGameOver(): SoundCueType {
    this.pendingRequests = [];
    this.phase = 'GAME_OVER';
    this.timerRemainingSec = 0;
    this.timerPaused = false;

    const allPlayers = Array.from(this.players.values());
    const humans = allPlayers.filter((p) => p.role === 'human');
    const zombies = allPlayers.filter((p) => p.role === 'zombie');

    this.confirmedCounts = {
      humanCount: humans.length,
      zombieCount: zombies.length,
    };

    const winningTeam: 'human' | 'zombie' = humans.length > 0 ? 'human' : 'zombie';
    let topHumanWinners: WinnerResult['topHumanWinners'] = [];

    if (humans.length > 0) {
      const maxScore = Math.max(...humans.map((h) => h.score));
      topHumanWinners = humans
        .filter((h) => h.score === maxScore)
        .map((h) => ({ id: h.id, name: h.name, score: h.score }));
    }

    const maxInfect = zombies.length > 0 ? Math.max(...zombies.map((z) => z.infectCount)) : 0;
    const zombieMvps =
      maxInfect > 0
        ? zombies
            .filter((z) => z.infectCount === maxInfect)
            .map((z) => ({
              id: z.id,
              name: z.name,
              infectCount: z.infectCount,
              isInitialZombie: z.isInitialZombie,
            }))
        : zombies
            .filter((z) => z.isInitialZombie)
            .map((z) => ({
              id: z.id,
              name: z.name,
              infectCount: z.infectCount,
              isInitialZombie: z.isInitialZombie,
            }));

    this.winners = {
      winningTeam,
      topHumanWinners,
      zombieMvps,
      totalHumansLeft: humans.length,
      totalZombies: zombies.length,
    };

    this.announceBanner =
      winningTeam === 'human'
        ? `게임 종료! 인간 팀 생존 성공 (생존 ${humans.length}명)`
        : '게임 종료! 모든 인간이 감염되어 좀비 팀이 승리했습니다!';

    return 'gameover';
  }

  public advancePhase(): { ok: true; cue: SoundCueType } | { ok: false; error: string } {
    if (this.phase === 'LOBBY') {
      return this.startGame();
    }
    if (this.phase === 'ROLE_REVEAL') {
      this.phase = 'ROUND_ACTIVE';
      this.timerRemainingSec = this.config.roundDurationSec;
      this.timerPaused = false;
      this.announceBanner = `1라운드 시작! 4자리 코드로 친구와 터치하세요.`;
      return { ok: true, cue: 'phase_start' };
    }
    if (this.phase === 'ROUND_ACTIVE') {
      const cue = this.finishCurrentRound();
      return { ok: true, cue };
    }
    return { ok: false, error: '게임이 이미 종료되었습니다.' };
  }

  public togglePause(): { ok: true; paused: boolean } | { ok: false; error: string } {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      return { ok: false, error: '진행 중인 라운드에서만 일시정지할 수 있습니다.' };
    }
    this.timerPaused = !this.timerPaused;
    return { ok: true, paused: this.timerPaused };
  }

  public extendTimer(seconds: number): { ok: true } | { ok: false; error: string } {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      return { ok: false, error: '타이머가 활성화된 단계에서만 시간을 조절할 수 있습니다.' };
    }
    this.timerRemainingSec = Math.max(5, Math.min(900, this.timerRemainingSec + seconds));
    return { ok: true };
  }

  public resetRoundKeepPlayers(): void {
    this.phase = 'LOBBY';
    this.round = 0;
    this.timerRemainingSec = 0;
    this.timerPaused = false;
    this.roundStartRoles.clear();
    this.confirmedCounts = null;
    this.roundSummaries = [];
    this.touches = [];
    this.cureRecords = [];
    this.pendingRequests = [];
    this.infectionHistory = [];
    this.winners = null;
    this.announceBanner = null;
    this.currentRoundNewlyInfectedCount = 0;
    this.currentRoundCuredCount = 0;

    for (const p of this.players.values()) {
      p.role = 'human';
      p.isInitialZombie = false;
      p.score = 0;
      p.infectCount = 0;
      p.curesLeft = this.config.initialCures;
      p.usedCureCount = 0;
      p.touchesThisRound = 0;
      p.touchedPartnerIds = [];
      p.touchedPartnerNames = [];
      p.infectedRound = null;
      p.infectedReason = null;
      p.infectedAt = null;
      p.cureDeadlineAt = null;
    }
  }

  public resetAll(): void {
    this.players.clear();
    this.resetRoundKeepPlayers();
  }

  public tick(now = Date.now()): { changed: boolean; cue?: SoundCueType } {
    let changed = this.cleanExpiredRequests(now);

    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      return { changed };
    }

    if (this.timerPaused) {
      if (this.phase === 'ROUND_ACTIVE') {
        for (const p of this.players.values()) {
          if (p.cureDeadlineAt !== null) {
            p.cureDeadlineAt += 1000;
          }
        }
      }
      return { changed };
    }

    if (this.timerRemainingSec > 0) {
      this.timerRemainingSec -= 1;
      changed = true;

      if (this.timerRemainingSec > 0 && this.timerRemainingSec <= 10) {
        return { changed: true, cue: 'tick_urgent' };
      }
      if (this.timerRemainingSec > 0) {
        return { changed: true };
      }
    }

    const res = this.advancePhase();
    if (res.ok) {
      return { changed: true, cue: res.cue };
    }
    return { changed };
  }

  private toPublicPlayers(): PublicPlayerSummary[] {
    return Array.from(this.players.values())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        isBot: p.isBot,
        touchesThisRound: p.touchesThisRound,
        totalTouches: p.touchedPartnerIds.length,
        usedCureCount: p.usedCureCount,
        joinedAt: p.joinedAt,
      }));
  }

  private toFinalPlayers(): FinalPlayerSummary[] {
    return Array.from(this.players.values())
      .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        isBot: p.isBot,
        touchesThisRound: p.touchesThisRound,
        totalTouches: p.touchedPartnerIds.length,
        joinedAt: p.joinedAt,
        role: p.role,
        isInitialZombie: p.isInitialZombie,
        score: p.score,
        infectCount: p.infectCount,
        curesLeft: p.curesLeft,
        usedCureCount: p.usedCureCount,
        infectedRound: p.infectedRound,
        infectedReason: p.infectedReason,
      }));
  }

  public getBoardView(): BoardState {
    const isGameOver = this.phase === 'GAME_OVER';
    return {
      phase: this.phase,
      round: this.round,
      config: { ...this.config },
      timerRemainingSec: this.timerRemainingSec,
      timerPaused: this.timerPaused,
      players: this.toPublicPlayers(),
      liveCounts: this.confirmedCounts ? { ...this.confirmedCounts } : null,
      roundSummaries: [...this.roundSummaries],
      currentRoundTouches: this.touches.filter((t) => t.round === this.round),
      allTouches: [...this.touches],
      cureRecords: [...this.cureRecords],
      totalTouches: this.touches.length,
      winners: this.winners,
      finalPlayers: isGameOver ? this.toFinalPlayers() : null,
      infectionHistory: isGameOver ? [...this.infectionHistory] : null,
      announceBanner: this.announceBanner,
    };
  }

  public getHostView(): HostState {
    const board = this.getBoardView();

    return {
      ...board,
      hostSecretPlayers: this.toFinalPlayers(),
      pendingRequestCount: this.pendingRequests.length,
    };
  }

  public getPlayerView(playerId: string | null, notice: string | null = null): PlayerState {
    const isGameOver = this.phase === 'GAME_OVER';
    const player = playerId ? this.players.get(playerId) ?? null : null;

    return {
      phase: this.phase,
      round: this.round,
      config: { ...this.config },
      timerRemainingSec: this.timerRemainingSec,
      timerPaused: this.timerPaused,
      me: player
        ? {
            id: player.id,
            name: player.name,
            reconnectCode: player.reconnectCode,
            touchCode: player.touchCode,
            role: isGameOver ? player.role : player.isInitialZombie ? 'zombie' : 'human',
            isInitialZombie: player.isInitialZombie,
            score: isGameOver ? player.score : null,
            curesLeft: player.curesLeft,
            touchesThisRound: player.touchesThisRound,
            touchedPartnerNames: [...player.touchedPartnerNames],
            touchedPartnerIds: [...player.touchedPartnerIds],
          }
        : null,
      incomingRequests: player
        ? this.pendingRequests.filter((r) => r.toId === player.id)
        : [],
      outgoingRequest: player
        ? this.pendingRequests.find((r) => r.fromId === player.id) ?? null
        : null,
      liveCounts: this.confirmedCounts ? { ...this.confirmedCounts } : null,
      roundSummaries: [...this.roundSummaries],
      winners: this.winners,
      finalPlayers: isGameOver ? this.toFinalPlayers() : null,
      infectionHistory: isGameOver ? [...this.infectionHistory] : null,
      notice,
    };
  }

  public exportSnapshot(): string {
    const snapshot: SerializedSnapshot = {
      version: 1,
      phase: this.phase,
      round: this.round,
      config: this.config,
      timerRemainingSec: this.timerRemainingSec,
      timerPaused: this.timerPaused,
      players: Array.from(this.players.values()),
      roundStartRoles: Array.from(this.roundStartRoles.entries()),
      confirmedCounts: this.confirmedCounts,
      roundSummaries: this.roundSummaries,
      touches: this.touches,
      cureRecords: this.cureRecords,
      infectionHistory: this.infectionHistory,
      winners: this.winners,
      announceBanner: this.announceBanner,
      currentRoundNewlyInfectedCount: this.currentRoundNewlyInfectedCount,
      currentRoundCuredCount: this.currentRoundCuredCount,
      nextIdSeq: this.nextIdSeq,
    };
    return JSON.stringify(snapshot, null, 2);
  }

  public importSnapshot(raw: string): boolean {
    try {
      const data = JSON.parse(raw) as SerializedSnapshot;
      if (!data || data.version !== 1 || !Array.isArray(data.players)) {
        return false;
      }
      const rawPhase = data.phase as string;
      this.phase = rawPhase === 'ROUND_SETTLE' ? 'ROUND_ACTIVE' : data.phase;
      this.round = data.round;
      this.config = { ...DEFAULT_CONFIG, ...data.config };
      this.timerRemainingSec = data.timerRemainingSec;
      this.timerPaused = Boolean(data.timerPaused);
      this.players = new Map(
        data.players.map((p) => [
          p.id,
          {
            ...p,
            connected: false,
            infectedAt: p.infectedAt ?? null,
            cureDeadlineAt: p.cureDeadlineAt ?? null,
          },
        ])
      );
      this.roundStartRoles = new Map(data.roundStartRoles || []);
      this.confirmedCounts = data.confirmedCounts ?? null;
      this.roundSummaries = data.roundSummaries ?? [];
      this.touches = data.touches ?? [];
      this.cureRecords = data.cureRecords ?? [];
      this.pendingRequests = [];
      this.infectionHistory = data.infectionHistory ?? [];
      this.winners = data.winners ?? null;
      this.announceBanner = data.announceBanner ?? null;
      this.currentRoundNewlyInfectedCount = data.currentRoundNewlyInfectedCount ?? 0;
      this.currentRoundCuredCount = data.currentRoundCuredCount ?? 0;
      this.nextIdSeq = data.nextIdSeq ?? 1;
      return true;
    } catch {
      return false;
    }
  }
}
