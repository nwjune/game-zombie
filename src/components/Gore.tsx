import { useId, useMemo, type CSSProperties, type ReactNode } from 'react';

/* 실사 좀비 이미지 경로 (public/images/realistic-zombies) */
export const ZOMBIE_IMG = {
  hero: '/images/realistic-zombies/realistic-zombie-hero.webp',
  touch: '/images/realistic-zombies/realistic-zombie-touch.webp',
  cure: '/images/realistic-zombies/realistic-zombie-cure.webp',
  gameover: '/images/realistic-zombies/realistic-zombie-gameover.webp',
} as const;

export type ZombieImageKey = keyof typeof ZOMBIE_IMG;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function useSafeId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/** 거친 가장자리 필터: 피·살점의 불규칙한 윤곽 */
function RoughFilter({ id, scale = 6, freq = 0.06 }: { id: string; scale?: number; freq?: number }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves={3} seed={7} result="t" />
      <feDisplacementMap in="SourceGraphic" in2="t" scale={scale} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
}

/** 화면 전체 배경: 실사 이미지 + 비네팅 + 붉은 경고등 + 주사선 */
export function HorrorBackdrop({
  image = 'hero',
  opacity = 0.5,
  redLight = true,
}: {
  image?: ZombieImageKey | null;
  opacity?: number;
  redLight?: boolean;
}) {
  return (
    <div className="backdrop" aria-hidden>
      {image && <img className="backdrop-img" src={ZOMBIE_IMG[image]} alt="" style={{ opacity }} />}
      <div className="backdrop-shade" />
      {redLight && <div className="backdrop-redlight" />}
      <div className="scanlines" />
      <Veins corner="tl" style={{ position: 'absolute', top: 0, left: 0, width: 360, height: 300 }} />
      <Veins corner="br" style={{ position: 'absolute', bottom: 0, right: 0, width: 420, height: 340 }} />
      <BloodSplatter seed={11} size={260} style={{ position: 'absolute', bottom: -60, left: -40, opacity: 0.55 }} />
      <BloodSplatter seed={29} size={180} style={{ position: 'absolute', top: '38%', right: -50, opacity: 0.4 }} />
    </div>
  );
}

/** 상단 가장자리에서 흘러내리는 피 */
export function BloodDrips({
  height = 90,
  seed = 3,
  color = '#8a0a10',
  count = 26,
  width = 1800,
  style,
}: {
  height?: number;
  seed?: number;
  color?: string;
  count?: number;
  width?: number;
  style?: CSSProperties;
}) {
  const fid = useSafeId('drip');
  const gid = useSafeId('dripg');
  const drips = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, (_, i) => {
      const x = (i + 0.2 + r() * 0.6) * (width / count);
      const w = 4 + r() * 9;
      const len = 10 + Math.pow(r(), 1.8) * (height - 22);
      return { x, w, len, dur: 7 + r() * 9, delay: -r() * 10, drop: r() > 0.55 };
    });
  }, [seed, count, height, width]);

  return (
    <svg className="drips" height={height + 40} style={style} aria-hidden>
      <defs>
        <RoughFilter id={fid} scale={3} freq={0.09} />
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a0205" />
          <stop offset="0.35" stopColor={color} />
          <stop offset="1" stopColor="#b3121a" />
        </linearGradient>
      </defs>
      <g filter={`url(#${fid})`} fill={`url(#${gid})`}>
        <rect x={0} y={0} width={width} height={6} />
        {drips.map((d, i) => (
          <ellipse key={`b${i}`} cx={d.x} cy={4} rx={(width / count) * 0.55} ry={6 + (i % 3) * 2.5} />
        ))}
        {drips.map((d, i) => (
          <g key={i}>
            <path
              className="drip"
              style={{ ['--drip-dur' as string]: `${d.dur}s`, ['--drip-delay' as string]: `${d.delay}s` }}
              d={`M${d.x - d.w / 2},0 C${d.x - d.w / 2},${d.len * 0.6} ${d.x - d.w * 0.3},${d.len - d.w} ${d.x - d.w * 0.55},${d.len}
                 A${d.w * 0.6},${d.w * 0.65} 0 1 0 ${d.x + d.w * 0.55},${d.len}
                 C${d.x + d.w * 0.3},${d.len - d.w} ${d.x + d.w / 2},${d.len * 0.6} ${d.x + d.w / 2},0 Z`}
            />
            {d.drop && (
              <ellipse
                className="falling-drop"
                style={{ ['--drip-dur' as string]: `${d.dur}s`, ['--drip-delay' as string]: `${d.delay}s` }}
                cx={d.x}
                cy={d.len + d.w}
                rx={d.w * 0.32}
                ry={d.w * 0.48}
              />
            )}
            <ellipse cx={d.x - d.w * 0.15} cy={d.len - d.w * 0.2} rx={d.w * 0.12} ry={d.w * 0.2} fill="rgba(255,200,200,0.35)" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** 튀긴 핏자국 */
export function BloodSplatter({
  seed = 1,
  size = 200,
  color = '#7a060c',
  style,
}: {
  seed?: number;
  size?: number;
  color?: string;
  style?: CSSProperties;
}) {
  const fid = useSafeId('spl');
  const { blob, drops, streaks } = useMemo(() => {
    const r = rng(seed);
    const c = 100;
    const base = 30;
    const n = 22;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const spike = r() > 0.72;
      const rad = spike ? base * (1.35 + r() * 0.7) : base * (0.7 + r() * 0.35);
      pts.push([c + Math.cos(a) * rad, c + Math.sin(a) * rad]);
    }
    const mid = (p: [number, number], q: [number, number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let d = `M${mid(pts[n - 1], pts[0]).join(',')}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const m = mid(p, pts[(i + 1) % n]);
      d += ` Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${m[0].toFixed(1)},${m[1].toFixed(1)}`;
    }
    const dropsArr = Array.from({ length: 18 }, () => {
      const a = r() * Math.PI * 2;
      const dist = base * (1.4 + r() * 1.7);
      return { x: c + Math.cos(a) * dist, y: c + Math.sin(a) * dist, rr: 1 + r() * 5.5 };
    });
    const streakArr = Array.from({ length: 5 }, () => {
      const a = r() * Math.PI * 2;
      const len = base * (1.6 + r() * 1.3);
      const w = 2 + r() * 3;
      const ex = c + Math.cos(a) * len;
      const ey = c + Math.sin(a) * len;
      const px = Math.cos(a + Math.PI / 2) * w;
      const py = Math.sin(a + Math.PI / 2) * w;
      return `M${c + px},${c + py} L${ex},${ey} L${c - px},${c - py} Z`;
    });
    return { blob: d, drops: dropsArr, streaks: streakArr };
  }, [seed]);

  return (
    <svg viewBox="0 0 200 200" width={size} height={size} style={{ pointerEvents: 'none', ...style }} aria-hidden>
      <defs>
        <RoughFilter id={fid} scale={7} freq={0.08} />
      </defs>
      <g filter={`url(#${fid})`} fill={color}>
        <path d={blob} />
        {streaks.map((s, i) => (
          <path key={i} d={s} opacity={0.85} />
        ))}
        {drops.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.rr} />
        ))}
        <path d={blob} fill="#2a0204" opacity={0.45} transform="translate(100 100) scale(0.55) translate(-100 -100)" />
      </g>
    </svg>
  );
}

/** 피 묻은 손자국 (끌린 자국 포함) */
export function BloodyHandprint({
  size = 140,
  rotate = -12,
  color = '#7d070d',
  style,
}: {
  size?: number;
  rotate?: number;
  color?: string;
  style?: CSSProperties;
}) {
  const fid = useSafeId('hand');
  const fingers: Array<[number, number, number, number]> = [
    // x, y(top), length, rotate
    [33, 14, 44, -11],
    [48, 6, 50, -2],
    [63, 10, 46, 6],
    [76, 26, 34, 15],
  ];
  return (
    <svg
      viewBox="0 0 110 170"
      width={size}
      height={(size * 170) / 110}
      style={{ pointerEvents: 'none', transform: `rotate(${rotate}deg)`, ...style }}
      aria-hidden
    >
      <defs>
        <RoughFilter id={fid} scale={6} freq={0.12} />
      </defs>
      <g filter={`url(#${fid})`} fill={color}>
        <ellipse cx={54} cy={80} rx={27} ry={29} />
        {fingers.map(([x, y, len, rot], i) => (
          <rect key={i} x={x - 6} y={y} width={12} height={len + 22} rx={6} transform={`rotate(${rot} ${x} ${y + len})`} />
        ))}
        <rect x={10} y={56} width={13} height={36} rx={6.5} transform="rotate(-48 22 84)" />
        {/* 끌린 자국 */}
        <path d="M34,100 C36,130 38,150 40,168 L46,168 C44,148 44,128 44,104 Z" opacity={0.75} />
        <path d="M52,106 C53,130 55,150 56,170 L61,170 C60,150 60,128 60,108 Z" opacity={0.6} />
        <path d="M68,100 C70,120 71,138 72,152 L76,152 C76,136 76,118 76,102 Z" opacity={0.5} />
      </g>
    </svg>
  );
}

/** 할퀸 자국 */
export function ClawMarks({
  width = 160,
  color = '#5e0408',
  style,
}: {
  width?: number;
  color?: string;
  style?: CSSProperties;
}) {
  const fid = useSafeId('claw');
  const slashes = [
    [10, 12, 120, 132],
    [32, 4, 148, 118],
    [56, 2, 168, 100],
    [80, 6, 182, 80],
  ];
  return (
    <svg viewBox="0 0 200 150" width={width} height={(width * 150) / 200} style={{ pointerEvents: 'none', ...style }} aria-hidden>
      <defs>
        <RoughFilter id={fid} scale={4} freq={0.2} />
      </defs>
      <g filter={`url(#${fid})`}>
        {slashes.map(([x0, y0, x1, y1], i) => {
          const cx = (x0 + x1) / 2 + 10;
          const cy = (y0 + y1) / 2 - 10;
          return (
            <g key={i}>
              <path d={`M${x0},${y0} Q${cx},${cy} ${x1},${y1} Q${cx - 12},${cy + 12} ${x0},${y0} Z`} fill={color} />
              <path d={`M${x0 + 3},${y0 + 3} Q${cx - 2},${cy + 2} ${x1 - 6},${y1 - 6}`} stroke="#c3161f" strokeWidth={1.2} fill="none" opacity={0.7} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** 모서리에서 퍼지는 감염 혈관 */
export function Veins({
  corner = 'tl',
  seed = 5,
  color = '#4a0610',
  style,
}: {
  corner?: 'tl' | 'tr' | 'bl' | 'br';
  seed?: number;
  color?: string;
  style?: CSSProperties;
}) {
  const paths = useMemo(() => {
    const r = rng(seed + corner.charCodeAt(0) + corner.charCodeAt(1));
    const out: Array<{ d: string; w: number }> = [];
    const grow = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      if (depth > 5 || len < 8) return;
      let d = `M${x.toFixed(1)},${y.toFixed(1)}`;
      let cx = x;
      let cy = y;
      const steps = 4;
      for (let s = 0; s < steps; s++) {
        a += (r() - 0.5) * 0.7;
        cx += Math.cos(a) * (len / steps);
        cy += Math.sin(a) * (len / steps);
        d += ` L${cx.toFixed(1)},${cy.toFixed(1)}`;
      }
      out.push({ d, w });
      const kids = depth < 2 ? 3 : 2;
      for (let k = 0; k < kids; k++) {
        if (r() < 0.85) grow(cx, cy, a + (r() - 0.5) * 1.4, len * (0.55 + r() * 0.2), w * 0.62, depth + 1);
      }
    };
    for (let i = 0; i < 3; i++) grow(0, 0, 0.25 + i * 0.45 + (r() - 0.5) * 0.2, 110, 5, 0);
    return out;
  }, [corner, seed]);

  const flip =
    corner === 'tl' ? '' : corner === 'tr' ? 'scale(-1 1) translate(-400 0)' : corner === 'bl' ? 'scale(1 -1) translate(0 -340)' : 'scale(-1 -1) translate(-400 -340)';

  return (
    <svg viewBox="0 0 400 340" preserveAspectRatio="none" style={{ pointerEvents: 'none', ...style }} aria-hidden>
      <g transform={flip} className="veins-pulse" stroke={color} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((p, i) => (
          <path key={i} d={p.d} strokeWidth={p.w} />
        ))}
      </g>
    </svg>
  );
}

/** 실사 이미지를 깐 패널 */
export function ScenePanel({
  image,
  children,
  className = '',
  style,
  shade,
  imgPosition = 'center',
  drips = true,
}: {
  image: ZombieImageKey;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  shade?: string;
  imgPosition?: string;
  drips?: boolean;
}) {
  return (
    <section
      className={`card scene ${className}`}
      style={{ ...(shade ? { ['--scene-shade' as string]: shade } : null), ...style }}
    >
      <img className="scene-img" src={ZOMBIE_IMG[image]} alt="" style={{ objectPosition: imgPosition }} />
      {drips && <BloodDrips height={60} count={22} />}
      <div style={{ position: 'relative', zIndex: 4 }}>{children}</div>
    </section>
  );
}
