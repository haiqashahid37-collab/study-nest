import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  Search,
  CheckCircle2,
  Bot,
  Layers,
  Trash2,
  Sparkles,
  Calendar,
  XCircle,
  Lightbulb,
  Check,
} from 'lucide-react';
import { MistakeItem, MCQ, Flashcard, normalizeLevelLabel } from '../types';
import { StorageService } from '../services/storage';

interface MistakesViewProps {
  onRetryMistakes: (questions: MCQ[]) => void;
  onExplainInTutor: (contextQuestion: {
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  }) => void;
}

export const MistakesView: React.FC<MistakesViewProps> = ({
  onRetryMistakes,
  onExplainInTutor,
}) => {
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'needs_review' | 'improved'>('all');
  const [savedFlashcards, setSavedFlashcards] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadMistakes = () => {
    const list = StorageService.getMistakes();
    setMistakes(list);
  };

  useEffect(() => {
    loadMistakes();
  }, []);

  const handleToggleStatus = (id: string, currentStatus: 'needs_review' | 'improved') => {
    const newStatus = currentStatus === 'needs_review' ? 'improved' : 'needs_review';
    StorageService.markMistakeStatus(id, newStatus);
    loadMistakes();
  };

  const handleDeleteMistake = (id: string) => {
    StorageService.deleteMistake(id);
    setConfirmDeleteId(null);
    loadMistakes();
  };

  const handleMakeFlashcard = (item: MistakeItem) => {
    const newCard: Flashcard = {
      id: 'fc_mistake_' + item.id,
      userId: 'user_active',
      materialId: item.materialId,
      materialTitle: item.materialTitle,
      front: item.question,
      back: `Correct Answer: ${item.options[item.correctAnswer]}\n\n${item.explanation}\n\nExam Tip: ${item.exam_tip}`,
      topic: item.topic || 'Mistake Review',
      tag: 'exception',
      status: 'learning',
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };

    StorageService.addSingleFlashcard(newCard);
    setSavedFlashcards((prev) => ({ ...prev, [item.id]: true }));
  };

  // Convert mistakes to MCQs and launch retry quiz
  const handleLaunchRetryQuiz = (itemsToRetry: MistakeItem[]) => {
    if (itemsToRetry.length === 0) return;

    const mcqsToRetry: MCQ[] = itemsToRetry.map((m) => ({
      id: m.questionId || m.id,
      materialId: m.materialId,
      question: m.question,
      type: 'conceptual',
      level: normalizeLevelLabel(m.level),
      options: m.options,
      correct: m.correctAnswer,
      explanation: m.explanation,
      why_others_wrong: m.why_others_wrong,
      exam_tip: m.exam_tip,
      topic: m.topic,
    }));

    onRetryMistakes(mcqsToRetry);
  };

  // Filtered mistakes
  const filteredMistakes = mistakes.filter((item) => {
    if (selectedLevel !== 'all' && normalizeLevelLabel(item.level) !== selectedLevel) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchQ = item.question.toLowerCase().includes(q);
      const matchTopic = item.topic.toLowerCase().includes(q);
      const matchMat = item.materialTitle.toLowerCase().includes(q);
      if (!matchQ && !matchTopic && !matchMat) return false;
    }
    return true;
  });

  const pendingReviewCount = mistakes.filter((m) => m.status === 'needs_review').length;
  const improvedCount = mistakes.filter((m) => m.status === 'improved').length;

  return (
    <div className="max-w-4xl mx-auto space-y-7 pb-16">
      {/* Editorial Header & Retry Button */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#FDECE6]/70 border border-[#E8DCC8] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#FDECE6] blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDECE6] text-[#B45339] text-[11px] font-bold uppercase tracking-wider mb-2">
            <AlertTriangle className="w-3.5 h-3.5" />
            Targeted Revision
          </span>
          <h1 className="font-serif-heading text-3xl font-bold text-[#3B2F2F]">
            My Mistakes Log
          </h1>
          <p className="text-xs text-[#7A6A5A] mt-1">
            Every wrongly answered question is saved with explanations, distractor analysis, and difficulty tags.
          </p>
        </div>

        {pendingReviewCount > 0 && (
          <button
            onClick={() =>
              handleLaunchRetryQuiz(mistakes.filter((m) => m.status === 'needs_review'))
            }
            className="relative z-10 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C86D51] to-[#9E4C4C] hover:opacity-95 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-4 h-4" />
            Retry My Mistakes ({pendingReviewCount} Qs)
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl bg-white border border-[#E8DCC8] shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#7A6A5A] absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search mistakes, topics, questions..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#3B2F2F] placeholder-[#7A6A5A]/60 focus:outline-none focus:ring-1 focus:ring-[#C86D51]"
            />
          </div>

          {/* Level Filter */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs font-medium text-[#3B2F2F] focus:outline-none"
            >
              <option value="all">All Difficulty Levels</option>
              <option value="Easy">Easy</option>
              <option value="Difficult">Difficult</option>
              <option value="Hard">Hard</option>
              <option value="Scenario Based">Scenario Based</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs font-medium text-[#3B2F2F] focus:outline-none"
            >
              <option value="all">All Statuses ({mistakes.length})</option>
              <option value="needs_review">Needs Review ({pendingReviewCount})</option>
              <option value="improved">Improved on Retry ({improvedCount})</option>
            </select>
          </div>
        </div>
      </div>

      {/* List of Mistakes */}
      {filteredMistakes.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E8DCC8] text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#EBF3ED] text-[#4E7A58] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h3 className="font-serif-heading text-lg font-bold text-[#3B2F2F]">
            {mistakes.length === 0
              ? 'No mistakes recorded yet!'
              : 'No mistakes matching your filter'}
          </h3>
          <p className="text-xs text-[#7A6A5A] max-w-sm mx-auto">
            {mistakes.length === 0
              ? 'Take a quiz to practice. Any wrongly answered question will automatically be logged here for second-chance mastery.'
              : 'Try clearing your search or switching to "All Statuses".'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMistakes.map((item) => {
            const isImproved = item.status === 'improved';
            const isCardSaved = !!savedFlashcards[item.id];

            return (
              <div
                key={item.id}
                className={`p-6 rounded-2xl bg-white border transition-all ${
                  isImproved
                    ? 'border-[#4E7A58]/30 shadow-2xs opacity-95'
                    : 'border-[#9E4C4C]/35 shadow-xs'
                }`}
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F1EDF5] text-[#6D5D7A]">
                      {normalizeLevelLabel(item.level)}
                    </span>
                    <span className="text-xs font-semibold text-[#3B2F2F]">{item.topic}</span>
                    <span className="text-xs text-[#7A6A5A]">
                      • from {item.materialTitle}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isImproved ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3ED] text-[#4E7A58] text-xs font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Improved on Retry
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F9EEEE] text-[#9E4C4C] text-xs font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Needs Review
                      </span>
                    )}

                    <button
                      onClick={() => handleToggleStatus(item.id, item.status)}
                      className="text-xs font-medium text-[#7A6A5A] hover:text-[#3B2F2F] underline ml-1 cursor-pointer"
                    >
                      {isImproved ? 'Mark Needs Review' : 'Mark as Understood'}
                    </button>
                  </div>
                </div>

                {/* Question Text */}
                <p className="text-sm sm:text-base font-medium text-[#3B2F2F] mb-4 leading-relaxed">
                  {item.question}
                </p>

                {/* Answer Comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div className="p-3 rounded-xl bg-[#F9EEEE] border border-[#9E4C4C]/40 text-xs">
                    <span className="text-[11px] font-bold text-[#9E4C4C] block mb-1">
                      Your Wrong Answer ({item.userWrongAnswer}):
                    </span>
                    <span className="text-[#3B2F2F]">
                      {item.options[item.userWrongAnswer] || 'Option ' + item.userWrongAnswer}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#EBF3ED] border border-[#4E7A58]/40 text-xs">
                    <span className="text-[11px] font-bold text-[#4E7A58] block mb-1">
                      Correct Answer ({item.correctAnswer}):
                    </span>
                    <span className="text-[#3B2F2F]">
                      {item.options[item.correctAnswer] || 'Option ' + item.correctAnswer}
                    </span>
                  </div>
                </div>

                {/* Explanation Box */}
                <div className="p-4 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] space-y-2.5 text-xs">
                  <div>
                    <span className="font-bold text-[#3B2F2F] block mb-0.5">Explanation:</span>
                    <p className="text-[#7A6A5A] leading-relaxed">{item.explanation}</p>
                  </div>

                  {item.why_others_wrong && item.why_others_wrong[item.userWrongAnswer] && (
                    <div className="pt-2 border-t border-[#E8DCC8]/60 text-[#7A6A5A]">
                      <strong className="text-[#3B2F2F]">
                        Why option {item.userWrongAnswer} is wrong:
                      </strong>{' '}
                      {item.why_others_wrong[item.userWrongAnswer]}
                    </div>
                  )}

                  {item.exam_tip && (
                    <div className="pt-2 border-t border-[#E8DCC8]/60 flex items-start gap-1.5 text-[#B08D57]">
                      <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#3B2F2F]">Exam Trap:</strong> {item.exam_tip}
                      </span>
                    </div>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="mt-4 pt-3 border-t border-[#E8DCC8]/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-[#7A6A5A]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{new Date(item.date).toLocaleDateString()}</span>
                    {item.retryCount > 0 && <span>• Retried {item.retryCount} times</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleMakeFlashcard(item)}
                      disabled={isCardSaved}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E8DCC8] hover:border-[#B08D57] font-semibold text-[#3B2F2F] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#B08D57]" />
                      {isCardSaved ? 'Card Saved!' : 'Make Flashcard'}
                    </button>

                    <button
                      onClick={() =>
                        onExplainInTutor({
                          question: item.question,
                          userAnswer: `${item.userWrongAnswer}: ${
                            item.options[item.userWrongAnswer]
                          }`,
                          correctAnswer: `${item.correctAnswer}: ${
                            item.options[item.correctAnswer]
                          }`,
                          explanation: item.explanation,
                          topic: item.topic,
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#6D5D7A] hover:bg-[#584A63] text-white font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Explain with AI Tutor
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteMistake(item.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#9E4C4C] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-[#FAF6EF] border border-[#E8DCC8] text-[11px] text-[#7A6A5A] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 rounded-lg text-[#7A6A5A] hover:text-[#9E4C4C] hover:bg-[#F9EEEE] transition-colors cursor-pointer"
                        title="Delete from log"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
