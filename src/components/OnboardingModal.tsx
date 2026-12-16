import React, { useState } from 'react';
import { Feather } from 'lucide-react';

interface OnboardingModalProps {
  isOpen: boolean;
  initialName?: string;
  onSaveName: (name: string) => void;
  onClose?: () => void;
  isEditing?: boolean;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  initialName = '',
  onSaveName,
  onClose,
  isEditing = false,
}) => {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setError('');
    onSaveName(name.trim());
    if (onClose) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-[#E8DCC8] rounded-2xl shadow-lg max-w-sm w-full p-6 sm:p-7">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-xl bg-[#B08D57] text-white flex items-center justify-center">
            <Feather className="w-4 h-4" />
          </div>
          <h2 className="font-serif-heading text-xl font-bold text-[#3B2F2F]">
            {isEditing ? 'Edit Name' : 'StudyNest'}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#3B2F2F] mb-2">
              What should we call you?
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter your name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-sm text-[#3B2F2F] placeholder-[#7A6A5A]/60 focus:outline-none focus:ring-2 focus:ring-[#B08D57]/40 focus:border-[#B08D57]"
            />
            {error && <p className="text-xs text-[#9E4C4C] mt-1.5">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2">
            {isEditing && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[#7A6A5A] hover:bg-[#FAF6EF] cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#B08D57] hover:bg-[#8F6F3E] text-white text-sm font-medium transition-all cursor-pointer"
            >
              {isEditing ? 'Save' : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
