import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  Trash2,
  Search,
  Calendar,
  Check,
  Tag,
  Feather,
  Sparkles,
} from 'lucide-react';
import { DiaryEntry } from '../types';
import { StorageService } from '../services/storage';

export const DiaryView: React.FC = () => {
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [autosaveStatus, setAutosaveStatus] = useState<string>('Saved');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Active entry fields
  const [title, setTitle] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [body, setBody] = useState<string>('');
  const [tagInput, setTagInput] = useState<string>('');
  const [tags, setTags] = useState<string[]>([]);

  // Load entries
  const loadEntries = () => {
    const list = StorageService.getDiaryEntries();
    setEntries(list);
    if (!activeEntryId && list.length > 0) {
      selectEntry(list[0]);
    }
  };

  useEffect(() => {
    loadEntries();
  }, []);

  const selectEntry = (entry: DiaryEntry) => {
    setActiveEntryId(entry.id);
    setTitle(entry.title);
    setDate(entry.date);
    setBody(entry.body);
    setTags(entry.tags || []);
  };

  const handleCreateNewEntry = () => {
    const newEntry: DiaryEntry = {
      id: 'diary_' + Date.now().toString(36),
      userId: 'user_active',
      title: 'Untitled Study Note',
      date: new Date().toISOString().split('T')[0],
      body: '',
      tags: ['Revision'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    StorageService.saveDiaryEntry(newEntry);
    setEntries((prev) => [newEntry, ...prev]);
    selectEntry(newEntry);
  };

  // Autosave when user modifies title, date, body, or tags
  useEffect(() => {
    if (!activeEntryId) return;

    setAutosaveStatus('Saving...');
    const timer = setTimeout(() => {
      const updated: DiaryEntry = {
        id: activeEntryId,
        userId: 'user_active',
        title: title || 'Untitled Study Note',
        date,
        body,
        tags,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      StorageService.saveDiaryEntry(updated);
      setEntries((prev) =>
        prev.map((e) => (e.id === activeEntryId ? updated : e))
      );
      setAutosaveStatus('Saved just now');
    }, 600);

    return () => clearTimeout(timer);
  }, [title, date, body, tags, activeEntryId]);

  const handleDeleteEntry = (id: string) => {
    StorageService.deleteDiaryEntry(id);
    setConfirmDeleteId(null);
    const remaining = entries.filter((e) => e.id !== id);
    setEntries(remaining);
    if (activeEntryId === id) {
      if (remaining.length > 0) {
        selectEntry(remaining[0]);
      } else {
        setActiveEntryId(null);
        setTitle('');
        setBody('');
        setTags([]);
      }
    }
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      const trimmed = tagInput.trim();
      if (!tags.includes(trimmed)) {
        setTags([...tags, trimmed]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // Filter entries
  const filteredEntries = entries.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.title.toLowerCase().includes(q) ||
      e.body.toLowerCase().includes(q) ||
      e.tags?.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* Editorial Gradient Header */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#FEF3C7]/60 border border-[#E8DCC8] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#FEF3C7]/80 blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-bold uppercase tracking-wider mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            Study Journal
          </span>
          <h1 className="font-serif-heading text-3xl font-bold text-[#3B2F2F]">
            Study Diary &amp; Notes
          </h1>
          <p className="text-xs text-[#7A6A5A] mt-1">
            Autosaved reflective journal, strategy notes, and revision summaries
          </p>
        </div>

        <button
          onClick={handleCreateNewEntry}
          className="relative z-10 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#B08D57] to-[#D97706] hover:opacity-95 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Entry
        </button>
      </div>

      {/* 2-Column Notebook Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left Column: Entries List & Search (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl bg-white border border-[#E8DCC8] p-4 shadow-xs flex flex-col space-y-3">
          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A6A5A] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes & tags..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#3B2F2F] placeholder-[#7A6A5A]/60 focus:outline-none"
            />
          </div>

          {/* Entries scroll list */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[500px]">
            {filteredEntries.length === 0 ? (
              <p className="text-xs text-[#7A6A5A] text-center py-8">
                No notes found. Click &quot;New Entry&quot; to begin.
              </p>
            ) : (
              filteredEntries.map((item) => {
                const isSelected = item.id === activeEntryId;
                return (
                  <div
                    key={item.id}
                    onClick={() => selectEntry(item)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer group ${
                      isSelected
                        ? 'bg-[#FAF6EF] border-[#B08D57] shadow-2xs'
                        : 'bg-white border-[#E8DCC8]/70 hover:border-[#B08D57]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#7A6A5A] mb-1">
                      <span>{item.date}</span>
                      {confirmDeleteId === item.id ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(item.id)}
                            className="px-2 py-0.5 rounded bg-[#9E4C4C] text-white text-[10px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 rounded bg-white border border-[#E8DCC8] text-[10px] text-[#7A6A5A] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(item.id);
                          }}
                          className="opacity-70 sm:opacity-0 group-hover:opacity-100 hover:text-[#9E4C4C] transition-opacity p-0.5 cursor-pointer"
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <h4 className="font-serif-heading font-bold text-sm text-[#3B2F2F] line-clamp-1">
                      {item.title || 'Untitled Note'}
                    </h4>

                    <p className="text-xs text-[#7A6A5A] line-clamp-2 mt-1">
                      {item.body || 'No content yet...'}
                    </p>

                    {item.tags && item.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 overflow-hidden">
                        {item.tags.slice(0, 3).map((t, idx) => {
                          const pillStyles = [
                            'bg-[#FEF3C7] text-[#B45309]',
                            'bg-[#EBF3ED] text-[#4E7A58]',
                            'bg-[#F1EDF5] text-[#6D5D7A]',
                          ];
                          return (
                            <span
                              key={idx}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${pillStyles[idx % 3]}`}
                            >
                              #{t}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Entry Editor (8 cols) */}
        <div className="lg:col-span-8 rounded-2xl bg-white border border-[#E8DCC8] p-6 shadow-xs flex flex-col justify-between space-y-4">
          {activeEntryId ? (
            <>
              <div className="space-y-4 flex-1 flex flex-col">
                {/* Meta bar: Date, Autosave status */}
                <div className="flex items-center justify-between text-xs text-[#7A6A5A] border-b border-[#E8DCC8]/60 pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#B08D57]" />
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="bg-transparent border-none text-xs text-[#3B2F2F] font-medium focus:outline-none cursor-pointer"
                    />
                  </div>

                  <span className="text-[11px] text-[#4E7A58] font-medium flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    {autosaveStatus}
                  </span>
                </div>

                {/* Title Input */}
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note Title..."
                  className="font-serif-heading text-2xl font-bold text-[#3B2F2F] placeholder-[#7A6A5A]/50 focus:outline-none w-full border-b border-transparent focus:border-[#B08D57]/30 pb-1"
                />

                {/* Tag Pills & Input */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#B08D57] font-medium"
                    >
                      #{tag}
                      <button
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-[#9E4C4C] ml-0.5"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder="+ add tag (Enter)"
                    className="text-xs text-[#7A6A5A] placeholder-[#7A6A5A]/50 bg-transparent border-none focus:outline-none px-2 py-0.5"
                  />
                </div>

                {/* Main Body Textarea */}
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Record your exam insights, concepts that clicked today, memory mnemonics, or revision reminders..."
                  className="w-full flex-1 min-h-[300px] p-2 bg-transparent text-sm sm:text-base text-[#3B2F2F] placeholder-[#7A6A5A]/40 focus:outline-none resize-none leading-relaxed font-sans"
                />
              </div>

              {/* Footer info */}
              <div className="pt-3 border-t border-[#E8DCC8]/60 flex items-center justify-between text-[11px] text-[#7A6A5A]">
                <span>
                  {body.split(/\s+/).filter(Boolean).length} words • {body.length} characters
                </span>
                <span className="italic">Autosaved while you type</span>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-[#7A6A5A]">
              <BookOpen className="w-12 h-12 text-[#E8DCC8] mb-3" />
              <p className="text-sm font-semibold text-[#3B2F2F]">No note selected</p>
              <p className="text-xs mt-1">Select an existing note or click &quot;New Entry&quot; above.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
