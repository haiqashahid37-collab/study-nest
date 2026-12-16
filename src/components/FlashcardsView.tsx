import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Edit3,
  Layers,
  Sparkles,
  BookOpen,
  Filter,
} from 'lucide-react';
import { Flashcard, FlashcardTag, StudyMaterial } from '../types';
import { StorageService } from '../services/storage';

interface FlashcardsViewProps {
  initialMaterialId?: string;
  materials: StudyMaterial[];
  onOpenUpload: () => void;
  onCardsChanged?: () => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  initialMaterialId,
  materials,
  onOpenUpload,
  onCardsChanged,
}) => {
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(initialMaterialId || 'all');
  const [onlyStillLearning, setOnlyStillLearning] = useState<boolean>(false);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [confirmingDelete, setConfirmingDelete] = useState<boolean>(false);

  // New Card Modal State
  const [isCreatingCard, setIsCreatingCard] = useState<boolean>(false);
  const [newFront, setNewFront] = useState<string>('');
  const [newBack, setNewBack] = useState<string>('');
  const [newTopic, setNewTopic] = useState<string>('');
  const [newTag, setNewTag] = useState<FlashcardTag>('definition');

  // Load cards from storage
  const loadCards = () => {
    const cards = StorageService.getFlashcards();
    setAllCards(cards);
  };

  useEffect(() => {
    loadCards();
  }, []);

  // Filter cards based on deck and mastery filter
  const filteredCards = allCards.filter((card) => {
    if (selectedDeckId !== 'all' && card.materialId !== selectedDeckId) {
      return false;
    }
    if (onlyStillLearning && card.status === 'mastered') {
      return false;
    }
    return true;
  });

  const currentCard = filteredCards[currentIndex];

  // Reset flip and delete confirmation when navigating
  useEffect(() => {
    setIsFlipped(false);
    setConfirmingDelete(false);
  }, [currentIndex, selectedDeckId, onlyStillLearning]);

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in input or modal
      if (isCreatingCard) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, filteredCards.length, isCreatingCard]);

  const handleNext = () => {
    if (currentIndex < filteredCards.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    } else {
      setCurrentIndex(Math.max(0, filteredCards.length - 1));
    }
  };

  const handleShuffle = () => {
    const shuffled = [...allCards].sort(() => Math.random() - 0.5);
    setAllCards(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleToggleMastery = (status: 'learning' | 'mastered') => {
    if (!currentCard) return;
    StorageService.updateFlashcardStatus(currentCard.id, status);
    loadCards();
  };

  const handleDeleteCard = (id: string) => {
    StorageService.deleteFlashcard(id);
    const updatedCards = StorageService.getFlashcards();
    setAllCards(updatedCards);
    setConfirmingDelete(false);
    setIsFlipped(false);

    const remainingFiltered = updatedCards.filter((card) => {
      if (selectedDeckId !== 'all' && card.materialId !== selectedDeckId) return false;
      if (onlyStillLearning && card.status === 'mastered') return false;
      return true;
    });
    if (currentIndex >= remainingFiltered.length) {
      setCurrentIndex(Math.max(0, remainingFiltered.length - 1));
    }
    onCardsChanged?.();
  };

  const handleSaveNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;

    const targetMaterial = materials.find((m) => m.id === selectedDeckId);

    const card: Flashcard = {
      id: 'fc_manual_' + Date.now().toString(36),
      userId: 'user_active',
      materialId: selectedDeckId !== 'all' ? selectedDeckId : 'general_deck',
      materialTitle: targetMaterial?.title || 'General Notes',
      front: newFront.trim(),
      back: newBack.trim(),
      topic: newTopic.trim() || 'Core Concept',
      tag: newTag,
      status: 'learning',
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };

    StorageService.addSingleFlashcard(card);
    loadCards();
    setIsCreatingCard(false);
    setNewFront('');
    setNewBack('');
    setNewTopic('');
  };

  const tagColorStyles: Record<FlashcardTag, string> = {
    definition: 'bg-[#FEF3C7] text-[#B45309]',
    formula: 'bg-[#EBF3ED] text-[#4E7A58]',
    date: 'bg-[#F1EDF5] text-[#6D5D7A]',
    concept: 'bg-[#FEF7E6] text-[#B08D57]',
    comparison: 'bg-[#FDECE6] text-[#C86D51]',
    exception: 'bg-[#F9EEEE] text-[#9E4C4C]',
  };

  const masteredCount = filteredCards.filter((c) => c.status === 'mastered').length;
  const learningCount = filteredCards.filter((c) => c.status === 'learning').length;

  return (
    <div className="max-w-4xl mx-auto space-y-7 pb-16">
      {/* Editorial Header */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#EBF3ED]/70 border border-[#E8DCC8] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#EBF3ED] blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF3ED] text-[#4E7A58] text-[11px] font-bold uppercase tracking-wider mb-2">
            <Layers className="w-3.5 h-3.5" />
            Active Recall Deck
          </span>
          <h1 className="font-serif-heading text-3xl font-bold text-[#3B2F2F]">
            Active Recall Flashcards
          </h1>
          <p className="text-xs text-[#7A6A5A] mt-1">
            Spacebar to flip • Arrow keys to navigate • Auto-generated from your study material
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2.5">
          <button
            onClick={() => setIsCreatingCard(true)}
            className="px-4 py-2.5 rounded-xl bg-white border border-[#E8DCC8] hover:border-[#4E7A58] text-xs font-semibold text-[#3B2F2F] shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#4E7A58]" />
            New Card
          </button>
          <button
            onClick={onOpenUpload}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4E7A58] to-[#3B6345] hover:opacity-95 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Generate from Material
          </button>
        </div>
      </div>

      {/* Deck Selector & Filters Bar */}
      <div className="p-4 rounded-2xl bg-white border border-[#E8DCC8] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="text-xs font-bold text-[#3B2F2F] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#B08D57]" />
            Select Deck:
          </label>
          <select
            value={selectedDeckId}
            onChange={(e) => {
              setSelectedDeckId(e.target.value);
              setCurrentIndex(0);
            }}
            className="px-3 py-1.5 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs font-medium text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
          >
            <option value="all">All Flashcards ({allCards.length})</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <button
            onClick={() => setOnlyStillLearning((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
              onlyStillLearning
                ? 'bg-[#B08D57] text-white border-[#B08D57]'
                : 'bg-[#FAF6EF] text-[#7A6A5A] border-[#E8DCC8] hover:text-[#3B2F2F]'
            }`}
          >
            <Filter className="w-3 h-3" />
            Still Learning Only ({learningCount})
          </button>

          <button
            onClick={handleShuffle}
            title="Shuffle Deck"
            className="p-1.5 rounded-xl border border-[#E8DCC8] bg-[#FAF6EF] text-[#7A6A5A] hover:text-[#3B2F2F] hover:bg-white transition-all cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Flashcard Interactive Area */}
      {filteredCards.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E8DCC8] text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FAF6EF] text-[#B08D57] flex items-center justify-center mx-auto">
            <Layers className="w-7 h-7" />
          </div>
          <h3 className="font-serif-heading text-lg font-bold text-[#3B2F2F]">
            No flashcards in this view
          </h3>
          <p className="text-xs text-[#7A6A5A] max-w-sm mx-auto">
            {onlyStillLearning
              ? 'Great job! You have mastered all cards in this deck.'
              : 'Upload notes or click "New Card" to create active recall flashcards.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {onlyStillLearning && (
              <button
                onClick={() => setOnlyStillLearning(false)}
                className="px-4 py-2 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F]"
              >
                Show All Cards
              </button>
            )}
            <button
              onClick={() => setIsCreatingCard(true)}
              className="px-4 py-2 rounded-xl bg-[#B08D57] hover:bg-[#8F6F3E] text-white text-xs font-semibold"
            >
              Add First Card
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Card Position Tracker */}
          <div className="flex items-center justify-between text-xs text-[#7A6A5A]">
            <span className="font-medium text-[#3B2F2F]">
              Card {currentIndex + 1} of {filteredCards.length}
            </span>
            <div className="flex items-center gap-3">
              <span className="text-[#4E7A58] font-semibold">
                ✓ {masteredCount} Mastered
              </span>
              <span>•</span>
              <span className="text-[#B08D57] font-semibold">
                ⏳ {learningCount} Learning
              </span>
            </div>
          </div>

          {/* 3D Flip Card */}
          <div
            onClick={() => setIsFlipped((prev) => !prev)}
            className="perspective-1000 w-full min-h-[340px] sm:min-h-[380px] cursor-pointer select-none group"
          >
            <div
              className={`relative w-full h-full min-h-[340px] sm:min-h-[380px] rounded-3xl border transition-all duration-500 transform-style-3d shadow-sm group-hover:shadow-md ${
                isFlipped ? 'rotate-y-180 border-[#B08D57]/60' : 'border-[#E8DCC8]'
              }`}
            >
              {/* FRONT SIDE */}
              <div
                className={`absolute inset-0 w-full h-full p-8 sm:p-10 rounded-3xl bg-white flex flex-col justify-between backface-hidden ${
                  isFlipped ? 'pointer-events-none' : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      tagColorStyles[currentCard.tag] || 'bg-[#B08D57]/15 text-[#B08D57]'
                    }`}
                  >
                    {currentCard.tag}
                  </span>
                  <span className="text-xs text-[#7A6A5A] font-medium">
                    {currentCard.topic}
                  </span>
                </div>

                <div className="text-center my-auto py-6">
                  <h2 className="font-serif-heading text-xl sm:text-2xl font-bold text-[#3B2F2F] leading-snug">
                    {currentCard.front}
                  </h2>
                </div>

                <div className="flex items-center justify-between text-xs text-[#7A6A5A] pt-4 border-t border-[#E8DCC8]/50">
                  <span className="text-[11px]">Click or press Space to reveal answer</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-[#B08D57]">
                      {currentCard.status === 'mastered' ? '★ Mastered' : '○ Still Learning'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmingDelete(true);
                      }}
                      className="p-1 rounded-md text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                      title="Delete card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* BACK SIDE */}
              <div
                className={`absolute inset-0 w-full h-full p-8 sm:p-10 rounded-3xl bg-gradient-to-br from-[#FAF6EF] via-[#FFFDF9] to-[#FEF7E6] flex flex-col justify-between backface-hidden rotate-y-180 ${
                  !isFlipped ? 'pointer-events-none' : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-[#4E7A58] to-[#3B6345] text-white tracking-wider">
                    ANSWER &amp; REASONING
                  </span>
                  <span className="text-xs text-[#7A6A5A] font-medium">
                    {currentCard.topic}
                  </span>
                </div>

                <div className="text-center my-auto py-6 space-y-4">
                  <p className="text-base sm:text-lg font-medium text-[#3B2F2F] whitespace-pre-line leading-relaxed">
                    {currentCard.back}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-[#7A6A5A] pt-4 border-t border-[#E8DCC8]/60">
                  <span className="text-[11px]">Click or press Space to flip back</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmingDelete(true);
                      }}
                      className="p-1 rounded-md text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                      title="Delete card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation & Knowledge Assessment Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            {/* Prev / Next / Delete buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handlePrev}
                className="px-4 py-2.5 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] hover:bg-[#FAF6EF] transition-all flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <button
                onClick={handleNext}
                className="px-4 py-2.5 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] hover:bg-[#FAF6EF] transition-all flex items-center gap-1 cursor-pointer"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>

              {confirmingDelete ? (
                <div className="flex items-center gap-1.5 ml-1">
                  <button
                    type="button"
                    onClick={() => handleDeleteCard(currentCard.id)}
                    className="px-3 py-2.5 rounded-xl bg-[#9E4C4C] hover:bg-[#833D3D] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-2.5 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#7A6A5A] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#9E4C4C] hover:bg-[#F9EEEE] transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>

            {/* Mastery Assessment Buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => handleToggleMastery('learning')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  currentCard.status === 'learning'
                    ? 'bg-[#B08D57] text-white shadow-xs'
                    : 'bg-white border border-[#E8DCC8] text-[#7A6A5A] hover:text-[#3B2F2F]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Still Learning
              </button>

              <button
                onClick={() => handleToggleMastery('mastered')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  currentCard.status === 'mastered'
                    ? 'bg-[#4E7A58] text-white shadow-xs'
                    : 'bg-white border border-[#E8DCC8] text-[#7A6A5A] hover:text-[#4E7A58]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                I Knew It!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual New Flashcard Modal */}
      {isCreatingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E8DCC8] rounded-2xl p-6 max-w-lg w-full shadow-xl space-y-4">
            <h3 className="font-serif-heading font-bold text-lg text-[#3B2F2F]">
              Create New Flashcard
            </h3>

            <form onSubmit={handleSaveNewCard} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">
                  Front (Question, Term, or Cue)
                </label>
                <textarea
                  rows={2}
                  required
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder="e.g. What is the role of Complex IV in oxidative phosphorylation?"
                  className="w-full p-3 rounded-xl bg-[#FAF6EF]/40 border border-[#E8DCC8] text-xs text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">
                  Back (Answer & Memory Trick)
                </label>
                <textarea
                  rows={3}
                  required
                  value={newBack}
                  onChange={(e) => setNewBack(e.target.value)}
                  placeholder="e.g. Cytochrome c oxidase transfers electrons to O2 (forming H2O) while pumping 2 protons. Cyanide blocks it."
                  className="w-full p-3 rounded-xl bg-[#FAF6EF]/40 border border-[#E8DCC8] text-xs text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#B08D57]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">Topic</label>
                  <input
                    type="text"
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    placeholder="e.g. Biochemistry"
                    className="w-full p-2.5 rounded-xl bg-[#FAF6EF]/40 border border-[#E8DCC8] text-xs text-[#3B2F2F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3B2F2F] mb-1">Type Tag</label>
                  <select
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value as FlashcardTag)}
                    className="w-full p-2.5 rounded-xl bg-[#FAF6EF]/40 border border-[#E8DCC8] text-xs text-[#3B2F2F]"
                  >
                    <option value="definition">Definition</option>
                    <option value="concept">Concept</option>
                    <option value="formula">Formula</option>
                    <option value="exception">Exception / Trap</option>
                    <option value="comparison">Comparison</option>
                    <option value="date">Date / Sequence</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCreatingCard(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#7A6A5A] hover:bg-[#FAF6EF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#B08D57] hover:bg-[#8F6F3E] text-white text-xs font-semibold shadow-xs"
                >
                  Save Flashcard
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
