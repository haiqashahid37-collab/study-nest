import React, { useState, useEffect } from 'react';
import {
  BookmarkCheck,
  Play,
  Layers,
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { StudyMaterial, MCQ, Flashcard, normalizeLevelLabel } from '../types';
import { StorageService } from '../services/storage';

interface SavedLibraryViewProps {
  materials: StudyMaterial[];
  onStartQuiz: (questions: MCQ[], material: StudyMaterial, level: string) => void;
  onOpenFlashcardDeck: (materialId: string) => void;
  onOpenUpload: () => void;
  onMaterialDeleted: () => void;
}

export const SavedLibraryView: React.FC<SavedLibraryViewProps> = ({
  materials,
  onStartQuiz,
  onOpenFlashcardDeck,
  onOpenUpload,
  onMaterialDeleted,
}) => {
  const [mcqs, setMcqs] = useState<MCQ[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'mcqs' | 'flashcards'>('all');
  const [expandedSection, setExpandedSection] = useState<{
    materialId: string;
    type: 'mcqs' | 'cards';
  } | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const loadLibrary = () => {
    setMcqs(StorageService.getMCQs());
    setFlashcards(StorageService.getFlashcards());
  };

  useEffect(() => {
    loadLibrary();
  }, [materials]);

  const handleDeleteMaterial = (matId: string) => {
    StorageService.deleteMaterial(matId);
    setConfirmDeleteKey(null);
    onMaterialDeleted();
    loadLibrary();
  };

  const handleDeleteAllMCQsForMaterial = (matId: string) => {
    StorageService.deleteMCQsForMaterial(matId);
    setConfirmDeleteKey(null);
    if (expandedSection?.materialId === matId && expandedSection.type === 'mcqs') {
      setExpandedSection(null);
    }
    onMaterialDeleted();
    loadLibrary();
  };

  const handleDeleteSingleMCQ = (mcqId: string) => {
    StorageService.deleteMCQ(mcqId);
    setConfirmDeleteKey(null);
    onMaterialDeleted();
    loadLibrary();
  };

  const handleDeleteAllCardsForMaterial = (matId: string) => {
    StorageService.deleteFlashcardsForMaterial(matId);
    setConfirmDeleteKey(null);
    if (expandedSection?.materialId === matId && expandedSection.type === 'cards') {
      setExpandedSection(null);
    }
    onMaterialDeleted();
    loadLibrary();
  };

  const handleDeleteSingleCard = (cardId: string) => {
    StorageService.deleteFlashcard(cardId);
    setConfirmDeleteKey(null);
    onMaterialDeleted();
    loadLibrary();
  };

  const handleDeleteStandaloneCards = () => {
    StorageService.deleteStandaloneFlashcards(materials.map((m) => m.id));
    setConfirmDeleteKey(null);
    onMaterialDeleted();
    loadLibrary();
  };

  const filteredMaterials = materials.filter((mat) => {
    const matMcqs = mcqs.filter((q) => q.materialId === mat.id);
    const matCards = flashcards.filter((c) => c.materialId === mat.id);

    if (activeFilter === 'mcqs' && matMcqs.length === 0) return false;
    if (activeFilter === 'flashcards' && matCards.length === 0) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        mat.title.toLowerCase().includes(q) ||
        (mat.summary || '').toLowerCase().includes(q) ||
        matMcqs.some((m) => m.question.toLowerCase().includes(q) || m.topic.toLowerCase().includes(q)) ||
        matCards.some((c) => c.front.toLowerCase().includes(q) || c.topic.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const standaloneCards = flashcards.filter(
    (c) => !materials.some((m) => m.id === c.materialId)
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Editorial Gradient Header */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#F1EDF5]/60 border border-[#E8DCC8] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#F1EDF5] blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1EDF5] text-[#6D5D7A] text-[11px] font-bold uppercase tracking-wider mb-2">
            <BookmarkCheck className="w-3.5 h-3.5" />
            Study Vault
          </span>
          <h1 className="font-serif-heading text-3xl font-bold text-[#3B2F2F]">
            Saved MCQs &amp; Flashcards
          </h1>
          <p className="text-xs text-[#7A6A5A] mt-1">
            Practice, inspect, or delete any saved study pack, individual MCQ, or flashcard anytime.
          </p>
        </div>

        <button
          onClick={onOpenUpload}
          className="relative z-10 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#B08D57] to-[#D97706] hover:opacity-95 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="w-4 h-4" />
          Generate New Set
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-2xl bg-white border border-[#E8DCC8] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#7A6A5A] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved quizzes, topics, or cards..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#3B2F2F] placeholder-[#7A6A5A]/60 focus:outline-none focus:ring-1 focus:ring-[#6D5D7A]"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {[
            { id: 'all' as const, label: `All (${materials.length})`, active: 'bg-[#6D5D7A] text-white border-[#6D5D7A]' },
            { id: 'mcqs' as const, label: `MCQs (${mcqs.length})`, active: 'bg-[#D97706] text-white border-[#D97706]' },
            { id: 'flashcards' as const, label: `Flashcards (${flashcards.length})`, active: 'bg-[#4E7A58] text-white border-[#4E7A58]' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                activeFilter === tab.id
                  ? tab.active
                  : 'bg-[#FAF6EF] text-[#7A6A5A] border-[#E8DCC8] hover:text-[#3B2F2F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Study Packs List */}
      {filteredMaterials.length === 0 && standaloneCards.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E8DCC8] text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF6EF] text-[#B08D57] flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-6 h-6" />
          </div>
          <h3 className="font-serif-heading text-lg font-bold text-[#3B2F2F]">
            No saved sets found
          </h3>
          <p className="text-xs text-[#7A6A5A] max-w-sm mx-auto">
            Upload your notes or PDFs to generate and save MCQ quizzes and flashcard decks here.
          </p>
          <button
            onClick={onOpenUpload}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[#B08D57] hover:bg-[#8F6F3E] text-white text-xs font-semibold cursor-pointer"
          >
            Upload &amp; Generate
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMaterials.map((mat) => {
            const matMcqs = mcqs.filter((q) => q.materialId === mat.id);
            const matCards = flashcards.filter((c) => c.materialId === mat.id);
            const masteredCards = matCards.filter((c) => c.status === 'mastered').length;
            const isMcqsExpanded =
              expandedSection?.materialId === mat.id && expandedSection.type === 'mcqs';
            const isCardsExpanded =
              expandedSection?.materialId === mat.id && expandedSection.type === 'cards';
            const levelsPresent = Array.from(new Set(matMcqs.map((q) => q.level))).sort();

            const matDeleteKey = `mat_${mat.id}`;
            const mcqsDeleteKey = `mcqs_${mat.id}`;
            const cardsDeleteKey = `cards_${mat.id}`;

            return (
              <div
                key={mat.id}
                className="rounded-2xl bg-white border border-[#E8DCC8] p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#B45309]">
                        Tier {mat.unlockedLevel} Unlocked
                      </span>
                      {matMcqs.length > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F1EDF5] text-[#6D5D7A]">
                          {matMcqs.length} MCQs
                        </span>
                      )}
                      {matCards.length > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EBF3ED] text-[#4E7A58]">
                          {matCards.length} Cards
                        </span>
                      )}
                      <span className="text-[11px] text-[#7A6A5A] flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(mat.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <h3 className="font-serif-heading text-lg font-bold text-[#3B2F2F]">
                      {mat.title}
                    </h3>
                    {mat.summary && (
                      <p className="text-xs text-[#7A6A5A] line-clamp-2 max-w-2xl">
                        {mat.summary}
                      </p>
                    )}
                  </div>

                  {/* Delete Entire Pack (Non-blocking inline confirm) */}
                  <div className="self-end sm:self-start flex items-center gap-1.5">
                    {confirmDeleteKey === matDeleteKey ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(mat.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#9E4C4C] hover:bg-[#833D3D] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirm Delete Pack
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FAF6EF] border border-[#E8DCC8] text-[11px] font-semibold text-[#7A6A5A] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(matDeleteKey)}
                        className="px-2.5 py-1.5 rounded-xl text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors flex items-center gap-1 text-xs font-medium cursor-pointer"
                        title="Delete entire saved pack"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Delete Pack</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Action Pills Row: Saved MCQs & Saved Flashcards */}
                <div className="pt-3 border-t border-[#E8DCC8]/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {matMcqs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() =>
                            onStartQuiz(
                              matMcqs,
                              mat,
                              normalizeLevelLabel(levelsPresent[0] || 'Easy')
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#B08D57] to-[#D97706] hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Practice All {matMcqs.length} MCQs
                        </button>

                        {levelsPresent.length > 1 &&
                          levelsPresent.map((lvl) => {
                            const lvlQs = matMcqs.filter((q) => q.level === lvl);
                            return (
                              <button
                                key={lvl}
                                onClick={() => onStartQuiz(lvlQs, mat, normalizeLevelLabel(lvl))}
                                className="px-3 py-2 rounded-xl bg-[#FAF6EF] hover:bg-[#FEF3C7]/60 border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] transition-all cursor-pointer"
                              >
                                {normalizeLevelLabel(lvl)} ({lvlQs.length})
                              </button>
                            );
                          })}

                        {confirmDeleteKey === mcqsDeleteKey ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteAllMCQsForMaterial(mat.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#9E4C4C] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Delete MCQs?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1.5 rounded-lg bg-[#FAF6EF] text-[11px] text-[#7A6A5A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(mcqsDeleteKey)}
                            title="Delete all MCQs in this set"
                            className="p-2 rounded-xl border border-[#E8DCC8] text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {matCards.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onOpenFlashcardDeck(mat.id)}
                          className="px-4 py-2 rounded-xl bg-[#EBF3ED]/70 hover:bg-[#EBF3ED] border border-[#4E7A58]/30 text-xs font-semibold text-[#4E7A58] flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Study {matCards.length} Flashcards ({masteredCards} mastered)
                        </button>

                        {confirmDeleteKey === cardsDeleteKey ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteAllCardsForMaterial(mat.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#9E4C4C] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Delete Cards?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1.5 rounded-lg bg-[#FAF6EF] text-[11px] text-[#7A6A5A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(cardsDeleteKey)}
                            title="Delete all Flashcards in this set"
                            className="p-2 rounded-xl border border-[#E8DCC8] text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Preview / Manage toggles */}
                  <div className="flex items-center gap-3">
                    {matMcqs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSection(
                            isMcqsExpanded ? null : { materialId: mat.id, type: 'mcqs' }
                          )
                        }
                        className="text-xs font-semibold text-[#6D5D7A] hover:text-[#3B2F2F] flex items-center gap-1 cursor-pointer"
                      >
                        {isMcqsExpanded ? (
                          <>
                            Hide MCQs <ChevronUp className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            Manage MCQs ({matMcqs.length}) <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    )}

                    {matCards.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSection(
                            isCardsExpanded ? null : { materialId: mat.id, type: 'cards' }
                          )
                        }
                        className="text-xs font-semibold text-[#4E7A58] hover:text-[#3B2F2F] flex items-center gap-1 cursor-pointer"
                      >
                        {isCardsExpanded ? (
                          <>
                            Hide Cards <ChevronUp className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            Manage Cards ({matCards.length}) <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Saved MCQs Preview & Individual Delete */}
                {isMcqsExpanded && matMcqs.length > 0 && (
                  <div className="pt-3 border-t border-[#E8DCC8]/60 space-y-2.5">
                    {matMcqs.map((q, idx) => {
                      const singleMcqKey = `mcq_${q.id}`;
                      return (
                        <div
                          key={q.id}
                          className="p-3.5 rounded-xl bg-[#FAF6EF]/60 border border-[#E8DCC8]/80 text-xs flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2 text-[11px] text-[#7A6A5A]">
                              <span className="font-bold text-[#6D5D7A]">
                                Q{idx + 1} • {normalizeLevelLabel(q.level)} • {q.topic}
                              </span>
                              <span className="font-semibold text-[#4E7A58]">
                                Answer: {q.correct}
                              </span>
                            </div>
                            <p className="font-medium text-[#3B2F2F]">{q.question}</p>
                          </div>

                          <div className="shrink-0">
                            {confirmDeleteKey === singleMcqKey ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleMCQ(q.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#9E4C4C] text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-1 rounded-lg bg-white border border-[#E8DCC8] text-[11px] text-[#7A6A5A] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(singleMcqKey)}
                                title="Delete this MCQ"
                                className="p-1.5 rounded-lg text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Expandable Saved Flashcards Preview & Individual Delete */}
                {isCardsExpanded && matCards.length > 0 && (
                  <div className="pt-3 border-t border-[#E8DCC8]/60 space-y-2.5">
                    {matCards.map((card, idx) => {
                      const singleCardKey = `card_${card.id}`;
                      return (
                        <div
                          key={card.id}
                          className="p-3.5 rounded-xl bg-[#EBF3ED]/30 border border-[#4E7A58]/20 text-xs flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2 text-[11px] text-[#7A6A5A]">
                              <span className="font-bold text-[#4E7A58]">
                                Card {idx + 1} • {card.tag} • {card.topic}
                              </span>
                            </div>
                            <p className="font-semibold text-[#3B2F2F]">{card.front}</p>
                            <p className="text-[#7A6A5A] line-clamp-2">{card.back}</p>
                          </div>

                          <div className="shrink-0">
                            {confirmDeleteKey === singleCardKey ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleCard(card.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#9E4C4C] text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-1 rounded-lg bg-white border border-[#E8DCC8] text-[11px] text-[#7A6A5A] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(singleCardKey)}
                                title="Delete this flashcard"
                                className="p-1.5 rounded-lg text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Standalone / Custom Flashcards Card if any */}
          {standaloneCards.length > 0 && activeFilter !== 'mcqs' && (
            <div className="rounded-2xl bg-white border border-[#E8DCC8] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-serif-heading text-lg font-bold text-[#3B2F2F]">
                  Custom &amp; AI Tutor Flashcards
                </h3>
                <p className="text-xs text-[#7A6A5A] mt-0.5">
                  {standaloneCards.length} cards created manually or saved from Tutor &amp; Mistake reviews
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={() => onOpenFlashcardDeck('all')}
                  className="px-4 py-2 rounded-xl bg-[#EBF3ED]/70 hover:bg-[#EBF3ED] border border-[#4E7A58]/30 text-xs font-semibold text-[#4E7A58] flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Review All Cards
                </button>

                {confirmDeleteKey === 'standalone_cards' ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleDeleteStandaloneCards}
                      className="px-3 py-2 rounded-xl bg-[#9E4C4C] text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(null)}
                      className="px-2.5 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#7A6A5A] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteKey('standalone_cards')}
                    title="Delete custom flashcards"
                    className="p-2 rounded-xl border border-[#E8DCC8] text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
