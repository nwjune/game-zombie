import { useEffect, useState } from 'react';
import {
  Bot,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  UserX,
  Users,
  Wifi,
} from 'lucide-react';
import type { GameConfig } from '../../shared/zombieTypes';
import { useZombieSocket } from '../hooks/useZombieSocket';
import { BloodDrips, HorrorBackdrop } from './Gore';

const HOST_KEY_STORAGE = 'zombie30_host_key';

const PRESETS: Array<{ label: string; desc: string; config: Partial<GameConfig> }> = [
  {
    label: '15분 초고속',
    desc: '3R × 4분 · 치료 3분',
    config: {
      totalRounds: 3,
      roundDurationSec: 240,
      cureWindowSec: 180,
      revealDurationSec: 12,
      minTouchesPerRound: 1,
      maxTouchesPerRound: 2,
      initialZombies: 4,
      initialCures: 1,
    },
  },
  {
    label: '20분 표준 (권장)',
    desc: '3R × 5분 · 치료 5분',
    config: {
      totalRounds: 3,
      roundDurationSec: 300,
      cureWindowSec: 300,
      revealDurationSec: 15,
      minTouchesPerRound: 1,
      maxTouchesPerRound: 2,
      initialZombies: 4,
      initialCures: 1,
    },
  },
  {
    label: '30분 심화',
    desc: '4R × 6분 · 치료 5분',
    config: {
      totalRounds: 4,
      roundDurationSec: 360,
      cureWindowSec: 300,
      revealDurationSec: 15,
      minTouchesPerRound: 1,
      maxTouchesPerRound: 3,
      initialZombies: 5,
      initialCures: 1,
    },
  },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function HostView() {
  const [hostKeyInput, setHostKeyInput] = useState(
    () => sessionStorage.getItem(HOST_KEY_STORAGE) || ''
  );
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState(false);

  const { connected, hostState, errorMessage, clearError, networkInfo, send } = useZombieSocket({
    onOpen: (wsSend) => {
      const saved = sessionStorage.getItem(HOST_KEY_STORAGE);
      if (saved) {
        wsSend({ type: 'AUTH_HOST', hostKey: saved });
      }
    },
    onHostAuthResult: (ok, err) => {
      setAuthed(ok);
      if (ok) {
        setAuthError(null);
      } else {
        setAuthError(err || '인증 실패');
        sessionStorage.removeItem(HOST_KEY_STORAGE);
      }
    },
  });

  useEffect(() => {
    if (!errorMessage) return;
    const t = window.setTimeout(clearError, 4000);
    return () => window.clearTimeout(t);
  }, [errorMessage, clearError]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = hostKeyInput.trim();
    if (!cleaned) return;
    sessionStorage.setItem(HOST_KEY_STORAGE, cleaned);
    send({ type: 'AUTH_HOST', hostKey: cleaned });
  };

  if (!authed) {
    return (
      <>
      <HorrorBackdrop image="cure" opacity={0.4} />
      <div className="page" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <form
          onSubmit={handleLogin}
          className="card card-stained"
          style={{ width: '100%', maxWidth: 420, padding: 28, overflow: 'hidden' }}
        >
          <BloodDrips height={20} count={24} seed={13} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '8px 0 12px' }}>
            <KeyRound size={24} color="#e0343b" />
            <h1 className="head-title" style={{ margin: 0, fontSize: 24 }}>교사 진행 제어 로그인</h1>
          </div>
          <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            서버를 실행한 검은색 터미널 창에 표시된 <strong style={{ color: '#fff' }}>[HOST KEY] 6자리 숫자</strong>를 입력하세요.
          </p>
          <input
            type="password"
            inputMode="numeric"
            value={hostKeyInput}
            onChange={(e) => setHostKeyInput(e.target.value)}
            placeholder="6자리 HOST KEY 입력"
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: 12,
              border: '1px solid var(--border)',
              background: 'var(--surface-2)',
              color: '#fff',
              fontSize: 18,
              letterSpacing: '0.2em',
              marginBottom: 12,
            }}
          />
          {authError && (
            <div className="badge badge-zombie" style={{ width: '100%', justifyContent: 'center', marginBottom: 12, padding: 8 }}>
              {authError}
            </div>
          )}
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={!connected}>
            {connected ? '제어판 열기' : '서버 연결 대기 중...'}
          </button>
        </form>
      </div>
      </>
    );
  }

  if (!hostState) {
    return (
      <>
      <HorrorBackdrop image="cure" opacity={0.3} />
      <div className="page" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <p className="flicker" style={{ color: 'var(--muted)' }}>호스트 상태를 불러오는 중...</p>
      </div>
      </>
    );
  }

  const { phase, round, config, timerRemainingSec, timerPaused, hostSecretPlayers } = hostState;
  const hasBots = hostSecretPlayers.some((p) => p.isBot);

  const updateField = (key: keyof GameConfig, value: number) => {
    send({ type: 'HOST_UPDATE_CONFIG', config: { [key]: value } });
  };

  return (
    <>
    <HorrorBackdrop image={phase === 'GAME_OVER' ? 'gameover' : phase === 'ROUND_ACTIVE' ? 'touch' : 'hero'} opacity={0.2} redLight={false} />
    <div className="page" style={{ minHeight: '100vh', padding: '18px 20px 40px', maxWidth: 1320, margin: '0 auto' }}>
      <header
        className="card"
        style={{
          overflow: 'hidden',
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <BloodDrips height={14} count={50} seed={17} />
        <div>
          <h1 className="head-title" style={{ margin: 0, fontSize: 22 }}>
            <span style={{ color: '#e0343b' }}>좀비 게임</span> · 교사 제어판
          </h1>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
            단계: <strong>{phase}</strong> {round > 0 ? `· ${round}라운드` : ''} · 남은 시간{' '}
            <span className="mono">{formatTimer(timerRemainingSec)}</span>
            {timerPaused ? ' (일시정지)' : ''}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={networkInfo?.mode === 'tunnel' ? 'badge badge-human' : 'badge badge-info'}>
            <Wifi size={14} />
            {networkInfo?.mode === 'tunnel' ? 'HTTPS 터널 연결됨' : '로컬 LAN 모드'}
          </span>
          <a
            href="/board"
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary"
            style={{ textDecoration: 'none', padding: '8px 12px', fontSize: 13 }}
          >
            전자칠판 전광판 열기 <ExternalLink size={15} />
          </a>
        </div>
      </header>

      {errorMessage && (
        <div
          className="card"
          style={{
            padding: '10px 16px',
            marginBottom: 16,
            borderColor: 'rgba(209,18,27,0.6)',
            background: 'var(--zombie-soft)',
            color: '#f6b3ad',
            fontWeight: 700,
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* 진행 제어 바 */}
      <section className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {phase === 'LOBBY' ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => send({ type: 'HOST_START_GAME' })}
              disabled={hostSecretPlayers.length < 3}
            >
              <Play size={17} /> 게임 시작 ({hostSecretPlayers.length}명)
            </button>
          ) : phase !== 'GAME_OVER' ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => send({ type: 'HOST_TOGGLE_PAUSE' })}
              >
                {timerPaused ? <Play size={17} /> : <Pause size={17} />}
                {timerPaused ? '타이머 재개' : '일시정지'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => send({ type: 'HOST_EXTEND_TIMER', seconds: 30 })}
              >
                <Plus size={16} /> 30초 추가
              </button>
              <button
                type="button"
                className="btn btn-warn"
                onClick={() => send({ type: 'HOST_ADVANCE_PHASE' })}
              >
                <SkipForward size={17} />
                {phase === 'ROUND_ACTIVE'
                  ? round >= config.totalRounds
                    ? '지금 게임 종료 & 최종 정산'
                    : '지금 라운드 종료 & 다음 라운드'
                  : '바로 1라운드 시작'}
              </button>
              {phase === 'ROUND_ACTIVE' && hasBots && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => send({ type: 'HOST_SIMULATE_BOT_TOUCHES' })}
                >
                  <Bot size={17} /> 봇 자동 터치 1회 실행
                </button>
              )}
            </>
          ) : null}

          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {phase !== 'LOBBY' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  if (window.confirm('참가자 명단은 유지한 채 새 판을 시작할까요?')) {
                    send({ type: 'HOST_RESET_ROUND_KEEP_PLAYERS' });
                  }
                }}
              >
                <RotateCcw size={16} /> 참가자 유지 새 판
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm('모든 참가자와 기록을 초기화할까요?')) {
                  send({ type: 'HOST_RESET_ALL' });
                }
              }}
            >
              <Trash2 size={16} /> 완전 초기화
            </button>
          </div>
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 380px) 1fr', gap: 16, alignItems: 'start' }}>
        {/* 왼쪽: 접속 정보 + 규칙 설정 */}
        <div style={{ display: 'grid', gap: 16 }}>
          <section className="card" style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>학생 접속 QR 및 URL</h3>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div style={{ background: '#fff', padding: 8, borderRadius: 10, flexShrink: 0 }}>
                {networkInfo?.qrDataUrl ? (
                  <img src={networkInfo.qrDataUrl} alt="QR" style={{ width: 100, height: 100, display: 'block' }} />
                ) : (
                  <div style={{ width: 100, height: 100 }} />
                )}
              </div>
              <div style={{ overflow: 'hidden', fontSize: 12 }}>
                <div style={{ color: 'var(--muted)', marginBottom: 4 }}>학생 접속 주소 (/play)</div>
                <div className="mono" style={{ wordBreak: 'break-all', color: '#a9cdd8', fontWeight: 700 }}>
                  {networkInfo?.playUrl || '불러오는 중...'}
                </div>
                {networkInfo?.mode !== 'tunnel' && (
                  <div style={{ color: '#e8b25c', marginTop: 8 }}>
                    모바일 데이터(LTE/5G) 접속이 필요하면 <code>start-tunnel.bat</code>을 함께 실행하세요.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>게임 규칙 설정</h3>
              {phase !== 'LOBBY' && <span className="badge badge-muted">로비에서만 수정 가능</span>}
            </div>

            {/* 프리셋 */}
            <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="btn btn-secondary"
                  disabled={phase !== 'LOBBY'}
                  onClick={() => send({ type: 'HOST_UPDATE_CONFIG', config: preset.config })}
                  style={{ justifyContent: 'space-between', padding: '8px 12px', fontSize: 13 }}
                >
                  <span>{preset.label}</span>
                  <span style={{ color: 'var(--muted)', fontWeight: 500 }}>{preset.desc}</span>
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>최초 좀비 수</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  disabled={phase !== 'LOBBY'}
                  value={config.initialZombies}
                  onChange={(e) => updateField('initialZombies', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>총 라운드 수</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  disabled={phase !== 'LOBBY'}
                  value={config.totalRounds}
                  onChange={(e) => updateField('totalRounds', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>라운드 시간(초)</span>
                <input
                  type="number"
                  min={30}
                  max={600}
                  step={30}
                  disabled={phase !== 'LOBBY'}
                  value={config.roundDurationSec}
                  onChange={(e) => updateField('roundDurationSec', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>개별 치료 제한(초)</span>
                <input
                  type="number"
                  min={30}
                  max={900}
                  step={30}
                  disabled={phase !== 'LOBBY'}
                  value={config.cureWindowSec}
                  onChange={(e) => updateField('cureWindowSec', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>최소 터치 횟수</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  disabled={phase !== 'LOBBY'}
                  value={config.minTouchesPerRound}
                  onChange={(e) => updateField('minTouchesPerRound', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>최대 터치 횟수</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  disabled={phase !== 'LOBBY'}
                  value={config.maxTouchesPerRound}
                  onChange={(e) => updateField('maxTouchesPerRound', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <label>
                <span style={{ display: 'block', color: 'var(--muted)', marginBottom: 4 }}>초기 치료제 수</span>
                <input
                  type="number"
                  min={0}
                  max={3}
                  disabled={phase !== 'LOBBY'}
                  value={config.initialCures}
                  onChange={(e) => updateField('initialCures', Number(e.target.value))}
                  style={inputStyle}
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: '100%', padding: '9px 10px', fontSize: 13 }}
                  disabled={phase !== 'LOBBY'}
                  onClick={() => send({ type: 'HOST_ADD_BOTS', count: 10 })}
                >
                  <Bot size={15} /> +10명 봇 추가
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* 오른쪽: 참가자 목록 */}
        <section className="card" style={{ padding: 18 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={19} color="#5cb87a" />
              <h3 style={{ margin: 0, fontSize: 17 }}>
                참가자 관리 ({hostSecretPlayers.length}명)
              </h3>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '7px 12px', fontSize: 13 }}
              onClick={() => setShowSecrets((s) => !s)}
            >
              {showSecrets ? <EyeOff size={15} /> : <Eye size={15} />}
              {showSecrets ? '비밀 역할 가리기' : '관리자 비밀 보기 (학생 주의)'}
            </button>
          </div>

          {hostSecretPlayers.length === 0 ? (
            <div className="card-subtle" style={{ padding: 36, textAlign: 'center', color: 'var(--muted)' }}>
              아직 입장한 학생이 없습니다.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                    <th style={{ padding: '8px' }}>이름</th>
                    <th style={{ padding: '8px' }}>접속</th>
                    <th style={{ padding: '8px' }}>이번 라운드 터치</th>
                    {showSecrets && (
                      <>
                        <th style={{ padding: '8px' }}>정체</th>
                        <th style={{ padding: '8px' }}>승점</th>
                        <th style={{ padding: '8px' }}>치료제</th>
                      </>
                    )}
                    {phase === 'LOBBY' && <th style={{ padding: '8px' }}>관리</th>}
                  </tr>
                </thead>
                <tbody>
                  {hostSecretPlayers.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid rgba(90,30,26,0.45)' }}>
                      <td style={{ padding: '8px', fontWeight: 700 }}>
                        {p.name}
                        {p.isBot && (
                          <span className="badge badge-info" style={{ marginLeft: 6, fontSize: 10 }}>
                            BOT
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '8px' }}>
                        <span className={p.connected || p.isBot ? 'badge badge-human' : 'badge badge-zombie'}>
                          {p.isBot ? '봇' : p.connected ? '연결' : '끊김'}
                        </span>
                      </td>
                      <td className="mono" style={{ padding: '8px' }}>
                        {p.touchesThisRound} / {config.maxTouchesPerRound}
                      </td>
                      {showSecrets && (
                        <>
                          <td style={{ padding: '8px' }}>
                            <span className={p.role === 'human' ? 'badge badge-human' : 'badge badge-zombie'}>
                              {p.role === 'human' ? '인간' : p.isInitialZombie ? '최초 좀비' : '좀비'}
                            </span>
                          </td>
                          <td className="mono" style={{ padding: '8px', fontWeight: 700 }}>
                            {p.score}
                          </td>
                          <td className="mono" style={{ padding: '8px' }}>
                            {p.curesLeft}
                          </td>
                        </>
                      )}
                      {phase === 'LOBBY' && (
                        <td style={{ padding: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() => send({ type: 'HOST_KICK_PLAYER', playerId: p.id })}
                            title="내보내기"
                          >
                            <UserX size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: 10,
  border: '1px solid var(--border)',
  background: 'var(--surface-2)',
  color: '#fff',
  fontSize: 14,
};
