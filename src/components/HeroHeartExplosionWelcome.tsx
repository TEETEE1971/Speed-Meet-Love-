import React, { useMemo, useState } from 'react';

interface HeartParticle {
  id: number;
  color: string;
  size: number;
  bx: number;
  by: number;
  hx: number;
  hy: number;
  sx: number;
  sy: number;
  rot: number;
  delayMs: number;
}

const MULTI_COLORS = [
  '#FF2E93', // hot pink
  '#14B8A6', // turquoise
  '#DC2626', // brand red
  '#F59E0B', // gold
  '#8B5CF6', // violet
  '#3B82F6', // sky blue
  '#FB7185', // coral rose
  '#2DD4BF', // bright aqua turquoise
  '#EC4899', // pink
  '#10B981', // emerald
  '#06B6D4', // cyan
  '#E11D48', // crimson
];

const MiniHeartSvg: React.FC<{ size: number; color: string; className?: string }> = ({
  size,
  color,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={color}
    className={className}
    aria-hidden="true"
  >
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
  </svg>
);

export const HeroHeartExplosionWelcome: React.FC = () => {
  const [burstCycle, setBurstCycle] = useState(0);

  const particles = useMemo<HeartParticle[]>(() => {
    const count = 44;
    const list: HeartParticle[] = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const ringScale = i % 2 === 0 ? 4.0 : 2.85;
      // Heart outline parametric curve (outer & inner concentric rings)
      const hxRaw = 16 * Math.pow(Math.sin(t), 3);
      const hyRaw = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      const hx = Math.round(hxRaw * ringScale);
      const hy = Math.round(hyRaw * (ringScale * 0.94));

      // Wide multi-directional firework burst coordinates before forming the heart
      const angle = Math.atan2(hy, hx) + ((i % 5) - 2) * 0.16;
      const burstRadius = 115 + (i % 6) * 28;
      const bx = Math.round(Math.cos(angle) * burstRadius);
      const by = Math.round(Math.sin(angle) * burstRadius * 0.84);

      // Ongoing multi-colored heart burst coordinates radiating outward around the turquoise heart
      const sparkAngle = (i / 26) * Math.PI * 2 + (i % 3) * 0.2;
      const sparkRadius = 82 + (i % 5) * 26;
      const sx = Math.round(Math.cos(sparkAngle) * sparkRadius);
      const sy = Math.round(Math.sin(sparkAngle) * sparkRadius * 0.85);

      list.push({
        id: i,
        color: MULTI_COLORS[i % MULTI_COLORS.length],
        size: 10 + (i % 5) * 3,
        bx,
        by,
        hx,
        hy,
        sx,
        sy,
        rot: (i % 2 === 0 ? 1 : -1) * (14 + (i % 6) * 9),
        delayMs: (i % 8) * 32,
      });
    }
    return list;
  }, []);

  return (
    <div
      key={burstCycle}
      onClick={() => setBurstCycle(c => c + 1)}
      className="relative flex flex-col items-center justify-center py-2 cursor-pointer select-none"
      role="heading"
      aria-level={2}
      aria-label="Welcome To Speed Meet Love"
      title="Tap to replay heart burst"
    >
      {/* Heart Explosion & Large Turquoise Heart Stage */}
      <div className="relative w-52 h-40 sm:w-60 sm:h-44 flex items-center justify-center overflow-visible">
        {/* Multi-colored tiny hearts exploding outward, forming a heart silhouette, then collapsing into the Large Turquoise Heart */}
        {particles.map(p => (
          <span
            key={`assemble-${p.id}`}
            aria-hidden="true"
            className="hero-heart-assemble pointer-events-none absolute left-1/2 top-1/2"
            style={
              {
                '--bx': `${p.bx}px`,
                '--by': `${p.by}px`,
                '--hx': `${p.hx}px`,
                '--hy': `${p.hy}px`,
                '--rot': `${p.rot}deg`,
                animationDelay: `${p.delayMs}ms`,
              } as React.CSSProperties
            }
          >
            <MiniHeartSvg size={p.size} color={p.color} className="drop-shadow-sm" />
          </span>
        ))}

        {/* Ongoing multi-colored exploding heart sparks radiating from the Large Turquoise Heart */}
        {particles.slice(0, 26).map((p, idx) => (
          <span
            key={`spark-${p.id}`}
            aria-hidden="true"
            className="hero-heart-spark pointer-events-none absolute left-1/2 top-1/2"
            style={
              {
                '--sx': `${p.sx}px`,
                '--sy': `${p.sy}px`,
                '--rot': `${p.rot}deg`,
                animationDelay: `${1400 + idx * 180}ms`,
              } as React.CSSProperties
            }
          >
            <MiniHeartSvg size={Math.max(10, p.size - 2)} color={p.color} />
          </span>
        ))}

        {/* Large Turquoise Heart formed by the explosion */}
        <div className="hero-large-heart relative z-10 flex items-center justify-center">
          <svg
            viewBox="0 0 120 110"
            className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-[0_10px_24px_rgba(13,148,136,0.48)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="heroBigHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2DD4BF" />
                <stop offset="50%" stopColor="#14B8A6" />
                <stop offset="100%" stopColor="#0D9488" />
              </linearGradient>
              <radialGradient id="heroBigHeartGloss" cx="34%" cy="28%" r="48%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.68)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </radialGradient>
            </defs>
            <path
              d="M60 100C60 100 10 69 10 35C10 17 24 6 39 6C49 6 56 12 60 19C64 12 71 6 81 6C96 6 110 17 110 35C110 69 60 100 60 100Z"
              fill="url(#heroBigHeartGrad)"
              stroke="#FFFFFF"
              strokeWidth="4"
            />
            <path
              d="M60 100C60 100 10 69 10 35C10 17 24 6 39 6C49 6 56 12 60 19C64 12 71 6 81 6C96 6 110 17 110 35C110 69 60 100 60 100Z"
              fill="url(#heroBigHeartGloss)"
            />
          </svg>
        </div>
      </div>

      {/* Animated 3D Welcome Headline bursting into place with the Large Heart */}
      <div className="welcome-3d-scene welcome-burst-text flex justify-center -mt-1">
        <div className="welcome-3d text-center font-heading">
          <span className="welcome-line-small text-sm sm:text-base font-extrabold uppercase tracking-[0.35em] text-[#BE123C]">
            Welcome To
          </span>
          <span className="welcome-line-big text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-none mt-1">
            Speed Meet Love
          </span>
          <span className="block mt-3 text-base sm:text-xl font-bold text-[#9F1239]">
            We&rsquo;re happy you&rsquo;re here! 💕
          </span>
        </div>
      </div>
    </div>
  );
};
