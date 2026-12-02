import { COMPREHENSIVE_VOCABULARY } from './vocabData';
import type { ClassroomItem, ClassMemberItem, CustomQuizItem, QuizSubmissionItem, StudentDetailPerformance } from '../types/classroom';
/**
 * Daki English Learning - Shared Data Store
 * Simulates Cloud Firestore collections for client-side state
 * Collections: vocabularies, quizzes, quizResults, studentProgress, users
 */

export interface VocabularyItem {
  vocabularyId: string;
  word: string;
  meaning: string;
  pronunciation: string;
  partOfSpeech: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  exampleSentence: string;
  imageURL?: string;
  learnedCount?: number;
}

export interface QuizQuestion {
  questionId: string;
  questionText: string;
  options: string[];
  correctAnswerIndex: number;
}

export interface QuizItem {
  quizId: string;
  teacherId: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  timeLimitMinutes: number;
  totalQuestions: number;
  createdAt: string;
}

export interface StudentScoreRecord {
  studentId: string;
  studentName: string;
  email: string;
  totalScore: number;
  vocabularyLearned: number;
  quizzesCompleted: number;
  lastActive: string;
  avatarUrl?: string;
}

const INITIAL_VOCABULARIES: VocabularyItem[] = [
  {
    vocabularyId: 'voc_1',
    word: 'Resilience',
    meaning: 'Ketangguhan untuk bangkit dari kesulitan',
    pronunciation: '/rɪˈzɪl.jəns/',
    partOfSpeech: 'noun',
    category: 'Character',
    difficulty: 'Intermediate',
    exampleSentence: 'Resilience is what turns small efforts into lasting mastery.'
  },
  {
    vocabularyId: 'voc_2',
    word: 'Persevere',
    meaning: 'Bertahan gigih menghadapi rintangan',
    pronunciation: '/ˌpɜː.sɪˈvɪər/',
    partOfSpeech: 'verb',
    category: 'Action',
    difficulty: 'Intermediate',
    exampleSentence: 'If you persevere with daily practice, fluency will follow.'
  },
  {
    vocabularyId: 'voc_3',
    word: 'Eloquent',
    meaning: 'Fasih, anggun, dan memikat dalam bertutur kata',
    pronunciation: '/ˈel.ə.kwənt/',
    partOfSpeech: 'adjective',
    category: 'Communication',
    difficulty: 'Advanced',
    exampleSentence: 'Her eloquent presentation impressed everyone in the audience.'
  },
  {
    vocabularyId: 'voc_4',
    word: 'Curiosity',
    meaning: 'Rasa ingin tahu yang kuat untuk belajar',
    pronunciation: '/ˌkjʊə.riˈɒs.ə.ti/',
    partOfSpeech: 'noun',
    category: 'Mindset',
    difficulty: 'Beginner',
    exampleSentence: 'Curiosity transforms studying from a chore into an adventure.'
  },
  {
    vocabularyId: 'voc_5',
    word: 'Serendipity',
    meaning: 'Keberuntungan menemukan hal baik secara tak terduga',
    pronunciation: '/ˌser.ənˈdɪp.ə.ti/',
    partOfSpeech: 'noun',
    category: 'Life',
    difficulty: 'Advanced',
    exampleSentence: 'Discovering this vocabulary lab was pure serendipity.'
  },
  {
    vocabularyId: 'voc_6',
    word: 'Perspective',
    meaning: 'Sudut pandang dalam melihat situasi',
    pronunciation: '/pəˈspek.tɪv/',
    partOfSpeech: 'noun',
    category: 'Mindset',
    difficulty: 'Intermediate',
    exampleSentence: 'A positive perspective makes difficult challenges manageable.'
  },
  {
    vocabularyId: 'voc_7',
    word: 'Tenacity',
    meaning: 'Kegigihan tekad yang pantang menyerah',
    pronunciation: '/təˈnæs.ə.ti/',
    partOfSpeech: 'noun',
    category: 'Character',
    difficulty: 'Advanced',
    exampleSentence: 'Her tenacity in learning ten words a day resulted in top scores.'
  },
  {
    vocabularyId: 'voc_8',
    word: 'Magnificent',
    meaning: 'Luar biasa indah dan mengagumkan',
    pronunciation: '/mæɡˈnɪf.ɪ.sənt/',
    partOfSpeech: 'adjective',
    category: 'Descriptive',
    difficulty: 'Beginner',
    exampleSentence: 'The progress you made this week is truly magnificent.'
  }
];

const INITIAL_QUIZZES: QuizItem[] = [];

const INITIAL_STUDENTS: StudentScoreRecord[] = [];

const INITIAL_CLASSROOMS: ClassroomItem[] = [];

const INITIAL_CLASS_MEMBERS: ClassMemberItem[] = [];

const INITIAL_CUSTOM_QUIZZES: CustomQuizItem[] = [];

const INITIAL_SUBMISSIONS: QuizSubmissionItem[] = [];

class DataStore {
  private vocabularies: VocabularyItem[] = [];
  private quizzes: QuizItem[] = [];
  private students: StudentScoreRecord[] = [];
  private classrooms: ClassroomItem[] = [];
  private classMembers: ClassMemberItem[] = [];
  private customQuizzes: CustomQuizItem[] = [];
  private submissions: QuizSubmissionItem[] = [];

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      const v = localStorage.getItem('daki_vocabularies');
      // Always sync with latest COMPREHENSIVE_VOCABULARY to ensure all images and words are populated
      if (v) {
        const parsed = JSON.parse(v);
        if (Array.isArray(parsed)) {
          // Update any existing item with imageURL from COMPREHENSIVE_VOCABULARY if missing
          const compMap = new Map(COMPREHENSIVE_VOCABULARY.map(c => [c.vocabularyId, c]));
          const compWordMap = new Map(COMPREHENSIVE_VOCABULARY.map(c => [c.word.toLowerCase(), c]));
          
          let updated = false;
          const merged = parsed.map((item: VocabularyItem) => {
            const match = compMap.get(item.vocabularyId) || compWordMap.get(item.word?.toLowerCase());
            if (match && (!item.imageURL || item.imageURL !== match.imageURL)) {
              updated = true;
              return { ...item, imageURL: match.imageURL, pronunciation: item.pronunciation || match.pronunciation };
            }
            return item;
          });

          // Add any new words from COMPREHENSIVE_VOCABULARY that aren't in parsed
          const existingIds = new Set(merged.map((item: VocabularyItem) => item.vocabularyId || item.word));
          const newItems = COMPREHENSIVE_VOCABULARY.filter(item => !existingIds.has(item.vocabularyId) && !existingIds.has(item.word));
          if (newItems.length > 0 || updated) {
            this.vocabularies = [...merged, ...newItems];
            this.saveToStorage();
          } else {
            this.vocabularies = merged;
          }
        } else {
          this.vocabularies = [...COMPREHENSIVE_VOCABULARY];
          this.saveToStorage();
        }
      } else {
        this.vocabularies = [...COMPREHENSIVE_VOCABULARY];
      }

      const q = localStorage.getItem('daki_quizzes');
      this.quizzes = q ? JSON.parse(q) : [...INITIAL_QUIZZES];

      const s = localStorage.getItem('daki_students');
      this.students = s ? JSON.parse(s) : [...INITIAL_STUDENTS];

      const c = localStorage.getItem('daki_classrooms');
      this.classrooms = c ? JSON.parse(c) : [...INITIAL_CLASSROOMS];
      // Migration / patch for demo teacher
      this.classrooms.forEach(item => {
        if (item.teacherId === 'tch_demo_01') item.teacherId = 'teacher_01';
      });

      const cm = localStorage.getItem('daki_class_members');
      this.classMembers = cm ? JSON.parse(cm) : [...INITIAL_CLASS_MEMBERS];

      const cq = localStorage.getItem('daki_custom_quizzes');
      this.customQuizzes = cq ? JSON.parse(cq) : [...INITIAL_CUSTOM_QUIZZES];
      this.customQuizzes.forEach(item => {
        if (item.teacherId === 'tch_demo_01') item.teacherId = 'teacher_01';
      });

      const sub = localStorage.getItem('daki_quiz_submissions');
      this.submissions = sub ? JSON.parse(sub) : [...INITIAL_SUBMISSIONS];
    } catch {
      this.vocabularies = [...COMPREHENSIVE_VOCABULARY];
      this.quizzes = [...INITIAL_QUIZZES];
      this.students = [...INITIAL_STUDENTS];
      this.classrooms = [...INITIAL_CLASSROOMS];
      this.classMembers = [...INITIAL_CLASS_MEMBERS];
      this.customQuizzes = [...INITIAL_CUSTOM_QUIZZES];
      this.submissions = [...INITIAL_SUBMISSIONS];
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem('daki_vocabularies', JSON.stringify(this.vocabularies));
      localStorage.setItem('daki_quizzes', JSON.stringify(this.quizzes));
      localStorage.setItem('daki_students', JSON.stringify(this.students));
      localStorage.setItem('daki_classrooms', JSON.stringify(this.classrooms));
      localStorage.setItem('daki_class_members', JSON.stringify(this.classMembers));
      localStorage.setItem('daki_custom_quizzes', JSON.stringify(this.customQuizzes));
      localStorage.setItem('daki_quiz_submissions', JSON.stringify(this.submissions));
    } catch (e) {
      console.warn('Storage save error:', e);
    }
  }

  public syncCustomQuizzes(remoteQuizzes: CustomQuizItem[]) {
    if (!Array.isArray(remoteQuizzes) || remoteQuizzes.length === 0) return;
    const existingMap = new Map(this.customQuizzes.map(q => [q.quizId, q]));
    remoteQuizzes.forEach(rq => {
      existingMap.set(rq.quizId, {
        ...(existingMap.get(rq.quizId) || {}),
        ...rq
      });
    });
    this.customQuizzes = Array.from(existingMap.values());
    this.saveToStorage();
  }

  public syncSubmissions(remoteSubs: QuizSubmissionItem[]) {
    if (!Array.isArray(remoteSubs) || remoteSubs.length === 0) return;
    const existingMap = new Map(this.submissions.map(s => [s.submissionId, s]));
    remoteSubs.forEach(rs => {
      existingMap.set(rs.submissionId, {
        ...(existingMap.get(rs.submissionId) || {}),
        ...rs
      });
    });
    this.submissions = Array.from(existingMap.values());
    this.saveToStorage();
  }

  // Vocabularies CRUD
  public getVocabularies(): VocabularyItem[] {
    return [...this.vocabularies];
  }

  public setVocabularies(items: VocabularyItem[]): void {
    if (items && items.length > 0) {
      this.vocabularies = items;
      this.saveToStorage();
    }
  }

  public addVocabulary(item: Omit<VocabularyItem, 'vocabularyId'>): VocabularyItem {
    const newItem: VocabularyItem = {
      ...item,
      vocabularyId: `voc_${Date.now()}`
    };
    this.vocabularies.unshift(newItem);
    this.saveToStorage();
    return newItem;
  }

  public deleteVocabulary(id: string): void {
    this.vocabularies = this.vocabularies.filter(v => v.vocabularyId !== id);
    this.saveToStorage();
  }

  // Quizzes CRUD
  public getQuizzes(): QuizItem[] {
    return [...this.quizzes];
  }

  public addQuiz(quiz: Omit<QuizItem, 'quizId' | 'createdAt'>): QuizItem {
    const newQuiz: QuizItem = {
      ...quiz,
      quizId: `quiz_${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    this.quizzes.unshift(newQuiz);
    this.saveToStorage();
    return newQuiz;
  }

  public deleteQuiz(id: string): void {
    this.quizzes = this.quizzes.filter(q => q.quizId !== id);
    this.saveToStorage();
  }

  // Students & Leaderboard
  public getStudents(): StudentScoreRecord[] {
    return [...this.students];
  }

  public updateStudentScore(studentEmail: string, scoreGained: number): void {
    const std = this.students.find(s => s.email === studentEmail);
    if (std) {
      std.totalScore += scoreGained;
      std.quizzesCompleted += 1;
      std.lastActive = 'Baru saja';
    } else {
      this.students.push({
        studentId: `std_${Date.now()}`,
        studentName: studentEmail.split('@')[0],
        email: studentEmail,
        totalScore: scoreGained,
        vocabularyLearned: 1,
        quizzesCompleted: 1,
        lastActive: 'Baru saja'
      });
    }
    this.saveToStorage();
  }

  // =========================================================================
  // CLASSROOM MANAGEMENT CRUD
  // =========================================================================

  public syncClassrooms(remoteClasses: ClassroomItem[]) {
    if (!Array.isArray(remoteClasses) || remoteClasses.length === 0) return;
    const existingMap = new Map(this.classrooms.map(c => [c.classId, c]));
    remoteClasses.forEach(rc => {
      existingMap.set(rc.classId, {
        ...(existingMap.get(rc.classId) || {}),
        ...rc
      });
    });
    this.classrooms = Array.from(existingMap.values());
    this.saveToStorage();
  }

  public syncClassMembers(remoteMembers: ClassMemberItem[]) {
    if (!Array.isArray(remoteMembers) || remoteMembers.length === 0) return;
    const existingMap = new Map(this.classMembers.map(m => [m.membershipId, m]));
    remoteMembers.forEach(rm => {
      existingMap.set(rm.membershipId, {
        ...(existingMap.get(rm.membershipId) || {}),
        ...rm
      });
    });
    this.classMembers = Array.from(existingMap.values());
    // Update student counts for classrooms
    this.classrooms.forEach(c => {
      c.studentCount = this.classMembers.filter(m => m.classId === c.classId).length;
    });
    this.saveToStorage();
  }

  public getClassrooms(teacherId?: string): ClassroomItem[] {
    if (teacherId) {
      return this.classrooms.filter(c => 
        c.teacherId === teacherId || 
        c.teacherId === 'teacher_01' ||
        (c.teacherId && teacherId && (c.teacherId.includes(teacherId) || teacherId.includes(c.teacherId)))
      );
    }
    return [...this.classrooms];
  }

  public getClassroomById(classId: string): ClassroomItem | undefined {
    return this.classrooms.find(c => c.classId === classId);
  }

  public getClassroomByJoinCode(code: string): ClassroomItem | undefined {
    const upper = code.trim().toUpperCase();
    return this.classrooms.find(c => c.joinCode.toUpperCase() === upper);
  }

  public addClassroom(data: Omit<ClassroomItem, 'classId' | 'joinCode' | 'createdAt'> & { joinCode?: string }): ClassroomItem {
    // Generate unique 6-char joining code if not supplied
    const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const joinCode = data.joinCode && data.joinCode.trim().length >= 4 
      ? data.joinCode.trim().toUpperCase() 
      : randomCode;

    const newClass: ClassroomItem = {
      ...data,
      classId: `cls_${Date.now()}`,
      joinCode,
      studentCount: 0,
      createdAt: new Date().toISOString().split('T')[0]
    };

    this.classrooms.unshift(newClass);
    this.saveToStorage();
    return newClass;
  }

  public updateClassroom(classId: string, updates: Partial<ClassroomItem>): ClassroomItem | null {
    const idx = this.classrooms.findIndex(c => c.classId === classId);
    if (idx === -1) return null;
    this.classrooms[idx] = {
      ...this.classrooms[idx],
      ...updates,
      updatedAt: new Date().toISOString().split('T')[0]
    };
    this.saveToStorage();
    return this.classrooms[idx];
  }

  public deleteClassroom(classId: string): void {
    this.classrooms = this.classrooms.filter(c => c.classId !== classId);
    this.classMembers = this.classMembers.filter(m => m.classId !== classId);
    this.saveToStorage();
  }

  // =========================================================================
  // CLASS MEMBERSHIP & JOINING
  // =========================================================================

  public getClassMembers(classId: string): ClassMemberItem[] {
    return this.classMembers.filter(m => m.classId === classId);
  }

  public getStudentClassrooms(studentId: string, studentEmail?: string): ClassroomItem[] {
    const classIds = this.classMembers
      .filter(m => (m.studentId === studentId) || (studentEmail && m.studentEmail && m.studentEmail.toLowerCase() === studentEmail.toLowerCase()))
      .map(m => m.classId);
    return this.classrooms.filter(c => classIds.includes(c.classId));
  }

  public joinClassroomByCode(
    code: string,
    student: { studentId: string; studentName: string; studentEmail: string; photoURL?: string }
  ): { success: boolean; message: string; classroom?: ClassroomItem } {
    const cls = this.getClassroomByJoinCode(code);
    if (!cls) {
      return { success: false, message: 'Kode kelas tidak ditemukan. Mohon periksa kembali kode dari guru Anda.' };
    }

    const alreadyJoined = this.classMembers.some(
      m => m.classId === cls.classId && (
        (m.studentId && student.studentId && m.studentId === student.studentId) || 
        (m.studentEmail && student.studentEmail && m.studentEmail.toLowerCase() === student.studentEmail.toLowerCase())
      )
    );
    if (alreadyJoined) {
      return { success: true, message: `Anda sudah terdaftar di kelas "${cls.className}".`, classroom: cls };
    }

    const newMember: ClassMemberItem = {
      membershipId: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      classId: cls.classId,
      studentId: student.studentId,
      studentName: student.studentName,
      studentEmail: student.studentEmail,
      photoURL: student.photoURL,
      joinedAt: new Date().toISOString().split('T')[0]
    };

    this.classMembers.push(newMember);

    // Update classroom student count
    cls.studentCount = this.getClassMembers(cls.classId).length;
    this.saveToStorage();

    return { success: true, message: `Berhasil bergabung ke kelas "${cls.className}"!`, classroom: cls };
  }

  public removeStudentFromClass(classId: string, studentId: string): boolean {
    this.classMembers = this.classMembers.filter(
      m => !(m.classId === classId && m.studentId === studentId)
    );
    const cls = this.getClassroomById(classId);
    if (cls) {
      cls.studentCount = this.getClassMembers(classId).length;
    }
    this.saveToStorage();
    return true;
  }

  // =========================================================================
  // CUSTOM QUIZZES CRUD
  // =========================================================================

  public getCustomQuizzes(filter?: { teacherId?: string; classId?: string; publishedOnly?: boolean }): CustomQuizItem[] {
    let result = [...this.customQuizzes];
    if (filter?.teacherId) {
      result = result.filter(q => q.teacherId === filter.teacherId);
    }
    if (filter?.classId) {
      result = result.filter(q => q.targetClassId === 'all' || q.targetClassId === filter.classId);
    }
    if (filter?.publishedOnly) {
      result = result.filter(q => q.status === 'published');
    }
    return result;
  }

  public getCustomQuizById(quizId: string): CustomQuizItem | undefined {
    return this.customQuizzes.find(q => q.quizId === quizId);
  }

  public addCustomQuiz(quiz: Omit<CustomQuizItem, 'quizId' | 'createdAt' | 'updatedAt'>): CustomQuizItem {
    const newQuiz: CustomQuizItem = {
      ...quiz,
      quizId: `quiz_cust_${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0]
    };
    this.customQuizzes.unshift(newQuiz);
    this.saveToStorage();
    return newQuiz;
  }

  public updateCustomQuiz(quizId: string, updates: Partial<CustomQuizItem>): CustomQuizItem | null {
    const idx = this.customQuizzes.findIndex(q => q.quizId === quizId);
    if (idx === -1) return null;
    this.customQuizzes[idx] = {
      ...this.customQuizzes[idx],
      ...updates,
      updatedAt: new Date().toISOString().split('T')[0]
    };
    this.saveToStorage();
    return this.customQuizzes[idx];
  }

  public deleteCustomQuiz(quizId: string): void {
    this.customQuizzes = this.customQuizzes.filter(q => q.quizId !== quizId);
    this.saveToStorage();
  }

  // =========================================================================
  // QUIZ SUBMISSIONS & STUDENT MONITORING
  // =========================================================================

  public getSubmissions(filter?: { quizId?: string; studentId?: string; classId?: string }): QuizSubmissionItem[] {
    let res = [...this.submissions];
    if (filter?.quizId) res = res.filter(s => s.quizId === filter.quizId);
    if (filter?.studentId) res = res.filter(s => s.studentId === filter.studentId);
    if (filter?.classId) res = res.filter(s => s.classId === filter.classId);
    return res;
  }

  public getStudentSubmissionForQuiz(studentId: string, quizId: string, studentEmail?: string): QuizSubmissionItem | undefined {
    return this.submissions.find(s => 
      s.quizId === quizId && (
        (s.studentId && studentId && s.studentId === studentId) ||
        (studentEmail && s.studentEmail && s.studentEmail.toLowerCase() === studentEmail.toLowerCase())
      )
    );
  }

  public addQuizSubmission(sub: Omit<QuizSubmissionItem, 'submissionId' | 'submittedAt'>): QuizSubmissionItem {
    // Check duplicate
    const existing = this.getStudentSubmissionForQuiz(sub.studentId, sub.quizId);
    if (existing) {
      return existing;
    }

    const newSub: QuizSubmissionItem = {
      ...sub,
      submissionId: `sub_${Date.now()}`,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    this.submissions.unshift(newSub);
    this.updateStudentScore(newSub.studentEmail, newSub.xpEarned);
    this.saveToStorage();
    return newSub;
  }

  public getStudentDetailPerformance(studentId: string): StudentDetailPerformance | null {
    const std = this.students.find(s => s.studentId === studentId) || {
      studentId,
      studentName: 'Siswa Baru',
      email: 'siswa@daki.app',
      totalScore: 0,
      vocabularyLearned: 0,
      quizzesCompleted: 0,
      lastActive: 'Baru saja'
    };

    const enrolledClasses = this.getStudentClassrooms(studentId).map(c => c.className);
    const recentSubmissions = this.getSubmissions({ studentId });

    return {
      studentId: std.studentId,
      studentName: std.studentName,
      studentEmail: std.email,
      photoURL: std.avatarUrl,
      currentLevel: 'Level 1 • Novice Mechanic',
      totalScore: std.totalScore,
      vocabularyLearned: std.vocabularyLearned,
      quizzesCompleted: std.quizzesCompleted,
      gameSessionsCount: 0,
      lastActive: std.lastActive,
      classrooms: enrolledClasses.length > 0 ? enrolledClasses : ['Umum'],
      recentSubmissions
    };
  }
  public clearAllData(): void {
    this.quizzes = [];
    this.students = [];
    this.classrooms = [];
    this.classMembers = [];
    this.customQuizzes = [];
    this.submissions = [];
    this.saveToStorage();
  }

  public resetProgressOnly(): void {
    this.submissions = [];
    this.students = [];
    this.saveToStorage();
  }
}

export const dataStore = new DataStore();
