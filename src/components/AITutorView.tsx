import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Layers,
  BookOpen,
  Copy,
  Check,
  RotateCcw,
  BookCheck,
  Lightbulb,
  FileText,
  AlertCircle,
  HelpCircle,
  X,
} from 'lucide-react';
import { StudyMaterial, TutorMessage, TutorChatSession, Flashcard, DiaryEntry } from '../types';
import { StorageService } from '../services/storage';
import { ApiService } from '../services/api';

interface AITutorViewProps {
  materials: StudyMaterial[];
  preloadedContext?: {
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

export const AITutorView: React.FC<AITutorViewProps> = ({
  materials,
  preloadedContext,
  onClearContext,
  onSaveDiaryNote,
  onSaveFlashcard,
}) => {
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    materials[0]?.id || 'all'
  );
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamBuffer, setStreamBuffer] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedDiaryId, setSavedDiaryId] = useState<string | null>(null);
  const [savedCardId, setSavedCardId] = useState<string | null>(null);
  const [remainingChats, setRemainingChats] = useState<number>(30);
  const [dailyLimitExceeded, setDailyLimitExceeded] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Update remaining messages count
  const refreshRemaining = () => {
    const user = StorageService.getUserProfile();
    const limit = user?.dailyLimit || 30;
    const count = user?.dailyChatCount || 0;
    setRemainingChats(Math.max(0, limit - count));
    setDailyLimitExceeded(count >= limit);
  };

  useEffect(() => {
    refreshRemaining();

    // Load recent active chat session if any
    const sessions = StorageService.getChatSessions();
    if (sessions.length > 0) {
      setMessages(sessions[0].messages);
      if (sessions[0].materialId) {
        setSelectedMaterialId(sessions[0].materialId);
      }
    } else {
      // Welcome message from tutor
      setMessages([
        {
          id: 'welcome_msg',
          sender: 'tutor',
          text: `Hello! I'm your StudyNest AI Tutor ☕\n\nI am grounded in your uploaded study notes. Ask me anything, or use the quick chips below to break down tricky concepts, generate memory mnemonics, or test your knowledge step by step!`,
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  }, []);

  // Handle preloaded context from "Explain this" buttons
  useEffect(() => {
    if (preloadedContext) {
      const contextMsg: TutorMessage = {
        id: 'ctx_' + Date.now().toString(36),
        sender: 'user',
        text: `Please explain this question step-by-step:\n\n"${preloadedContext.question}"\n${
          preloadedContext.userAnswer
            ? `My wrong choice was: ${preloadedContext.userAnswer}\n`
            : ''
        }Correct answer: ${preloadedContext.correctAnswer}\n\nWhy is the correct answer right, why is my choice wrong, and what memory trick or trap should I keep in mind?`,
        timestamp: new Date().toISOString(),
        contextQuestion: preloadedContext,
      };

      setMessages((prev) => [...prev, contextMsg]);
      sendMessageWithContent(contextMsg.text, [...messages, contextMsg], preloadedContext);

      if (onClearContext) onClearContext();
    }
  }, [preloadedContext]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamBuffer]);

  const activeMaterial = materials.find((m) => m.id === selectedMaterialId);

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = customPrompt || inputText.trim();
    if (!textToSend || isStreaming) return;

    // Check daily limit
    const limitCheck = StorageService.updateDailyChatCount();
    refreshRemaining();

    if (!limitCheck.allowed) {
      setDailyLimitExceeded(true);
      return;
    }

    const userMsg: TutorMessage = {
      id: 'msg_' + Date.now().toString(36),
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toISOString(),
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInputText('');

    await sendMessageWithContent(textToSend, newHistory);
  };

  const sendMessageWithContent = async (
    prompt: string,
    history: TutorMessage[],
    ctx?: any
  ) => {
    setIsStreaming(true);
    setStreamBuffer('');

    let accumulatedText = '';

    await ApiService.streamChatTutor(
      {
        messages: history,
        materialText: activeMaterial?.extractedText || '',
        materialTitle: activeMaterial?.title || 'Study Material',
        contextQuestion: ctx,
      },
      (chunk) => {
        accumulatedText += chunk;
        setStreamBuffer(accumulatedText);
      },
      (error) => {
        accumulatedText += `\n\n[Tutor Note: ${error}]`;
        setStreamBuffer(accumulatedText);
      }
    );

    const tutorMsg: TutorMessage = {
      id: 'tutor_' + Date.now().toString(36),
      sender: 'tutor',
      text: accumulatedText || 'Could not retrieve response from tutor.',
      timestamp: new Date().toISOString(),
    };

    const finalizedMessages = [...history, tutorMsg];
    setMessages(finalizedMessages);
    setStreamBuffer('');
    setIsStreaming(false);

    // Save session
    const session: TutorChatSession = {
      id: 'chat_session_active',
      userId: 'user_active',
      materialId: selectedMaterialId !== 'all' ? selectedMaterialId : undefined,
      materialTitle: activeMaterial?.title,
      title: activeMaterial?.title ? `Chat on ${activeMaterial.title}` : 'General Tutor Chat',
      messages: finalizedMessages,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveChatSession(session);
  };

  const handleNewChat = () => {
    setMessages([
      {
        id: 'new_welcome',
        sender: 'tutor',
        text: `Starting a fresh tutoring session! What topic from ${
          activeMaterial?.title || 'your materials'
        } would you like to explore?`,
        timestamp: new Date().toISOString(),
      },
    ]);
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveToDiary = (msg: TutorMessage) => {
    const entry: DiaryEntry = {
      id: 'diary_from_tutor_' + Date.now().toString(36),
      userId: 'user_active',
      title: `Tutor Note: ${activeMaterial?.title || 'Exam Concept'}`,
      date: new Date().toISOString().split('T')[0],
      body: msg.text,
      tags: ['AI Tutor', activeMaterial?.title ? 'Material Note' : 'Revision'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    StorageService.saveDiaryEntry(entry);
    onSaveDiaryNote(entry);
    setSavedDiaryId(msg.id);
    setTimeout(() => setSavedDiaryId(null), 2000);
  };

  const handleMakeFlashcard = (msg: TutorMessage) => {
    // Extract first line as question, rest as back
    const lines = msg.text.split('\n').filter((l) => l.trim().length > 0);
    const front = lines[0] || 'Core Concept';
    const back = lines.slice(1).join('\n') || msg.text;

    const card: Flashcard = {
      id: 'fc_from_tutor_' + Date.now().toString(36),
      userId: 'user_active',
      materialId: selectedMaterialId !== 'all' ? selectedMaterialId : 'general',
      materialTitle: activeMaterial?.title || 'AI Tutor Note',
      front,
      back,
      topic: activeMaterial?.title || 'Tutor Concept',
      tag: 'concept',
      status: 'learning',
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };

    StorageService.addSingleFlashcard(card);
    onSaveFlashcard(card);
    setSavedCardId(msg.id);
    setTimeout(() => setSavedCardId(null), 2000);
  };

  // Quick Action Chips from Section 6
  const quickChips = [
    'Explain simply',
    'Give me a memory trick',
    'Make 5 more MCQs on this topic',
    'Make flashcards from this',
    'Quiz me on this material',
  ];

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100vh-8rem)] min-h-[550px] pb-6">
      {/* Top Header & Material Selection */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-white via-[#FFFDF9] to-[#F1EDF5]/60 border border-[#E8DCC8] shadow-xs flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6D5D7A] to-[#52455D] text-white flex items-center justify-center shadow-xs">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif-heading font-bold text-base text-[#3B2F2F]">
              AI Exam Tutor
            </h2>
            <p className="text-xs text-[#7A6A5A]">
              Grounded exclusively in your uploaded material
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Material Selector */}
          <select
            value={selectedMaterialId}
            onChange={(e) => setSelectedMaterialId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] focus:outline-none focus:ring-1 focus:ring-[#6D5D7A]"
          >
            <option value="all">General Study Help (No Material)</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>

          {/* Daily Limit Badge */}
          <div
            className={`px-3 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
              dailyLimitExceeded
                ? 'bg-[#F9EEEE] text-[#9E4C4C] border-[#9E4C4C]/40'
                : 'bg-[#EBF3ED] text-[#4E7A58] border-[#4E7A58]/25'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{remainingChats} left today</span>
          </div>

          <button
            onClick={handleNewChat}
            className="p-1.5 rounded-xl border border-[#E8DCC8] hover:bg-[#FAF6EF] text-[#7A6A5A] hover:text-[#3B2F2F] transition-all cursor-pointer"
            title="Start New Chat"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto rounded-2xl bg-white border border-[#E8DCC8] p-4 sm:p-6 shadow-xs space-y-4">
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} animate-in fade-in duration-200`}
            >
              {/* Context Question Banner if this message was an "Explain this" */}
              {msg.contextQuestion && (
                <div className="max-w-xl mb-2 p-3 rounded-xl bg-[#FAF6EF] border border-[#E8DCC8] text-xs text-[#7A6A5A] space-y-1">
                  <span className="font-bold text-[#B08D57] block">
                    Reviewing Question Context:
                  </span>
                  <p className="font-medium text-[#3B2F2F]">
                    {msg.contextQuestion.question}
                  </p>
                </div>
              )}

              {/* Message Bubble */}
              <div
                className={`max-w-xl sm:max-w-2xl p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                  isUser
                    ? 'bg-gradient-to-br from-[#B08D57] to-[#9B7743] text-white shadow-2xs rounded-tr-xs'
                    : 'bg-[#FFFDF9] border border-[#E8DCC8] text-[#3B2F2F] shadow-xs rounded-tl-xs'
                }`}
              >
                <div className="whitespace-pre-line">{msg.text}</div>

                {/* Actions on Tutor Replies */}
                {!isUser && (
                  <div className="mt-3 pt-2.5 border-t border-[#E8DCC8]/60 flex items-center justify-end gap-2 text-[11px] text-[#7A6A5A]">
                    <button
                      onClick={() => handleCopyText(msg.text, msg.id)}
                      className="p-1 hover:text-[#3B2F2F] transition-colors flex items-center gap-1 cursor-pointer"
                      title="Copy response"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#4E7A58]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>

                    <span>•</span>

                    <button
                      onClick={() => handleSaveToDiary(msg)}
                      className="p-1 hover:text-[#B08D57] transition-colors flex items-center gap-1 cursor-pointer"
                      title="Save note to Study Diary"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {savedDiaryId === msg.id ? 'Saved to Diary!' : 'Save to Diary'}
                    </button>

                    <span>•</span>

                    <button
                      onClick={() => handleMakeFlashcard(msg)}
                      className="p-1 hover:text-[#B08D57] transition-colors flex items-center gap-1 cursor-pointer"
                      title="Turn this note into a flashcard"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {savedCardId === msg.id ? 'Card Created!' : 'Make Flashcard'}
                    </button>
                  </div>
                )}
              </div>

              <span className="text-[10px] text-[#7A6A5A]/70 mt-1 px-1">
                {new Date(msg.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          );
        })}

        {/* Streaming Bubble */}
        {isStreaming && (
          <div className="flex flex-col items-start animate-in fade-in duration-150">
            <div className="max-w-xl sm:max-w-2xl p-4 rounded-2xl bg-white border border-[#B08D57]/40 text-[#3B2F2F] shadow-xs rounded-tl-xs text-xs sm:text-sm leading-relaxed">
              {streamBuffer ? (
                <>
                  <div className="whitespace-pre-line inline">{streamBuffer}</div>
                  <span className="inline-block w-2 h-4 bg-[#B08D57] ml-1 animate-pulse align-middle" />
                </>
              ) : (
                <div className="flex items-center gap-2 text-[#7A6A5A] text-xs">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B08D57] animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B08D57] animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B08D57] animate-bounce" />
                  </span>
                  <span>Reading your material...</span>
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Action Chips from Section 6 */}
      <div className="py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {quickChips.map((chip, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(chip)}
            disabled={isStreaming || dailyLimitExceeded}
            className="px-3.5 py-1.5 rounded-full bg-white border border-[#E8DCC8] hover:border-[#6D5D7A] hover:bg-[#F1EDF5] hover:text-[#6D5D7A] text-xs font-semibold text-[#3B2F2F] transition-all whitespace-nowrap shadow-2xs cursor-pointer shrink-0 disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="relative"
      >
        <textarea
          rows={2}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          placeholder={
            dailyLimitExceeded
              ? 'Daily message limit reached. Resets at midnight.'
              : `Ask AI Tutor about ${activeMaterial?.title || 'your materials'}...`
          }
          disabled={dailyLimitExceeded}
          className="w-full pl-4 pr-14 py-3 rounded-2xl bg-white border border-[#E8DCC8] text-[#3B2F2F] placeholder-[#7A6A5A]/60 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#6D5D7A]/30 focus:border-[#6D5D7A] shadow-xs resize-none"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isStreaming || dailyLimitExceeded}
          className="absolute right-3 bottom-3 p-2.5 rounded-xl bg-gradient-to-r from-[#6D5D7A] to-[#52455D] hover:opacity-95 disabled:opacity-40 text-white shadow-2xs transition-all cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
