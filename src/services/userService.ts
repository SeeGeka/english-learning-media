/**
 * DAKI English Vocabulary Learning — User Service
 * Manages user profile updates, role validations, and profile completion
 */

import {
  doc,
  getDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import type { FirestoreUser, UserRole } from '../types/database';

export class UserService {
  /**
   * Get user by UID
   */
  public static async getUserById(uid: string): Promise<FirestoreUser | null> {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? (snap.data() as FirestoreUser) : null;
    } catch (e) {
      console.warn('UserService.getUserById error:', e);
      return null;
    }
  }

  /**
   * Update profile fields (with role-protection)
   */
  public static async updateProfile(
    uid: string,
    updates: Partial<Omit<FirestoreUser, 'uid' | 'role' | 'createdAt'>>
  ): Promise<boolean> {
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...updates,
        updatedAt: serverTimestamp()
      });
      return true;
    } catch (e) {
      console.warn('UserService.updateProfile error:', e);
      return false;
    }
  }

  /**
   * Query users by role (e.g. teachers querying students)
   */
  public static async getUsersByRole(role: UserRole): Promise<FirestoreUser[]> {
    try {
      const q = query(collection(db, 'users'), where('role', '==', role));
      const snaps = await getDocs(q);
      const list: FirestoreUser[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreUser));
      return list;
    } catch (e) {
      console.warn('UserService.getUsersByRole error:', e);
      return [];
    }
  }
}
