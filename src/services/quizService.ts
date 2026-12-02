/**
 * DAKI English Vocabulary Learning — Quiz Service
 * Handles Custom Quiz creation, sub-collection question storage, draft/published status, and queries
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import type { FirestoreQuiz, FirestoreQuestion } from '../types/database';

export class QuizService {
  /**
   * Create or Save Custom Quiz with Sub-collection Questions
   */
  public static async saveQuiz(
    quizMeta: Omit<FirestoreQuiz, 'createdAt' | 'updatedAt'> & { createdAt?: any },
    questions: Omit<FirestoreQuestion, 'quizId' | 'createdAt'>[]
  ): Promise<FirestoreQuiz> {
    const quizId = quizMeta.quizId || `quiz_${Date.now()}`;
    const quizDoc: FirestoreQuiz = {
      ...quizMeta,
      quizId,
      questionCount: questions.length,
      createdAt: quizMeta.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    // 1. Save top-level quiz document
    await setDoc(doc(db, 'quizzes', quizId), quizDoc, { merge: true });

    // 2. Save questions in sub-collection `quizzes/{quizId}/questions`
    const questionsCol = collection(db, 'quizzes', quizId, 'questions');
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qId = q.questionId || `q_${i + 1}_${Date.now()}`;
      await setDoc(doc(questionsCol, qId), {
        ...q,
        questionId: qId,
        quizId,
        order: i + 1,
        createdAt: serverTimestamp()
      }, { merge: true });
    }

    return quizDoc;
  }

  /**
   * Get Quiz by ID
   */
  public static async getQuizById(quizId: string): Promise<FirestoreQuiz | null> {
    try {
      const snap = await getDoc(doc(db, 'quizzes', quizId));
      return snap.exists() ? (snap.data() as FirestoreQuiz) : null;
    } catch (e) {
      console.warn('QuizService.getQuizById error:', e);
      return null;
    }
  }

  /**
   * Get Questions for a Quiz (Subcollection `quizzes/{quizId}/questions`)
   * Note: For students, correctAnswer is sanitised/omitted
   */
  public static async getQuizQuestions(
    quizId: string,
    isStudent: boolean = false
  ): Promise<FirestoreQuestion[]> {
    try {
      const qCol = collection(db, 'quizzes', quizId, 'questions');
      const snaps = await getDocs(qCol);
      const list: FirestoreQuestion[] = [];
      snaps.forEach(d => {
        const item = d.data() as FirestoreQuestion;
        if (isStudent) {
          // Protect correct answers from students before submission
          const { correctAnswer, ...studentSafe } = item;
          list.push(studentSafe as FirestoreQuestion);
        } else {
          list.push(item);
        }
      });
      return list.sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch (e) {
      console.warn('QuizService.getQuizQuestions error:', e);
      return [];
    }
  }

  /**
   * Get Quizzes by Teacher ID
   */
  public static async getTeacherQuizzes(teacherId: string): Promise<FirestoreQuiz[]> {
    try {
      const q = query(collection(db, 'quizzes'), where('teacherId', '==', teacherId));
      const snaps = await getDocs(q);
      const list: FirestoreQuiz[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreQuiz));
      return list;
    } catch (e) {
      console.warn('QuizService.getTeacherQuizzes error:', e);
      return [];
    }
  }

  /**
   * Get Quizzes for a target Class
   */
  public static async getClassQuizzes(classId: string): Promise<FirestoreQuiz[]> {
    try {
      // Return published quizzes targeted to classId or "all"
      const q = query(collection(db, 'quizzes'), where('status', '==', 'published'));
      const snaps = await getDocs(q);
      const list: FirestoreQuiz[] = [];
      snaps.forEach(d => {
        const item = d.data() as FirestoreQuiz;
        if (item.classId === classId || item.classId === 'all') {
          list.push(item);
        }
      });
      return list;
    } catch (e) {
      console.warn('QuizService.getClassQuizzes error:', e);
      return [];
    }
  }

  /**
   * Delete Quiz and its questions sub-collection
   */
  public static async deleteQuiz(quizId: string): Promise<boolean> {
    try {
      // 1. Delete questions
      const qCol = collection(db, 'quizzes', quizId, 'questions');
      const snaps = await getDocs(qCol);
      for (const d of snaps.docs) {
        await deleteDoc(d.ref);
      }
      // 2. Delete main doc
      await deleteDoc(doc(db, 'quizzes', quizId));
      return true;
    } catch (e) {
      console.warn('QuizService.deleteQuiz error:', e);
      return false;
    }
  }
}
