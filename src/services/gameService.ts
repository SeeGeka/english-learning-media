/**
 * DAKI English Vocabulary Learning — Game Service
 * Handles mini games history logging, achievements, and statistics in Firestore
 */

import {
  doc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import { ProgressService } from './progressService';
import type { FirestoreGameHistory, FirestoreAchievement } from '../types/database';

export class GameService {
  /**
   * Record game session to Firestore `gameHistory`
   */
  public static async recordGameSession(
    session: Omit<FirestoreGameHistory, 'completedAt'> & { completedAt?: any }
  ): Promise<boolean> {
    try {
      const gameId = session.gameId || `game_${Date.now()}`;
      const record: FirestoreGameHistory = {
        ...session,
        gameId,
        completedAt: session.completedAt || serverTimestamp()
      };

      // 1. Save to `gameHistory`
      await setDoc(doc(db, 'gameHistory', gameId), record);

      // 2. Synchronize XP and games completed to `studentProgress`
      if (session.studentId && session.earnedXP > 0) {
        await ProgressService.awardGameXP(session.studentId, session.earnedXP, session.correctCount || 2);
      }

      return true;
    } catch (e) {
      console.warn('GameService.recordGameSession error:', e);
      return false;
    }
  }

  /**
   * Get student's game history
   */
  public static async getStudentGameHistory(studentId: string): Promise<FirestoreGameHistory[]> {
    try {
      const q = query(collection(db, 'gameHistory'), where('studentId', '==', studentId));
      const snaps = await getDocs(q);
      const list: FirestoreGameHistory[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreGameHistory));
      return list;
    } catch (e) {
      console.warn('GameService.getStudentGameHistory error:', e);
      return [];
    }
  }

  /**
   * Unlock achievement for a student
   * Sub-collection: `users/{uid}/achievements/{achievementId}`
   */
  public static async unlockAchievement(
    studentUid: string,
    achievement: FirestoreAchievement
  ): Promise<boolean> {
    try {
      const aRef = doc(db, 'users', studentUid, 'achievements', achievement.achievementId);
      await setDoc(aRef, {
        ...achievement,
        unlockedAt: serverTimestamp()
      }, { merge: true });
      return true;
    } catch (e) {
      console.warn('GameService.unlockAchievement error:', e);
      return false;
    }
  }

  /**
   * Get unlocked achievements of a student
   */
  public static async getStudentAchievements(studentUid: string): Promise<FirestoreAchievement[]> {
    try {
      const aCol = collection(db, 'users', studentUid, 'achievements');
      const snaps = await getDocs(aCol);
      const list: FirestoreAchievement[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreAchievement));
      return list;
    } catch (e) {
      console.warn('GameService.getStudentAchievements error:', e);
      return [];
    }
  }
}
