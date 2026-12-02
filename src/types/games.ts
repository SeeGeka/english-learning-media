/**
 * Daki English Learning - Mini Games Type Definitions
 */

import { VocabularyItem } from '../services/store';

export type GameType = 'matching' | 'scramble' | 'quiz' | 'picture';

export interface GameInfo {
  id: GameType;
  title: string;
  tagline: string;
  description: string;
  icon: string;
  badge: string;
  color: string;
  category: string;
  instructions: string[];
}

export interface GameResult {
  gameType: GameType;
  score: number;
  xpEarned: number;
  correctAnswers: number;
  incorrectAnswers: number;
  totalQuestions: number;
  durationSeconds: number;
  accuracy: number;
  completedAt: string;
}

export interface ScrambleQuestion {
  vocab: VocabularyItem;
  scrambled: string[];
  original: string;
}

export interface QuizQuestionData {
  questionId: string;
  vocab: VocabularyItem;
  prompt: string;
  contextSentence: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PictureQuestionData {
  vocab: VocabularyItem;
  options: string[];
  correctIndex: number;
}
