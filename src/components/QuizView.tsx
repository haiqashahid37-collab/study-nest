import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import {
  XCircle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Bot,
  Layers,
  Award,
  Lightbulb,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  MCQ,
  StudyMaterial,
  QuizSession,
  MistakeItem,
  Flashcard,
  mapLevelToNumber,
  normalizeLevelLabel,
} from '../types';
import { StorageService } from '../services/storage';

interface QuizViewProps {
  questions: MCQ[];
  material?: StudyMaterial;
  level: string;
  examType: string;
  isRetryMistakes?: boolean;
  onExplainInTutor: (contextQuestion: {
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  }) => void;
  onFinishQuiz: () => void;
  onRetryMistakesOnly?: (failedQuestions: MCQ[]) => void;
}

const getLevelBadgeStyle = (lvl?: string) => {
  const num = mapLevelToNumber(lvl);
  switch (num) {
    case 1:
      return 'bg-[#EBF3ED] text-[#4E7A58] border-[#4E7A58]/25';
    case 2:
      return 'bg-[#FEF3C7] text-[#B45309] border-[#D97706]/25';
    case 3:
      return 'bg-[#FDECE6] text-[#B45339] border-[#C86D51]/25';
    case 4:
      return 'bg-[#F1EDF5] text-[#6D5D7A] border-[#6D5D7A]/25';
    default:
      return 'bg-[#FEF7E6] text-[#B08D57] border-[#B08D57]/25';
  }
};

export const QuizView: React.FC<QuizViewProps> = ({
  questions,
  material,
  level,
  examType,
  isRetryMistakes = false,
  onExplainInTutor,
  onFinishQuiz,
  onRetryMistakesOnly,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [instantFeedback, setInstantFeedback] = useState<boolean>(true);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [savedFlashcards, setSavedFlashcards] = useState<Record<string, boolean>>({});

  const currentQ = questions[currentIndex];
  const isAnswered = currentQ ? !!userAnswers[currentQ.id] : false;
  const currentSelectedOption = currentQ ? userAnswers[currentQ.id] : undefined;

  const handleSelectOption = (opt: 'A' | 'B' | 'C' | 'D') => {
    if (userAnswers[currentQ.id]) return;
    setUserAnswers((prev) => ({ ...prev, [currentQ.id]: opt }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      handleCompleteQuiz();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleCompleteQuiz = () => {
    setIsCompleted(true);

    let correctCount = 0;
    const mistakesToLog: MistakeItem[] = [];

    questions.forEach((q) => {
      const ans = userAnswers[q.id];
      if (ans === q.correct) {
        correctCount += 1;
        if (isRetryMistakes) {
          StorageService.recordMistakeRetry(q.id, true);
        }
      } else {
        mistakesToLog.push({
          id: 'mistake_' + q.id,
          userId: 'user_active',
          materialId: material?.id || q.materialId || 'temp_mat',
          materialTitle: material?.title || 'Study Material',
          questionId: q.id,
          question: q.question,
          options: q.options,
          userWrongAnswer: ans || 'A',
          correctAnswer: q.correct,
          explanation: q.explanation,
          why_others_wrong: q.why_others_wrong,
          exam_tip: q.exam_tip,
          level: normalizeLevelLabel(q.level),
          topic: q.topic,
          date: new Date().toISOString(),
          status: 'needs_review',
          retryCount: 0,
        });
      }
    });

    const percentage = Math.round((correctCount / questions.length) * 100);
    const passed = percentage >= 70;

    const session: QuizSession = {
      id: 'session_' + Date.now().toString(36),
      userId: 'user_active',
      materialId: material?.id,
      materialTitle: material?.title || 'Study Session',
      level: normalizeLevelLabel(level),
      examType,
      questions,
      userAnswers,
      score: correctCount,
      percentage,
      passed,
      completedAt: new Date().toISOString(),
      timeSpentSeconds: 0,
      instantFeedback,
      isRetryMistakes,
    };

    StorageService.saveQuizSession(session);

    if (mistakesToLog.length > 0) {
      StorageService.saveMistakes(mistakesToLog);
    }

    if (material && !isRetryMistakes) {
      const lvlNum = mapLevelToNumber(level);
      const progress = StorageService.updateMaterialLevelProgress(
        material.id,
        lvlNum,
        percentage
      );

      if (progress.newlyUnlocked || passed) {
        try {
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#D97706', '#4E7A58', '#6D5D7A', '#FAF6EF'],
          });
        } catch {}
      }
    }
  };

  const handleMakeFlashcard = (q: MCQ) => {
    const cardId = 'fc_from_mcq_' + q.id;
    const newCard: Flashcard = {
      id: cardId,
      userId: 'user_active',
      materialId: material?.id || q.materialId,
      materialTitle: material?.title || 'Quiz Review',
      front: q.question,
      back: `Correct Answer: ${q.options[q.correct]}\n\n${q.explanation}\n\nExam Tip: ${q.exam_tip}`,
      topic: q.topic || 'Quiz Concept',
      tag: 'concept',
      status: 'learning',
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };

    StorageService.addSingleFlashcard(newCard);
    setSavedFlashcards((prev) => ({ ...prev, [q.id]: true }));
  };

  // -------------------------------------------------------------
  // RENDER: Final Score & Review Screen
  // -------------------------------------------------------------
  if (isCompleted) {
    let correctCount = 0;
    const failedQuestions: MCQ[] = [];

    questions.forEach((q) => {
      if (userAnswers[q.id] === q.correct) {
        correctCount += 1;
      } else {
        failedQuestions.push(q);
      }
    });

    const percentage = Math.round((correctCount / questions.length) * 100);
    const passed = percentage >= 70;
    const lvlNum = mapLevelToNumber(level);

    return (
      <div className="max-w-4xl mx-auto space-y-8 pb-20 animate-in fade-in duration-300">
        {/* Score Header Card */}
        <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#FEF7E6] border border-[#E8DCC8] p-8 text-center shadow-xs relative overflow-hidden">
          <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-[#FEF3C7]/60 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -right-12 w-36 h-36 rounded-full bg-[#EBF3ED]/70 blur-2xl pointer-events-none" />

          <div className="max-w-md mx-auto space-y-3 relative z-10">
            <div
              className={`w-22 h-22 rounded-full mx-auto flex items-center justify-center font-serif-heading text-3xl font-bold shadow-sm ${
                passed
                  ? 'bg-gradient-to-br from-[#EBF3ED] to-[#D5E9DA] text-[#4E7A58] border-2 border-[#4E7A58]/40'
                  : 'bg-gradient-to-br from-[#F9EEEE] to-[#F4D9D9] text-[#9E4C4C] border-2 border-[#9E4C4C]/40'
              }`}
            >
              {percentage}%
            </div>

            <h2 className="font-serif-heading text-2xl sm:text-3xl font-bold text-[#3B2F2F]">
              {passed ? 'Outstanding Mastery! 🎉' : 'Good Effort! Keep Reviewing 💪'}
            </h2>

            <p className="text-sm text-[#7A6A5A]">
              You scored <span className="font-semibold text-[#3B2F2F]">{correctCount}</span> out of{' '}
              <span className="font-semibold text-[#3B2F2F]">{questions.length}</span> questions.
            </p>

            {passed && material && lvlNum < 4 && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EBF3ED] text-[#4E7A58] border border-[#4E7A58]/20 text-xs font-semibold">
                <Award className="w-4 h-4" />
                Scored 70%+! Next tier unlocked for this material.
              </div>
            )}

            {failedQuestions.length > 0 && (
              <p className="text-xs text-[#9E4C4C] font-medium">
                {failedQuestions.length} mistake{failedQuestions.length > 1 ? 's' : ''} saved to
                your Mistake Log for targeted revision.
              </p>
            )}

            <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
              {failedQuestions.length > 0 && onRetryMistakesOnly && (
                <button
                  onClick={() => onRetryMistakesOnly(failedQuestions)}
                  className="px-5 py-2.5 rounded-xl bg-[#C86D51] hover:bg-[#B25A40] text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry Failed Questions ({failedQuestions.length})
                </button>
              )}

              <button
                onClick={onFinishQuiz}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#B08D57] to-[#D97706] hover:opacity-95 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>

        {/* Detailed Question by Question Review */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-heading text-xl font-bold text-[#3B2F2F]">
              Comprehensive Question Review
            </h3>
            <span className="text-xs text-[#7A6A5A]">
              Review explanations, distractors, and traps
            </span>
          </div>

          <div className="space-y-5">
            {questions.map((q, idx) => {
              const userAns = userAnswers[q.id];
              const isCorrect = userAns === q.correct;
              const isCardSaved = !!savedFlashcards[q.id];
              const displayLevel = normalizeLevelLabel(q.level);

              return (
                <div
                  key={q.id}
                  className={`p-6 rounded-2xl bg-white border transition-all ${
                    isCorrect ? 'border-[#4E7A58]/35 shadow-2xs' : 'border-[#C86D51]/40 shadow-2xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#FAF6EF] border border-[#E8DCC8] text-xs font-bold text-[#3B2F2F] flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${getLevelBadgeStyle(
                          q.level
                        )}`}
                      >
                        {displayLevel}
                      </span>
                      <span className="text-xs text-[#7A6A5A] font-medium">• {q.topic}</span>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 ${
                        isCorrect
                          ? 'bg-[#EBF3ED] text-[#4E7A58]'
                          : 'bg-[#F9EEEE] text-[#9E4C4C]'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <Check className="w-3 h-3" /> Correct
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" /> Incorrect
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-medium text-[#3B2F2F] mb-4 leading-relaxed">
                    {q.question}
                  </p>

                  {/* Options List */}
                  <div className="space-y-2 mb-4">
                    {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                      const isOptionCorrect = q.correct === letter;
                      const isOptionSelected = userAns === letter;

                      let style = 'bg-[#FAF6EF]/40 border-[#E8DCC8] text-[#3B2F2F]';
                      if (isOptionCorrect) {
                        style = 'bg-[#EBF3ED] border-[#4E7A58] text-[#3B2F2F] font-medium';
                      } else if (isOptionSelected) {
                        style = 'bg-[#F9EEEE] border-[#9E4C4C] text-[#9E4C4C]';
                      }

                      return (
                        <div
                          key={letter}
                          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${style}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center font-bold text-[11px] ${
                                isOptionCorrect
                                  ? 'bg-[#4E7A58] text-white'
                                  : isOptionSelected
                                  ? 'bg-[#9E4C4C] text-white'
                                  : 'bg-white text-[#7A6A5A]'
                              }`}
                            >
                              {letter}
                            </span>
                            <span>{q.options[letter]}</span>
                          </div>

                          {isOptionCorrect && (
                            <span className="text-[11px] text-[#4E7A58] font-bold">
                              Correct Answer
                            </span>
                          )}
                          {!isOptionCorrect && isOptionSelected && (
                            <span className="text-[11px] text-[#9E4C4C] font-semibold">
                              Your Choice
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Detailed Explanation Box */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-[#FAF6EF] to-[#FFFDF9] border border-[#E8DCC8] space-y-3 text-xs">
                    <div>
                      <span className="font-bold text-[#3B2F2F] block mb-1">Explanation:</span>
                      <p className="text-[#7A6A5A] leading-relaxed">{q.explanation}</p>
                    </div>

                    {q.why_others_wrong && (
                      <div className="pt-2 border-t border-[#E8DCC8]/60 space-y-1">
                        <span className="font-bold text-[#3B2F2F] block">
                          Why other options are wrong:
                        </span>
                        {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                          if (opt === q.correct) return null;
                          return (
                            <p key={opt} className="text-[#7A6A5A] pl-2 border-l-2 border-[#E8DCC8]">
                              <strong className="text-[#3B2F2F]">{opt}:</strong>{' '}
                              {q.why_others_wrong[opt]}
                            </p>
                          );
                        })}
                      </div>
                    )}

                    {q.exam_tip && (
                      <div className="pt-2 border-t border-[#E8DCC8]/60 flex items-start gap-2 text-[#B45309] font-medium">
                        <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                        <span>
                          <strong className="text-[#3B2F2F]">Exam Tip / Trap:</strong> {q.exam_tip}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Action Shortcuts */}
                  <div className="mt-4 flex items-center justify-end gap-2.5">
                    <button
                      onClick={() => handleMakeFlashcard(q)}
                      disabled={isCardSaved}
                      className="px-3 py-1.5 rounded-lg bg-[#EBF3ED]/70 border border-[#4E7A58]/30 hover:bg-[#EBF3ED] text-xs font-semibold text-[#4E7A58] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {isCardSaved ? 'Flashcard Saved!' : 'Make Flashcard'}
                    </button>

                    <button
                      onClick={() =>
                        onExplainInTutor({
                          question: q.question,
                          userAnswer: userAns ? `${userAns}: ${q.options[userAns]}` : undefined,
                          correctAnswer: `${q.correct}: ${q.options[q.correct]}`,
                          explanation: q.explanation,
                          topic: q.topic,
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#6D5D7A] hover:bg-[#584A63] text-white text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Explain this with AI Tutor
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // RENDER: Active Question Mode (No Timer!)
  // -------------------------------------------------------------
  const displayCurrentLevel = normalizeLevelLabel(currentQ?.level);

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20">
      {/* Top Bar: Progress & Instant Feedback Toggle (Timing Removed) */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-white via-[#FFFDF9] to-[#FEF7E6] border border-[#E8DCC8] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="font-serif-heading font-bold text-sm text-[#3B2F2F]">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${getLevelBadgeStyle(
              currentQ?.level
            )}`}
          >
            {displayCurrentLevel}
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[#3B2F2F] bg-white px-3 py-1.5 rounded-xl border border-[#E8DCC8] cursor-pointer">
          <input
            type="checkbox"
            checked={instantFeedback}
            onChange={(e) => setInstantFeedback(e.target.checked)}
            className="w-3.5 h-3.5 rounded text-[#D97706] accent-[#D97706]"
          />
          <span>Instant Feedback</span>
        </label>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2.5 rounded-full bg-white border border-[#E8DCC8] overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#D97706] via-[#B08D57] to-[#4E7A58] transition-all duration-300 rounded-full"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8DCC8] shadow-xs space-y-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6D5D7A] bg-[#F1EDF5] px-2.5 py-1 rounded-lg mb-3">
            <Sparkles className="w-3 h-3" />
            {currentQ.type} • {currentQ.topic}
          </span>
          <h2 className="font-serif-heading text-lg sm:text-xl font-bold text-[#3B2F2F] leading-snug">
            {currentQ.question}
          </h2>
        </div>

        {/* 4 Options (A-D) */}
        <div className="space-y-3">
          {(['A', 'B', 'C', 'D'] as const).map((letter) => {
            const optionText = currentQ.options[letter];
            const isSelected = currentSelectedOption === letter;
            const isCorrect = currentQ.correct === letter;

            let optionStyle =
              'bg-[#FAF6EF]/40 border-[#E8DCC8] hover:border-[#B08D57] hover:bg-white text-[#3B2F2F]';

            if (isAnswered && instantFeedback) {
              if (isCorrect) {
                optionStyle = 'bg-[#EBF3ED] border-[#4E7A58] text-[#3B2F2F] font-semibold';
              } else if (isSelected) {
                optionStyle = 'bg-[#F9EEEE] border-[#9E4C4C] text-[#9E4C4C] font-semibold';
              } else {
                optionStyle = 'opacity-60 bg-[#FAF6EF]/20 border-[#E8DCC8] text-[#7A6A5A]';
              }
            } else if (isSelected) {
              optionStyle = 'bg-[#FEF7E6] border-[#D97706] text-[#3B2F2F] font-semibold';
            }

            return (
              <button
                key={letter}
                type="button"
                onClick={() => handleSelectOption(letter)}
                disabled={isAnswered && instantFeedback}
                className={`w-full p-4 rounded-xl border text-left transition-all flex items-center justify-between group cursor-pointer ${optionStyle}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs transition-colors ${
                      isAnswered && instantFeedback
                        ? isCorrect
                          ? 'bg-[#4E7A58] text-white'
                          : isSelected
                          ? 'bg-[#9E4C4C] text-white'
                          : 'bg-[#FAF6EF] text-[#7A6A5A]'
                        : isSelected
                        ? 'bg-[#D97706] text-white'
                        : 'bg-white border border-[#E8DCC8] text-[#7A6A5A] group-hover:border-[#B08D57]'
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="text-sm">{optionText}</span>
                </div>

                {isAnswered && instantFeedback && (
                  <div>
                    {isCorrect && (
                      <span className="text-xs font-bold text-[#4E7A58] flex items-center gap-1">
                        <Check className="w-4 h-4" /> Correct
                      </span>
                    )}
                    {!isCorrect && isSelected && (
                      <span className="text-xs font-bold text-[#9E4C4C] flex items-center gap-1">
                        <XCircle className="w-4 h-4" /> Incorrect
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Instant Feedback Reveal Panel */}
        {isAnswered && instantFeedback && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#FAF6EF] to-[#FFFDF9] border border-[#E8DCC8] space-y-3 text-xs animate-in fade-in duration-200">
            <div>
              <span className="font-bold text-[#3B2F2F] block mb-1">
                {currentSelectedOption === currentQ.correct
                  ? '✅ Correctly Answered!'
                  : '❌ Key Explanation:'}
              </span>
              <p className="text-[#7A6A5A] leading-relaxed">{currentQ.explanation}</p>
            </div>

            {currentQ.exam_tip && (
              <div className="pt-2 border-t border-[#E8DCC8]/60 flex items-start gap-2 text-[#B45309]">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                <span>
                  <strong className="text-[#3B2F2F]">Exam Tip:</strong> {currentQ.exam_tip}
                </span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  onExplainInTutor({
                    question: currentQ.question,
                    userAnswer: currentSelectedOption
                      ? `${currentSelectedOption}: ${currentQ.options[currentSelectedOption]}`
                      : undefined,
                    correctAnswer: `${currentQ.correct}: ${currentQ.options[currentQ.correct]}`,
                    explanation: currentQ.explanation,
                    topic: currentQ.topic,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#6D5D7A] hover:bg-[#584A63] text-white text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                Explain with AI Tutor
              </button>
            </div>
          </div>
        )}

        {/* Bottom Navigation Buttons */}
        <div className="pt-4 border-t border-[#E8DCC8]/60 flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="px-4 py-2 rounded-xl border border-[#E8DCC8] text-xs font-semibold text-[#7A6A5A] hover:bg-[#FAF6EF] disabled:opacity-40 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={!isAnswered}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#B08D57] to-[#D97706] hover:opacity-95 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>{currentIndex === questions.length - 1 ? 'Finish & Review' : 'Next Question'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
