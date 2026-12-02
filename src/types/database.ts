/**
 * DAKI English Vocabulary Learning — Complete Firestore Schema Types
 * Strict typed definitions mapping directly to Firebase Cloud Firestore collections
 */

export type UserRole = 'student' | 'teacher';

// ============================================================================
// A. Users Collection (users/{uid})
// ============================================================================
export interface FirestoreUser {
  uid: string;
  fullName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  schoolName?: string;
  studentId?: string;      // Student specific (NIS / Student Reg No)
  teacherId?: string;      // Teacher specific (NIP / Teacher Reg No)
  grade?: string;          // Student specific (e.g. "X (Kelas 10)")
  department?: string;     // e.g. "Teknik Sepeda Motor (TBSM)", "Teknik Pemesinan"
  isProfileComplete: boolean;
  createdAt: any;          // Firestore FieldValue or Timestamp string
  updatedAt: any;
}

// ============================================================================
// B. Classes Collection (classes/{classId})
// ============================================================================
export interface FirestoreClass {
  classId: string;
  className: string;
  classCode: string;       // Unique joining code (e.g. "TBSM10")
  teacherId: string;       // Owner UID
  teacherName?: string;
  schoolName?: string;
  grade: string;
  department: string;
  description?: string;
  memberCount: number;
  isActive: boolean;
  createdAt: any;
  updatedAt: any;
}

// ============================================================================
// C. Class Members Collection (classMembers/{membershipId})
// ============================================================================
export interface FirestoreClassMember {
  membershipId: string;
  classId: string;
  studentId: string;       // Student UID
  teacherId: string;       // Teacher UID (for fast rules lookup)
  studentName?: string;
  studentEmail?: string;
  photoURL?: string;
  joinedAt: any;
  status: 'active' | 'archived';
}

// ============================================================================
// D. Vocabulary Collection (vocabulary/{vocabularyId})
// ============================================================================
export type VocabularyCategory = 'Automotive' | 'Mechanical' | 'Workshop Tools' | 'General English';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface FirestoreVocabulary {
  vocabularyId: string;
  word: string;
  translation: string;
  pronunciation?: string;
  definition: string;
  exampleSentence: string;
  category: VocabularyCategory;
  imageURL?: string;
  difficultyLevel: DifficultyLevel;
  createdAt: any;
}

// ============================================================================
// E. Quizzes Collection (quizzes/{quizId})
// ============================================================================
export type QuizStatus = 'draft' | 'published' | 'closed';

export interface FirestoreQuiz {
  quizId: string;
  title: string;
  description: string;
  teacherId: string;       // Creator UID
  teacherName?: string;
  classId: string;         // Target classroom ID or "all"
  className?: string;
  duration: number;        // in minutes (0 = infinite / stopwatch)
  totalPoints: number;
  startDate?: string;
  deadline?: string;       // YYYY-MM-DD
  status: QuizStatus;
  allowReview?: boolean;
  questionCount?: number;
  createdAt: any;
  updatedAt: any;
}

// ============================================================================
// F. Questions Collection (quizzes/{quizId}/questions/{questionId})
// ============================================================================
export type FirestoreQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'picture_based';

export interface FirestoreQuestion {
  questionId: string;
  quizId: string;
  questionType: FirestoreQuestionType;
  questionText: string;
  imageURL?: string;
  options?: string[];            // For multiple_choice / picture_based
  matchingPairs?: { left: string; right: string }[];
  correctAnswer?: any;           // Protected on server-side or answer keys
  points: number;
  order: number;
  createdAt: any;
}

// ============================================================================
// G. Quiz Submissions Collection (submissions/{submissionId})
// ============================================================================
export interface FirestoreSubmission {
  submissionId: string;
  quizId: string;
  quizTitle?: string;
  classId: string;
  studentId: string;       // Student UID
  studentName?: string;
  studentEmail?: string;
  answers: Record<string, any>; // questionId -> answer
  score: number;
  totalPoints: number;
  percentage: number;
  submittedAt: any;
  gradingStatus: 'graded' | 'pending' | 'review_required';
  xpAwarded?: number;
}

// ============================================================================
// H. Student Progress Collection (studentProgress/{studentUid})
// ============================================================================
export interface FirestoreStudentProgress {
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  totalXP: number;
  currentLevel: string;
  vocabularyLearned: number;
  lessonsCompleted: number;
  gamesCompleted: number;
  quizzesCompleted: number;
  learningStreak: number;
  lastActivityAt: any;
  updatedAt: any;
}

// ============================================================================
// I. Game History Collection (gameHistory/{gameId})
// ============================================================================
export type FirestoreGameType = 'Word Matching' | 'Word Scramble' | 'Vocabulary Quiz' | 'Picture Guessing';

export interface FirestoreGameHistory {
  gameId: string;
  studentId: string;
  gameType: FirestoreGameType;
  score: number;
  earnedXP: number;
  duration: number;        // in seconds
  correctCount?: number;
  incorrectCount?: number;
  completedAt: any;
}

// ============================================================================
// J. Achievements Collection (users/{uid}/achievements/{achievementId})
// ============================================================================
export interface FirestoreAchievement {
  achievementId: string;
  title: string;
  description: string;
  iconURL?: string;
  requirement: string;
  rewardXP: number;
  unlockedAt?: any;
}
