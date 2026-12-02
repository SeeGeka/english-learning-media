/**
 * Firebase Authentication & Firestore Services
 * Project: daki-english-vocabulary
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged,
  type Auth,
  type UserCredential,
  type User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  query,
  where,
  getDocs,
  deleteDoc,
  updateDoc,
  serverTimestamp,
  type Firestore
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: "AIzaSyB7bAUwLwruM3KnWTLiHKlBRPJyRSO-biU",
  authDomain: "daki-english-vocabulary.firebaseapp.com",
  projectId: "daki-english-vocabulary",
  storageBucket: "daki-english-vocabulary.firebasestorage.app",
  messagingSenderId: "295672687795",
  appId: "1:295672687795:web:a27b16f4f42fb173b1d4c6",
  measurementId: "G-98ZKQSZFJN"
};

let app: FirebaseApp;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApps()[0];
}

export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const googleProvider: GoogleAuthProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type UserRole = 'learner' | 'educator';

export interface FirestoreUserDoc {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  photoURL: string;
  provider: string;
  schoolName?: string;
  studentId?: string;
  teacherId?: string;
  grade?: string;
  department?: string;
  isProfileComplete?: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface GoogleUserResult {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role?: UserRole;
  isNewUser: boolean;
  isProfileComplete: boolean;
  userDoc?: FirestoreUserDoc;
}

/**
 * Perform genuine Firebase Google Authentication.
 * Triggers official Google popup window (accounts.google.com).
 * Checks whether user already exists in Firestore users collection.
 */
export async function authenticateWithGoogle(): Promise<GoogleUserResult> {
  const result: UserCredential = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const existingData = snap.data() as FirestoreUserDoc;
    return {
      uid: user.uid,
      displayName: existingData.fullName || user.displayName || 'Pengguna',
      email: user.email || existingData.email || '',
      photoURL: existingData.photoURL || user.photoURL || '',
      role: existingData.role,
      isNewUser: false,
      isProfileComplete: existingData.isProfileComplete ?? true,
      userDoc: existingData
    };
  } else {
    // New Google user — do not create dummy complete profile, detect as new
    return {
      uid: user.uid,
      displayName: user.displayName || '',
      email: user.email || '',
      photoURL: user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=4285F4&color=fff`,
      isNewUser: true,
      isProfileComplete: false
    };
  }
}

/**
 * Save complete registration profile to Firestore
 */
export async function saveCompletedUserProfile(
  profile: Omit<FirestoreUserDoc, 'createdAt' | 'updatedAt'>
): Promise<FirestoreUserDoc> {
  const userRef = doc(db, 'users', profile.uid);
  const finalDoc = {
    ...profile,
    isProfileComplete: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  await setDoc(userRef, finalDoc, { merge: true });
  return finalDoc as FirestoreUserDoc;
}

/**
 * Listen for Firebase Auth state changes.
 * Calls callback with user doc when logged in, or null when logged out.
 */
export function listenAuthState(
  callback: (userDoc: FirestoreUserDoc | null) => void
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          callback(snap.data() as FirestoreUserDoc);
        } else {
          // User authenticated but no Firestore doc yet — wait for getOrCreateUserDoc
          callback(null);
        }
      } catch {
        callback(null);
      }
    } else {
      callback(null);
    }
  });
}

export async function signOutUser(): Promise<void> {
  try {
    await fbSignOut(auth);
  } catch (e) {
    console.warn('Sign out error:', e);
  }
}

export interface AuthResult {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: UserRole;
}

/**
 * Register with Email & Password (new user).
 * Saves user doc to Firestore with given role and name.
 */
export async function registerWithEmail(
  email: string,
  password: string,
  fullName: string,
  role: UserRole
): Promise<AuthResult> {
  const result: UserCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = result.user;

  // Set display name in Firebase Auth
  try {
    await updateProfile(user, { displayName: fullName });
  } catch (e) {
    console.warn('Could not update profile name in Firebase Auth:', e);
  }

  // Save to Firestore with graceful fallback
  const photoURL = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=FF6B6B&color=fff&bold=true`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const newDoc = {
      uid: user.uid,
      fullName,
      email,
      role,
      photoURL,
      provider: 'email',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, newDoc);
  } catch (firestoreErr) {
    console.warn('Firestore write failed during registration, proceeding with Auth profile:', firestoreErr);
  }

  return {
    uid: user.uid,
    displayName: fullName,
    email,
    photoURL,
    role
  };
}

/**
 * Login with Email & Password (existing user).
 * Returns the user's saved role from Firestore.
 */
export async function loginWithEmail(
  email: string,
  password: string
): Promise<AuthResult> {
  const result: UserCredential = await signInWithEmailAndPassword(auth, email, password);
  const user = result.user;
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);
  
  if (snap.exists()) {
    const data = snap.data() as FirestoreUserDoc;
    return {
      uid: user.uid,
      displayName: data.fullName || user.displayName || 'Pengguna',
      email: data.email || user.email || '',
      photoURL: data.photoURL || user.photoURL || '',
      role: data.role || 'learner'
    };
  } else {
    return {
      uid: user.uid,
      displayName: user.displayName || email.split('@')[0],
      email: user.email || email,
      photoURL: user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=4285F4&color=fff`,
      role: 'learner'
    };
  }
}

/**
 * Send password reset email.
 */
export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export interface GameSessionPayload {
  studentId: string;
  studentEmail: string;
  gameType: string;
  score: number;
  xpEarned: number;
  correctAnswers: number;
  incorrectAnswers: number;
  durationSeconds: number;
  completedAt: string;
}

/**
 * Persist Game Session and update student progress in Firestore
 */
export async function recordGameSessionInFirestore(payload: GameSessionPayload): Promise<boolean> {
  try {
    // 1. Write to gameSessions collection
    const sessionsCol = collection(db, 'gameSessions');
    await addDoc(sessionsCol, {
      studentId: payload.studentId,
      studentEmail: payload.studentEmail,
      gameType: payload.gameType,
      score: payload.score,
      xpEarned: payload.xpEarned,
      correctAnswers: payload.correctAnswers,
      incorrectAnswers: payload.incorrectAnswers,
      duration: payload.durationSeconds,
      completedAt: serverTimestamp()
    });

    // 2. Update or create studentProgress document
    const progressRef = doc(db, 'studentProgress', payload.studentId);
    const progressSnap = await getDoc(progressRef);
    if (progressSnap.exists()) {
      const current = progressSnap.data() as {
        totalScore?: number;
        totalGamesPlayed?: number;
        vocabularyLearned?: number;
      };
      await setDoc(progressRef, {
        totalScore: (current.totalScore || 0) + payload.xpEarned,
        totalGamesPlayed: (current.totalGamesPlayed || 0) + 1,
        vocabularyLearned: (current.vocabularyLearned || 0) + payload.correctAnswers,
        lastActivity: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    } else {
      await setDoc(progressRef, {
        studentId: payload.studentId,
        studentEmail: payload.studentEmail,
        totalScore: payload.xpEarned,
        totalGamesPlayed: 1,
        totalQuizzesCompleted: 0,
        vocabularyLearned: payload.correctAnswers,
        lastActivity: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    return true;
  } catch (err) {
    console.warn('Firebase Firestore save session warning (falling back to local storage):', err);
    return false;
  }
}

/* ==========================================================================
   CLASSROOMS, QUIZZES & SUBMISSIONS FIRESTORE REPOSITORIES
   ========================================================================== */

import type { ClassroomItem, ClassMemberItem, CustomQuizItem, QuizSubmissionItem } from '../types/classroom';

/**
 * 1. Save or Update Classroom in Firestore
 */
export async function saveClassroomToFirestore(cls: ClassroomItem): Promise<boolean> {
  try {
    const ref = doc(db, 'classes', cls.classId);
    await setDoc(ref, {
      ...cls,
      updatedAt: serverTimestamp()
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('Firestore saveClassroom warning:', err);
    return false;
  }
}

/**
 * 2. Delete Classroom and its members in Firestore
 */
export async function deleteClassroomFromFirestore(classId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'classes', classId));
    // Remove member records for this class
    const membersQuery = query(collection(db, 'classMembers'), where('classId', '==', classId));
    const snaps = await getDocs(membersQuery);
    snaps.forEach(async (d) => {
      await deleteDoc(d.ref);
    });
    return true;
  } catch (err) {
    console.warn('Firestore deleteClassroom warning:', err);
    return false;
  }
}

/**
 * 3. Add Student to Class (Join Classroom)
 */
export async function joinClassroomInFirestore(member: ClassMemberItem): Promise<boolean> {
  try {
    const ref = doc(db, 'classMembers', member.membershipId);
    await setDoc(ref, {
      ...member,
      joinedAt: serverTimestamp()
    });
    return true;
  } catch (err) {
    console.warn('Firestore joinClassroom warning:', err);
    return false;
  }
}

/**
 * 4. Remove Student from Class
 */
export async function removeClassMemberFromFirestore(membershipId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'classMembers', membershipId));
    return true;
  } catch (err) {
    console.warn('Firestore removeClassMember warning:', err);
    return false;
  }
}

/**
 * 5. Save or Update Custom Quiz
 */
export async function saveCustomQuizToFirestore(quiz: CustomQuizItem): Promise<boolean> {
  try {
    const ref = doc(db, 'quizzes', quiz.quizId);
    await setDoc(ref, {
      ...quiz,
      updatedAt: serverTimestamp()
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('Firestore saveCustomQuiz warning:', err);
    return false;
  }
}

/**
 * 6. Delete Custom Quiz
 */
export async function deleteCustomQuizFromFirestore(quizId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'quizzes', quizId));
    return true;
  } catch (err) {
    console.warn('Firestore deleteCustomQuiz warning:', err);
    return false;
  }
}

/**
 * 7. Record Student Quiz Submission and Update Progress
 */
export async function recordQuizSubmissionInFirestore(sub: QuizSubmissionItem): Promise<boolean> {
  try {
    // Write submission
    const ref = doc(db, 'submissions', sub.submissionId);
    await setDoc(ref, {
      ...sub,
      submittedAt: serverTimestamp()
    });

    // Update student progress (XP, quizzes completed)
    const progressRef = doc(db, 'studentProgress', sub.studentId);
    const snap = await getDoc(progressRef);
    if (snap.exists()) {
      const cur = snap.data() as { totalScore?: number; totalQuizzesCompleted?: number };
      await setDoc(progressRef, {
        totalScore: (cur.totalScore || 0) + sub.xpEarned,
        totalQuizzesCompleted: (cur.totalQuizzesCompleted || 0) + 1,
        lastActivity: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    } else {
      await setDoc(progressRef, {
        studentId: sub.studentId,
        studentEmail: sub.studentEmail,
        totalScore: sub.xpEarned,
        totalQuizzesCompleted: 1,
        totalGamesPlayed: 0,
        vocabularyLearned: sub.correctAnswersCount,
        lastActivity: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    return true;
  } catch (err) {
    console.warn('Firestore recordQuizSubmission warning:', err);
    return false;
  }
}

/**
 * 8. Fetch all Classrooms from Firestore
 */
export async function fetchClassroomsFromFirestore(): Promise<ClassroomItem[]> {
  try {
    const snap = await getDocs(collection(db, 'classes'));
    const list: ClassroomItem[] = [];
    snap.forEach((d) => {
      const data = d.data() as ClassroomItem;
      list.push({
        ...data,
        classId: data.classId || d.id
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore fetchClassrooms warning:', err);
    return [];
  }
}

/**
 * 9. Fetch all Class Members from Firestore
 */
export async function fetchClassMembersFromFirestore(): Promise<ClassMemberItem[]> {
  try {
    const snap = await getDocs(collection(db, 'classMembers'));
    const list: ClassMemberItem[] = [];
    snap.forEach((d) => {
      const data = d.data() as ClassMemberItem;
      list.push({
        ...data,
        membershipId: data.membershipId || d.id
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore fetchClassMembers warning:', err);
    return [];
  }
}

/**
 * 10. Fetch Single Classroom by Join Code from Firestore
 */
export async function getClassroomByJoinCodeFromFirestore(code: string): Promise<ClassroomItem | null> {
  try {
    const upper = code.trim().toUpperCase();
    const q = query(collection(db, 'classes'), where('joinCode', '==', upper));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      const data = d.data() as ClassroomItem;
      return {
        ...data,
        classId: data.classId || d.id
      };
    }
    return null;
  } catch (err) {
    console.warn('Firestore getClassroomByJoinCode warning:', err);
    return null;
  }
}

/**
 * 11. Fetch all Custom Quizzes from Firestore
 */
export async function fetchCustomQuizzesFromFirestore(): Promise<CustomQuizItem[]> {
  try {
    const snap = await getDocs(collection(db, 'quizzes'));
    const list: CustomQuizItem[] = [];
    snap.forEach((d) => {
      const data = d.data() as CustomQuizItem;
      list.push({
        ...data,
        quizId: data.quizId || d.id
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore fetchCustomQuizzes warning:', err);
    return [];
  }
}

/**
 * 12. Fetch all Quiz Submissions from Firestore
 */
export async function fetchQuizSubmissionsFromFirestore(): Promise<QuizSubmissionItem[]> {
  try {
    const snap = await getDocs(collection(db, 'submissions'));
    const list: QuizSubmissionItem[] = [];
    snap.forEach((d) => {
      const data = d.data() as QuizSubmissionItem;
      list.push({
        ...data,
        submissionId: data.submissionId || d.id
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore fetchQuizSubmissions warning:', err);
    return [];
  }
}

export { app };
