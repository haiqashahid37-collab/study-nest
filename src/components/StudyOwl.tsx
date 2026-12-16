import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';

interface StudyOwlProps {
  userName?: string;
  streakDays: number;
  mistakesToReview: number;
}

const OWL_QUIPS = [
  'Hoo’s ready to crush an exam today?',
  'Active recall beats re-reading every single time!',
  'Reviewing 1 mistake today saves 5 points on exam day.',
  'Tip: Explain a tough concept out loud to lock it in!',
  'Small daily streaks build unstoppable momentum.',
  'Hoot! Keep your focus sharp and your notes cozy.',
];

export const StudyOwl: React.FC<StudyOwlProps> = ({
  userName = 'Scholar',
  streakDays,
  mistakesToReview,
}) => {
  const [quipIndex, setQuipIndex] = useState<number>(0);
  const [isHooting, setIsHooting] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [tapCount, setTapCount] = useState<number>(0);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const owlRef = useRef<HTMLDivElement>(null);

  // Periodic natural eye blink
  useEffect(() => {
    const interval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 160);
    }, 3800);
    return () => clearInterval(interval);
  }, []);

  // Subtle eye-tracking toward cursor
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!owlRef.current) return;
      const rect = owlRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - centerX) / 280));
      const dy = Math.max(-1, Math.min(1, (e.clientY - centerY) / 280));
      setPupilOffset({ x: dx * 2.6, y: dy * 2.2 });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const handleOwlTap = () => {
    setIsHooting(true);
    setQuipIndex((prev) => (prev + 1) % OWL_QUIPS.length);
    const nextTaps = tapCount + 1;
    setTapCount(nextTaps);

    if (nextTaps % 3 === 0) {
      try {
        confetti({
          particleCount: 35,
          spread: 55,
          origin: { y: 0.45 },
          colors: ['#B08D57', '#4E7A58', '#D97706', '#C86D51'],
        });
      } catch {}
    }

    setTimeout(() => setIsHooting(false), 450);
  };

  const currentMessage =
    tapCount === 0
      ? mistakesToReview > 0
        ? `Hoot ${userName}! Let's clear ${mistakesToReview} mistake${mistakesToReview > 1 ? 's' : ''} today!`
        : `Hoot ${userName}! ${streakDays}-day streak — tap me for a study tip!`
      : OWL_QUIPS[quipIndex];

  return (
    <div ref={owlRef} className="flex flex-col items-center select-none relative">
      {/* Speech Bubble */}
      <button
        type="button"
        onClick={handleOwlTap}
        className="mb-2 px-3.5 py-2 rounded-2xl bg-white/95 border border-[#E8DCC8] shadow-xs text-[11px] sm:text-xs font-medium text-[#3B2F2F] max-w-[230px] text-center relative hover:border-[#B08D57] transition-all cursor-pointer"
      >
        <span>{currentMessage}</span>
        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-[#E8DCC8] rotate-45" />
      </button>

      {/* Interactive SVG Owl */}
      <button
        type="button"
        onClick={handleOwlTap}
        aria-label="Tap StudyNest Owl"
        className={`group cursor-pointer focus:outline-none transition-transform duration-300 ${
          isHooting ? '-translate-y-1.5 scale-105' : 'hover:-translate-y-1'
        }`}
      >
        <svg
          width="116"
          height="116"
          viewBox="0 0 120 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="drop-shadow-sm"
        >
          {/* Warm glow behind owl */}
          <circle cx="60" cy="64" r="46" fill="#FEF3C7" opacity="0.65" />

          {/* Branch */}
          <path
            d="M18 104C38 100 82 100 104 105"
            stroke="#8F6F3E"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Little Sage Leaf & Cherry Blossoms */}
          <path
            d="M95 102C101 94 109 94 110 100C106 105 99 105 95 102Z"
            fill="#4E7A58"
          />
          <circle cx="24" cy="100" r="3.4" fill="#F4B6C2" />
          <circle cx="28" cy="96" r="2.8" fill="#FADADD" />
          <circle cx="100" cy="104" r="2.6" fill="#F4B6C2" />

          {/* Feet */}
          <path d="M47 98V104M43 103L47 100L51 103" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
          <path d="M73 98V104M69 103L73 100L77 103" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />

          {/* Ear tufts */}
          <path d="M31 35L25 18L43 27Z" fill="#8F6F3E" />
          <path d="M89 35L95 18L77 27Z" fill="#8F6F3E" />

          {/* Left & Right Wings (flutter on tap) */}
          <ellipse
            cx="27"
            cy="68"
            rx="11"
            ry="23"
            transform={isHooting ? 'rotate(18 27 68)' : 'rotate(6 27 68)'}
            fill="#8F6F3E"
            className="transition-transform duration-200"
          />
          <ellipse
            cx="93"
            cy="68"
            rx="11"
            ry="23"
            transform={isHooting ? 'rotate(-18 93 68)' : 'rotate(-6 93 68)'}
            fill="#8F6F3E"
            className="transition-transform duration-200"
          />

          {/* Body */}
          <rect x="28" y="25" width="64" height="74" rx="32" fill="#B08D57" />

          {/* Cozy Cream Belly */}
          <ellipse cx="60" cy="74" rx="22" ry="21" fill="#FAF6EF" />
          {/* Belly Feather Scallops */}
          <path
            d="M49 69C51 72 55 72 57 69M63 69C65 72 69 72 71 69M55 78C57 81 61 81 63 78"
            stroke="#D6C4A8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Sage Study Scarf */}
          <path
            d="M34 56C47 63 73 63 86 56C86 62 73 67 60 67C47 67 34 62 34 56Z"
            fill="#4E7A58"
          />
          <path d="M68 62L75 77L65 79L62 64Z" fill="#3F6648" />

          {/* Eye Circles */}
          <circle cx="45" cy="43" r="14" fill="#FAF6EF" stroke="#8F6F3E" strokeWidth="2" />
          <circle cx="75" cy="43" r="14" fill="#FAF6EF" stroke="#8F6F3E" strokeWidth="2" />

          {/* Pupils (blinking or tracking cursor) */}
          {isBlinking ? (
            <>
              <path d="M38 43C41 46 49 46 52 43" stroke="#3B2F2F" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M68 43C71 46 79 46 82 43" stroke="#3B2F2F" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx={45 + pupilOffset.x} cy={43 + pupilOffset.y} r="6.5" fill="#3B2F2F" />
              <circle cx={43 + pupilOffset.x * 0.7} cy={40.5 + pupilOffset.y * 0.7} r="2.2" fill="#FFFFFF" />
              <circle cx={75 + pupilOffset.x} cy={43 + pupilOffset.y} r="6.5" fill="#3B2F2F" />
              <circle cx={73 + pupilOffset.x * 0.7} cy={40.5 + pupilOffset.y * 0.7} r="2.2" fill="#FFFFFF" />
            </>
          )}

          {/* Scholarly Round Glasses */}
          <circle cx="45" cy="43" r="14.5" stroke="#3B2F2F" strokeWidth="2.2" />
          <circle cx="75" cy="43" r="14.5" stroke="#3B2F2F" strokeWidth="2.2" />
          <path d="M59.5 43H60.5" stroke="#3B2F2F" strokeWidth="2.5" />

          {/* Cute Rosy Cheeks */}
          <ellipse cx="34" cy="52" rx="4" ry="2.4" fill="#E69A8D" opacity="0.7" />
          <ellipse cx="86" cy="52" rx="4" ry="2.4" fill="#E69A8D" opacity="0.7" />

          {/* Beak */}
          <path
            d={isHooting ? 'M55 48L60 56L65 48Z' : 'M56 48L60 54L64 48Z'}
            fill="#E08E36"
            stroke="#C26D1F"
            strokeWidth="1"
            strokeLinejoin="round"
          />

          {/* Tiny Graduation / Study Cap */}
          <path d="M60 12L86 21L60 28L34 21Z" fill="#3B2F2F" />
          <path d="M46 24V30C46 32 74 32 74 30V24" fill="#524242" />
          <path d="M84 22V32" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          <circle cx="84" cy="33" r="2.3" fill="#D97706" />
        </svg>
      </button>
    </div>
  );
};
