/**
 * DAKI English Vocabulary Learning — Vocabulary Service
 * Manages vocabulary library, categories, search, and additions in Cloud Firestore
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
import type { FirestoreVocabulary, VocabularyCategory } from '../types/database';

export class VocabularyService {
  /**
   * Fetch all vocabulary items
   */
  public static async getAllVocabularies(): Promise<FirestoreVocabulary[]> {
    try {
      const snap = await getDocs(collection(db, 'vocabulary'));
      const list: FirestoreVocabulary[] = [];
      snap.forEach(d => list.push(d.data() as FirestoreVocabulary));
      return list;
    } catch (e) {
      console.warn('VocabularyService.getAllVocabularies error:', e);
      return [];
    }
  }

  /**
   * Get vocabularies by category
   */
  public static async getByCategory(cat: VocabularyCategory): Promise<FirestoreVocabulary[]> {
    try {
      const q = query(collection(db, 'vocabulary'), where('category', '==', cat));
      const snaps = await getDocs(q);
      const list: FirestoreVocabulary[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreVocabulary));
      return list;
    } catch (e) {
      console.warn('VocabularyService.getByCategory error:', e);
      return [];
    }
  }

  /**
   * Add new vocabulary item (Teacher only)
   */
  public static async addVocabulary(
    data: Omit<FirestoreVocabulary, 'vocabularyId' | 'createdAt'> & { vocabularyId?: string }
  ): Promise<FirestoreVocabulary> {
    const vocabularyId = data.vocabularyId || `voc_${Date.now()}`;
    const newVocab: FirestoreVocabulary = {
      ...data,
      vocabularyId,
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, 'vocabulary', vocabularyId), newVocab);
    return newVocab;
  }

  /**
   * Update vocabulary item
   */
  public static async updateVocabulary(
    vocabId: string,
    updates: Partial<Omit<FirestoreVocabulary, 'vocabularyId' | 'createdAt'>>
  ): Promise<boolean> {
    try {
      await updateDoc(doc(db, 'vocabulary', vocabId), updates);
      return true;
    } catch (e) {
      console.warn('VocabularyService.updateVocabulary error:', e);
      return false;
    }
  }

  /**
   * Delete vocabulary item
   */
  public static async deleteVocabulary(vocabId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'vocabulary', vocabId));
      return true;
    } catch (e) {
      console.warn('VocabularyService.deleteVocabulary error:', e);
      return false;
    }
  }
}
