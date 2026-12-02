/**
 * Chapter & Daily Quest Progression Service
 * Implements 5 questions per chapter with diverse game modes:
 * - Match Word (Matching)
 * - Guess Word / Letter Assembly (Scramble)
 * - Vocabulary Quiz (Multiple Choice)
 * - Picture Guessing (Picture ID)
 * Supports all users (Learners & Educators) starting from scratch with empty baseline!
 */

import { COMPREHENSIVE_VOCABULARY } from './vocabData';
import { VocabularyItem } from './store';

export type QuestQuestionType = 'matching' | 'scramble' | 'quiz' | 'picture';

export interface QuestQuestion {
  questionNumber: number; // 1 to 5
  type: QuestQuestionType;
  title: string;
  prompt: string;
  vocab: VocabularyItem;
  // Payload for specific question types
  matchingPairs?: { left: string; right: string }[];
  scrambleTiles?: string[];
  originalWord?: string;
  quizOptions?: string[];
  correctIndex?: number;
  pictureUrl?: string;
}

export interface QuestChapter {
  chapterId: number;
  unitTitle: string;
  chapterTitle: string;
  description: string;
  themeColor: string;
  questions: QuestQuestion[];
}

export interface UserQuestProgress {
  userId: string;
  completedChapters: number[]; // e.g. [1, 2]
  currentChapterId: number;    // e.g. 1
  currentQuestionIndex: number;// 0 to 4 (5 questions)
  totalScore: number;
  streakDays: number;
  lastPlayedDate: string;
}

export class QuestService {
  private static readonly STORAGE_KEY = 'daki_quest_user_progress';

  /**
   * Generates 5 structured questions for a given chapter
   */
  public static getChapter(chapterId: number): QuestChapter {
    // 5 curated chapters with 5 questions each - M3 Expressive Palette
    const chaptersMeta = [
      {
        id: 1,
        unit: 'UNIT 1 · OTOMOTIF DASAR',
        title: 'Komponen Mesin & Pengapian',
        desc: 'Kuasai 5 kosakata esensial mesin, busi, dan sistem pembakaran dengan aneka mode permainan.',
        color: '#006A6A' // M3 Deep Teal Primary
      },
      {
        id: 2,
        unit: 'UNIT 2 · SISTEM BAHAN BAKAR & ALIRAN',
        title: 'Karburator, Piston & Injeksi',
        desc: 'Pelajari mekanisme suplai bahan bakar dan torak silinder dengan tantangan variatif.',
        color: '#156C3B' // M3 Expressive Forest Emerald
      },
      {
        id: 3,
        unit: 'UNIT 3 · TRANSMISI & MEKANIKAL',
        title: 'Gears, Rantai & Kopling',
        desc: 'Pahami transmisi tenaga dan perputaran mesin dengan 5 level interaktif.',
        color: '#0284C7' // M3 Expressive Sapphire
      },
      {
        id: 4,
        unit: 'UNIT 4 · PERALATAN BENGKEL PRESISI',
        title: 'Jangka Sorong, Kunci Momen & Las',
        desc: 'Uji kemampuan identifikasi alat ukur presisi dan perkakas bengkel.',
        color: '#4B607C' // M3 Expressive Slate Indigo
      },
      {
        id: 5,
        unit: 'UNIT 5 · KELISTRIKAN & DIAGNOSIS',
        title: 'Multimeter, Aki & Sensor',
        desc: 'Selesaikan tantangan kelistrikan dan pembacaan kode gangguan kendaraan.',
        color: '#9C4300' // M3 Expressive Warm Amber
      }
    ];

    const meta = chaptersMeta.find(c => c.id === chapterId) || chaptersMeta[0];

    // Select 5 distinct vocabularies for this chapter from COMPREHENSIVE_VOCABULARY
    const startIndex = ((chapterId - 1) * 5) % Math.max(5, COMPREHENSIVE_VOCABULARY.length - 5);
    const chapterVocabs = COMPREHENSIVE_VOCABULARY.slice(startIndex, startIndex + 5);

    // Fallback if not enough vocabs
    while (chapterVocabs.length < 5) {
      chapterVocabs.push(COMPREHENSIVE_VOCABULARY[chapterVocabs.length % COMPREHENSIVE_VOCABULARY.length]);
    }

    // Question 1: Match Word (Pairing)
    const matchVocabs = COMPREHENSIVE_VOCABULARY.slice(startIndex, startIndex + 4);
    const q1: QuestQuestion = {
      questionNumber: 1,
      type: 'matching',
      title: 'Soal 1 · Pasangkan Kata (Match Word)',
      prompt: 'Hubungkan istilah bahasa Inggris otomotif berikut dengan arti Indonesianya yang benar.',
      vocab: chapterVocabs[0],
      matchingPairs: matchVocabs.map(v => ({
        left: v.word,
        right: v.meaning.split('(')[0].trim()
      }))
    };

    // Question 2: Word Scramble (Guest/Assemble Word)
    const scrambleVocab = chapterVocabs[1];
    const letters = scrambleVocab.word.replace(/\s+/g, '').toUpperCase().split('');
    // Shuffle letters
    const shuffledLetters = [...letters].sort(() => Math.random() - 0.5);

    const q2: QuestQuestion = {
      questionNumber: 2,
      type: 'scramble',
      title: 'Soal 2 · Susun Huruf (Guess Word)',
      prompt: `Susun kembali huruf acak untuk membentuk kata: "${scrambleVocab.meaning}"`,
      vocab: scrambleVocab,
      originalWord: scrambleVocab.word.toUpperCase(),
      scrambleTiles: shuffledLetters
    };

    // Question 3: Vocabulary Quiz (Multiple Choice)
    const quizVocab = chapterVocabs[2];
    const otherVocabs = COMPREHENSIVE_VOCABULARY.filter(v => v.word !== quizVocab.word).slice(0, 3);
    const options = [quizVocab.word, ...otherVocabs.map(v => v.word)].sort(() => Math.random() - 0.5);
    const correctIdx = options.indexOf(quizVocab.word);

    const q3: QuestQuestion = {
      questionNumber: 3,
      type: 'quiz',
      title: 'Soal 3 · Kuis Definisi (Quiz Mode)',
      prompt: `Komponen manakah yang didefinisikan sebagai: "${quizVocab.meaning}"?`,
      vocab: quizVocab,
      quizOptions: options,
      correctIndex: correctIdx
    };

    // Question 4: Picture Guessing
    const picVocab = chapterVocabs[3];
    const picOptions = [picVocab.word, ...COMPREHENSIVE_VOCABULARY.filter(v => v.word !== picVocab.word).slice(1, 4).map(v => v.word)].sort(() => Math.random() - 0.5);
    const picCorrectIdx = picOptions.indexOf(picVocab.word);

    const q4: QuestQuestion = {
      questionNumber: 4,
      type: 'picture',
      title: 'Soal 4 · Tebak Gambar Komponen (Picture Guess)',
      prompt: 'Amati visual ilustrasi teknis di bawah ini dan pilih nama komponen yang tepat:',
      vocab: picVocab,
      pictureUrl: picVocab.imageURL || '/illustrations/voc_spark_plug.svg',
      quizOptions: picOptions,
      correctIndex: picCorrectIdx
    };

    // Question 5: Boss Level Scramble / Dual Challenge
    const bossVocab = chapterVocabs[4];
    const bossLetters = bossVocab.word.replace(/\s+/g, '').toUpperCase().split('').sort(() => Math.random() - 0.5);

    const q5: QuestQuestion = {
      questionNumber: 5,
      type: 'scramble',
      title: 'Soal 5 · Tantangan Akhir Chapter (Boss Word)',
      prompt: `Tantangan Final Chapter! Tebak dan susun istilah untuk: "${bossVocab.meaning}"`,
      vocab: bossVocab,
      originalWord: bossVocab.word.toUpperCase(),
      scrambleTiles: bossLetters
    };

    return {
      chapterId,
      unitTitle: meta.unit,
      chapterTitle: meta.title,
      description: meta.desc,
      themeColor: meta.color,
      questions: [q1, q2, q3, q4, q5]
    };
  }

  /**
   * Get user quest progress (starts empty at Chapter 1, Question 1)
   */
  public static getUserProgress(userId: string = 'guest'): UserQuestProgress {
    try {
      const stored = localStorage.getItem(`${this.STORAGE_KEY}_${userId}`);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Error reading quest progress:', e);
    }

    // Default clean empty slate with 0 streak
    return {
      userId,
      completedChapters: [],
      currentChapterId: 1,
      currentQuestionIndex: 0,
      totalScore: 0,
      streakDays: 0,
      lastPlayedDate: ''
    };
  }

  /**
   * Save user quest progress
   */
  public static saveUserProgress(progress: UserQuestProgress): void {
    try {
      localStorage.setItem(`${this.STORAGE_KEY}_${progress.userId}`, JSON.stringify(progress));
    } catch (e) {
      console.warn('Error saving quest progress:', e);
    }
  }

  /**
   * Advance question or chapter
   */
  public static completeQuestion(userId: string, chapterId: number, questionNumber: number, xpBonus: number = 20): UserQuestProgress {
    const progress = this.getUserProgress(userId);
    progress.totalScore += xpBonus;

    if (questionNumber >= 5) {
      // Chapter completed!
      if (!progress.completedChapters.includes(chapterId)) {
        progress.completedChapters.push(chapterId);
      }
      progress.currentChapterId = chapterId + 1;
      progress.currentQuestionIndex = 0;
    } else {
      progress.currentQuestionIndex = questionNumber; // advances to next (0-indexed)
    }

    progress.lastPlayedDate = new Date().toISOString().split('T')[0];
    this.saveUserProgress(progress);
    return progress;
  }

  /**
   * Reset user quest progress back to starting state
   */
  public static resetUserProgress(userId: string = 'guest'): UserQuestProgress {
    const clean: UserQuestProgress = {
      userId,
      completedChapters: [],
      currentChapterId: 1,
      currentQuestionIndex: 0,
      totalScore: 0,
      streakDays: 0,
      lastPlayedDate: ''
    };
    try {
      localStorage.removeItem(`${this.STORAGE_KEY}_${userId}`);
      localStorage.setItem(`${this.STORAGE_KEY}_${userId}`, JSON.stringify(clean));
    } catch (e) {
      console.warn('Error resetting quest progress:', e);
    }
    return clean;
  }
}
