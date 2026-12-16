import React, { useState } from 'react';
import { Bot, X, MessageSquare } from 'lucide-react';
import { AITutorView } from './AITutorView';
import { StudyMaterial, Flashcard, DiaryEntry } from '../types';

interface FloatingAITutorProps {
  materials: StudyMaterial[];
  contextQuestion?: {
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  } | null;
  onClearContext?: () => void;
  onSaveDiaryNote: (note: DiaryEntry) => void;
  onSaveFlashcard: (card: Flashcard) => void;
}

export const FloatingAITutor: React.FC<FloatingAITutorProps> = ({
  materials,
  contextQuestion,
  onClearContext,
  onSaveDiaryNote,
  onSaveFlashcard,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  // Auto-open when context question is provided
  React.useEffect(() => {
    if (contextQuestion) {
      setIsOpen(true);
    }
  }, [contextQuestion]);

  return (
    <>
      {/* Floating Action Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-20 lg:bottom-8 right-6 z-40 px-4 py-3 rounded-full bg-[#B08D57] hover:bg-[#8F6F3E] text-white shadow-lg flex items-center gap-2.5 transition-all transform hover:scale-105 cursor-pointer border border-[#FAF6EF]"
          title="Open AI Tutor"
        >
          <Bot className="w-5 h-5" />
          <span className="text-xs font-bold tracking-wide">Ask AI Tutor</span>
          {contextQuestion && (
            <span className="w-2.5 h-2.5 rounded-full bg-[#4E7A58] animate-ping" />
          )}
        </button>
      )}

      {/* Floating Modal / Slide-out Panel */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center lg:justify-end lg:items-end p-2 sm:p-6 bg-black/30 backdrop-blur-xs">
          <div className="bg-[#FAF6EF] border border-[#E8DCC8] rounded-3xl shadow-2xl w-full max-w-2xl h-[92vh] max-h-[720px] flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-[#E8DCC8]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#B08D57]/20 text-[#B08D57] flex items-center justify-center font-bold">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif-heading font-bold text-sm text-[#3B2F2F]">
                    StudyNest AI Tutor
                  </h3>
                  <p className="text-[11px] text-[#7A6A5A]">Step-by-step exam explanations</p>
                </div>
              </div>

              <button
                onClick={() => {
                  setIsOpen(false);
                  if (onClearContext) onClearContext();
                }}
                className="p-1.5 rounded-xl hover:bg-[#FAF6EF] text-[#7A6A5A] hover:text-[#3B2F2F] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="flex-1 p-4 overflow-hidden">
              <AITutorView
                materials={materials}
                preloadedContext={contextQuestion}
                onClearContext={onClearContext}
                onSaveDiaryNote={onSaveDiaryNote}
                onSaveFlashcard={onSaveFlashcard}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
