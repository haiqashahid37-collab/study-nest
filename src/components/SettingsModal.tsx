import React, { useState } from 'react';
import {
  X,
  User,
  Sparkles,
  Download,
  Upload,
  RotateCcw,
  Shield,
  Key,
  Check,
  Flame,
} from 'lucide-react';
import { UserProfile } from '../types';
import { StorageService } from '../services/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onUpdateUser: (user: UserProfile) => void;
  onDataReset: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  onUpdateUser,
  onDataReset,
}) => {
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [dailyLimit, setDailyLimit] = useState<number>(user?.dailyLimit || 30);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!isOpen) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const updated: UserProfile = {
      ...(user || StorageService.createUserProfile(name)),
      name: name.trim(),
      email: email.trim(),
      dailyLimit: Number(dailyLimit) || 30,
    };

    StorageService.saveUserProfile(updated);
    onUpdateUser(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleExportData = () => {
    const dataStr = StorageService.exportAllData();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `studynest-backup-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = event.target?.result as string;
        const success = StorageService.importAllData(json);
        if (success) {
          const freshUser = StorageService.getUserProfile();
          if (freshUser) onUpdateUser(freshUser);
          setImportError('');
          setImportSuccess(true);
          setTimeout(() => {
            setImportSuccess(false);
            onClose();
          }, 1200);
        } else {
          setImportSuccess(false);
          setImportError('Invalid backup file structure.');
        }
      } catch (err) {
        setImportError('Failed to parse backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white border border-[#E8DCC8] rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative overflow-hidden space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E8DCC8]/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-[#B08D57] flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-heading font-bold text-lg text-[#3B2F2F]">
                Profile & Settings
              </h3>
              <p className="text-xs text-[#7A6A5A]">Manage your personalization and backup</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#FAF6EF] text-[#7A6A5A] hover:text-[#3B2F2F] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Profile Settings Form */}
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">
              What should StudyNest call you?
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Haiqa, Alex, Dr. Sarah"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EF]/60 border border-[#E8DCC8] text-xs text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">
              Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="scholar@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EF]/60 border border-[#E8DCC8] text-xs text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">
              Daily AI Tutor Message Limit
            </label>
            <input
              type="number"
              min={5}
              max={100}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EF]/60 border border-[#E8DCC8] text-xs text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
            />
            <p className="text-[11px] text-[#7A6A5A] mt-1">
              Controls API quota usage per day. Resets every midnight.
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            {savedSuccess ? (
              <span className="text-xs text-[#4E7A58] font-bold flex items-center gap-1">
                <Check className="w-4 h-4" /> Changes saved!
              </span>
            ) : <span />}

            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#B08D57] hover:bg-[#8F6F3E] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Data Backup & Sync */}
        <div className="pt-4 border-t border-[#E8DCC8]/60 space-y-3">
          <span className="text-xs font-bold text-[#3B2F2F] block">
            Data Backup & Restore
          </span>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportData}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EF] hover:bg-[#FAF6EF]/80 border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#B08D57]" />
              Export JSON Backup
            </button>

            <label className="px-3.5 py-2 rounded-xl bg-[#FAF6EF] hover:bg-[#FAF6EF]/80 border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] flex items-center gap-1.5 transition-all cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#B08D57]" />
              Restore from Backup
              <input
                type="file"
                accept=".json"
                onChange={handleImportData}
                className="hidden"
              />
            </label>
          </div>

          {importError && (
            <p className="text-xs text-[#9E4C4C] font-medium">{importError}</p>
          )}
          {importSuccess && (
            <p className="text-xs text-[#4E7A58] font-semibold">
              StudyNest data restored successfully!
            </p>
          )}
        </div>

        {/* App Info & Reset */}
        <div className="pt-2 border-t border-[#E8DCC8]/60 flex items-center justify-between text-[11px] text-[#7A6A5A]">
          <span>StudyNest v1.2 • AI Exam Mastery</span>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  localStorage.clear();
                  setConfirmReset(false);
                  onDataReset();
                  onClose();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#9E4C4C] text-white font-bold cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg bg-[#FAF6EF] border border-[#E8DCC8] text-[#7A6A5A] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-[#9E4C4C] hover:underline cursor-pointer"
            >
              Reset All Data
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
