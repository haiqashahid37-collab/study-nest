import React from 'react';
import { Flame } from 'lucide-react';
import { UserProfile, StudyMaterial, AppStats, QuizSession } from '../types';
import { StudyOwl } from './StudyOwl';
import { BlossomTreeCard } from './BlossomTreeCard';

interface DashboardProps {
  user: UserProfile | null;
  stats: AppStats;
  materials: StudyMaterial[];
  recentQuizzes: QuizSession[];
  onNavigate: (tab: any) => void;
  onStartQuiz: (material: StudyMaterial, level?: string) => void;
  onOpenDeck: (materialId: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  user,
  stats,
}) => {
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pt-2 pb-16">
      {/* 1. Greeting, Study Streak & Interactive StudyOwl */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#FEF7E6] border border-[#E8DCC8] p-6 sm:p-8 shadow-xs flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
        {/* Subtle decorative warm color washes */}
        <div className="absolute -top-12 -left-12 w-40 h-40 rounded-full bg-[#FEF3C7]/60 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 right-12 w-44 h-44 rounded-full bg-[#FADADD]/45 blur-2xl pointer-events-none" />

        <div className="space-y-4 text-center md:text-left relative z-10 flex-1">
          <div>
            <p className="text-xs font-semibold text-[#B45309] mb-1.5">
              Your quiet study sanctuary
            </p>
            <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#3B2F2F] tracking-tight text-balance">
              {getGreeting()}, {user?.name || 'Scholar'}
            </h1>
            <p className="text-sm text-[#7A6A5A] mt-1.5">
              Consistency beats cramming. Tap the owl anytime for a quick boost!
            </p>
          </div>

          {/* Study Streak */}
          <div className="inline-flex items-center gap-3.5 bg-white/95 px-4 py-3 rounded-2xl border border-[#F5D0A9] shadow-2xs">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white flex items-center justify-center shadow-xs">
              <Flame className="w-5 h-5" />
            </div>
            <div className="text-left">
              <span className="text-[11px] font-semibold text-[#B45309] block">
                Study Streak
              </span>
              <span className="font-serif-heading text-xl font-bold text-[#3B2F2F] tabular-nums">
                {user?.studyStreakDays || 1} Day{(user?.studyStreakDays || 1) > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Owl Companion */}
        <div className="relative z-10 shrink-0">
          <StudyOwl
            userName={user?.name}
            streakDays={user?.studyStreakDays || 1}
            mistakesToReview={stats.mistakesToReview}
          />
        </div>
      </div>

      {/* 2. Dreamy Cherry Blossom Tree & Quote for the Day */}
      <BlossomTreeCard />
    </div>
  );
};
