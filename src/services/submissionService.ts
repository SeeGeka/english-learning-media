/**
 * DAKI English Vocabulary Learning — Submission & Grading Service
 * Handles quiz submission, trusted grading, duplicate prevention, and results
 */

import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import { QuizService } from './quizService';
import { ProgressService } from './progressService';
import type { FirestoreSubmission, FirestoreQuestion } from '../types/database';

export class SubmissionService {
  /**
   * Check if student already submitted this quiz
   */
  public static async hasStudentSubmitted(quizId: string, studentId: string): Promise<boolean> {
    try {
      const q = query(
        collection(db, 'submissions'),
        where('quizId', '==', quizId),
        where('studentId', '==', studentId)
      );
      const snaps = await getDocs(q);
      return !snaps.empty;
    } catch (e) {
      console.warn('SubmissionService.hasStudentSubmitted error:', e);
      return false;
    }
  }

  /**
   * Submit Quiz with Trusted Grading Logic
   */
  public static async submitQuiz(
    submissionId: string,
    quizId: string,
    student: { uid: string; fullName: string; email: string },
    classId: string,
    answers: Record<string, any>
  ): Promise<{ success: boolean; submission?: FirestoreSubmission; message: string }> {
    // 1. Duplicate submission check
    const alreadySubmitted = await this.hasStudentSubmitted(quizId, student.uid);
    if (alreadySubmitted) {
      return { success: false, message: 'Anda sudah pernah mengumpulkan kuis ini. Duplikat submission dicegah.' };
    }

    // 2. Fetch official questions WITH answer keys (server-side evaluation)
    const questions = await QuizService.getQuizQuestions(quizId, false);
    if (questions.length === 0) {
      return { success: false, message: 'Soal kuis tidak ditemukan.' };
    }

    // 3. Trusted grading calculation
    let earnedPoints = 0;
    let totalPossiblePoints = 0;

    for (const q of questions) {
      const qPoints = q.points || 20;
      totalPossiblePoints += qPoints;
      const userAns = answers[q.questionId];

      if (userAns !== undefined && userAns !== null) {
        if (q.questionType === 'multiple_choice' || q.questionType === 'picture_based') {
          if (Number(userAns) === Number(q.correctAnswer)) {
            earnedPoints += qPoints;
          }
        } else if (q.questionType === 'true_false') {
          if (Boolean(userAns) === Boolean(q.correctAnswer)) {
            earnedPoints += qPoints;
          }
        } else if (q.questionType === 'fill_blank') {
          const expected = String(q.correctAnswer || '').trim().toLowerCase();
          const cleanUser = String(userAns || '').trim().toLowerCase();
          if (cleanUser === expected) {
            earnedPoints += qPoints;
          }
        } else if (q.questionType === 'matching') {
          // userAns is expected to be a map of left -> right
          const correctPairs = q.matchingPairs || [];
          let pairPoints = qPoints / Math.max(1, correctPairs.length);
          let matchedCount = 0;
          for (const pair of correctPairs) {
            if (userAns[pair.left] && userAns[pair.left] === pair.right) {
              matchedCount++;
            }
          }
          earnedPoints += Math.round(matchedCount * pairPoints);
        }
      }
    }

    const percentage = totalPossiblePoints > 0 ? Math.round((earnedPoints / totalPossiblePoints) * 100) : 0;
    const xpReward = Math.round(earnedPoints * 1.5);

    const subDoc: FirestoreSubmission = {
      submissionId,
      quizId,
      classId,
      studentId: student.uid,
      studentName: student.fullName,
      studentEmail: student.email,
      answers,
      score: earnedPoints,
      totalPoints: totalPossiblePoints,
      percentage,
      xpAwarded: xpReward,
      gradingStatus: 'graded',
      submittedAt: serverTimestamp()
    };

    // 4. Save to Firestore `submissions`
    await setDoc(doc(db, 'submissions', submissionId), subDoc);

    // 5. Update Student Progress in `studentProgress` collection
    await ProgressService.awardQuizXP(student.uid, xpReward);

    return {
      success: true,
      submission: subDoc,
      message: `Kuis berhasil dikumpulkan! Nilai Anda: ${earnedPoints} / ${totalPossiblePoints} (${percentage}%). +${xpReward} XP!`
    };
  }

  /**
   * Get submissions by student
   */
  public static async getStudentSubmissions(studentId: string): Promise<FirestoreSubmission[]> {
    try {
      const q = query(collection(db, 'submissions'), where('studentId', '==', studentId));
      const snaps = await getDocs(q);
      const list: FirestoreSubmission[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreSubmission));
      return list;
    } catch (e) {
      console.warn('SubmissionService.getStudentSubmissions error:', e);
      return [];
    }
  }

  /**
   * Get submissions for a class (Teacher monitoring)
   */
  public static async getClassSubmissions(classId: string): Promise<FirestoreSubmission[]> {
    try {
      const q = query(collection(db, 'submissions'), where('classId', '==', classId));
      const snaps = await getDocs(q);
      const list: FirestoreSubmission[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreSubmission));
      return list;
    } catch (e) {
      console.warn('SubmissionService.getClassSubmissions error:', e);
      return [];
    }
  }
}
