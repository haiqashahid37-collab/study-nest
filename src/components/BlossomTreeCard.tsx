import React, { useState, useMemo } from 'react';
import { RefreshCw, Wind } from 'lucide-react';

interface QuoteItem {
  text: string;
  author: string;
}

const DAILY_QUOTES: QuoteItem[] = [
  {
    text: 'Nothing in life is to be feared, it is only to be understood. Now is the time to understand more, so that we may fear less.',
    author: 'Marie Curie',
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
  },
  {
    text: 'Little by little, one travels far.',
    author: 'J.R.R. Tolkien',
  },
  {
    text: 'Do not wait to strike till the iron is hot; but make it hot by striking.',
    author: 'William Butler Yeats',
  },
  {
    text: 'Education is not the filling of a pail, but the lighting of a fire.',
    author: 'W.B. Yeats',
  },
  {
    text: 'Quiet persistence turns steep mountains into gentle hills.',
    author: 'Japanese Proverb',
  },
  {
    text: 'The secret of getting ahead is getting started. Focus on the step right in front of you.',
    author: 'Mark Twain',
  },
  {
    text: 'Live as if you were to die tomorrow. Learn as if you were to live forever.',
    author: 'Mahatma Gandhi',
  },
  {
    text: 'An investment in knowledge always pays the best interest.',
    author: 'Benjamin Franklin',
  },
  {
    text: 'Patience is not passive; it is concentrated strength waiting to bloom.',
    author: 'StudyNest Reflection',
  },
  {
    text: 'Fall seven times, stand up eight.',
    author: 'Japanese Proverb',
  },
  {
    text: 'He who asks a question is a fool for five minutes; he who does not ask remains a fool forever.',
    author: 'Chinese Proverb',
  },
  {
    text: 'How we spend our days is, of course, how we spend our lives.',
    author: 'Annie Dillard',
  },
  {
    text: 'No tree becomes deep-rooted and sturdy unless many a wind blows against it.',
    author: 'Seneca',
  },
  {
    text: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln',
  },
  {
    text: 'Like cherry blossoms in spring, clarity arrives gently to those who tend their craft each day.',
    author: 'StudyNest Reflection',
  },
];

interface PetalConfig {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  color: string;
  alt: boolean;
}

const BASE_PETALS: PetalConfig[] = [
  { id: 1, left: '20%', top: '8%', size: 13, duration: '7.5s', delay: '0s', color: '#F9C6D2', alt: false },
  { id: 2, left: '32%', top: '12%', size: 11, duration: '8.8s', delay: '1.1s', color: '#FFE4EA', alt: true },
  { id: 3, left: '46%', top: '6%', size: 14, duration: '6.9s', delay: '2.2s', color: '#F4A9BC', alt: false },
  { id: 4, left: '58%', top: '10%', size: 12, duration: '9.1s', delay: '0.6s', color: '#FFF4F6', alt: true },
  { id: 5, left: '70%', top: '14%', size: 13, duration: '7.6s', delay: '3.0s', color: '#F9C6D2', alt: false },
  { id: 6, left: '79%', top: '18%', size: 11, duration: '8.3s', delay: '1.8s', color: '#FFE4EA', alt: true },
  { id: 7, left: '38%', top: '22%', size: 12, duration: '7.2s', delay: '3.8s', color: '#F4A9BC', alt: false },
  { id: 8, left: '54%', top: '18%', size: 11, duration: '8.5s', delay: '4.9s', color: '#F9C6D2', alt: true },
  { id: 9, left: '66%', top: '24%', size: 14, duration: '7.9s', delay: '2.7s', color: '#FFE4EA', alt: false },
  { id: 10, left: '26%', top: '20%', size: 11, duration: '8.9s', delay: '5.5s', color: '#F4A9BC', alt: true },
  { id: 11, left: '75%', top: '12%', size: 10, duration: '7.4s', delay: '6.1s', color: '#FFF4F6', alt: false },
  { id: 12, left: '48%', top: '26%', size: 12, duration: '8.2s', delay: '3.6s', color: '#F9C6D2', alt: true },
];

const GUST_PETALS: PetalConfig[] = [
  { id: 101, left: '48%', top: '12%', size: 14, duration: '3.2s', delay: '0s', color: '#FFE4EA', alt: false },
  { id: 102, left: '60%', top: '18%', size: 12, duration: '3.6s', delay: '0.1s', color: '#F9C6D2', alt: false },
  { id: 103, left: '70%', top: '10%', size: 15, duration: '3.1s', delay: '0.18s', color: '#F4A9BC', alt: false },
  { id: 104, left: '78%', top: '22%', size: 12, duration: '3.5s', delay: '0.06s', color: '#FFF4F6', alt: false },
  { id: 105, left: '40%', top: '20%', size: 13, duration: '3.7s', delay: '0.22s', color: '#F9C6D2', alt: false },
  { id: 106, left: '64%', top: '26%', size: 11, duration: '3.4s', delay: '0.15s', color: '#FFE4EA', alt: false },
  { id: 107, left: '82%', top: '14%', size: 14, duration: '3.9s', delay: '0.28s', color: '#F4A9BC', alt: false },
  { id: 108, left: '54%', top: '8%', size: 12, duration: '3.3s', delay: '0.04s', color: '#F9C6D2', alt: false },
];

// Iconic notched cherry-blossom petal
const SakuraPetalSvg: React.FC<{
  size: number;
  color: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ size, color, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    style={style}
    className={className}
    aria-hidden="true"
  >
    <path
      d="M10 18.5 C6 15.5 3.5 11.5 4.2 7 C4.7 4 7 2.2 8.8 2.8 L10 4.6 L11.2 2.8 C13 2.2 15.3 4 15.8 7 C16.5 11.5 14 15.5 10 18.5 Z"
      fill={color}
      filter="drop-shadow(0 1px 2px rgba(130,60,80,0.18))"
    />
  </svg>
);

// Small 5-petal sakura blossom cluster for detailed canopy accents
const BlossomFlower: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  petalColor?: string;
  centerColor?: string;
}> = ({
  cx,
  cy,
  scale = 1,
  petalColor = '#FFF5F7',
  centerColor = '#E26D8A',
}) => (
  <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
    {[0, 72, 144, 216, 288].map((angle) => (
      <ellipse
        key={angle}
        cx="0"
        cy="-4.2"
        rx="2.3"
        ry="3.2"
        fill={petalColor}
        transform={`rotate(${angle})`}
      />
    ))}
    <circle cx="0" cy="0" r="1.7" fill={centerColor} />
  </g>
);

export const BlossomTreeCard: React.FC = () => {
  const dayOfYear = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = now.getTime() - start.getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }, []);

  const [quoteOffset, setQuoteOffset] = useState<number>(0);
  const [breezeCount, setBreezeCount] = useState<number>(0);

  const activeQuote = DAILY_QUOTES[(dayOfYear + quoteOffset) % DAILY_QUOTES.length];

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  const handleTreeBreeze = () => {
    setBreezeCount((prev) => prev + 1);
  };

  return (
    <section
      aria-label="Cherry Blossom Sanctuary and Quote of the Day"
      className="rounded-3xl bg-gradient-to-br from-[#FFFDFB] via-[#FFF8F9] to-[#FAF3E8] border border-[#E8DCC8] shadow-xs overflow-hidden relative"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Left: Dreamy Standalone Cherry Blossom Tree + Falling Petals */}
        <div
          onClick={handleTreeBreeze}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTreeBreeze();
            }
          }}
          aria-label="Cherry blossom tree — tap to send a gentle breeze of falling petals"
          className="md:col-span-6 relative min-h-[300px] sm:min-h-[340px] p-5 pb-11 flex flex-col items-center justify-center overflow-hidden cursor-pointer group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B08D57] bg-gradient-to-b from-[#FFFDFB] via-[#FFF6F7]/75 to-[#FAF2E6]/80"
        >
          {/* Soft ambient halo behind tree */}
          <div className="w-56 h-56 rounded-full bg-[#FADADD]/40 blur-2xl pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />

          {/* Dreamy Illustrated Sakura Tree */}
          <div
            key={`tree-${breezeCount}`}
            className={`relative z-10 flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.02] ${
              breezeCount > 0 ? 'animate-tree-breeze' : ''
            }`}
          >
            <svg
              viewBox="0 0 280 250"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-64 h-56 sm:w-72 sm:h-64 drop-shadow-xs"
              role="img"
              aria-label="Dreamy cherry blossom tree with textured bark and blooming sakura petals"
            >
              {/* Soft ground shadow & tiny mossy root mound (no full scenery) */}
              <ellipse cx="142" cy="228" rx="68" ry="11" fill="#E9DCD2" opacity="0.7" />
              <path
                d="M95 225 C112 214 168 214 185 225 C170 230 110 230 95 225 Z"
                fill="#7CA382"
                opacity="0.75"
              />
              <path
                d="M108 224 C122 217 158 217 172 224"
                stroke="#4E7A58"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.7"
              />

              {/* Back canopy shadow puffs */}
              <circle cx="88" cy="112" r="42" fill="#E38BA3" opacity="0.88" />
              <circle cx="192" cy="108" r="44" fill="#E38BA3" opacity="0.88" />
              <circle cx="140" cy="76" r="52" fill="#EA97AE" opacity="0.9" />
              <circle cx="62" cy="126" r="28" fill="#E692A9" opacity="0.85" />
              <circle cx="218" cy="126" r="28" fill="#E692A9" opacity="0.85" />

              {/* Gnarled trunk, roots, and branching limbs */}
              <path
                d="M126 225 C130 198 128 168 134 142 C138 126 122 108 98 98"
                stroke="#5D4037"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M150 225 C146 196 147 166 145 140 C144 122 162 104 186 92"
                stroke="#5D4037"
                strokeWidth="14"
                strokeLinecap="round"
              />
              {/* Main trunk core */}
              <path
                d="M124 226 C128 195 129 162 136 132 L147 132 C148 164 150 196 156 226 Z"
                fill="#6B4A3E"
              />
              {/* Spreading gnarled roots */}
              <path
                d="M129 218 C116 221 106 225 99 226 M136 220 C131 224 125 227 119 228 M148 218 C159 222 169 225 178 226"
                stroke="#5D4037"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              {/* Upper branches & fine twigs */}
              <path
                d="M137 138 C128 118 112 104 82 96 M124 114 C104 108 86 112 72 120 M143 136 C152 114 170 98 200 92 M158 112 C178 106 198 110 212 118 M141 132 C141 108 140 88 136 68"
                stroke="#5D4037"
                strokeWidth="6"
                strokeLinecap="round"
              />
              {/* Warm bark highlights & wood grain lines */}
              <path
                d="M133 214 C135 190 135 168 139 146 M142 206 C142 186 143 164 143 144"
                stroke="#9C735E"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M129 196 C132 188 131 178 134 170 M146 198 C148 188 147 178 145 168"
                stroke="#432C26"
                strokeWidth="1.8"
                strokeLinecap="round"
              />

              {/* Mid-layer billowing sakura blossom clusters */}
              <circle cx="92" cy="96" r="36" fill="#F4A9BC" />
              <circle cx="188" cy="94" r="37" fill="#F4A9BC" />
              <circle cx="140" cy="68" r="42" fill="#F7B7C7" />
              <circle cx="64" cy="116" r="26" fill="#F5AEBF" />
              <circle cx="216" cy="116" r="27" fill="#F5AEBF" />
              <circle cx="116" cy="114" r="28" fill="#F7B7C7" />
              <circle cx="166" cy="112" r="29" fill="#F7B7C7" />

              {/* Soft sunlit pastel blossom highlights */}
              <circle cx="88" cy="84" r="24" fill="#FADADD" />
              <circle cx="136" cy="54" r="28" fill="#FDE4E9" />
              <circle cx="184" cy="82" r="23" fill="#FADADD" />
              <circle cx="60" cy="108" r="16" fill="#FDE4E9" />
              <circle cx="212" cy="106" r="16" fill="#FADADD" />
              <circle cx="144" cy="98" r="22" fill="#FDE4E9" />

              {/* Crisp individual 5-petal sakura blossoms across the canopy */}
              <BlossomFlower cx={82} cy={78} scale={1.15} petalColor="#FFF5F7" />
              <BlossomFlower cx={130} cy={46} scale={1.2} petalColor="#FFFFFF" />
              <BlossomFlower cx={158} cy={60} scale={1.0} petalColor="#FFF5F7" />
              <BlossomFlower cx={194} cy={78} scale={1.1} petalColor="#FFF5F7" />
              <BlossomFlower cx={56} cy={106} scale={0.95} petalColor="#FFF5F7" />
              <BlossomFlower cx={108} cy={104} scale={1.05} petalColor="#FFFFFF" />
              <BlossomFlower cx={142} cy={92} scale={1.1} petalColor="#FFF5F7" />
              <BlossomFlower cx={176} cy={106} scale={1.0} petalColor="#FFFFFF" />
              <BlossomFlower cx={218} cy={108} scale={0.95} petalColor="#FFF5F7" />
              <BlossomFlower cx={78} cy={124} scale={0.85} petalColor="#FFE4EA" />
              <BlossomFlower cx={198} cy={126} scale={0.85} petalColor="#FFE4EA" />

              {/* Fallen petals resting softly on the root mound */}
              <ellipse cx="104" cy="226" rx="4" ry="2.2" fill="#F4A9BC" transform="rotate(-12 104 226)" />
              <ellipse cx="116" cy="229" rx="3.5" ry="2" fill="#FADADD" transform="rotate(15 116 229)" />
              <ellipse cx="164" cy="228" rx="4" ry="2.2" fill="#F9C6D2" transform="rotate(18 164 228)" />
              <ellipse cx="177" cy="225" rx="3.2" ry="1.8" fill="#FFE4EA" transform="rotate(-20 177 225)" />
            </svg>
          </div>

          {/* Continuous drifting sakura petals */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
            {BASE_PETALS.map((petal) => (
              <SakuraPetalSvg
                key={petal.id}
                size={petal.size}
                color={petal.color}
                style={{
                  left: petal.left,
                  top: petal.top,
                  animationDuration: petal.duration,
                  animationDelay: petal.delay,
                }}
                className={`absolute ${
                  petal.alt ? 'animate-petal-fall-alt' : 'animate-petal-fall'
                }`}
              />
            ))}
          </div>

          {/* Extra wind gust of falling petals when tapped */}
          {breezeCount > 0 && (
            <div
              key={breezeCount}
              className="absolute inset-0 pointer-events-none overflow-hidden z-20"
            >
              {GUST_PETALS.map((petal) => (
                <SakuraPetalSvg
                  key={petal.id}
                  size={petal.size}
                  color={petal.color}
                  style={{
                    left: petal.left,
                    top: petal.top,
                    animationDuration: petal.duration,
                    animationDelay: petal.delay,
                  }}
                  className="absolute animate-breeze-gust"
                />
              ))}
            </div>
          )}

          {/* Subtle unboxed interaction hint */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-xs font-medium text-[#7A6A5A] group-hover:text-[#B45339] transition-colors whitespace-nowrap">
            <Wind className="w-3.5 h-3.5 text-[#D97790]" />
            <span>Tap tree for a blossom breeze</span>
          </div>
        </div>

        {/* Right: Quote for the Day */}
        <div className="md:col-span-6 p-7 sm:p-9 flex flex-col justify-between bg-gradient-to-br from-white/95 via-[#FFFDFB] to-[#FFF6F7]/75 border-t md:border-t-0 md:border-l border-[#E8DCC8]/70">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs text-[#7A6A5A]">
              <span className="font-semibold text-[#B45339] tracking-wide">
                Quote for the Day
              </span>
              <span className="text-[11px]">{todayFormatted}</span>
            </div>

            <div className="pt-2 space-y-4">
              <span
                aria-hidden="true"
                className="font-serif-heading text-4xl leading-none text-[#E896A8] block select-none"
              >
                &ldquo;
              </span>
              <blockquote className="font-quote italic text-lg sm:text-xl text-[#3B2F2F] leading-relaxed">
                {activeQuote.text}
              </blockquote>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-[#E8DCC8]/70 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#3B2F2F]">
                — {activeQuote.author}
              </p>
              <p className="text-[11px] text-[#7A6A5A] mt-0.5">
                Pause, breathe, and take one calm step forward.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setQuoteOffset((prev) => prev + 1)}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EF] hover:bg-[#FDECEF] border border-[#E8DCC8] hover:border-[#E896A8] text-xs font-semibold text-[#3B2F2F] transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Show another quote"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#C86D51]" />
              New Quote
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
