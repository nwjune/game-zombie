import { Biohazard, Monitor, ShieldCheck, Smartphone } from 'lucide-react';
import { BoardView } from './components/BoardView';
import { BloodyHandprint, ClawMarks, HorrorBackdrop, ScenePanel } from './components/Gore';
import { HostView } from './components/HostView';
import { PlayerView } from './components/PlayerView';

function LandingPage() {
  return (
    <>
    <HorrorBackdrop image="gameover" opacity={0.35} />
    <div className="page" style={{ minHeight: '100vh', padding: '24px 20px 48px', maxWidth: 1040, margin: '0 auto', display: 'grid', gap: 22, alignContent: 'center' }}>
      <ScenePanel
        image="hero"
        className="emergency"
        imgPosition="center 30%"
        style={{ minHeight: 'min(62vh, 520px)', display: 'flex', alignItems: 'flex-end', borderColor: 'var(--border-hot)' }}
        shade="linear-gradient(180deg, rgba(6,4,4,0.05) 0%, rgba(6,4,4,0.35) 50%, rgba(6,4,4,0.96) 100%)"
      >
        <div style={{ padding: '0 28px 28px' }}>
          <div className="badge badge-zombie flicker" style={{ marginBottom: 12 }}>
            <Biohazard size={14} /> 감염 경보 발령
          </div>
          <h1 className="gore-title" style={{ margin: '0 0 6px', fontSize: 'clamp(40px, 8vw, 84px)' }}>
            좀비 게임
          </h1>
          <p style={{ margin: 0, color: '#d8c9b8', fontSize: 17, maxWidth: 520, lineHeight: 1.55, textShadow: '0 2px 8px #000' }}>
            친구와 터치하며 정체를 추리하고 끝까지 살아남으세요.
            <br />
            <span style={{ color: '#f28b82' }}>누가 이미 물렸는지는 아무도 모릅니다.</span>
          </p>
        </div>
      </ScenePanel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        <a href="/play" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ScenePanel image="touch" drips={false} style={{ padding: 22, minHeight: 210, borderColor: 'rgba(92,184,122,0.45)' }}>
            <Smartphone size={28} color="#5cb87a" style={{ marginBottom: 54 }} />
            <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>학생 참여</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#c9bcae', lineHeight: 1.5 }}>
              스마트폰으로 입장해 4자리 코드로 친구와 터치합니다.
            </p>
          </ScenePanel>
        </a>

        <a href="/board" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ScenePanel image="gameover" drips={false} style={{ padding: 22, minHeight: 210, borderColor: 'rgba(209,18,27,0.45)' }}>
            <Monitor size={28} color="#e0343b" style={{ marginBottom: 54 }} />
            <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>전자칠판 전광판</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#c9bcae', lineHeight: 1.5 }}>
              접속 QR코드, 타이머, 실시간 터치 기록과 최종 결과를 표시합니다.
            </p>
          </ScenePanel>
        </a>

        <a href="/host" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ScenePanel image="cure" drips={false} imgPosition="center 40%" style={{ padding: 22, minHeight: 210, borderColor: 'rgba(217,130,43,0.45)' }}>
            <ShieldCheck size={28} color="#d9822b" style={{ marginBottom: 54 }} />
            <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>교사 제어판</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#c9bcae', lineHeight: 1.5 }}>
              진행자 키로 로그인해 라운드 설정과 게임 진행을 제어합니다.
            </p>
          </ScenePanel>
        </a>
      </div>

      <section className="card card-stained" style={{ padding: 22, overflow: 'hidden' }}>
        <ClawMarks width={150} style={{ position: 'absolute', right: -10, bottom: -14, opacity: 0.6 }} />
        <BloodyHandprint size={64} rotate={24} style={{ position: 'absolute', right: 150, top: -26, opacity: 0.45 }} />
        <h3 className="head-title" style={{ margin: '0 0 12px', fontSize: 20, position: 'relative' }}>핵심 규칙</h3>
        <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, fontSize: 14, color: '#c9bcae' }}>
          <div className="card-subtle" style={{ padding: 14 }}>
            <strong style={{ color: '#9fdcb0', display: 'block', marginBottom: 4 }}>1. 인간 + 인간 = +1점</strong>
            양쪽 모두 인간이면 승점을 1점씩 얻습니다.
          </div>
          <div className="card-subtle" style={{ padding: 14 }}>
            <strong style={{ color: '#f28b82', display: 'block', marginBottom: 4 }}>2. 감염 여부 끝까지 비밀</strong>
            최초 좀비를 제외하면 내가 감염됐는지와 승점은 게임이 끝날 때까지 알 수 없습니다.
          </div>
          <div className="card-subtle" style={{ padding: 14 }}>
            <strong style={{ color: '#e8b25c', display: 'block', marginBottom: 4 }}>3. 개별 치료 타임</strong>
            감염이 의심된다면 터치 후 제한 시간 안에 해당 라운드가 끝나기 전까지 치료제를 사용해 회복할 수 있습니다.
          </div>
        </div>
      </section>
    </div>
    </>
  );
}

export function App() {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';

  if (path.startsWith('/host')) return <HostView />;
  if (path.startsWith('/board')) return <BoardView />;
  if (path.startsWith('/play')) return <PlayerView />;
  return <LandingPage />;
}

export default App;
