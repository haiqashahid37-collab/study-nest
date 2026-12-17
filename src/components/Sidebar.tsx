import React from 'react';
import {
  LayoutDashboard,
  UploadCloud,
  Layers,
  AlertTriangle,
  Bot,
  BookOpen,
  Settings,
  Flame,
  Feather,
  BookmarkCheck,
  Loader2,
} from 'lucide-react';
import { UserProfile } from '../types';

export type NavTab = 'dashboard' | 'upload' | 'library' | 'flashcards' | 'mistakes' | 'tutor' | 'diary';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile | null;
  mistakeCount: number;
  remainingChats: number;
  isGenerating?: boolean;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  user,
  mistakeCount,
  remainingChats,
  isGenerating = false,
  onOpenSettings,
}) => {
  const navItems = [
    { id: 'dashboard' as NavTab, label: 'Dashboard', icon: LayoutDashboard, activeIcon: 'text-[#D97706]', activeBg: 'bg-[#FEF3C7]/60' },
    { id: 'upload' as NavTab, label: 'Upload & Generate', icon: UploadCloud, activeIcon: 'text-[#B08D57]', activeBg: 'bg-[#FEF7E6]' },
    { id: 'library' as NavTab, label: 'Saved MCQs & Cards', icon: BookmarkCheck, activeIcon: 'text-[#6D5D7A]', activeBg: 'bg-[#F1EDF5]' },
    { id: 'flashcards' as NavTab, label: 'Flashcards', icon: Layers, activeIcon: 'text-[#4E7A58]', activeBg: 'bg-[#EBF3ED]' },
    {
      id: 'mistakes' as NavTab,
      label: 'My Mistakes',
      icon: AlertTriangle,
      activeIcon: 'text-[#C86D51]',
      activeBg: 'bg-[#FDECE6]',
      badge: mistakeCount > 0 ? mistakeCount : undefined,
    },
    {
      id: 'tutor' as NavTab,
      label: 'Ask AI Tutor',
      icon: Bot,
      activeIcon: 'text-[#6D5D7A]',
      activeBg: 'bg-[#F1EDF5]',
      pill: `${remainingChats} left`,
    },
    { id: 'diary' as NavTab, label: 'Diary & Notes', icon: BookOpen, activeIcon: 'text-[#B45309]', activeBg: 'bg-[#FEF3C7]/60' },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-64 h-screen sticky top-0 bg-gradient-to-b from-[#FAF6EF] via-[#FAF6EF] to-[#F5ECDD] border-r border-[#E8DCC8] p-5 select-none z-30">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-2 py-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#B08D57] to-[#D97706] text-white flex items-center justify-center shadow-sm">
          <Feather className="w-5 h-5" />
        </div>
        <div>
          <span className="font-serif-heading text-xl font-bold tracking-tight text-[#3B2F2F]">
            StudyNest
          </span>
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-[#B45309]">
            Exam Prep Studio
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-[#3B2F2F] shadow-sm border border-[#E8DCC8]'
                  : 'text-[#7A6A5A] hover:bg-white/60 hover:text-[#3B2F2F]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    isActive ? item.activeBg : 'bg-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? item.activeIcon : 'text-[#7A6A5A]'
                    }`}
                  />
                </span>
                <span>{item.label}</span>
              </div>

              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[#FDECE6] text-[#B45339]">
                  {item.badge}
                </span>
              )}

              {item.id === 'upload' && isGenerating && (
                <Loader2 className="w-4 h-4 text-[#D97706] animate-spin shrink-0" />
              )}

              {item.pill !== undefined && (
                <span className="text-[11px] font-semibold text-[#6D5D7A] bg-[#F1EDF5] px-2 py-0.5 rounded-md">
                  {item.pill}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Info & Streak Footer */}
      <div className="pt-4 border-t border-[#E8DCC8]/80 space-y-3">
        <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#FEF7E6] to-white border border-[#F5D0A9] text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-[#3B2F2F]">
            <Flame className="w-4 h-4 text-[#D97706] animate-pulse" />
            Study Streak
          </span>
          <span className="font-bold text-[#B45309]">
            {user?.studyStreakDays || 1} day{(user?.studyStreakDays || 1) > 1 ? 's' : ''}
          </span>
        </div>

        {/* User Card */}
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E8DCC8] shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] border border-[#D97706]/30 text-[#B45309] flex items-center justify-center font-serif-heading font-bold text-sm shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#3B2F2F] truncate">
                {user?.name || 'Scholar'}
              </p>
              <p className="text-[11px] text-[#7A6A5A] truncate">
                {user?.email || 'StudyNest Scholar'}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenSettings}
            title="Profile & Settings"
            className="p-1.5 rounded-lg text-[#7A6A5A] hover:text-[#3B2F2F] hover:bg-[#FAF6EF] transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
