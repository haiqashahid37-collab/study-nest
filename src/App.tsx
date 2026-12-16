/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sidebar, NavTab } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { Dashboard } from './components/Dashboard';
import { UploadView, GenerationMode } from './components/UploadView';
import { SavedLibraryView } from './components/SavedLibraryView';
import { QuizView } from './components/QuizView';
import { FlashcardsView } from './components/FlashcardsView';
import { MistakesView } from './components/MistakesView';
import { AITutorView } from './components/AITutorView';
import { DiaryView } from './components/DiaryView';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { StorageService } from './services/storage';
import {
  UserProfile,
  StudyMaterial,
  MCQ,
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

  // Selected Deck ID for Flashcards
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [uploadInitialMode, setUploadInitialMode] = useState<GenerationMode>('both');

  // AI Tutor Context Question Shortcut
  const [tutorContextQuestion, setTutorContextQuestion] = useState<{
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  } | null>(null);

  // Refresh data from storage
  const refreshAppData = () => {
    let currentUser = StorageService.getUserProfile();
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
    // Launch directly into Quiz Mode
    setActiveQuizState({
      questions: mcqs,
      material,
      level: normalizeLevelLabel(mcqs[0]?.level || 'Easy'),
      examType: 'Exam Practice',
      isRetryMistakes: false,
    });
    refreshAppData();
  };

  const handleStartMaterialQuiz = (material: StudyMaterial, specificLevel?: string) => {
    const allMcqs = StorageService.getMCQsForMaterial(material.id);
    const defaultTierNames = ['Easy', 'Difficult', 'Hard', 'Scenario Based'];
    const targetLevel = specificLevel || defaultTierNames[(material.unlockedLevel || 1) - 1] || 'Easy';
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
        onOpenSettings={() => setShowSettings(true)}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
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
                onMCQsGenerated={handleMCQsGenerated}
                onFlashcardsGenerated={(material) => {
                  refreshAppData();
                  setSelectedDeckId(material.id);
                  setActiveTab('flashcards');
                }}
                onMaterialCreated={() => refreshAppData()}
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
