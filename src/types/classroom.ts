/**
 * Daki English Learning - Classroom & Custom Quiz System Types
 */

export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'picture_based';

export interface MatchingPair {
  left: string;   // English word or term
  right: string;  // Indonesian meaning or definition
}

export interface QuizQuestionItem {
  questionId: string;
  type: QuestionType;
  prompt: string;
  points: number;
  explanation?: string;
  imageURL?: string;

  // Type: multiple_choice & picture_based
  options?: string[];
  correctOptionIndex?: number;

  // Type: true_false
  correctBool?: boolean;

  // Type: matching
  matchingPairs?: MatchingPair[];

  // Type: fill_blank
  acceptedAnswers?: string[]; // e.g. ["spark plug", "sparkplug"]
}

export interface ClassroomItem {
  classId: string;
  teacherId: string;
  teacherName: string;
  className: string;
  grade: string;        // e.g. "X (Kelas 10)", "XI", "XII"
  department: string;   // e.g. "Teknik Sepeda Motor (TBSM)", "Teknik Pemesinan (TP)", "Umum"
  joinCode: string;     // Unique 6-character code e.g. "DAKI92"
  studentCount?: number;
  description?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ClassMemberItem {
  membershipId: string;
  classId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  photoURL?: string;
  joinedAt: string;
}

export interface CustomQuizItem {
  quizId: string;
  teacherId: string;
  teacherName: string;
  targetClassId: string;   // "all" or specific classId
  targetClassName?: string;
  title: string;
  description: string;
  timeLimitMinutes: number;
  deadline?: string;       // YYYY-MM-DD
  status: 'draft' | 'published';
  questions: QuizQuestionItem[];
  totalPoints: number;
  totalQuestions: number;
  allowReview: boolean;    // Allow students to view score and answers after submission
  createdAt: string;
  updatedAt: string;
}

export interface QuizSubmissionItem {
  submissionId: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  classId: string;
  answers: Record<string, any>; // questionId -> student's answer
  score: number;
  maxScore: number;
  percentage: number;
  xpEarned: number;
  correctAnswersCount: number;
  totalQuestions: number;
  submittedAt: string;
}

export interface StudentDetailPerformance {
  studentId: string;
  studentName: string;
  studentEmail: string;
  photoURL?: string;
  currentLevel: string;
  totalScore: number;
  vocabularyLearned: number;
  quizzesCompleted: number;
  gameSessionsCount: number;
  lastActive: string;
  classrooms: string[];
  recentSubmissions: QuizSubmissionItem[];
}
