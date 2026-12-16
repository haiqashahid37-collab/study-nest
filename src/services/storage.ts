import {
  UserProfile,
  StudyMaterial,
  MCQ,
  QuizSession,
  Flashcard,
  MistakeItem,
  TutorChatSession,
  DiaryEntry,
  AppStats,
  mapLevelToNumber,
} from '../types';

const STORAGE_KEYS = {
  USER: 'studynest_user_profile',
  MATERIALS: 'studynest_materials',
  MCQS: 'studynest_mcqs',
  QUIZ_SESSIONS: 'studynest_quiz_sessions',
  FLASHCARDS: 'studynest_flashcards',
  MISTAKES: 'studynest_mistakes',
  CHATS: 'studynest_tutor_chats',
  DIARY: 'studynest_diary_entries',
  SETTINGS: 'studynest_settings',
  SEEDED_FLAG: 'studynest_seeded_v1',
};

const getTodayDateStr = () => new Date().toISOString().split('T')[0];

export const StorageService = {
  // --- USER PROFILE ---
  getUserProfile(): UserProfile | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER);
      if (!data) return null;
      const user: UserProfile = JSON.parse(data);
      // Reset daily chat count if date changed
      const today = getTodayDateStr();
      if (user.lastChatDate !== today) {
        user.dailyChatCount = 0;
        user.lastChatDate = today;
        this.saveUserProfile(user);
      }
      return user;
    } catch (e) {
      console.error('Failed to load user profile', e);
      return null;
    }
  },

  saveUserProfile(profile: UserProfile): void {
    try {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(profile));
    } catch (e) {
      console.error('Failed to save user profile', e);
    }
  },

  createUserProfile(name: string, email?: string): UserProfile {
    const today = getTodayDateStr();
    const newUser: UserProfile = {
      id: 'user_' + Date.now().toString(36),
      name: name.trim() || 'Scholar',
      email: email || '',
      avatarSeed: Math.random().toString(36).substring(7),
      createdAt: new Date().toISOString(),
      dailyChatCount: 0,
      lastChatDate: today,
      dailyLimit: 30,
      studyStreakDays: 1,
      lastActiveDate: today,
    };
    this.saveUserProfile(newUser);
    return newUser;
  },

  updateDailyChatCount(): { allowed: boolean; remaining: number } {
    let user = this.getUserProfile();
    if (!user) {
      user = this.createUserProfile('Scholar');
    }
    const today = getTodayDateStr();
    if (user.lastChatDate !== today) {
      user.dailyChatCount = 0;
      user.lastChatDate = today;
    }

    if (user.dailyChatCount >= user.dailyLimit) {
      return { allowed: false, remaining: 0 };
    }

    user.dailyChatCount += 1;
    this.saveUserProfile(user);
    return {
      allowed: true,
      remaining: Math.max(0, user.dailyLimit - user.dailyChatCount),
    };
  },

  // --- STUDY MATERIALS ---
  getMaterials(): StudyMaterial[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MATERIALS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveMaterial(material: StudyMaterial): void {
    const materials = this.getMaterials();
    const existingIndex = materials.findIndex((m) => m.id === material.id);
    if (existingIndex >= 0) {
      materials[existingIndex] = material;
    } else {
      materials.unshift(material);
    }
    localStorage.setItem(STORAGE_KEYS.MATERIALS, JSON.stringify(materials));
  },

  deleteMaterial(id: string): void {
    const materials = this.getMaterials().filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.MATERIALS, JSON.stringify(materials));

    const mcqs = this.getMCQs().filter((q) => q.materialId !== id);
    localStorage.setItem(STORAGE_KEYS.MCQS, JSON.stringify(mcqs));

    const cards = this.getFlashcards().filter((c) => c.materialId !== id);
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));
  },

  updateMaterialLevelProgress(
    materialId: string,
    levelNum: number,
    scorePercentage: number
  ): { newlyUnlocked: boolean; newLevel: number } {
    const materials = this.getMaterials();
    const mat = materials.find((m) => m.id === materialId);
    if (!mat) return { newlyUnlocked: false, newLevel: 1 };

    if (!mat.levelScores) mat.levelScores = {};
    const existing = mat.levelScores[levelNum] || { highestScore: 0, attempts: 0, lastTaken: '' };
    mat.levelScores[levelNum] = {
      highestScore: Math.max(existing.highestScore, scorePercentage),
      attempts: existing.attempts + 1,
      lastTaken: new Date().toISOString(),
    };

    let newlyUnlocked = false;
    // Scoring 70%+ unlocks next level
    if (scorePercentage >= 70 && mat.unlockedLevel === levelNum && levelNum < 4) {
      mat.unlockedLevel = levelNum + 1;
      newlyUnlocked = true;
    }

    this.saveMaterial(mat);
    return { newlyUnlocked, newLevel: mat.unlockedLevel };
  },

  // --- MCQS ---
  getMCQs(): MCQ[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MCQS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveMCQs(newMcqs: MCQ[]): void {
    const mcqs = this.getMCQs();
    const map = new Map(mcqs.map((m) => [m.id, m]));
    newMcqs.forEach((m) => map.set(m.id, m));
    const merged = Array.from(map.values());
    localStorage.setItem(STORAGE_KEYS.MCQS, JSON.stringify(merged));
  },

  getMCQsForMaterial(materialId: string): MCQ[] {
    return this.getMCQs().filter((m) => m.materialId === materialId);
  },

  deleteMCQ(id: string): void {
    const existing = this.getMCQs();
    const target = existing.find((m) => m.id === id);
    const remaining = existing.filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.MCQS, JSON.stringify(remaining));

    if (target?.materialId) {
      const materials = this.getMaterials();
      const mat = materials.find((m) => m.id === target.materialId);
      if (mat) {
        mat.mcqCount = remaining.filter((q) => q.materialId === mat.id).length;
        this.saveMaterial(mat);
      }
    }
  },

  deleteMCQsForMaterial(materialId: string): void {
    const remaining = this.getMCQs().filter((m) => m.materialId !== materialId);
    localStorage.setItem(STORAGE_KEYS.MCQS, JSON.stringify(remaining));

    const mat = this.getMaterials().find((m) => m.id === materialId);
    if (mat) {
      mat.mcqCount = 0;
      this.saveMaterial(mat);
    }
  },

  // --- QUIZ SESSIONS ---
  getQuizSessions(): QuizSession[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.QUIZ_SESSIONS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveQuizSession(session: QuizSession): void {
    const sessions = this.getQuizSessions();
    sessions.unshift(session);
    localStorage.setItem(STORAGE_KEYS.QUIZ_SESSIONS, JSON.stringify(sessions));

    // Update study streak
    const user = this.getUserProfile();
    if (user) {
      const today = getTodayDateStr();
      if (user.lastActiveDate !== today) {
        user.studyStreakDays = (user.studyStreakDays || 0) + 1;
        user.lastActiveDate = today;
        this.saveUserProfile(user);
      }
    }
  },

  // --- FLASHCARDS ---
  getFlashcards(): Flashcard[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FLASHCARDS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveFlashcards(cards: Flashcard[]): void {
    const existing = this.getFlashcards();
    const map = new Map(existing.map((c) => [c.id, c]));
    cards.forEach((c) => map.set(c.id, c));
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(Array.from(map.values())));
  },

  updateFlashcardStatus(id: string, status: 'learning' | 'mastered'): void {
    const cards = this.getFlashcards();
    const card = cards.find((c) => c.id === id);
    if (card) {
      card.status = status;
      card.reviewCount = (card.reviewCount || 0) + 1;
      card.lastReviewed = new Date().toISOString();
      localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));
    }
  },

  deleteFlashcard(id: string): void {
    const existing = this.getFlashcards();
    const target = existing.find((c) => c.id === id);
    const cards = existing.filter((c) => c.id !== id);
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));

    if (target?.materialId) {
      const mat = this.getMaterials().find((m) => m.id === target.materialId);
      if (mat) {
        mat.flashcardCount = cards.filter((c) => c.materialId === mat.id).length;
        this.saveMaterial(mat);
      }
    }
  },

  deleteFlashcardsForMaterial(materialId: string): void {
    const cards = this.getFlashcards().filter((c) => c.materialId !== materialId);
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));

    const mat = this.getMaterials().find((m) => m.id === materialId);
    if (mat) {
      mat.flashcardCount = 0;
      this.saveMaterial(mat);
    }
  },

  deleteStandaloneFlashcards(materialIds: string[]): void {
    const idSet = new Set(materialIds);
    const cards = this.getFlashcards().filter((c) => idSet.has(c.materialId));
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));
  },

  addSingleFlashcard(card: Flashcard): void {
    const cards = this.getFlashcards();
    cards.unshift(card);
    localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(cards));
  },

  // --- MISTAKE LOG ---
  getMistakes(): MistakeItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MISTAKES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveMistakes(mistakes: MistakeItem[]): void {
    const existing = this.getMistakes();
    const map = new Map(existing.map((m) => [m.id, m]));
    mistakes.forEach((m) => {
      // If already recorded for this question, keep earliest or update retry
      if (!map.has(m.id)) {
        map.set(m.id, m);
      }
    });
    localStorage.setItem(STORAGE_KEYS.MISTAKES, JSON.stringify(Array.from(map.values())));
  },

  markMistakeStatus(id: string, status: 'needs_review' | 'improved'): void {
    const mistakes = this.getMistakes();
    const item = mistakes.find((m) => m.id === id);
    if (item) {
      item.status = status;
      if (status === 'improved') {
        item.improvedAt = new Date().toISOString();
      }
      localStorage.setItem(STORAGE_KEYS.MISTAKES, JSON.stringify(mistakes));
    }
  },

  recordMistakeRetry(mistakeId: string, isCorrect: boolean): void {
    const mistakes = this.getMistakes();
    const item = mistakes.find((m) => m.id === mistakeId);
    if (item) {
      item.retryCount = (item.retryCount || 0) + 1;
      if (isCorrect) {
        item.status = 'improved';
        item.improvedAt = new Date().toISOString();
      }
      localStorage.setItem(STORAGE_KEYS.MISTAKES, JSON.stringify(mistakes));
    }
  },

  deleteMistake(id: string): void {
    const mistakes = this.getMistakes().filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.MISTAKES, JSON.stringify(mistakes));
  },

  // --- TUTOR CHAT SESSIONS ---
  getChatSessions(): TutorChatSession[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CHATS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveChatSession(session: TutorChatSession): void {
    const sessions = this.getChatSessions();
    const index = sessions.findIndex((s) => s.id === session.id);
    if (index >= 0) {
      sessions[index] = session;
    } else {
      sessions.unshift(session);
    }
    localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(sessions));
  },

  deleteChatSession(id: string): void {
    const sessions = this.getChatSessions().filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(sessions));
  },

  // --- DIARY / NOTES ---
  getDiaryEntries(): DiaryEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DIARY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveDiaryEntry(entry: DiaryEntry): void {
    const entries = this.getDiaryEntries();
    const index = entries.findIndex((e) => e.id === entry.id);
    if (index >= 0) {
      entries[index] = entry;
    } else {
      entries.unshift(entry);
    }
    localStorage.setItem(STORAGE_KEYS.DIARY, JSON.stringify(entries));
  },

  deleteDiaryEntry(id: string): void {
    const entries = this.getDiaryEntries().filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.DIARY, JSON.stringify(entries));
  },

  // --- STATS CALCULATION ---
  getStats(): AppStats {
    const quizzes = this.getQuizSessions();
    const mistakes = this.getMistakes();
    const cards = this.getFlashcards();
    const user = this.getUserProfile();

    const quizzesTaken = quizzes.length;
    const avgScore =
      quizzesTaken > 0
        ? Math.round(quizzes.reduce((acc, q) => acc + q.percentage, 0) / quizzesTaken)
        : 0;

    // Level scores breakdown
    const levelScores: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const levelCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };

    quizzes.forEach((q) => {
      const lvlNum = mapLevelToNumber(q.level);

      levelScores[lvlNum] = (levelScores[lvlNum] || 0) + q.percentage;
      levelCounts[lvlNum] = (levelCounts[lvlNum] || 0) + 1;
    });

    Object.keys(levelScores).forEach((k) => {
      const num = Number(k);
      if (levelCounts[num] > 0) {
        levelScores[num] = Math.round(levelScores[num] / levelCounts[num]);
      }
    });

    const mistakesToReview = mistakes.filter((m) => m.status === 'needs_review').length;
    const mistakesImproved = mistakes.filter((m) => m.status === 'improved').length;

    const cardsMastered = cards.filter((c) => c.status === 'mastered').length;
    const cardsLearning = cards.filter((c) => c.status === 'learning').length;

    return {
      quizzesTaken,
      averageScore: avgScore,
      levelScores,
      mistakesToReview,
      mistakesImproved,
      cardsMastered,
      cardsLearning,
      totalCards: cards.length,
      studyStreakDays: user?.studyStreakDays || 1,
    };
  },

  // Export all user data as JSON
  exportAllData(): string {
    const bundle = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      user: this.getUserProfile(),
      materials: this.getMaterials(),
      mcqs: this.getMCQs(),
      quizzes: this.getQuizSessions(),
      flashcards: this.getFlashcards(),
      mistakes: this.getMistakes(),
      chats: this.getChatSessions(),
      diary: this.getDiaryEntries(),
    };
    return JSON.stringify(bundle, null, 2);
  },

  importAllData(jsonStr: string): boolean {
    try {
      const bundle = JSON.parse(jsonStr);
      if (bundle.user) this.saveUserProfile(bundle.user);
      if (Array.isArray(bundle.materials))
        localStorage.setItem(STORAGE_KEYS.MATERIALS, JSON.stringify(bundle.materials));
      if (Array.isArray(bundle.mcqs))
        localStorage.setItem(STORAGE_KEYS.MCQS, JSON.stringify(bundle.mcqs));
      if (Array.isArray(bundle.quizzes))
        localStorage.setItem(STORAGE_KEYS.QUIZ_SESSIONS, JSON.stringify(bundle.quizzes));
      if (Array.isArray(bundle.flashcards))
        localStorage.setItem(STORAGE_KEYS.FLASHCARDS, JSON.stringify(bundle.flashcards));
      if (Array.isArray(bundle.mistakes))
        localStorage.setItem(STORAGE_KEYS.MISTAKES, JSON.stringify(bundle.mistakes));
      if (Array.isArray(bundle.chats))
        localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(bundle.chats));
      if (Array.isArray(bundle.diary))
        localStorage.setItem(STORAGE_KEYS.DIARY, JSON.stringify(bundle.diary));
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  },

  // Seed default sample material and quiz only once when brand new
  seedInitialDataIfEmpty(userName: string): void {
    if (localStorage.getItem(STORAGE_KEYS.SEEDED_FLAG) === 'true' || this.getMaterials().length > 0) {
      localStorage.setItem(STORAGE_KEYS.SEEDED_FLAG, 'true');
      return;
    }
    localStorage.setItem(STORAGE_KEYS.SEEDED_FLAG, 'true');

    const sampleMaterialId = 'mat_bio_cell_resp';
    const sampleMaterial: StudyMaterial = {
      id: sampleMaterialId,
      userId: 'user_default',
      title: 'Cellular Respiration & Bioenergetics (MDCAT High-Yield)',
      fileName: 'cellular_respiration_notes.pdf',
      fileType: 'pdf',
      fileSize: 420000,
      extractedText: `Cellular respiration is a metabolic pathway that breaks down glucose and produces ATP. The stages of cellular respiration include glycolysis, pyruvate oxidation, the citric acid (Krebs) cycle, and oxidative phosphorylation.
Glycolysis occurs in the cytosol/cytoplasm and does not require oxygen (anaerobic). 1 molecule of glucose yields 2 net ATP, 2 NADH, and 2 pyruvate. Substrate-level phosphorylation accounts for the ATP generated in glycolysis.
Pyruvate oxidation occurs across the inner mitochondrial membrane into the mitochondrial matrix. Pyruvate dehydrogenase converts each pyruvate into Acetyl-CoA, releasing 1 CO2 and reducing 1 NAD+ to NADH.
The Citric Acid Cycle occurs in the mitochondrial matrix. Acetyl-CoA (2C) joins Oxaloacetate (4C) to form Citrate (6C). Each turn produces 3 NADH, 1 FADH2, 1 GTP/ATP, and releases 2 CO2. For one glucose molecule (2 turns), the Krebs cycle yields 6 NADH, 2 FADH2, 2 ATP, and 4 CO2.
Oxidative phosphorylation involves the Electron Transport Chain (ETC) in the inner mitochondrial membrane and chemiosmosis via ATP synthase. Protons (H+) are pumped from the matrix into the intermembrane space, creating a proton-motive electrochemical gradient. Oxygen acts as the final electron acceptor, forming water (H2O). Cyanide inhibits Complex IV (cytochrome c oxidase), halting ATP synthesis.
Fermentation occurs under anaerobic conditions to regenerate NAD+ from NADH so that glycolysis can continue producing ATP. In lactic acid fermentation, pyruvate is reduced to lactate. In alcoholic fermentation, pyruvate is converted to acetaldehyde and then ethanol with CO2 release.`,
      summary: 'Comprehensive high-yield notes covering Glycolysis, Krebs Cycle, Electron Transport Chain, Chemiosmosis, and Fermentation.',
      createdAt: new Date().toISOString(),
      unlockedLevel: 2,
      levelScores: {
        1: { highestScore: 85, attempts: 1, lastTaken: new Date().toISOString() },
      },
      mcqCount: 5,
      flashcardCount: 6,
    };

    this.saveMaterial(sampleMaterial);

    const sampleMCQs: MCQ[] = [
      {
        id: 'mcq_1',
        materialId: sampleMaterialId,
        question: 'Under anaerobic conditions, what is the primary biochemical role of fermentation in muscle tissue?',
        type: 'conceptual',
        level: 'Difficult',
        options: {
          A: 'To directly generate additional ATP through oxidative phosphorylation',
          B: 'To regenerate NAD+ from NADH so glycolysis can continue',
          C: 'To oxidize pyruvate completely into carbon dioxide and water',
          D: 'To pump protons across the mitochondrial membrane'
        },
        correct: 'B',
        explanation: 'In the absence of oxygen, the electron transport chain cannot accept electrons from NADH. Fermentation reduces pyruvate to lactate, which oxidizes NADH back into NAD+, allowing glycolysis to continue generating 2 ATP per glucose.',
        why_others_wrong: {
          A: 'Oxidative phosphorylation requires oxygen and does not run during anaerobic fermentation.',
          B: 'This is the correct answer.',
          C: 'Complete oxidation to CO2 and H2O requires the citric acid cycle and oxygen.',
          D: 'Proton pumping occurs in the inner mitochondrial membrane during aerobic respiration.'
        },
        exam_tip: 'Examiners frequently test WHY fermentation happens: it does not yield ATP itself, it rescues NAD+ for glycolysis.',
        topic: 'Anaerobic Fermentation'
      },
      {
        id: 'mcq_2',
        materialId: sampleMaterialId,
        question: 'Which of the following compounds acts as the direct competitive inhibitor of Complex IV (cytochrome c oxidase) in the electron transport chain?',
        type: 'application',
        level: 'Scenario Based',
        options: {
          A: 'Rotenone',
          B: 'Antimycin A',
          C: 'Cyanide',
          D: 'Oligomycin'
        },
        correct: 'C',
        explanation: 'Cyanide irreversibly binds to the iron in cytochrome c oxidase (Complex IV), blocking electron transfer to oxygen and abolishing the proton gradient.',
        why_others_wrong: {
          A: 'Rotenone inhibits Complex I, not Complex IV.',
          B: 'Antimycin A inhibits Complex III.',
          C: 'This is the correct answer.',
          D: 'Oligomycin inhibits ATP synthase (Complex V), not the electron transport complexes.'
        },
        exam_tip: 'Remember the sequence: Complex I (Rotenone), Complex III (Antimycin A), Complex IV (Cyanide/CO).',
        topic: 'ETC Inhibitors'
      },
      {
        id: 'mcq_3',
        materialId: sampleMaterialId,
        question: 'How many total molecules of CO2 are released per single glucose molecule exclusively during the Citric Acid (Krebs) Cycle?',
        type: 'numerical',
        level: 'Easy',
        options: {
          A: '2 CO2',
          B: '4 CO2',
          C: '6 CO2',
          D: '1 CO2'
        },
        correct: 'B',
        explanation: 'Each turn of the Krebs cycle releases 2 CO2. Since 1 glucose produces 2 Acetyl-CoA molecules, 2 turns occur, releasing 4 CO2 in the cycle (the remaining 2 CO2 were released during pyruvate oxidation, giving 6 total).',
        why_others_wrong: {
          A: '2 CO2 is released per turn (per pyruvate), not per glucose.',
          B: 'This is the correct answer.',
          C: '6 CO2 is the total cellular respiration output including pyruvate oxidation.',
          D: '1 CO2 is released during one pyruvate oxidation reaction.'
        },
        exam_tip: 'Read the question carefully: "exclusively during the Citric Acid Cycle" vs "in total respiration".',
        topic: 'Krebs Cycle'
      }
    ];

    this.saveMCQs(sampleMCQs);

    const sampleFlashcards: Flashcard[] = [
      {
        id: 'fc_1',
        userId: 'user_default',
        materialId: sampleMaterialId,
        materialTitle: sampleMaterial.title,
        front: 'What is the net ATP yield of Glycolysis per glucose molecule?',
        back: 'Net 2 ATP (4 ATP produced minus 2 ATP consumed in the preparatory phase) + 2 NADH + 2 Pyruvate.',
        topic: 'Glycolysis',
        tag: 'formula',
        status: 'mastered',
        reviewCount: 3,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fc_2',
        userId: 'user_default',
        materialId: sampleMaterialId,
        materialTitle: sampleMaterial.title,
        front: 'Where does Pyruvate Oxidation take place in eukaryotic cells?',
        back: 'In the mitochondrial matrix (as pyruvate crosses the inner mitochondrial membrane via pyruvate translocase).',
        topic: 'Pyruvate Oxidation',
        tag: 'concept',
        status: 'learning',
        reviewCount: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fc_3',
        userId: 'user_default',
        materialId: sampleMaterialId,
        materialTitle: sampleMaterial.title,
        front: 'What is the immediate source of energy for ATP Synthase?',
        back: 'The proton-motive force (electrochemical H+ gradient) established by pumping protons into the intermembrane space.',
        topic: 'Oxidative Phosphorylation',
        tag: 'concept',
        status: 'mastered',
        reviewCount: 2,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'fc_4',
        userId: 'user_default',
        materialId: sampleMaterialId,
        materialTitle: sampleMaterial.title,
        front: 'Oxaloacetate (4C) + Acetyl-CoA (2C) yields which 6-carbon compound?',
        back: 'Citrate (catalyzed by Citrate Synthase). Mnemonic: "Can I Keep Selling Substances For Money, Officer?" (Citrate, Isocitrate, alpha-Ketoglutarate, Succinyl-CoA, Succinate, Fumarate, Malate, Oxaloacetate)',
        topic: 'Krebs Cycle',
        tag: 'definition',
        status: 'learning',
        reviewCount: 0,
        createdAt: new Date().toISOString(),
      }
    ];

    this.saveFlashcards(sampleFlashcards);

    const sampleDiary: DiaryEntry = {
      id: 'diary_1',
      userId: 'user_default',
      title: 'MDCAT Bio Revision: The Electron Transport Chain traps',
      date: getTodayDateStr(),
      body: `Reviewed Cellular Respiration today with StudyNest!
Key traps to remember:
1. Cyanide blocks Complex IV, not Complex I.
2. Glycolysis ATP is substrate-level phosphorylation; Chemiosmosis is oxidative phosphorylation.
3. Don't confuse CO2 count: 2 CO2 in link reaction + 4 CO2 in Krebs = 6 CO2 total.
Goal for tomorrow: Practice Level 3 case studies on metabolic poisons.`,
      tags: ['Biology', 'MDCAT', 'High-Yield'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.saveDiaryEntry(sampleDiary);
  }
};
