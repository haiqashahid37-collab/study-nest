import React from 'react';
import {
  LayoutDashboard,
  UploadCloud,
  Layers,
  AlertTriangle,
  Bot,
  BookOpen,
  Settings,
  Feather,
  BookmarkCheck,
  Loader2,
} from 'lucide-react';
import { NavTab } from './Sidebar';
import { UserProfile } from '../types';

interface MobileNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile | null;
  mistakeCount: number;
  isGenerating?: boolean;
  onOpenSettings: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeTab,
  onSelectTab,
  user,
  mistakeCount,
  isGenerating = false,
  onOpenSettings,
}) => {
  const bottomTabs = [
    { id: 'dashboard' as NavTab, label: 'Home', icon: LayoutDashboard },
    { id: 'upload' as NavTab, label: 'Upload', icon: UploadCloud },
    { id: 'library' as NavTab, label: 'Saved', icon: BookmarkCheck },
    { id: 'flashcards' as NavTab, label: 'Cards', icon: Layers },
    {
      id: 'mistakes' as NavTab,
      label: 'Mistakes',
      icon: AlertTriangle,
      badge: mistakeCount > 0 ? mistakeCount : undefined,
    },
    { id: 'tutor' as NavTab, label: 'Tutor', icon: Bot },
    { id: 'diary' as NavTab, label: 'Diary', icon: BookOpen },
  ];

  return (
    <>
      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#FAF6EF]/95 backdrop-blur-md border-b border-[#E8DCC8]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#B08D57] to-[#D97706] text-white flex items-center justify-center shadow-xs">
            <Feather className="w-4 h-4" />
          </div>
          <span className="font-serif-heading font-bold text-lg text-[#3B2F2F]">
            StudyNest
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenSettings}
            className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-white border border-[#E8DCC8] shadow-xs text-xs font-medium text-[#3B2F2F] cursor-pointer"
          >
            <div className="w-5 h-5 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center text-[10px] font-bold">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <span>{user?.name || 'Profile'}</span>
            <Settings className="w-3.5 h-3.5 text-[#7A6A5A]" />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8DCC8] px-2 py-2 flex items-center justify-around safe-area-bottom">
        {bottomTabs.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl relative transition-all cursor-pointer ${
                isActive ? 'text-[#D97706] bg-[#FEF7E6]' : 'text-[#7A6A5A]'
              }`}
            >
              <div className="relative">
                {item.id === 'upload' && isGenerating ? (
                  <Loader2 className="w-5 h-5 text-[#D97706] animate-spin" />
                ) : (
                  <Icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''} transition-transform`} />
                )}
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 w-4 h-4 bg-[#C86D51] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] mt-1 font-medium ${isActive ? 'font-bold' : ''}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
