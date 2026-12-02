/**
 * Database Seed & Synchronization Service for DAKI English Vocabulary Learning
 * Seeds Firestore collections (vocabulary, sample quizzes, sample classes) if empty,
 * and synchronizes user progress, game history, and classroom members directly to Cloud Firestore.
 */

import {
  collection,
  doc,
  getDocs,
  setDoc,
  writeBatch,
  serverTimestamp,
  getDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { COMPREHENSIVE_VOCABULARY } from './vocabData';
import type { FirestoreVocabulary } from '../types/database';

export class DatabaseSyncService {
  private static isInitialized = false;

  /**
   * Initializes Firestore data:
   * 1. Checks if `vocabulary` collection has documents.
   * 2. If empty or missing, batch writes the comprehensive technical vocabulary list.
   */
  public static async initializeDatabaseSeed(): Promise<void> {
    if (this.isInitialized) return;
    this.isInitialized = true;

    try {
      const vocabSnap = await getDocs(collection(db, 'vocabulary'));
      if (vocabSnap.empty) {
        console.log('Seeding initial vocabulary into Firestore...');
        const batch = writeBatch(db);

        COMPREHENSIVE_VOCABULARY.forEach((v) => {
          const vocabRef = doc(db, 'vocabulary', v.vocabularyId);
          const vocabData: FirestoreVocabulary = {
            vocabularyId: v.vocabularyId,
            word: v.word,
            translation: v.meaning,
            pronunciation: v.pronunciation,
            definition: v.meaning,
            exampleSentence: v.exampleSentence,
            category: (v.category as any) || 'Workshop Tools',
            imageURL: v.imageURL,
            difficultyLevel: v.difficulty as any || 'Beginner',
            createdAt: serverTimestamp()
          };
          batch.set(vocabRef, vocabData);
        });

        await batch.commit();
        console.log(`Successfully seeded ${COMPREHENSIVE_VOCABULARY.length} vocabulary items to Firestore.`);
      }
    } catch (err) {
      console.warn('DatabaseSyncService.initializeDatabaseSeed notice:', err);
    }
  }

  /**
   * Load real vocabulary items from Firestore, with fallback to initial data
   */
  public static async fetchVocabulariesFromFirestore(): Promise<any[]> {
    try {
      const snap = await getDocs(collection(db, 'vocabulary'));
      if (!snap.empty) {
        const list: any[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            vocabularyId: data.vocabularyId || d.id,
            word: data.word,
            meaning: data.translation || data.definition,
            pronunciation: data.pronunciation || '',
            partOfSpeech: data.partOfSpeech || 'noun',
            category: data.category || 'General English',
            difficulty: data.difficultyLevel || 'Beginner',
            exampleSentence: data.exampleSentence || '',
            imageURL: data.imageURL || ''
          });
        });
        return list;
      }
    } catch (e) {
      console.warn('Error fetching vocabs from Firestore:', e);
    }
    return COMPREHENSIVE_VOCABULARY;
  }
}
