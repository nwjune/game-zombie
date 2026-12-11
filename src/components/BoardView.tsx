import { useState } from 'react';
import {
  Activity,
  Award,
  Biohazard,
  HeartPulse,
  Maximize2,
  Minimize2,
  QrCode,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type { CureRecord, TouchRecord } from '../../shared/zombieTypes';
import { useZombieSocket } from '../hooks/useZombieSocket';
import { playSoundCue } from '../utils/sound';
import { BloodDrips, BloodSplatter, BloodyHandprint, ClawMarks, HorrorBackdrop, ScenePanel } from './Gore';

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

function TouchHistorySection({
  title,
  allTouches,
  maxRound,
  selectedRound,
  onSelectRound,
}: {
  title: string;
  allTouches: TouchRecord[];
  maxRound: number;
  selectedRound: 'all' | number;
  onSelectRound: (value: 'all' | number) => void;
}) {
  const effectiveRound =
    selectedRound !== 'all' && selectedRound > maxRound ? 'all' : selectedRound;
  const roundNumbers = Array.from({ length: maxRound }, (_, i) => i + 1);
  const filteredTouches =
    effectiveRound === 'all'
      ? allTouches
      : allTouches.filter((t) => t.round === effectiveRound);

  return (
    <section className="card" style={{ padding: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 18 }}>{title}</h3>
        <span className="badge badge-info">총 {allTouches.length}건 성사</span>
      </div>

      {roundNumbers.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            type="button"
            className={effectiveRound === 'all' ? 'btn btn-primary' : 'btn btn-secondary'}
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => onSelectRound('all')}
          >
            전체 ({allTouches.length})
          </button>
          {roundNumbers.map((r) => {
            const count = allTouches.filter((t) => t.round === r).length;
            const active = effectiveRound === r;
            return (
              <button
                key={r}
                type="button"
                className={active ? 'btn btn-primary' : 'btn btn-secondary'}
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => onSelectRound(r)}
              >
                R{r} ({count})
              </button>
            );
          })}
        </div>
      )}

      {filteredTouches.length === 0 ? (
        <div className="card-subtle" style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>
          {effectiveRound === 'all'
            ? '아직 성사된 터치 기록이 없습니다. 서로 4자리 코드를 교환하세요!'
            : `${effectiveRound}라운드에 성사된 터치 기록이 없습니다.`}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
          {[...filteredTouches].reverse().map((t) => (
            <div
              key={t.id}
              className="card-subtle"
              style={{
                padding: '10px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 16 }}>
                <span className="badge badge-muted">R{t.round}</span>
                <span>
                  {t.aName} <span style={{ color: '#e0343b', margin: '0 6px' }}>✋</span> {t.bName}
                </span>
              </div>
              <span className="badge badge-muted">접촉 확인</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CureUsageSection({ cureRecords }: { cureRecords: CureRecord[] }) {
  return (
    <section className="card" style={{ padding: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 18, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <HeartPulse size={18} color="#5cb87a" /> 치료제 사용 현황
        </h3>
        <span className="badge badge-human">{cureRecords.length}건 사용</span>
      </div>
      {cureRecords.length === 0 ? (
        <div className="card-subtle" style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>
          아직 치료제를 사용한 참가자가 없습니다.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
          {[...cureRecords].reverse().map((c) => (
            <div
              key={c.id}
              className="card-subtle"
              style={{
                padding: '9px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                borderColor: 'rgba(92,184,122,0.38)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 15 }}>
                <span className="badge badge-muted">R{c.round}</span>
                <span>{c.playerName}</span>
              </div>
              <span className="badge badge-human">치료제 사용</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function BoardView() {
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedTouchRound, setSelectedTouchRound] = useState<'all' | number>('all');

  const { connected, boardState, networkInfo } = useZombieSocket({
    onOpen: (send) => {
      send({ type: 'SUBSCRIBE_BOARD' });
    },
    onSfxCue: (cue) => {
      playSoundCue(cue, muted);
    },
  });

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore fullscreen denial
    }
  };

  if (!boardState) {
    return (
      <>
      <HorrorBackdrop image="hero" opacity={0.45} />
      <div className="page" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card emergency" style={{ padding: 32, textAlign: 'center', maxWidth: 420 }}>
          <Biohazard size={40} color="#e0343b" className="flicker" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 8px' }}>전광판 연결 중...</h2>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            서버에 연결하고 있습니다.
          </p>
        </div>
      </div>
      </>
    );
  }

  const { phase, round, config, timerRemainingSec, timerPaused, players, liveCounts } = boardState;
  const touchedMinCount = players.filter((p) => p.touchesThisRound >= config.minTouchesPerRound).length;
  const touchProgressPct = players.length > 0 ? Math.round((touchedMinCount / players.length) * 100) : 0;
  const humanWon = boardState.winners?.winningTeam === 'human';
  const backdropImage =
    phase === 'ROUND_ACTIVE' ? 'touch' : phase === 'GAME_OVER' ? (humanWon ? 'cure' : 'gameover') : 'hero';

  return (
    <>
    <HorrorBackdrop image={backdropImage} opacity={phase === 'ROUND_ACTIVE' ? 0.3 : 0.42} />
    <div className="page" style={{ minHeight: '100vh', padding: '18px 24px 32px', maxWidth: 1440, margin: '0 auto' }}>
      {/* 상단 상태 바 */}
      <header
        className="card"
        style={{
          overflow: 'hidden',
          padding: '12px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <BloodDrips height={18} count={44} seed={8} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 4,
              background: 'var(--zombie-soft)',
              border: '1px solid rgba(209,18,27,0.5)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Biohazard size={22} color="#e0343b" className="flicker" />
          </div>
          <div>
            <div className="gore-title" style={{ fontSize: 20 }}>
              ZOMBIE GAME
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              실시간 전광판
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={networkInfo?.mode === 'tunnel' ? 'badge badge-human' : 'badge badge-info'}>
            <Wifi size={14} />
            {networkInfo?.mode === 'tunnel' ? '모바일 데이터(LTE/5G) 접속 가능' : '같은 Wi-Fi 접속 모드'}
          </span>
          <span className={connected ? 'badge badge-human' : 'badge badge-zombie'}>
            {connected ? '실시간 동기화 중' : '연결 재시도 중...'}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '8px 12px' }}
            onClick={() => setMuted((m) => !m)}
            title={muted ? '소리 켜기' : '음소거'}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '8px 12px' }}
            onClick={toggleFullscreen}
            title="전체화면 전환"
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
      </header>

      {/* LOBBY */}
      {phase === 'LOBBY' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(320px, 420px) 1fr',
            gap: 20,
            alignItems: 'start',
          }}
        >
          <section className="card card-stained" style={{ padding: 24, textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <QrCode size={20} color="#e0343b" />
              <span style={{ fontWeight: 800, fontSize: 18 }}>스마트폰 카메라로 스캔해 입장</span>
            </div>

            <div
              style={{
                position: 'relative',
                background: '#ffffff',
                borderRadius: 4,
                padding: 16,
                display: 'inline-block',
                marginBottom: 16,
                boxShadow: '0 0 0 4px #2a0a08, 0 0 40px rgba(209,18,27,0.35)',
              }}
            >
              {/* QR 인식에 방해되지 않도록 바깥 여백에만 손자국 */}
              <BloodyHandprint size={58} rotate={-28} style={{ position: 'absolute', left: -34, bottom: -40, opacity: 0.85 }} />
              {networkInfo?.qrDataUrl ? (
                <img
                  src={networkInfo.qrDataUrl}
                  alt="학생 접속 QR 코드"
                  style={{ width: 260, height: 260, display: 'block' }}
                />
              ) : (
                <div style={{ width: 260, height: 260, display: 'grid', placeItems: 'center', color: '#111' }}>
                  QR 생성 중...
                </div>
              )}
            </div>

            <div className="card-subtle" style={{ padding: '12px 14px', marginBottom: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>접속 주소</div>
              <div className="mono" style={{ fontSize: 15, fontWeight: 700, wordBreak: 'break-all', color: '#a9cdd8' }}>
                {networkInfo?.playUrl || '불러오는 중...'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, textAlign: 'left', fontSize: 13 }}>
              <div className="card-subtle" style={{ padding: 10 }}>
                <div style={{ color: 'var(--muted)' }}>최초 좀비</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#f28b82' }}>{config.initialZombies}명</div>
              </div>
              <div className="card-subtle" style={{ padding: 10 }}>
                <div style={{ color: 'var(--muted)' }}>라운드 구성</div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {config.totalRounds}R · {Math.round(config.roundDurationSec / 60)}분
                </div>
              </div>
              <div className="card-subtle" style={{ padding: 10 }}>
                <div style={{ color: 'var(--muted)' }}>라운드 터치</div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {config.minTouchesPerRound}~{config.maxTouchesPerRound}회
                </div>
              </div>
              <div className="card-subtle" style={{ padding: 10 }}>
                <div style={{ color: 'var(--muted)' }}>개별 치료</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#9fdcb0' }}>
                  {config.initialCures}개 · {formatDurationKo(config.cureWindowSec)}
                </div>
              </div>
            </div>
          </section>

          <ScenePanel
            image="hero"
            imgPosition="center 25%"
            style={{ padding: 24, minHeight: 560, borderColor: 'var(--border-hot)' }}
            shade="linear-gradient(180deg, rgba(6,4,4,0.25) 0%, rgba(6,4,4,0.82) 38%, rgba(6,4,4,0.94) 100%)"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                margin: '120px 0 16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Users size={22} color="#e0343b" />
                <h2 className="head-title" style={{ margin: 0, fontSize: 28 }}>
                  감염 대기실 · 참여 현황
                </h2>
              </div>
              <span className="badge badge-human" style={{ fontSize: 16, padding: '6px 14px' }}>
                총 {players.length}명 입장
              </span>
            </div>

            {players.length === 0 ? (
              <div
                className="card-subtle"
                style={{ padding: 48, textAlign: 'center', color: 'var(--muted)', fontSize: 16 }}
              >
                왼쪽 QR코드를 스캔하고 이름을 입력하면 이곳에 참가자가 표시됩니다.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
                  gap: 10,
                }}
              >
                {players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="card-subtle"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      borderColor: p.connected || p.isBot ? 'rgba(92,184,122,0.35)' : 'rgba(209,18,27,0.35)',
                    }}
                  >
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>#{idx + 1}</div>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 15,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {p.name}
                      </div>
                    </div>
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: p.isBot ? '#7fa9b8' : p.connected ? '#5cb87a' : '#e0343b',
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </ScenePanel>
        </div>
      )}

      {/* ROLE_REVEAL */}
      {phase === 'ROLE_REVEAL' && (
        <ScenePanel
          image="hero"
          className="emergency"
          imgPosition="center 30%"
          style={{ padding: '48px 48px 56px', textAlign: 'center', minHeight: 640, borderColor: 'var(--border-hot)' }}
          shade="radial-gradient(ellipse at 50% 45%, rgba(6,4,4,0.55), rgba(6,4,4,0.93) 75%)"
        >
          <span className="badge badge-zombie flicker" style={{ fontSize: 15, marginBottom: 18 }}>
            역할 비밀 확인 시간
          </span>
          <h1 className="head-title" style={{ fontSize: 46, margin: '8px 0 16px' }}>
            스마트폰 버튼을 <span style={{ color: '#e0343b' }}>길게 눌러</span> 내 정체를 확인하세요
          </h1>
          <p style={{ fontSize: 20, color: '#c9bcae', margin: '0 0 32px', textShadow: '0 2px 8px #000' }}>
            주변 친구에게 화면이 보이지 않게 조심하세요. 카운트다운 종료 후 1라운드가 시작됩니다.
          </p>
          <div
            className={`gore-title ${timerRemainingSec <= 5 ? 'shake' : 'heartbeat'}`}
            style={{ fontSize: 120, display: 'block', width: 'fit-content', margin: '0 auto' }}
          >
            {timerRemainingSec}
          </div>
          {liveCounts && (
            <div style={{ marginTop: 24, display: 'inline-flex', gap: 16 }}>
              <span className="badge badge-human" style={{ fontSize: 16, padding: '8px 16px' }}>
                초기 인간 {liveCounts.humanCount}명
              </span>
              <span className="badge badge-zombie" style={{ fontSize: 16, padding: '8px 16px' }}>
                최초 좀비 {liveCounts.zombieCount}명
              </span>
            </div>
          )}
        </ScenePanel>
      )}

      {/* ROUND_ACTIVE */}
      {phase === 'ROUND_ACTIVE' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {/* 상단 대형 타이머 + 현황 */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 16,
            }}
          >
            <ScenePanel
              image="touch"
              className={timerRemainingSec <= 30 && !timerPaused ? 'emergency' : ''}
              drips={timerRemainingSec <= 30}
              style={{
                padding: 24,
                borderColor:
                  timerRemainingSec <= 30
                    ? 'rgba(209,18,27,0.7)'
                    : 'var(--border-hot)',
              }}
              shade="linear-gradient(180deg, rgba(6,4,4,0.45), rgba(6,4,4,0.85))"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="badge badge-zombie">
                  ROUND {round} / {config.totalRounds}
                </span>
                {timerPaused && <span className="badge badge-warn">일시정지</span>}
              </div>
              <div
                className={`mono ${timerRemainingSec <= 10 && !timerPaused ? 'shake' : ''}`}
                style={{
                  fontSize: 76,
                  fontWeight: 800,
                  lineHeight: 1.05,
                  color: timerRemainingSec <= 30 ? '#ff4a4f' : '#ece3d6',
                  textShadow:
                    timerRemainingSec <= 30
                      ? '0 0 18px rgba(209,18,27,0.9), 0 0 50px rgba(150,0,0,0.8)'
                      : '0 2px 10px #000',
                }}
              >
                {formatTimer(timerRemainingSec)}
              </div>
              <div style={{ fontSize: 14, color: '#c9bcae', marginTop: 8, textShadow: '0 1px 4px #000' }}>
                {boardState.announceBanner}
              </div>
            </ScenePanel>

            <div className="card card-stained" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden' }}>
              <BloodSplatter seed={41} size={170} style={{ position: 'absolute', right: -50, bottom: -60, opacity: 0.35 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--muted)', fontSize: 14 }}>
                <ShieldCheck size={18} />
                {`${round}라운드 시작 기준 확정 생존 현황`}
              </div>
              <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
                <div className="card-subtle" style={{ padding: 14, borderColor: 'rgba(92,184,122,0.35)' }}>
                  <div style={{ fontSize: 13, color: '#9fdcb0', fontWeight: 700 }}>인간</div>
                  <div className="mono" style={{ fontSize: 42, fontWeight: 800, color: '#5cb87a' }}>
                    {liveCounts?.humanCount ?? '-'}
                  </div>
                </div>
                <div className="card-subtle" style={{ padding: 14, borderColor: 'rgba(209,18,27,0.35)' }}>
                  <div style={{ fontSize: 13, color: '#f28b82', fontWeight: 700 }}>좀비</div>
                  <div className="mono" style={{ fontSize: 42, fontWeight: 800, color: '#e0343b' }}>
                    {liveCounts?.zombieCount ?? '-'}
                  </div>
                </div>
              </div>
            </div>

            <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--muted)', fontSize: 14 }}>
                  <Activity size={18} /> 이번 라운드 터치 진행률
                </span>
                <span className="mono" style={{ fontWeight: 800, fontSize: 18 }}>
                  {touchedMinCount} / {players.length}명
                </span>
              </div>
              <div
                style={{
                  height: 18,
                  borderRadius: 2,
                  background: '#0d0606',
                  overflow: 'hidden',
                  border: '1px solid var(--border-hot)',
                  margin: '12px 0',
                  boxShadow: 'inset 0 0 8px #000',
                }}
              >
                <div
                  style={{
                    width: `${touchProgressPct}%`,
                    height: '100%',
                    background:
                      'repeating-linear-gradient(115deg, rgba(0,0,0,0.25) 0 6px, transparent 6px 14px), linear-gradient(90deg, #3a0205, #a50d14 60%, #e0343b)',
                    boxShadow: '0 0 12px rgba(209,18,27,0.6)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                필수 최소 {config.minTouchesPerRound}회 (최대 {config.maxTouchesPerRound}회) · 미터치 시 자동 좀비화
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 20, alignItems: 'start' }}>
            {/* 라운드별 공개 터치 기록 (이전 라운드 포함) */}
            <TouchHistorySection
              title="공개 터치 기록 (전체 라운드)"
              allTouches={boardState.allTouches}
              maxRound={Math.max(round, ...boardState.allTouches.map((t) => t.round), 1)}
              selectedRound={selectedTouchRound}
              onSelectRound={setSelectedTouchRound}
            />

            <div style={{ display: 'grid', gap: 20 }}>
              {/* 치료제 사용 현황 */}
              <CureUsageSection cureRecords={boardState.cureRecords} />

              {/* 참가자별 이번 라운드 터치 횟수 */}
              <section className="card" style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 14px', fontSize: 18 }}>참가자 터치 현황 (R{round})</h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                    gap: 8,
                    maxHeight: 280,
                    overflowY: 'auto',
                  }}
                >
                  {players.map((p) => {
                    const metMin = p.touchesThisRound >= config.minTouchesPerRound;
                    const usedCure = p.usedCureCount > 0;
                    return (
                      <div
                        key={p.id}
                        className="card-subtle"
                        style={{
                          padding: '8px 10px',
                          borderColor: usedCure
                            ? 'rgba(92,184,122,0.55)'
                            : metMin
                              ? 'rgba(92,184,122,0.4)'
                              : 'rgba(217,130,43,0.35)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 13,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {p.name}
                          </div>
                          {usedCure && (
                            <span
                              title="치료제 사용"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                fontSize: 10,
                                fontWeight: 700,
                                color: '#9fdcb0',
                                background: 'rgba(92,184,122,0.18)',
                                border: '1px solid rgba(92,184,122,0.45)',
                                borderRadius: 4,
                                padding: '1px 4px',
                                flexShrink: 0,
                              }}
                            >
                              <HeartPulse size={10} /> 치료
                            </span>
                          )}
                        </div>
                        <div
                          className="mono"
                          style={{
                            fontSize: 12,
                            marginTop: 2,
                            color: metMin ? '#9fdcb0' : '#e8b25c',
                          }}
                        >
                          {p.touchesThisRound} / {config.maxTouchesPerRound}회
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* GAME_OVER */}
      {phase === 'GAME_OVER' && boardState.winners && (
        <div style={{ display: 'grid', gap: 20 }}>
          <ScenePanel
            image={humanWon ? 'cure' : 'gameover'}
            className={humanWon ? '' : 'emergency'}
            imgPosition={humanWon ? 'center 45%' : 'center 40%'}
            style={{
              padding: '150px 36px 40px',
              textAlign: 'center',
              minHeight: 420,
              borderColor: humanWon ? 'rgba(92,184,122,0.6)' : 'rgba(209,18,27,0.75)',
            }}
            shade={
              humanWon
                ? 'linear-gradient(180deg, rgba(6,4,4,0.2) 0%, rgba(6,12,8,0.6) 45%, rgba(6,4,4,0.95) 100%)'
                : 'linear-gradient(180deg, rgba(40,0,0,0.1) 0%, rgba(6,4,4,0.55) 45%, rgba(6,4,4,0.95) 100%)'
            }
          >
            <Award size={48} color={humanWon ? '#5cb87a' : '#e0343b'} style={{ marginBottom: 10 }} />
            <h1
              className={humanWon ? 'gore-title gore-title-human' : 'gore-title'}
              style={{ margin: '0 0 12px', fontSize: 'clamp(40px, 5vw, 68px)' }}
            >
              {humanWon ? '인간 팀 생존 승리!' : '좀비 팀 감염 승리!'}
            </h1>
            <p style={{ margin: 0, fontSize: 20, color: '#d8c9b8', textShadow: '0 2px 8px #000' }}>
              최종 생존 인간 {boardState.winners.totalHumansLeft}명 · 좀비 {boardState.winners.totalZombies}명
            </p>
          </ScenePanel>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <section className="card" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 12px', color: '#9fdcb0' }}>인간 최다 승점 우승자</h3>
              {boardState.winners.topHumanWinners.length === 0 ? (
                <p style={{ color: 'var(--muted)', margin: 0 }}>생존한 인간이 없습니다.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {boardState.winners.topHumanWinners.map((w) => (
                    <div
                      key={w.id}
                      className="card-subtle"
                      style={{
                        padding: '12px 16px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderColor: 'rgba(92,184,122,0.5)',
                      }}
                    >
                      <span style={{ fontSize: 20, fontWeight: 800 }}>{w.name}</span>
                      <span className="badge badge-human" style={{ fontSize: 16 }}>
                        {w.score}점
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card card-stained" style={{ padding: 22, overflow: 'hidden' }}>
              <ClawMarks width={170} style={{ position: 'absolute', right: -16, bottom: -20, opacity: 0.55 }} />
              <h3 style={{ position: 'relative', margin: '0 0 12px', color: '#f28b82' }}>좀비 팀 MVP (최다 감염)</h3>
              <div style={{ position: 'relative', display: 'grid', gap: 8 }}>
                {boardState.winners.zombieMvps.map((z) => (
                  <div
                    key={z.id}
                    className="card-subtle"
                    style={{
                      padding: '12px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderColor: 'rgba(209,18,27,0.5)',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: 20, fontWeight: 800 }}>{z.name}</span>
                      {z.isInitialZombie && (
                        <span className="badge badge-zombie" style={{ marginLeft: 8 }}>
                          최초 숙주
                        </span>
                      )}
                    </div>
                    <span className="badge badge-zombie" style={{ fontSize: 16 }}>
                      {z.infectCount}명 감염
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* 라운드별 공개 터치 기록 & 치료제 사용 현황 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 20, alignItems: 'start' }}>
            <TouchHistorySection
              title="라운드별 공개 터치 기록"
              allTouches={boardState.allTouches}
              maxRound={Math.max(round, ...boardState.allTouches.map((t) => t.round), config.totalRounds)}
              selectedRound={selectedTouchRound}
              onSelectRound={setSelectedTouchRound}
            />
            <CureUsageSection cureRecords={boardState.cureRecords} />
          </div>

          {/* 감염 전파 경로 */}
          {boardState.infectionHistory && (
            <section className="card" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 14px' }}>감염 전파 타임라인</h3>
              <div style={{ display: 'grid', gap: 8 }}>
                {boardState.infectionHistory.map((edge, idx) => (
                  <div
                    key={`${edge.toId}_${idx}`}
                    className="card-subtle"
                    style={{
                      padding: '10px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="badge badge-muted">
                        {edge.round === 0 ? '시작' : `R${edge.round}`}
                      </span>
                      {edge.reason === 'initial' && (
                        <span>
                          <strong style={{ color: '#f28b82' }}>{edge.toName}</strong> — 최초 숙주 좀비 배정
                        </span>
                      )}
                      {edge.reason === 'touch' && (
                        <span>
                          <strong style={{ color: '#f28b82' }}>{edge.fromName}</strong> →{' '}
                          <strong>{edge.toName}</strong> 감염
                        </span>
                      )}
                      {edge.reason === 'no_touch' && (
                        <span>
                          <strong>{edge.toName}</strong> — 최소 터치 미달로 자동 감염
                        </span>
                      )}
                    </div>
                    {edge.cured && <span className="badge badge-human">치료제 사용 회복!</span>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 전체 성적표 */}
          {boardState.finalPlayers && (
            <section className="card" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 14px' }}>전체 참가자 최종 기록</h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 14 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                      <th style={{ padding: '8px 10px' }}>이름</th>
                      <th style={{ padding: '8px 10px' }}>최종 정체</th>
                      <th style={{ padding: '8px 10px' }}>승점</th>
                      <th style={{ padding: '8px 10px' }}>감염시킨 수</th>
                      <th style={{ padding: '8px 10px' }}>치료 사용</th>
                      <th style={{ padding: '8px 10px' }}>총 터치</th>
                    </tr>
                  </thead>
                  <tbody>
                    {boardState.finalPlayers.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid rgba(90,30,26,0.45)' }}>
                        <td style={{ padding: '8px 10px', fontWeight: 700 }}>{p.name}</td>
                        <td style={{ padding: '8px 10px' }}>
                          <span className={p.role === 'human' ? 'badge badge-human' : 'badge badge-zombie'}>
                            {p.role === 'human' ? '인간' : p.isInitialZombie ? '최초 좀비' : '좀비'}
                          </span>
                        </td>
                        <td className="mono" style={{ padding: '8px 10px', fontWeight: 700 }}>
                          {p.score}
                        </td>
                        <td className="mono" style={{ padding: '8px 10px' }}>
                          {p.infectCount}
                        </td>
                        <td className="mono" style={{ padding: '8px 10px' }}>
                          {p.usedCureCount}
                        </td>
                        <td className="mono" style={{ padding: '8px 10px' }}>
                          {p.totalTouches}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
    </>
  );
}
