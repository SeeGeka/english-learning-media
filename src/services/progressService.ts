/**
 * DAKI English Vocabulary Learning — Student Progress Service
 * Manages XP, levels, vocabulary count, learning streaks, and metrics in Firestore
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import type { FirestoreStudentProgress } from '../types/database';

export class ProgressService {
  /**
   * Get student progress document by UID
   */
  public static async getProgress(studentId: string): Promise<FirestoreStudentProgress | null> {
    try {
      const snap = await getDoc(doc(db, 'studentProgress', studentId));
      if (snap.exists()) {
        return snap.data() as FirestoreStudentProgress;
      }
      return null;
    } catch (e) {
      console.warn('ProgressService.getProgress error:', e);
      return null;
    }
  }

  /**
   * Initialize progress for a new student
   */
  public static async initProgress(studentId: string, studentName?: string, studentEmail?: string): Promise<FirestoreStudentProgress> {
    const existing = await this.getProgress(studentId);
    if (existing) return existing;

    const initial: FirestoreStudentProgress = {
      studentId,
      studentName: studentName || 'Siswa',
      studentEmail: studentEmail || '',
      totalXP: 0,
      currentLevel: 'Level 1: Novice Mechanic',
      vocabularyLearned: 0,
      lessonsCompleted: 0,
      gamesCompleted: 0,
      quizzesCompleted: 0,
      learningStreak: 0,
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, 'studentProgress', studentId), initial);
    return initial;
  }

  /**
   * Calculate level based on total XP
   */
  public static calculateLevel(totalXP: number): string {
    if (totalXP >= 5000) return 'Level 5: Master Technician';
    if (totalXP >= 3000) return 'Level 4: Senior Specialist';
    if (totalXP >= 1500) return 'Level 3: Workshop Artisan';
    if (totalXP >= 500)  return 'Level 2: Apprentice Mechanic';
    return 'Level 1: Novice Mechanic';
  }

  /**
   * Record daily login streak and check if streak increment is warranted
   */
  public static async recordDailyLogin(studentId: string): Promise<{ streak: number; isNewStreakDay: boolean }> {
    try {
      const cur = await this.getProgress(studentId) || await this.initProgress(studentId);
      const todayStr = new Date().toISOString().split('T')[0];
      
      const lastLogin = localStorage.getItem(`daki_last_login_date_${studentId}`);
      let currentStreak = cur.learningStreak || 0;
      let isNewStreakDay = false;

      if (!lastLogin) {
        // First login ever: streak becomes 1
        currentStreak = 1;
        isNewStreakDay = true;
      } else if (lastLogin !== todayStr) {
        const lastDate = new Date(lastLogin);
        const todayDate = new Date(todayStr);
        const diffDays = Math.round((todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 1) {
          // Consecutive day login!
          currentStreak += 1;
          isNewStreakDay = true;
        } else if (diffDays > 1) {
          // Missed one or more days: reset to 1
          currentStreak = 1;
          isNewStreakDay = true;
        }
      }

      localStorage.setItem(`daki_last_login_date_${studentId}`, todayStr);

      if (isNewStreakDay || cur.learningStreak !== currentStreak) {
        await updateDoc(doc(db, 'studentProgress', studentId), {
          learningStreak: currentStreak,
          lastActivityAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      return { streak: currentStreak, isNewStreakDay };
    } catch (e) {
      console.warn('ProgressService.recordDailyLogin error:', e);
      return { streak: 1, isNewStreakDay: false };
    }
  }

  /**
   * Award XP and increment quiz count
   */
  public static async awardQuizXP(studentId: string, xpGained: number): Promise<void> {
    try {
      const cur = await this.getProgress(studentId) || await this.initProgress(studentId);
      const newXP = cur.totalXP + xpGained;
      const newLevel = this.calculateLevel(newXP);

      await updateDoc(doc(db, 'studentProgress', studentId), {
        totalXP: newXP,
        currentLevel: newLevel,
        quizzesCompleted: cur.quizzesCompleted + 1,
        lastActivityAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (e) {
      console.warn('ProgressService.awardQuizXP error:', e);
    }
  }

  /**
   * Award XP and increment game count
   */
  public static async awardGameXP(studentId: string, xpGained: number, vocabsCount: number = 1): Promise<void> {
    try {
      const cur = await this.getProgress(studentId) || await this.initProgress(studentId);
      const newXP = cur.totalXP + xpGained;
      const newLevel = this.calculateLevel(newXP);

      await updateDoc(doc(db, 'studentProgress', studentId), {
        totalXP: newXP,
        currentLevel: newLevel,
        gamesCompleted: cur.gamesCompleted + 1,
        vocabularyLearned: cur.vocabularyLearned + vocabsCount,
        lastActivityAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (e) {
      console.warn('ProgressService.awardGameXP error:', e);
    }
  }

  /**
   * Reset all progress for a student back to 0
   */
  public static async resetProgress(studentId: string): Promise<FirestoreStudentProgress> {
    const initial: FirestoreStudentProgress = {
      studentId,
      studentName: 'Siswa',
      studentEmail: '',
      totalXP: 0,
      currentLevel: 'Level 1: Novice Mechanic',
      vocabularyLearned: 0,
      lessonsCompleted: 0,
      gamesCompleted: 0,
      quizzesCompleted: 0,
      learningStreak: 0,
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(doc(db, 'studentProgress', studentId), initial);
    } catch (e) {
      console.warn('ProgressService.resetProgress error:', e);
    }

    localStorage.removeItem(`daki_last_login_date_${studentId}`);
    localStorage.removeItem(`daki_streak_claimed_${studentId}`);
    return initial;
  }
}
