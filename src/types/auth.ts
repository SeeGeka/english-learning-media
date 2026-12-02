/**
 * Daki English Vocabulary Learning - Authentication & User Types
 * General English Vocabulary Learning Platform
 */

export type UserRole = 'learner' | 'educator';
export type AuthProvider = 'password' | 'google';

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  role: UserRole;
  provider: AuthProvider;
  photoURL?: string;
  schoolName?: string;
  studentId?: string;
  teacherId?: string;
  grade?: string;
  department?: string;
  isProfileComplete?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LearningProgressSummary {
  totalWordsLearned: number;
  totalQuizzesCompleted: number;
  totalScore: number;
  streakDays: number;
  currentLevel: string;
}

export interface AuthState {
  user: UserProfile | null;
  progress?: LearningProgressSummary;
  isAuthenticated: boolean;
}
