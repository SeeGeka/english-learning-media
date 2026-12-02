/**
 * DAKI English Vocabulary Learning — Class & Membership Service
 * Handles classroom creation, join codes, members management, and queries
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
import type { FirestoreClass, FirestoreClassMember } from '../types/database';

export class ClassService {
  /**
   * Create a new classroom (Teacher only)
   */
  public static async createClass(
    data: Omit<FirestoreClass, 'classId' | 'memberCount' | 'isActive' | 'createdAt' | 'updatedAt'> & { classId?: string }
  ): Promise<FirestoreClass> {
    const classId = data.classId || `cls_${Date.now()}`;
    const newClass: FirestoreClass = {
      ...data,
      classId,
      memberCount: 0,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, 'classes', classId), newClass);
    return newClass;
  }

  /**
   * Get class by ID
   */
  public static async getClassById(classId: string): Promise<FirestoreClass | null> {
    try {
      const snap = await getDoc(doc(db, 'classes', classId));
      return snap.exists() ? (snap.data() as FirestoreClass) : null;
    } catch (e) {
      console.warn('ClassService.getClassById error:', e);
      return null;
    }
  }

  /**
   * Get class by unique joining code
   */
  public static async getClassByCode(classCode: string): Promise<FirestoreClass | null> {
    try {
      const upper = classCode.trim().toUpperCase();
      const q = query(collection(db, 'classes'), where('classCode', '==', upper));
      const snaps = await getDocs(q);
      if (!snaps.empty) {
        return snaps.docs[0].data() as FirestoreClass;
      }
      return null;
    } catch (e) {
      console.warn('ClassService.getClassByCode error:', e);
      return null;
    }
  }

  /**
   * Get all classes owned by a specific teacher
   */
  public static async getTeacherClasses(teacherId: string): Promise<FirestoreClass[]> {
    try {
      const q = query(collection(db, 'classes'), where('teacherId', '==', teacherId));
      const snaps = await getDocs(q);
      const list: FirestoreClass[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreClass));
      return list;
    } catch (e) {
      console.warn('ClassService.getTeacherClasses error:', e);
      return [];
    }
  }

  /**
   * Update classroom metadata
   */
  public static async updateClass(
    classId: string,
    updates: Partial<Omit<FirestoreClass, 'classId' | 'teacherId' | 'createdAt'>>
  ): Promise<boolean> {
    try {
      await updateDoc(doc(db, 'classes', classId), {
        ...updates,
        updatedAt: serverTimestamp()
      });
      return true;
    } catch (e) {
      console.warn('ClassService.updateClass error:', e);
      return false;
    }
  }

  /**
   * Delete class and cascade its memberships
   */
  public static async deleteClass(classId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'classes', classId));
      // Delete memberships
      const members = await this.getClassMembers(classId);
      for (const m of members) {
        await deleteDoc(doc(db, 'classMembers', m.membershipId));
      }
      return true;
    } catch (e) {
      console.warn('ClassService.deleteClass error:', e);
      return false;
    }
  }

  // =========================================================================
  // Membership Methods
  // =========================================================================

  /**
   * Join classroom using classCode
   */
  public static async joinClassByCode(
    classCode: string,
    student: { uid: string; fullName: string; email: string; photoURL?: string }
  ): Promise<{ success: boolean; message: string; classroom?: FirestoreClass }> {
    const classroom = await this.getClassByCode(classCode);
    if (!classroom) {
      return { success: false, message: `Kode kelas "${classCode.toUpperCase()}" tidak ditemukan.` };
    }

    // Check duplicate membership
    const membershipId = `${classroom.classId}_${student.uid}`;
    const checkSnap = await getDoc(doc(db, 'classMembers', membershipId));
    if (checkSnap.exists()) {
      return { success: false, message: `Anda sudah terdaftar di kelas "${classroom.className}".`, classroom };
    }

    // Create membership record
    const memberDoc: FirestoreClassMember = {
      membershipId,
      classId: classroom.classId,
      studentId: student.uid,
      teacherId: classroom.teacherId,
      studentName: student.fullName,
      studentEmail: student.email,
      photoURL: student.photoURL,
      joinedAt: serverTimestamp(),
      status: 'active'
    };

    await setDoc(doc(db, 'classMembers', membershipId), memberDoc);

    // Increment member count in class
    await updateDoc(doc(db, 'classes', classroom.classId), {
      memberCount: (classroom.memberCount || 0) + 1,
      updatedAt: serverTimestamp()
    }).catch(() => {});

    return { success: true, message: `Berhasil bergabung ke kelas "${classroom.className}"! 🎉`, classroom };
  }

  /**
   * Get all members of a class
   */
  public static async getClassMembers(classId: string): Promise<FirestoreClassMember[]> {
    try {
      const q = query(collection(db, 'classMembers'), where('classId', '==', classId));
      const snaps = await getDocs(q);
      const list: FirestoreClassMember[] = [];
      snaps.forEach(d => list.push(d.data() as FirestoreClassMember));
      return list;
    } catch (e) {
      console.warn('ClassService.getClassMembers error:', e);
      return [];
    }
  }

  /**
   * Get classes joined by a student
   */
  public static async getStudentClasses(studentId: string): Promise<FirestoreClass[]> {
    try {
      const q = query(collection(db, 'classMembers'), where('studentId', '==', studentId));
      const snaps = await getDocs(q);
      const classes: FirestoreClass[] = [];
      for (const d of snaps.docs) {
        const mem = d.data() as FirestoreClassMember;
        const c = await this.getClassById(mem.classId);
        if (c) classes.push(c);
      }
      return classes;
    } catch (e) {
      console.warn('ClassService.getStudentClasses error:', e);
      return [];
    }
  }

  /**
   * Remove a student from class (Teacher action)
   */
  public static async removeStudentFromClass(membershipId: string, classId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'classMembers', membershipId));
      const c = await this.getClassById(classId);
      if (c && c.memberCount > 0) {
        await updateDoc(doc(db, 'classes', classId), {
          memberCount: c.memberCount - 1,
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('ClassService.removeStudentFromClass error:', e);
      return false;
    }
  }
}
