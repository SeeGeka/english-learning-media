/**
 * DAKI English Vocabulary Learning — Authentication & User Profile Service
 * Handles user authentication with Firebase Auth & Firestore Users collection
 */

import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile,
  type UserCredential,
  type User
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import type { FirestoreUser, UserRole } from '../types/database';

export class AuthService {
  /**
   * Listen to Firebase Auth state changes and fetch Firestore user doc
   */
  public static onAuthChanged(callback: (user: FirestoreUser | null) => void): () => void {
    return onAuthStateChanged(auth, async (fbUser: User | null) => {
      if (!fbUser) {
        callback(null);
        return;
      }
      try {
        const userDoc = await this.getUserProfile(fbUser.uid);
        if (userDoc) {
          callback(userDoc);
        } else {
          // Auto create base profile if not existing
          const fallbackUser: FirestoreUser = {
            uid: fbUser.uid,
            fullName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Pengguna',
            email: fbUser.email || '',
            photoURL: fbUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(fbUser.displayName || 'U')}&background=4285F4&color=fff`,
            role: 'student',
            isProfileComplete: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          };
          await this.createUserProfile(fallbackUser);
          callback(fallbackUser);
        }
      } catch (err) {
        console.warn('Auth state fetch error, fallback provided:', err);
        callback(null);
      }
    });
  }

  /**
   * Register with Email & Password
   */
  public static async registerWithEmail(
    email: string,
    pass: string,
    fullName: string,
    role: UserRole
  ): Promise<FirestoreUser> {
    const cred: UserCredential = await createUserWithEmailAndPassword(auth, email, pass);
    const fbUser = cred.user;

    try {
      await updateProfile(fbUser, { displayName: fullName });
    } catch (e) {
      console.warn('Error updating profile displayName in Auth:', e);
    }

    const newUser: FirestoreUser = {
      uid: fbUser.uid,
      fullName,
      email,
      role,
      photoURL: `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=${role === 'teacher' ? '10B981' : 'FF6B6B'}&color=fff&bold=true`,
      isProfileComplete: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await this.createUserProfile(newUser);
    return newUser;
  }

  /**
   * Sign In with Email & Password
   */
  public static async loginWithEmail(email: string, pass: string): Promise<FirestoreUser> {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    const userDoc = await this.getUserProfile(cred.user.uid);
    if (userDoc) return userDoc;

    // Create record if somehow missing
    const fallback: FirestoreUser = {
      uid: cred.user.uid,
      fullName: cred.user.displayName || email.split('@')[0],
      email,
      role: 'student',
      isProfileComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await this.createUserProfile(fallback);
    return fallback;
  }

  /**
   * Google Sign-In with popup
   */
  public static async loginWithGoogle(defaultRole: UserRole = 'student'): Promise<FirestoreUser> {
    const cred = await signInWithPopup(auth, googleProvider);
    const fbUser = cred.user;
    const existing = await this.getUserProfile(fbUser.uid);
    if (existing) {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        updatedAt: serverTimestamp()
      }).catch(() => {});
      return existing;
    }

    const newUser: FirestoreUser = {
      uid: fbUser.uid,
      fullName: fbUser.displayName || 'Google User',
      email: fbUser.email || '',
      photoURL: fbUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(fbUser.displayName || 'U')}&background=4285F4&color=fff`,
      role: defaultRole,
      isProfileComplete: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await this.createUserProfile(newUser);
    return newUser;
  }

  /**
   * Get user profile document from Firestore
   */
  public static async getUserProfile(uid: string): Promise<FirestoreUser | null> {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        return snap.data() as FirestoreUser;
      }
      return null;
    } catch (e) {
      console.warn('getUserProfile error:', e);
      return null;
    }
  }

  /**
   * Create user profile in Firestore
   */
  public static async createUserProfile(user: FirestoreUser): Promise<void> {
    try {
      await setDoc(doc(db, 'users', user.uid), user, { merge: true });
    } catch (e) {
      console.warn('createUserProfile error:', e);
    }
  }

  /**
   * Send password reset email
   */
  public static async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email);
  }

  /**
   * Sign out user
   */
  public static async signOut(): Promise<void> {
    await fbSignOut(auth);
  }
}
