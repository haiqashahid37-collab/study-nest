/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { Sidebar, NavTab } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { Dashboard } from './components/Dashboard';
import {
  UploadView,
  GenerationMode,
  GenerationRequest,
  BackgroundGenerationJob,
} from './components/UploadView';
import { SavedLibraryView } from './components/SavedLibraryView';
import { QuizView } from './components/QuizView';
import { FlashcardsView } from './components/FlashcardsView';
import { MistakesView } from './components/MistakesView';
import { AITutorView } from './components/AITutorView';
import { DiaryView } from './components/DiaryView';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { StorageService } from './services/storage';
import { ApiService } from './services/api';
import {
  UserProfile,
  StudyMaterial,
  MCQ,
  Flashcard,
  QuizSession,
  AppStats,
  mapLevelToNumber,
  normalizeLevelLabel,
} from './types';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const activeTabRef = useRef<NavTab>('dashboard');

  // Materials & Active Quiz State
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [recentQuizzes, setRecentQuizzes] = useState<QuizSession[]>([]);
  const [stats, setStats] = useState<AppStats>({
    quizzesTaken: 0,
    averageScore: 0,
    levelScores: { 1: 0, 2: 0, 3: 0, 4: 0 },
    mistakesToReview: 0,
    mistakesImproved: 0,
    cardsMastered: 0,
    cardsLearning: 0,
    totalCards: 0,
    studyStreakDays: 1,
  });

  // Active Quiz In-Progress Session
  const [activeQuizState, setActiveQuizState] = useState<{
    questions: MCQ[];
    material?: StudyMaterial;
    level: string;
    examType: string;
    isRetryMistakes?: boolean;
  } | null>(null);
  const activeQuizRef = useRef<boolean>(false);

  // Selected Deck ID for Flashcards
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [uploadInitialMode, setUploadInitialMode] = useState<GenerationMode>('both');

  // Background Generation Job (persists across all tab switches)
  const [generationJob, setGenerationJob] = useState<BackgroundGenerationJob | null>(null);

  // AI Tutor Context Question Shortcut
  const [tutorContextQuestion, setTutorContextQuestion] = useState<{
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  } | null>(null);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeQuizRef.current = Boolean(activeQuizState);
  }, [activeQuizState]);

  // Refresh data from storage
  const refreshAppData = () => {
    const currentUser = StorageService.getUserProfile();
    if (!currentUser) {
      setShowOnboarding(true);
    } else {
      setUser(currentUser);
      StorageService.seedInitialDataIfEmpty(currentUser.name);
    }

    setMaterials(StorageService.getMaterials());
    setRecentQuizzes(StorageService.getQuizSessions());
    setStats(StorageService.getStats());
  };

  useEffect(() => {
    refreshAppData();
  }, []);

  const handleSaveOnboardingName = (name: string) => {
    const newUser = StorageService.createUserProfile(name);
    setUser(newUser);
    StorageService.seedInitialDataIfEmpty(name);
    setShowOnboarding(false);
    refreshAppData();
  };

  const handleMCQsGenerated = (mcqs: MCQ[], material: StudyMaterial) => {
    setActiveQuizState({
      questions: mcqs,
      material,
      level: normalizeLevelLabel(mcqs[0]?.level || 'Easy'),
      examType: 'Exam Practice',
      isRetryMistakes: false,
    });
    refreshAppData();
  };

  const handleStartBackgroundGeneration = async (req: GenerationRequest) => {
    const jobId = 'job_' + Date.now().toString(36);
    const hasFiles = req.files.length > 0;

    setGenerationJob({
      id: jobId,
      title: req.title,
      mode: req.generationMode,
      status: hasFiles ? 'extracting' : 'generating',
      progressMsg: hasFiles
        ? req.files.length > 1
          ? `Reading ${req.files.length} photos and extracting study notes...`
          : 'Reading your document and extracting key facts...'
        : req.generationMode === 'both'
        ? `Generating ${req.numQuestions} ${req.level} MCQs & ${req.numFlashcards} flashcards...`
        : req.generationMode === 'flashcards'
        ? `Generating ${req.numFlashcards} flashcards...`
        : `Generating ${req.numQuestions} ${req.level} MCQs...`,
      progressPct: hasFiles ? 32 : 55,
    });

    try {
      let extractedContent = req.pastedText;
      let summaryText = 'Comprehensive study material ready for exam-quality quiz generation.';

      if (hasFiles) {
        try {
          const extracted = await ApiService.extractContent({
            files: req.files,
            fileName: req.fileName,
          });
          if (extracted.extractedText) {
            extractedContent = extracted.extractedText;
            summaryText = extracted.summary || summaryText;
          }
        } catch (e) {
          console.warn('Extraction fallback to direct multimodal generation:', e);
        }
      }

      const wantMCQs = req.generationMode === 'mcqs' || req.generationMode === 'both';
      const wantFlashcards =
        req.generationMode === 'flashcards' || req.generationMode === 'both';

      const materialId = 'mat_' + Date.now().toString(36);
      const newMaterial: StudyMaterial = {
        id: materialId,
        userId: 'user_active',
        title: req.title,
        fileName: req.fileName,
        fileType: req.fileType,
        fileSize: req.fileSize,
        previewUrl: req.previewUrl,
        extractedText: extractedContent || req.pastedText || req.fileName,
        summary: summaryText,
        createdAt: new Date().toISOString(),
        unlockedLevel: 1,
        levelScores: {},
        mcqCount: wantMCQs ? req.numQuestions : 0,
        flashcardCount: wantFlashcards ? req.numFlashcards : 0,
      };

      setGenerationJob((prev) =>
        prev && prev.id === jobId
          ? {
              ...prev,
              status: 'generating',
              progressMsg:
                req.generationMode === 'both'
                  ? `Generating ${req.numQuestions} ${req.level} MCQs & ${req.numFlashcards} flashcards...`
                  : req.generationMode === 'flashcards'
                  ? `Generating ${req.numFlashcards} active-recall flashcards...`
                  : `Generating ${req.numQuestions} ${req.level} MCQs...`,
              progressPct: 72,
            }
          : prev
      );

      const hasRichText = Boolean(extractedContent && extractedContent.trim().length >= 40);
      const fallbackFiles = hasRichText ? undefined : req.files;

      const [generatedMCQs, generatedFlashcards] = await Promise.all([
        wantMCQs
          ? ApiService.generateMCQs({
              materialText: hasRichText ? extractedContent : '',
              materialId,
              numQuestions: req.numQuestions,
              level: req.level,
              examType: req.examStyle,
              topicFocus: req.topicFocus,
              files: fallbackFiles,
            })
          : Promise.resolve([] as MCQ[]),
        wantFlashcards
          ? ApiService.generateFlashcards({
              materialText: hasRichText ? extractedContent : '',
              materialId,
              materialTitle: newMaterial.title,
              count: req.numFlashcards,
              topicFocus: req.topicFocus,
              files: fallbackFiles,
            })
          : Promise.resolve([] as Flashcard[]),
      ]);

      if (wantMCQs && (!generatedMCQs || generatedMCQs.length === 0)) {
        throw new Error(
          'AI was unable to generate questions from this content. Please verify clarity or try another excerpt.'
        );
      }

      if (wantFlashcards && (!generatedFlashcards || generatedFlashcards.length === 0) && !wantMCQs) {
        throw new Error(
          'AI was unable to generate flashcards from this content. Please verify document contents.'
        );
      }

      if (generatedMCQs.length > 0) {
        StorageService.saveMCQs(generatedMCQs);
      }
      if (generatedFlashcards.length > 0) {
        StorageService.saveFlashcards(generatedFlashcards);
      }
      newMaterial.mcqCount = generatedMCQs.length;
      newMaterial.flashcardCount = generatedFlashcards.length;

      StorageService.saveMaterial(newMaterial);
      refreshAppData();

      setGenerationJob({
        id: jobId,
        title: newMaterial.title,
        mode: req.generationMode,
        status: 'completed',
        progressMsg: 'Study pack ready!',
        progressPct: 100,
        material: newMaterial,
        mcqs: generatedMCQs,
      });

      // If user is still waiting on the Upload tab (and not in an active quiz), open results right away
      if (activeTabRef.current === 'upload' && !activeQuizRef.current) {
        if (req.generationMode === 'flashcards') {
          setSelectedDeckId(newMaterial.id);
          setActiveTab('flashcards');
        } else if (generatedMCQs.length > 0) {
          handleMCQsGenerated(generatedMCQs, newMaterial);
        }
      }
    } catch (err: any) {
      console.error('Background generation failed:', err);
      setGenerationJob({
        id: jobId,
        title: req.title,
        mode: req.generationMode,
        status: 'error',
        progressMsg: 'Generation failed',
        progressPct: 0,
        errorMsg: err?.message || 'Generation failed. Please try again.',
      });
    }
  };

  const handleStartMaterialQuiz = (material: StudyMaterial, specificLevel?: string) => {
    const allMcqs = StorageService.getMCQsForMaterial(material.id);
    const defaultTierNames = ['Easy', 'Difficult', 'Hard', 'Scenario Based'];
    const targetLevel =
      specificLevel || defaultTierNames[(material.unlockedLevel || 1) - 1] || 'Easy';
    const targetNum = mapLevelToNumber(targetLevel);

    let filtered = allMcqs.filter((m) => mapLevelToNumber(m.level) === targetNum);
    if (filtered.length === 0) {
      filtered = allMcqs;
    }

    if (filtered.length === 0) {
      setActiveTab('upload');
      return;
    }

    setActiveQuizState({
      questions: filtered,
      material,
      level: normalizeLevelLabel(targetLevel),
      examType: 'Practice Quiz',
      isRetryMistakes: false,
    });
  };

  const handleStartMistakesRetryQuiz = (failedQuestions: MCQ[]) => {
    setActiveQuizState({
      questions: failedQuestions,
      level: 'Retry Mistakes',
      examType: 'Mistake Mastery Quiz',
      isRetryMistakes: true,
    });
  };

  const handleOpenDeck = (materialId: string) => {
    setSelectedDeckId(materialId);
    setActiveTab('flashcards');
  };

  const handleExplainInTutor = (ctx: {
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  }) => {
    setTutorContextQuestion(ctx);
    setActiveTab('tutor');
  };

  const isJobRunning =
    generationJob?.status === 'extracting' || generationJob?.status === 'generating';
  const showCrossTabBanner =
    generationJob && !activeQuizState && activeTab !== 'upload';

  return (
    <div className="min-h-screen bg-[#FAF6EF] text-[#3B2F2F] flex flex-col lg:flex-row antialiased">
      {/* Desktop Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveQuizState(null);
          if (tab === 'upload') setUploadInitialMode('both');
          setActiveTab(tab);
        }}
        user={user}
        mistakeCount={stats.mistakesToReview}
        remainingChats={Math.max(0, (user?.dailyLimit || 30) - (user?.dailyChatCount || 0))}
        isGenerating={isJobRunning}
        onOpenSettings={() => setShowSettings(true)}
      />

      {/* Mobile Top Header & Bottom Navigation */}
      <MobileNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveQuizState(null);
          if (tab === 'upload') setUploadInitialMode('both');
          setActiveTab(tab);
        }}
        user={user}
        mistakeCount={stats.mistakesToReview}
        isGenerating={isJobRunning}
        onOpenSettings={() => setShowSettings(true)}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        {/* Background Generation Live Status Banner across other tabs */}
        {showCrossTabBanner && (
          <div className="max-w-4xl mx-auto mb-5">
            {generationJob.status === 'error' ? (
              <div className="p-3.5 rounded-2xl bg-[#F9EEEE] border border-[#9E4C4C]/30 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-medium text-[#9E4C4C]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{generationJob.title}:</strong> {generationJob.errorMsg}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('upload')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] cursor-pointer"
                  >
                    Open Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setGenerationJob(null)}
                    className="p-1 text-[#9E4C4C] hover:bg-white/60 rounded-lg cursor-pointer"
                    aria-label="Dismiss error"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : generationJob.status === 'completed' && generationJob.material ? (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#EBF3ED] to-[#FEF7E6] border border-[#4E7A58]/35 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#3B2F2F]">
                  <CheckCircle2 className="w-4 h-4 text-[#4E7A58] shrink-0" />
                  <span>
                    Study pack ready for <strong>{generationJob.material.title}</strong>!
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {generationJob.mcqs && generationJob.mcqs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        handleMCQsGenerated(generationJob.mcqs!, generationJob.material!);
                        setGenerationJob(null);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold cursor-pointer"
                    >
                      Start Quiz ({generationJob.mcqs.length} Qs)
                    </button>
                  )}
                  {generationJob.material.flashcardCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        handleOpenDeck(generationJob.material!.id);
                        setGenerationJob(null);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#4E7A58] hover:bg-[#3F6648] text-white text-xs font-semibold cursor-pointer"
                    >
                      View Cards ({generationJob.material.flashcardCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setGenerationJob(null)}
                    className="p-1 text-[#7A6A5A] hover:text-[#3B2F2F] rounded-lg cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-white border border-[#E8DCC8] shadow-xs space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[#3B2F2F]">
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 text-[#D97706] animate-spin shrink-0" />
                    <span>{generationJob.progressMsg}</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#7A6A5A] whitespace-nowrap">
                    {generationJob.progressPct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#FAF6EF] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#D97706] via-[#B08D57] to-[#4E7A58] transition-all duration-300 rounded-full"
                    style={{ width: `${generationJob.progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Quiz View overrides other tabs when quiz in progress */}
        {activeQuizState ? (
          <QuizView
            questions={activeQuizState.questions}
            material={activeQuizState.material}
            level={activeQuizState.level}
            examType={activeQuizState.examType}
            isRetryMistakes={activeQuizState.isRetryMistakes}
            onExplainInTutor={handleExplainInTutor}
            onFinishQuiz={() => {
              setActiveQuizState(null);
              refreshAppData();
              setActiveTab('dashboard');
            }}
            onRetryMistakesOnly={(failed) => {
              handleStartMistakesRetryQuiz(failed);
            }}
          />
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <Dashboard
                user={user}
                stats={stats}
                materials={materials}
                recentQuizzes={recentQuizzes}
                onNavigate={(tab) => setActiveTab(tab)}
                onStartQuiz={(mat, lvl) => handleStartMaterialQuiz(mat, lvl)}
                onOpenDeck={handleOpenDeck}
              />
            )}

            {activeTab === 'upload' && (
              <UploadView
                key={uploadInitialMode}
                initialGenerationMode={uploadInitialMode}
                activeJob={generationJob}
                onStartGeneration={handleStartBackgroundGeneration}
                onOpenGeneratedQuiz={(mcqs, mat) => {
                  handleMCQsGenerated(mcqs, mat);
                  setGenerationJob(null);
                }}
                onOpenGeneratedFlashcards={(mat) => {
                  handleOpenDeck(mat.id);
                  setGenerationJob(null);
                }}
                onDismissJob={() => setGenerationJob(null)}
              />
            )}

            {activeTab === 'library' && (
              <SavedLibraryView
                materials={materials}
                onStartQuiz={(questions, material, level) => {
                  setActiveQuizState({
                    questions,
                    material,
                    level,
                    examType: 'Saved Practice',
                    isRetryMistakes: false,
                  });
                }}
                onOpenFlashcardDeck={handleOpenDeck}
                onOpenUpload={() => {
                  setUploadInitialMode('both');
                  setActiveTab('upload');
                }}
                onMaterialDeleted={() => refreshAppData()}
              />
            )}

            {activeTab === 'flashcards' && (
              <FlashcardsView
                initialMaterialId={selectedDeckId}
                materials={materials}
                onOpenUpload={() => {
                  setUploadInitialMode('flashcards');
                  setActiveTab('upload');
                }}
                onCardsChanged={() => refreshAppData()}
              />
            )}

            {activeTab === 'mistakes' && (
              <MistakesView
                onRetryMistakes={handleStartMistakesRetryQuiz}
                onExplainInTutor={handleExplainInTutor}
              />
            )}

            {activeTab === 'tutor' && (
              <AITutorView
                materials={materials}
                preloadedContext={tutorContextQuestion}
                onClearContext={() => setTutorContextQuestion(null)}
                onSaveDiaryNote={() => refreshAppData()}
                onSaveFlashcard={() => refreshAppData()}
              />
            )}

            {activeTab === 'diary' && <DiaryView />}
          </>
        )}
      </main>

      {/* First-time Onboarding: "What should StudyNest call you?" */}
      <OnboardingModal
        isOpen={showOnboarding}
        onSaveName={handleSaveOnboardingName}
      />

      {/* Settings & Profile Modal */}
      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        user={user}
        onUpdateUser={(updated) => {
          setUser(updated);
          refreshAppData();
        }}
        onDataReset={() => {
          setUser(null);
          setShowOnboarding(true);
          refreshAppData();
        }}
      />
    </div>
  );
}
