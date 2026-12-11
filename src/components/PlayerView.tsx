import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Eye,
  HeartPulse,
  RefreshCw,
  Send,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import { useZombieSocket } from '../hooks/useZombieSocket';
import { BloodDrips, ClawMarks, HorrorBackdrop, ScenePanel } from './Gore';

const SESSION_KEY = 'zombie30_player_session';

interface SavedSession {
  playerId: string;
  reconnectCode: string;
}

function loadSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (parsed?.playerId && parsed?.reconnectCode) return parsed;
    return null;
  } catch {
    return null;
  }
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatDurationKo(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m > 0 && rem > 0) return `${m}분 ${rem}초`;
  if (m > 0) return `${m}분`;
  return `${rem}초`;
}

export function PlayerView() {
  const [nameInput, setNameInput] = useState('');
  const [showReconnect, setShowReconnect] = useState(false);
  const [reconnectInput, setReconnectInput] = useState('');
  const [targetCodeInput, setTargetCodeInput] = useState('');
  const [peekingRole, setPeekingRole] = useState(false);

  const { connected, playerState, errorMessage, clearError, send } = useZombieSocket({
    onOpen: (wsSend) => {
      const saved = loadSavedSession();
      if (saved) {
        wsSend({
          type: 'RECONNECT_PLAYER',
          playerId: saved.playerId,
          reconnectCode: saved.reconnectCode,
        });
      }
    },
    onPlayerSession: (session) => {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    },
  });

  useEffect(() => {
    if (!errorMessage) return;
    const t = window.setTimeout(clearError, 4000);
    return () => window.clearTimeout(t);
  }, [errorMessage, clearError]);

  const currentPhase = playerState?.phase;
  useEffect(() => {
    if (currentPhase !== 'ROLE_REVEAL') {
      setPeekingRole(false);
    }
  }, [currentPhase]);

  const me = playerState?.me ?? null;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    send({ type: 'JOIN_PLAYER', name: nameInput.trim() });
  };

  const handleReconnect = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reconnectInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) return;
    send({ type: 'RECONNECT_PLAYER', reconnectCode: cleaned });
  };

  const handleRequestTouch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = targetCodeInput.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) return;
    send({ type: 'REQUEST_TOUCH', targetTouchCode: cleaned });
    setTargetCodeInput('');
  };

  const handleResetLocalSession = () => {
    localStorage.removeItem(SESSION_KEY);
    window.location.reload();
  };

  // 미입장 상태 (로그인 / 재접속)
  if (!me) {
    return (
      <>
      <HorrorBackdrop image="gameover" opacity={0.3} />
      <div className="page" style={{ minHeight: '100vh', padding: 18, maxWidth: 460, margin: '0 auto', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0 }}>
        <ScenePanel
          image="hero"
          imgPosition="center 25%"
          className="emergency"
          style={{ minHeight: 230, borderRadius: '6px 6px 0 0', borderBottom: 'none', display: 'flex', alignItems: 'flex-end' }}
          shade="linear-gradient(180deg, rgba(6,4,4,0) 30%, rgba(19,11,10,0.98) 100%)"
        >
          <div style={{ padding: '0 22px 6px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
            <h1 className="gore-title" style={{ margin: 0, fontSize: 34 }}>좀비 게임</h1>
            <span className={connected ? 'badge badge-human' : 'badge badge-zombie'} style={{ marginBottom: 8 }}>
              {connected ? '연결됨' : '연결 중...'}
            </span>
          </div>
        </ScenePanel>
        <div className="card" style={{ padding: 24, borderRadius: '0 0 6px 6px', borderTop: 'none' }}>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            친구와 서로 수락해 터치하세요. 인간끼리는 +1점, 좀비와 터치하면 감염되며 최종 정체와 승점은 게임 종료 시 공개됩니다.
          </p>

          {errorMessage && (
            <div className="badge badge-zombie" style={{ width: '100%', padding: 10, marginBottom: 14, justifyContent: 'center' }}>
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleJoin} style={{ display: 'grid', gap: 10 }}>
            <label style={{ fontSize: 13, color: 'var(--muted)' }}>
              내 이름 (또는 번호+이름)
              <input
                type="text"
                maxLength={12}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="예: 12번 김민수"
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '13px 14px',
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-2)',
                  color: '#fff',
                  fontSize: 17,
                }}
              />
            </label>
            <button type="submit" className="btn btn-primary" style={{ padding: '14px 16px', fontSize: 16 }} disabled={!connected}>
              게임 대기실 입장하기
            </button>
          </form>

          <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', fontSize: 13, padding: '9px 12px' }}
              onClick={() => setShowReconnect((v) => !v)}
            >
              <RefreshCw size={14} /> 튕겼나요? 기존 재접속 코드로 복구
            </button>

            {showReconnect && (
              <form onSubmit={handleReconnect} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  value={reconnectInput}
                  onChange={(e) => setReconnectInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4자리 복구 코드"
                  className="mono"
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    color: '#fff',
                    fontSize: 16,
                    textAlign: 'center',
                  }}
                />
                <button type="submit" className="btn btn-warn" style={{ padding: '10px 16px' }}>
                  복구
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
      </>
    );
  }

  const {
    phase,
    round,
    config,
    timerRemainingSec,
    timerPaused,
    incomingRequests,
    outgoingRequest,
    liveCounts,
    winners,
    notice,
  } = playerState!;

  const activeIncoming = incomingRequests[0] ?? null;
  const needMoreTouch = phase === 'ROUND_ACTIVE' && me.touchesThisRound < config.minTouchesPerRound;
  const humanWon = winners?.winningTeam === 'human';
  // 역할 확인 중에는 배경 이미지로 정체가 드러나지 않도록 모두 같은 배경을 씁니다.
  const backdropImage =
    phase === 'ROUND_ACTIVE' ? 'touch' : phase === 'GAME_OVER' ? (humanWon ? 'cure' : 'gameover') : 'hero';

  return (
    <>
    <HorrorBackdrop image={backdropImage} opacity={0.32} />
    <div className="page" style={{ minHeight: '100vh', padding: '14px 14px 44px', maxWidth: 480, margin: '0 auto', display: 'grid', gap: 14, alignContent: 'start' }}>
      {/* 상단 내 상태 헤더 */}
      <header className="card" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
        <BloodDrips height={9} count={30} seed={21} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{me.name}</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
            복구코드 <span className="mono" style={{ color: '#c9bcae' }}>{me.reconnectCode}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: timerRemainingSec <= 30 && phase === 'ROUND_ACTIVE' ? '#f28b82' : '#ece3d6' }}>
            {phase === 'LOBBY'
              ? '대기실'
              : phase === 'GAME_OVER'
                ? '종료'
                : phase === 'ROLE_REVEAL'
                  ? `역할 확인 · ${formatTimer(timerRemainingSec)}`
                  : `R${round} · ${formatTimer(timerRemainingSec)}`}
          </div>
          <div style={{ fontSize: 11, color: connected ? '#9fdcb0' : '#f28b82' }}>
            {timerPaused ? '일시정지됨' : connected ? '실시간 연결됨' : '재연결 중...'}
          </div>
        </div>
      </header>

      {errorMessage && (
        <div className="card" style={{ padding: '10px 14px', borderColor: 'rgba(209,18,27,0.6)', background: 'var(--zombie-soft)', color: '#f6b3ad', fontSize: 14, fontWeight: 700 }}>
          {errorMessage}
        </div>
      )}

      {notice && (
        <div className="card" style={{ padding: '10px 14px', borderColor: 'rgba(92,184,122,0.6)', background: 'var(--human-soft)', color: '#b9e6c5', fontSize: 14, fontWeight: 700 }}>
          {notice}
        </div>
      )}

      {/* 상대방 터치 요청 팝업 (최우선 노출) */}
      {activeIncoming && phase === 'ROUND_ACTIVE' && (
        <ScenePanel
          image="touch"
          className="emergency"
          drips={false}
          style={{ padding: '78px 18px 18px', borderColor: 'rgba(209,18,27,0.85)' }}
          shade="linear-gradient(180deg, rgba(6,4,4,0.05) 0%, rgba(6,4,4,0.7) 45%, rgba(6,4,4,0.95) 100%)"
        >
          <div style={{ fontSize: 13, color: '#f28b82', fontWeight: 800, marginBottom: 4 }} className="flicker">
            터치 요청 도착!
          </div>
          <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 14, textShadow: '0 2px 6px #000' }}>
            {activeIncoming.fromName}님과 터치하시겠습니까?
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '13px 12px', fontSize: 16 }}
              onClick={() => send({ type: 'RESPOND_TOUCH', requestId: activeIncoming.id, accept: true })}
            >
              <CheckCircle2 size={18} /> 수락
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '13px 12px', fontSize: 16 }}
              onClick={() => send({ type: 'RESPOND_TOUCH', requestId: activeIncoming.id, accept: false })}
            >
              <X size={18} /> 거절
            </button>
          </div>
        </ScenePanel>
      )}

      {/* LOBBY */}
      {phase === 'LOBBY' && (
        <section className="card card-stained" style={{ padding: 20, textAlign: 'center', overflow: 'hidden' }}>
          <ClawMarks width={130} style={{ position: 'absolute', left: -18, bottom: -16, opacity: 0.5 }} />
          <span className="badge badge-human" style={{ marginBottom: 10, position: 'relative' }}>입장 완료</span>
          <h2 className="head-title flicker" style={{ margin: '0 0 8px', fontSize: 22, position: 'relative' }}>게임 시작을 기다리는 중...</h2>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            선생님이 게임을 시작하면 자동으로 역할이 배정됩니다.
          </p>
          <div className="card-subtle" style={{ position: 'relative', padding: 14, textAlign: 'left', fontSize: 13, display: 'grid', gap: 6 }}>
            <div>• 라운드당 <strong>{config.minTouchesPerRound}~{config.maxTouchesPerRound}회</strong> 터치 (중복 상대 불가)</div>
            <div>• <strong>인간 + 인간</strong>: 양측 승점 +1점 (게임 종료 시 공개)</div>
            <div>• <strong>인간 + 좀비</strong>: 감염 여부는 게임 종료까지 비밀</div>
            <div>• 치료제 <strong>{config.initialCures}개</strong>: 터치 후 {formatDurationKo(config.cureWindowSec)} 이내(해당 라운드 종료 전까지) 사용 가능</div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: 14, fontSize: 12, padding: '7px 12px' }}
            onClick={handleResetLocalSession}
          >
            다른 이름으로 다시 입장하기
          </button>
        </section>
      )}

      {/* 정체 카드: ROLE_REVEAL에서만 열람 가능, 1라운드 시작 후 터치 비활성화 */}
      {phase === 'ROLE_REVEAL' && (
        <section
          className="card no-peek"
          onPointerDown={() => setPeekingRole(true)}
          onPointerUp={() => setPeekingRole(false)}
          onPointerLeave={() => setPeekingRole(false)}
          onPointerCancel={() => setPeekingRole(false)}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            padding: 20,
            textAlign: 'center',
            cursor: 'pointer',
            borderColor: !peekingRole
              ? 'var(--border)'
              : me.role === 'human'
                ? 'rgba(92,184,122,0.7)'
                : 'rgba(209,18,27,0.7)',
            background: !peekingRole
              ? 'var(--surface)'
              : me.role === 'human'
                ? 'linear-gradient(180deg, rgba(92,184,122,0.18), var(--surface))'
                : 'linear-gradient(180deg, rgba(209,18,27,0.18), var(--surface))',
          }}
        >
          {!peekingRole ? (
            <div>
              <Eye size={28} color="#9a8a7e" style={{ marginBottom: 6 }} />
              <div style={{ fontWeight: 800, fontSize: 17 }}>내 정체 확인하기 (길게 누르세요)</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                누르고 있는 동안만 표시되며, 1라운드가 시작되면 잠깁니다.
              </div>
            </div>
          ) : (
            <div>
              <span className={me.isInitialZombie ? 'badge badge-zombie' : 'badge badge-human'} style={{ fontSize: 14, marginBottom: 8 }}>
                {me.isInitialZombie ? '최초 숙주 좀비' : '초기 인간 · 생존자'}
              </span>
              <div
                className={me.isInitialZombie ? 'gore-title' : 'gore-title gore-title-human'}
                style={{ fontSize: 34, margin: '6px 0 2px' }}
              >
                {me.isInitialZombie ? 'ZOMBIE' : 'HUMAN'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10, fontSize: 14 }}>
                <span>남은 치료제: <strong className="mono">{me.curesLeft}개</strong></span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                감염 여부와 승점은 게임 종료 시 공개됩니다.
              </div>
            </div>
          )}
        </section>
      )}

      {phase === 'ROUND_ACTIVE' && (
        <section
          className="card"
          style={{
            padding: 16,
            textAlign: 'center',
            opacity: 0.78,
            cursor: 'default',
          }}
        >
          <Shield size={22} color="#9a8a7e" style={{ marginBottom: 4 }} />
          <div style={{ fontWeight: 800, fontSize: 15, color: '#c9bcae' }}>초기 정체 확인 종료</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
            1라운드 시작 후에는 정체 카드를 열 수 없으며, 최종 정체와 승점은 게임 종료 시 공개됩니다.
          </div>
        </section>
      )}

      {/* ROUND_ACTIVE 터치 상호작용 */}
      {phase === 'ROUND_ACTIVE' && (
        <>
          <section className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>상대에게 알려줄 내 터치 코드</div>
                <div className="mono" style={{ fontSize: 34, fontWeight: 900, letterSpacing: '0.16em', color: '#a9cdd8' }}>
                  {me.touchCode}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>이번 라운드 터치</div>
                <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: needMoreTouch ? '#f28b82' : '#9fdcb0' }}>
                  {me.touchesThisRound} / {config.maxTouchesPerRound}
                </div>
              </div>
            </div>

            {needMoreTouch && (
              <div
                className="badge badge-zombie"
                style={{ width: '100%', padding: '8px 10px', justifyContent: 'center', marginBottom: 12, fontSize: 12 }}
              >
                <AlertTriangle size={14} /> 최소 {config.minTouchesPerRound}회 터치 필수! 미달 시 자동 좀비화 (치료 불가)
              </div>
            )}

            <form onSubmit={handleRequestTouch} style={{ display: 'grid', gap: 10 }}>
              <label style={{ fontSize: 13, color: 'var(--muted)' }}>
                상대방의 4자리 코드 입력
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  value={targetCodeInput}
                  onChange={(e) => setTargetCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="예: 4821"
                  disabled={me.touchesThisRound >= config.maxTouchesPerRound}
                  className="mono"
                  style={{
                    width: '100%',
                    marginTop: 6,
                    padding: '13px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    color: '#fff',
                    fontSize: 24,
                    textAlign: 'center',
                    letterSpacing: '0.25em',
                  }}
                />
              </label>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '14px 16px', fontSize: 16 }}
                disabled={
                  targetCodeInput.length !== 4 ||
                  me.touchesThisRound >= config.maxTouchesPerRound
                }
              >
                <Send size={17} /> 터치 요청 보내기
              </button>
            </form>

            {outgoingRequest && (
              <div
                className="card-subtle"
                style={{
                  marginTop: 12,
                  padding: '10px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderColor: 'rgba(217,130,43,0.45)',
                }}
              >
                <span style={{ fontSize: 13 }}>
                  <strong>{outgoingRequest.toName}</strong>님 수락 대기 중...
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => send({ type: 'CANCEL_TOUCH_REQUEST', requestId: outgoingRequest.id })}
                >
                  취소
                </button>
              </div>
            )}
          </section>

          <section className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <UserCheck size={15} color="#5cb87a" /> 이미 터치한 상대 (중복 불가)
              </span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                {me.touchedPartnerNames.length}명
              </span>
            </div>
            {me.touchedPartnerNames.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>아직 터치한 상대가 없습니다.</div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {me.touchedPartnerNames.map((n, i) => (
                  <span key={`${n}_${i}`} className="badge badge-muted">
                    {n}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* 개별 치료제 사용 카드 (라운드 진행 중 언제든 사용 가능, 최초 좀비도 동일 UI 유지) */}
          <ScenePanel
            image="cure"
            drips={false}
            imgPosition="center 35%"
            style={{ padding: '96px 18px 18px', borderColor: 'rgba(92,184,122,0.45)' }}
            shade="linear-gradient(180deg, rgba(6,4,4,0.05) 0%, rgba(6,4,4,0.7) 42%, rgba(6,4,4,0.95) 100%)"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6, textShadow: '0 2px 6px #000' }}>
                <HeartPulse size={18} color="#5cb87a" /> 치료제
              </span>
              <span className="badge badge-warn">남은 수량 {me.curesLeft}개</span>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#c9bcae', lineHeight: 1.5 }}>
              감염이 의심된다면 터치 후 <strong style={{ color: '#e3d9cb' }}>{formatDurationKo(config.cureWindowSec)}</strong> 이내이자{' '}
              <strong style={{ color: '#e3d9cb' }}>이번 라운드 종료 전</strong>까지 치료제를 사용하세요. (감염·회복 여부는 게임 종료 시 공개)
            </p>
            {me.curesLeft > 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '13px 16px', fontSize: 15 }}
                onClick={() => {
                  if (
                    window.confirm(
                      '치료제를 지금 사용하시겠습니까? (사용 후 되돌릴 수 없으며, 감염·회복 여부는 게임 종료 시 공개됩니다.)'
                    )
                  ) {
                    send({ type: 'USE_CURE' });
                  }
                }}
              >
                <HeartPulse size={18} /> 치료제 사용하기 (남은 수량: {me.curesLeft})
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%', padding: '13px 16px', fontSize: 14 }}
                disabled
              >
                보유한 치료제를 모두 사용했습니다
              </button>
            )}
          </ScenePanel>
        </>
      )}

      {/* 라운드별 생존 현황 요약 */}
      {liveCounts && phase !== 'GAME_OVER' && (
        <div className="card-subtle" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span style={{ color: 'var(--muted)' }}>직전 확정 현황</span>
          <span>
            <strong style={{ color: '#9fdcb0' }}>인간 {liveCounts.humanCount}</strong> ·{' '}
            <strong style={{ color: '#f28b82' }}>좀비 {liveCounts.zombieCount}</strong>
          </span>
        </div>
      )}

      {/* GAME_OVER */}
      {phase === 'GAME_OVER' && winners && (
        <ScenePanel
          image={humanWon ? 'cure' : 'gameover'}
          className={humanWon ? '' : 'emergency'}
          style={{ padding: '120px 20px 20px', borderColor: humanWon ? 'rgba(92,184,122,0.6)' : 'rgba(209,18,27,0.7)' }}
          imgPosition={humanWon ? 'center 30%' : '45% 40%'}
          shade="linear-gradient(180deg, rgba(6,4,4,0) 0%, rgba(6,4,4,0.55) 38%, rgba(6,4,4,0.95) 62%)"
        >
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <Award
              size={40}
              color={humanWon ? '#5cb87a' : '#e0343b'}
              style={{ marginBottom: 6 }}
            />
            <h2
              className={humanWon ? 'gore-title gore-title-human' : 'gore-title'}
              style={{ margin: '0 0 8px', fontSize: 28 }}
            >
              {humanWon ? '인간 팀 승리!' : '좀비 팀 승리!'}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: '#c9bcae' }}>
              생존 인간 {winners.totalHumansLeft}명 · 좀비 {winners.totalZombies}명
            </p>
          </div>

          <div className="card-subtle" style={{ padding: 14, marginBottom: 14, display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>내 최종 성적</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className={me.role === 'human' ? 'badge badge-human' : 'badge badge-zombie'}>
                {me.role === 'human' ? '최종 인간' : me.isInitialZombie ? '최초 숙주 좀비' : '최종 좀비'}
              </span>
              <span className="mono" style={{ fontSize: 20, fontWeight: 800 }}>
                {me.score ?? 0}점
              </span>
            </div>
          </div>

          {winners.topHumanWinners.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: '#9fdcb0', fontWeight: 700, marginBottom: 6 }}>인간 최다 승점 우승</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {winners.topHumanWinners.map((w) => (
                  <span key={w.id} className="badge badge-human">
                    {w.name} ({w.score}점)
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <div style={{ fontSize: 12, color: '#f28b82', fontWeight: 700, marginBottom: 6 }}>좀비 MVP</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {winners.zombieMvps.map((z) => (
                <span key={z.id} className="badge badge-zombie">
                  {z.name} ({z.infectCount}명 감염)
                </span>
              ))}
            </div>
          </div>
        </ScenePanel>
      )}
    </div>
    </>
  );
}
