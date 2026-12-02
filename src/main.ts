import { UserProfile, UserRole } from './types/auth';
import {
  authenticateWithGoogle,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
  signOutUser,
  listenAuthState,
  saveCompletedUserProfile,
  saveClassroomToFirestore,
  deleteClassroomFromFirestore,
  joinClassroomInFirestore,
  removeClassMemberFromFirestore,
  saveCustomQuizToFirestore,
  deleteCustomQuizFromFirestore,
  recordQuizSubmissionInFirestore,
  fetchClassroomsFromFirestore,
  fetchClassMembersFromFirestore,
  getClassroomByJoinCodeFromFirestore,
  fetchCustomQuizzesFromFirestore,
  fetchQuizSubmissionsFromFirestore,
  type FirestoreUserDoc,
  type AuthResult
} from './services/firebase';
import { dataStore, VocabularyItem, QuizItem } from './services/store';
import { MiniGamesModule } from './services/miniGames';
import { MotionFX } from './services/motionFX';
import { DatabaseSyncService } from './services/databaseSync';
import { ProgressService } from './services/progressService';
import { PixiVisualEngine } from './services/pixiEngine';
import { QuestService, QuestChapter, QuestQuestion, UserQuestProgress } from './services/questService';
import type {
  QuestionType,
  QuizQuestionItem,
  ClassroomItem,
  ClassMemberItem,
  CustomQuizItem,
  QuizSubmissionItem,
  StudentDetailPerformance,
  MatchingPair
} from './types/classroom';

/* ==========================================================================
   DAKI ENGLISH VOCABULARY LEARNING — MASTER CONTROLLER
   Student Main Page & Teacher Main Page + Real Google Authentication
   ========================================================================== */

class DakiStudioApp {
  private currentRole: UserRole = 'learner';
  private currentUser: UserProfile | null = null;
  private isRegisterMode: boolean = false;
  private audioEnabled: boolean = true;
  private audioCtx: AudioContext | null = null;

  // Flashcard State
  private currentFlashcardIndex: number = 0;
  private studentXP: number = 0;
  private masteredCount: number = 0;
  private studentStreak: number = 0;

  // Chapter & Quest Runner State
  private activeQuestChapter: QuestChapter | null = null;
  private activeQuestQuestionIdx: number = 0;
  private questSelectedMatching: { left?: string; right?: string } = {};
  private questMatchedPairsCount: number = 0;
  private questScrambleAnswer: string[] = [];
  private questQuizSelectedIdx: number | null = null;
  private viewingChapterId: number = 1;

  // Mini Games Module Engine
  private miniGames: MiniGamesModule | null = null;

  // Active Dedicated Quiz State (Supports Custom Quizzes with 5 question types)
  private activeCustomQuiz: CustomQuizItem | null = null;
  private activeQuestionIndex: number = 0;
  private userAnswers: Record<string, any> = {};
  private activeQuizTimerInterval: number | null = null;
  private remainingSeconds: number = 0;
  private activeQuizFilterClassId: string | null = null;

  // Quiz Builder In-Progress Draft State
  private builderQuestions: QuizQuestionItem[] = [];

  // Mascot Spoken Words
  private readonly mascotVocabSparks = [
    { en: 'Resilience', part: 'noun', id: 'Ketangguhan', example: 'Resilience turns small efforts into big progress.' },
    { en: 'Persevere', part: 'verb', id: 'Bertahan gigih', example: 'Great learners persevere when challenges arise.' },
    { en: 'Eloquent', part: 'adjective', id: 'Fasih & memikat', example: 'Her eloquent speech inspired the whole audience.' },
    { en: 'Curiosity', part: 'noun', id: 'Keingintahuan', example: 'Curiosity is the engine of lifelong learning.' },
    { en: 'Serendipity', part: 'noun', id: 'Keberuntungan indah', example: 'Finding this vocabulary platform was pure serendipity.' },
    { en: 'Perspective', part: 'noun', id: 'Sudut pandang', example: 'A fresh perspective makes difficult tasks easier.' }
  ];
  private currentMascotIndex: number = 0;

  // Complete Registration State
  private pendingGoogleUser: { uid: string; fullName: string; email: string; photoURL: string } | null = null;
  private regChosenRole: UserRole = 'learner';

  constructor() {
    this.initTelemetry();
    this.initAudioWaves();
    this.initAuthAndViews();
    this.initMascot();
    this.initStudentDashboard();
    this.initTeacherDashboard();
    this.initQuestRunner();
    this.initGoogleModal();

    // Attach global button press haptics & ripple micro-interactions
    MotionFX.attachPressEffect('button, .match-card-pill, .scramble-letter-tile, .quiz-option-btn, .s-tab-btn, .flashcard-btn');

    // Initialize PixiJS Visual Engine
    PixiVisualEngine.getInstance().init('pixi-canvas-container').catch(err => {
      console.warn('PixiVisualEngine init notice:', err);
    });

    // Initialize Firestore collections & seed if empty
    DatabaseSyncService.initializeDatabaseSeed().then(async () => {
      const liveVocabs = await DatabaseSyncService.fetchVocabulariesFromFirestore();
      if (liveVocabs && liveVocabs.length > 0) {
        dataStore.setVocabularies(liveVocabs);
        this.updateFlashcardView();
        this.renderStudentVault();
      }

      // Synchronize classrooms, members, custom quizzes and submissions across users and devices
      try {
        const [cloudClasses, cloudMembers, cloudQuizzes, cloudSubmissions] = await Promise.all([
          fetchClassroomsFromFirestore(),
          fetchClassMembersFromFirestore(),
          fetchCustomQuizzesFromFirestore(),
          fetchQuizSubmissionsFromFirestore()
        ]);
        if (cloudClasses.length > 0) {
          dataStore.syncClassrooms(cloudClasses);
        }
        if (cloudMembers.length > 0) {
          dataStore.syncClassMembers(cloudMembers);
        }
        if (cloudQuizzes.length > 0) {
          dataStore.syncCustomQuizzes(cloudQuizzes);
        }
        if (cloudSubmissions.length > 0) {
          dataStore.syncSubmissions(cloudSubmissions);
        }
        // Refresh views
        this.renderStudentEnrolledClasses();
        this.renderStudentQuizzes();
        if (this.currentUser?.role === 'educator') {
          this.renderTeacherClassrooms();
        }
      } catch (syncErr) {
        console.warn('Classroom cloud sync notice:', syncErr);
      }
    });

    // Listen to real Firebase Auth state — restores session on page reload
    listenAuthState((userDoc: FirestoreUserDoc | null) => {
      if (userDoc && !this.currentUser) {
        // Auto-restore session from Firebase
        this.currentUser = {
          userId: userDoc.uid,
          fullName: userDoc.fullName,
          email: userDoc.email,
          role: userDoc.role as UserRole,
          provider: 'google',
          photoURL: userDoc.photoURL,
          schoolName: userDoc.schoolName,
          studentId: userDoc.studentId,
          teacherId: userDoc.teacherId,
          grade: userDoc.grade,
          department: userDoc.department,
          isProfileComplete: userDoc.isProfileComplete ?? true,
          createdAt: typeof userDoc.createdAt === 'string' ? userDoc.createdAt : new Date().toISOString(),
          updatedAt: typeof userDoc.updatedAt === 'string' ? userDoc.updatedAt : new Date().toISOString()
        };

        if (userDoc.isProfileComplete === false) {
          this.openCompleteRegistration(userDoc.uid, userDoc.fullName, userDoc.email, userDoc.photoURL);
        } else {
          // Resync cloud classes when Firebase restores session
          fetchClassMembersFromFirestore().then(cloudMembers => {
            if (cloudMembers.length > 0) {
              dataStore.syncClassMembers(cloudMembers);
              this.renderStudentEnrolledClasses();
            }
          });

          if (userDoc.role === 'educator') {
            this.switchView('teacher');
          } else {
            this.switchView('student');
          }
        }
      } else if (!userDoc) {
        // Logged out — show login
        if (this.currentUser) {
          this.currentUser = null;
          localStorage.removeItem('daki_active_user');
          this.switchView('login');
        }
      }
    });

    // Fallback: restore from localStorage if Firebase is slow
    this.restoreSession();

    // Default: Jika belum ada session tersimpan, arahkan langsung ke halaman login
    if (!this.currentUser && !localStorage.getItem('daki_active_user')) {
      this.switchView('login');
    }
  }

  /* --------------------------------------------------------------------------
     1. Sound Synthesis (Web Audio API & Web Speech)
     -------------------------------------------------------------------------- */
  private getAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playClickSound(): void {
    if (!this.audioEnabled) return;
    try {
      const ctx = this.getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {}
  }

  private playSuccessSound(): void {
    if (!this.audioEnabled) return;
    try {
      const ctx = this.getAudioContext();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.09, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.2);
      });
    } catch {}
  }

  private playMascotPurr(): void {
    if (!this.audioEnabled) return;
    try {
      const ctx = this.getAudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.3);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(now + 0.3);
    } catch {}
  }

  private playWrongSound(): void {
    if (!this.audioEnabled) return;
    try {
      const ctx = this.getAudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(now + 0.18);
    } catch {}
  }

  private speakEnglishWord(word: string): void {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  }

  /* --------------------------------------------------------------------------
     2. View Routing & State Management
     -------------------------------------------------------------------------- */
  private switchView(view: 'login' | 'complete-profile' | 'student' | 'teacher' | 'games' | 'quiz'): void {
    const vLogin = document.getElementById('view-login');
    const vCompleteProfile = document.getElementById('view-complete-registration');
    const vStudent = document.getElementById('view-student-main');
    const vTeacher = document.getElementById('view-teacher-main');
    const vGames = document.getElementById('view-games-page');
    const vQuiz = document.getElementById('view-quiz-page');

    vLogin?.classList.add('hidden');
    vCompleteProfile?.classList.add('hidden');
    vStudent?.classList.add('hidden');
    vTeacher?.classList.add('hidden');
    vGames?.classList.add('hidden');
    vQuiz?.classList.add('hidden');

    // Only show background PixiJS floating pills on the login/landing screen to prevent UI bleed-through
    PixiVisualEngine.getInstance().setVisibility(view === 'login');

    if (view === 'login') {
      vLogin?.classList.remove('hidden');
      MotionFX.enterView(vLogin);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (view === 'complete-profile') {
      vCompleteProfile?.classList.remove('hidden');
      MotionFX.enterView(vCompleteProfile);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (view === 'student') {
      vStudent?.classList.remove('hidden');
      MotionFX.enterView(vStudent);
      this.renderStudentDashboard();
      this.handleDailyStreakCheck();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (view === 'teacher') {
      vTeacher?.classList.remove('hidden');
      MotionFX.enterView(vTeacher);
      this.renderTeacherDashboard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (view === 'games') {
      vGames?.classList.remove('hidden');
      MotionFX.enterView(vGames);
      this.initDedicatedGamesPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (view === 'quiz') {
      vQuiz?.classList.remove('hidden');
      MotionFX.enterView(vQuiz);
      this.initDedicatedQuizPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  private async setLoggedInUser(user: UserProfile): Promise<void> {
    this.currentUser = user;
    localStorage.setItem('daki_active_user', JSON.stringify(user));

    // Instantly resync classrooms, members and submissions to ensure all enrolled classes are retrieved
    try {
      const [cloudClasses, cloudMembers, cloudQuizzes, cloudSubmissions] = await Promise.all([
        fetchClassroomsFromFirestore(),
        fetchClassMembersFromFirestore(),
        fetchCustomQuizzesFromFirestore(),
        fetchQuizSubmissionsFromFirestore()
      ]);
      if (cloudClasses.length > 0) dataStore.syncClassrooms(cloudClasses);
      if (cloudMembers.length > 0) dataStore.syncClassMembers(cloudMembers);
      if (cloudQuizzes.length > 0) dataStore.syncCustomQuizzes(cloudQuizzes);
      if (cloudSubmissions.length > 0) dataStore.syncSubmissions(cloudSubmissions);
    } catch (syncErr) {
      console.warn('Post-login sync error:', syncErr);
    }

    if (user.role === 'educator') {
      this.switchView('teacher');
      this.showToast(`Selamat datang di Portal Pengajar, ${user.fullName}!`, 'success');
    } else {
      this.switchView('student');
      this.showToast(`Selamat datang, ${user.fullName}!`, 'success');
    }
  }

  private restoreSession(): void {
    try {
      const saved = localStorage.getItem('daki_active_user');
      if (saved) {
        const user = JSON.parse(saved) as UserProfile;
        this.currentUser = user;
        if (user.role === 'educator') {
          this.switchView('teacher');
        } else {
          this.switchView('student');
        }
      }
    } catch {}
  }

  private async logoutUser(): Promise<void> {
    await signOutUser();
    this.currentUser = null;
    localStorage.removeItem('daki_active_user');
    this.switchView('login');
    this.showToast('Anda telah keluar.', 'info');
  }

  private initGlobalGooglyEyes(): void {
    const handleMove = (e: MouseEvent | TouchEvent) => {
      const pupils = document.querySelectorAll('.googly-pupil');
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

      pupils.forEach((p) => {
        const pupilEl = p as HTMLElement;
        const eyeRect = pupilEl.parentElement?.getBoundingClientRect();
        if (!eyeRect) return;

        const eyeCenterX = eyeRect.left + eyeRect.width / 2;
        const eyeCenterY = eyeRect.top + eyeRect.height / 2;

        const deltaX = clientX - eyeCenterX;
        const deltaY = clientY - eyeCenterY;
        const angle = Math.atan2(deltaY, deltaX);
        const maxDist = pupilEl.parentElement?.classList.contains('googly-eye') ? 12 : 8;
        const distance = Math.min(maxDist, Math.hypot(deltaX, deltaY) / 18);

        const moveX = Math.cos(angle) * distance;
        const moveY = Math.sin(angle) * distance;

        pupilEl.style.transform = `translate(${moveX}px, ${moveY}px)`;
      });
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchmove', handleMove);
  }

  /* --------------------------------------------------------------------------
     3. Telemetry & Mascot
     -------------------------------------------------------------------------- */
  private initTelemetry(): void {
    const coordX = document.getElementById('coord-x');
    const coordY = document.getElementById('coord-y');
    const latencyVal = document.getElementById('latency-val');
    const mascotWrap = document.getElementById('mascot-art-wrap');

    window.addEventListener('mousemove', (e) => {
      if (coordX && coordY) {
        coordX.textContent = String(Math.round(e.clientX));
        coordY.textContent = String(Math.round(e.clientY));
      }
      if (mascotWrap) {
        const rect = mascotWrap.getBoundingClientRect();
        const deltaX = (e.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2);
        const deltaY = (e.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2);
        mascotWrap.style.transform = `perspective(1000px) rotateX(${-deltaY * 5}deg) rotateY(${deltaX * 7}deg) scale(1.01)`;
      }
    });

    setInterval(() => {
      if (latencyVal) {
        latencyVal.textContent = String(Math.floor(21 + Math.random() * 8));
      }
    }, 4000);
  }

  private initAudioWaves(): void {
    const trigger = document.getElementById('audio-wave-trigger');
    trigger?.addEventListener('click', () => {
      this.audioEnabled = !this.audioEnabled;
      trigger.style.opacity = this.audioEnabled ? '1' : '0.35';
      this.showToast(this.audioEnabled ? 'Audio feedback aktif' : 'Audio diheningkan', 'info');
      if (this.audioEnabled) this.playClickSound();
    });
  }

  private initMascot(): void {
    const mascotImg = document.getElementById('mascot-cat-img');
    const lookCloser = document.getElementById('look-closer-hint');
    const speech = document.getElementById('mascot-speech');
    const speechText = document.getElementById('mascot-speech-text');
    const btnCloseSpeech = document.getElementById('btn-close-speech');

    const triggerMascotSpark = (e?: MouseEvent) => {
      this.playMascotPurr();
      MotionFX.bounceMascot(mascotImg);
      const spark = this.mascotVocabSparks[this.currentMascotIndex];
      this.currentMascotIndex = (this.currentMascotIndex + 1) % this.mascotVocabSparks.length;

      // Spawn burst of joyful XP celebration particles on mascot click
      const rect = mascotImg?.getBoundingClientRect();
      if (rect) {
        const posX = e ? e.clientX : rect.left + rect.width / 2;
        const posY = e ? e.clientY : rect.top + rect.height / 3;
        MotionFX.burstXP(posX, posY, 18, `✨ ${spark.en}`);
      }

      if (speechText) {
        speechText.innerHTML = `
          <strong>${spark.en}</strong> (${spark.part}) = <em>${spark.id}</em><br/>
          <span style="font-size: 0.74rem; color: var(--text-muted); display:block; margin-top: 4px;">
            "${spark.example}"
          </span>
        `;
      }
      speech?.classList.remove('hidden');
      MotionFX.popBubble(speech);
    };

    mascotImg?.addEventListener('click', triggerMascotSpark);
    lookCloser?.addEventListener('click', triggerMascotSpark);
    lookCloser?.setAttribute('style', 'cursor: pointer; pointer-events: auto;');

    btnCloseSpeech?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.playClickSound();
      speech?.classList.add('hidden');
    });
  }

  /* --------------------------------------------------------------------------
     4. Auth Views & Role Switching — Login + Register + Firebase
     -------------------------------------------------------------------------- */
  private initAuthAndViews(): void {
    const roleLearnerBtn  = document.getElementById('role-learner-btn');
    const roleEducatorBtn = document.getElementById('role-educator-btn');
    const authForm        = document.getElementById('auth-form') as HTMLFormElement | null;
    const inputEmail      = document.getElementById('input-email') as HTMLInputElement | null;
    const inputPassword   = document.getElementById('input-password') as HTMLInputElement | null;
    const inputFullName   = document.getElementById('input-fullname') as HTMLInputElement | null;
    const fieldFullName   = document.getElementById('field-fullname');
    const btnTogglePwd    = document.getElementById('btn-toggle-pwd');
    const btnAuthText     = document.getElementById('btn-auth-text');
    const btnAuthArrow    = document.getElementById('btn-auth-arrow');
    const btnAuthSpinner  = document.getElementById('btn-auth-spinner');
    const btnToggleMode   = document.getElementById('btn-toggle-auth-mode');
    const togglePrompt    = document.getElementById('toggle-prompt');
    const googleBtnText   = document.getElementById('google-btn-text');
    const btnForgot       = document.getElementById('btn-forgot-password');

    // ── Role Switcher ──────────────────────────────────────────────────────
    roleLearnerBtn?.addEventListener('click', () => {
      this.playClickSound();
      this.currentRole = 'learner';
      roleLearnerBtn.classList.add('active');
      roleEducatorBtn?.classList.remove('active');
      if (!this.isRegisterMode) {
        if (btnAuthText) btnAuthText.textContent = 'Masuk ke Platform';
      }
    });

    roleEducatorBtn?.addEventListener('click', () => {
      this.playClickSound();
      this.currentRole = 'educator';
      roleEducatorBtn.classList.add('active');
      roleLearnerBtn?.classList.remove('active');
      if (!this.isRegisterMode) {
        if (btnAuthText) btnAuthText.textContent = 'Akses Portal Pengajar';
      }
    });

    // ── Show/hide password ─────────────────────────────────────────────────
    btnTogglePwd?.addEventListener('click', () => {
      this.playClickSound();
      if (!inputPassword) return;
      const isHidden = inputPassword.type === 'password';
      inputPassword.type = isHidden ? 'text' : 'password';
      btnTogglePwd.style.color = isHidden ? 'var(--text-primary)' : 'var(--text-muted)';
    });

    // ── Forgot Password ────────────────────────────────────────────────────
    btnForgot?.addEventListener('click', async () => {
      const email = inputEmail?.value.trim();
      if (!email) {
        this.showToast('Masukkan email kamu terlebih dahulu.', 'warning');
        return;
      }
      try {
        await resetPassword(email);
        this.showToast(`Link reset password dikirim ke ${email}`, 'success');
      } catch {
        this.showToast('Gagal mengirim email reset. Periksa alamat email kamu.', 'warning');
      }
    });

    // ── Toggle Login ↔ Register ────────────────────────────────────────────
    btnToggleMode?.addEventListener('click', () => {
      this.playClickSound();
      this.isRegisterMode = !this.isRegisterMode;

      const forgotBtn = document.getElementById('btn-forgot-password');
      if (this.isRegisterMode) {
        fieldFullName?.classList.remove('hidden');
        if (forgotBtn)     forgotBtn.style.display = 'none';
        if (btnAuthText)   btnAuthText.textContent   = 'Daftar Akun Baru';
        if (googleBtnText) googleBtnText.textContent = 'Daftar dengan Google';
        if (togglePrompt)  togglePrompt.textContent  = 'Sudah punya akun?';
        if (btnToggleMode) btnToggleMode.textContent = 'Masuk Sekarang';
        if (inputPassword) inputPassword.setAttribute('autocomplete', 'new-password');
        this.showToast('Mode pendaftaran akun baru.', 'info');
      } else {
        fieldFullName?.classList.add('hidden');
        if (forgotBtn)     forgotBtn.style.display = '';
        if (btnAuthText)   btnAuthText.textContent   = 'Masuk ke Platform';
        if (googleBtnText) googleBtnText.textContent = 'Lanjutkan dengan Google';
        if (togglePrompt)  togglePrompt.textContent  = 'Belum punya akun?';
        if (btnToggleMode) btnToggleMode.textContent = 'Daftar Sekarang';
        if (inputPassword) inputPassword.setAttribute('autocomplete', 'current-password');
      }
    });

    // ── Quick Demo Mode (Bypass Firebase for Instant Inspection) ────────────
    document.getElementById('btn-quick-demo-student')?.addEventListener('click', () => {
      this.playSuccessSound();
      this.setLoggedInUser({
        userId: 'test_student_123',
        fullName: 'Siswa Test',
        email: 'siswa.test@daki.edu',
        role: 'learner',
        provider: 'google',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      this.showToast('Masuk dengan mode demo siswa!', 'success');
    });

    // ── Email/Password Submit (Login or Register) ──────────────────────────
    authForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!inputEmail || !inputPassword) return;

      const email    = inputEmail.value.trim();
      const password = inputPassword.value;
      const fullName = inputFullName?.value.trim() || '';

      if (this.isRegisterMode && !fullName) {
        this.showToast('Masukkan nama lengkap kamu.', 'warning');
        return;
      }
      if (password.length < 6) {
        this.showToast('Password minimal 6 karakter.', 'warning');
        return;
      }

      // Show loading state
      if (btnAuthText)    btnAuthText.style.display   = 'none';
      if (btnAuthArrow)   btnAuthArrow.style.display  = 'none';
      if (btnAuthSpinner) btnAuthSpinner.style.display = 'inline';

      try {
        let result: AuthResult;

        if (this.isRegisterMode) {
          result = await registerWithEmail(email, password, fullName, this.currentRole);
          this.showToast(`Akun berhasil dibuat! Selamat datang, ${result.displayName} 🎉`, 'success');
        } else {
          result = await loginWithEmail(email, password);
        }

        this.playSuccessSound();
        this.setLoggedInUser({
          userId:    result.uid,
          fullName:  result.displayName,
          email:     result.email,
          role:      result.role as UserRole,
          provider:  'email',
          photoURL:  result.photoURL,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        console.error('Email Auth error:', err);
        let msg = 'Terjadi kesalahan saat masuk. Periksa email dan password Anda.';
        if (e?.code === 'auth/user-not-found' || e?.code === 'auth/invalid-credential') {
          msg = 'Email atau password salah.';
        } else if (e?.code === 'auth/email-already-in-use') {
          msg = 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.';
        } else if (e?.code === 'auth/weak-password') {
          msg = 'Password terlalu lemah. Gunakan minimal 6 karakter.';
        } else if (e?.code === 'auth/invalid-email') {
          msg = 'Format alamat email tidak valid.';
        } else if (e?.code === 'auth/too-many-requests') {
          msg = 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat.';
        }
        this.showToast(msg, 'warning');
      } finally {
        if (btnAuthText)    btnAuthText.style.display   = '';
        if (btnAuthArrow)   btnAuthArrow.style.display  = '';
        if (btnAuthSpinner) btnAuthSpinner.style.display = 'none';
      }
    });

    // ── Direct Bypass Access (Testing Mode) ──────────────────────────────
    document.getElementById('btn-direct-games')?.addEventListener('click', () => {
      this.playClickSound();
      this.showToast('Silakan masuk dengan akun Google atau Email resmi Anda untuk bermain.', 'info');
    });

    // ── Dedicated Page Launchers from Dashboard ───────────────────────────
    document.getElementById('btn-teacher-back-to-home')?.addEventListener('click', () => {
      this.playClickSound();
      this.switchView('student');
    });

    document.getElementById('btn-goto-games-page')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.playClickSound();
      this.switchView('games');
    });
    document.getElementById('card-launch-games-page')?.addEventListener('click', () => {
      this.playClickSound();
      this.switchView('games');
    });

    document.getElementById('btn-goto-quiz-page')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.playClickSound();
      this.activeQuizFilterClassId = null; // Show all assignments across all enrolled classes
      this.switchView('quiz');
    });
    document.getElementById('card-launch-quiz-page')?.addEventListener('click', () => {
      this.playClickSound();
      this.activeQuizFilterClassId = null; // Show all assignments across all enrolled classes
      this.switchView('quiz');
    });

    // Guru juga bisa langsung membuka Mini Games Lab
    document.getElementById('btn-teacher-open-games')?.addEventListener('click', () => {
      this.playClickSound();
      this.switchView('games');
    });

    // ── Return Back to Dashboard from Dedicated Pages ─────────────────────
    document.getElementById('btn-back-from-games')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.currentUser?.role === 'educator') {
        this.switchView('teacher');
      } else {
        this.switchView('student');
      }
    });
    document.getElementById('btn-back-from-quiz')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.currentUser?.role === 'educator') {
        this.switchView('teacher');
      } else {
        this.switchView('student');
      }
    });

    // ── Sidebar Nav Drawer (Buka Dashboard dari Sisi Kiri) ────────────────
    this.initSidebarDrawer();

    // ── Logout ─────────────────────────────────────────────────────────────
    document.getElementById('btn-student-logout')?.addEventListener('click', () => { this.playClickSound(); this.logoutUser(); });
    document.getElementById('btn-teacher-logout')?.addEventListener('click', () => { this.playClickSound(); this.logoutUser(); });
    document.getElementById('btn-games-logout')?.addEventListener('click', () => { this.playClickSound(); this.logoutUser(); });
    document.getElementById('btn-quiz-logout')?.addEventListener('click', () => { this.playClickSound(); this.logoutUser(); });

    // ── Dedicated Pages Duolingo Sidebar Navigation ──────────────────────────
    const attachCrossNav = (id: string, view: 'student' | 'games' | 'quiz', stab?: string) => {
      document.getElementById(id)?.addEventListener('click', () => {
        this.playClickSound();
        this.switchView(view);
        if (stab) {
          const tabBtn = document.querySelector(`.duo-nav-item[data-stab="${stab}"]`) as HTMLElement;
          tabBtn?.click();
        }
      });
    };

    // Mini Games Sidebar Items
    attachCrossNav('games-sidebar-nav-path', 'student', 'path');
    attachCrossNav('games-sidebar-nav-fc', 'student', 'flashcards');
    attachCrossNav('games-sidebar-nav-games', 'games');
    attachCrossNav('games-sidebar-nav-quiz', 'quiz');
    attachCrossNav('games-sidebar-nav-class', 'student', 'classrooms');
    attachCrossNav('games-sidebar-nav-vault', 'student', 'vault');
    attachCrossNav('games-sidebar-nav-stats', 'student', 'student-dashboard');

    // Quiz Sidebar Items
    attachCrossNav('quiz-sidebar-nav-path', 'student', 'path');
    attachCrossNav('quiz-sidebar-nav-fc', 'student', 'flashcards');
    attachCrossNav('quiz-sidebar-nav-games', 'games');
    attachCrossNav('quiz-sidebar-nav-quiz', 'quiz');
    attachCrossNav('quiz-sidebar-nav-class', 'student', 'classrooms');
    attachCrossNav('quiz-sidebar-nav-vault', 'student', 'vault');
    attachCrossNav('quiz-sidebar-nav-stats', 'student', 'student-dashboard');
  }

  /**
   * Sidebar Navigation Drawer Logic (Cleaned up - using native Duolingo sidebars)
   */
  private initSidebarDrawer(): void {
    // Legacy drawer replaced with unified responsive Duolingo layout
  }

  private updateDrawerUserProfile(): void {
    // Drawer retired
  }

  /* --------------------------------------------------------------------------
     5. Google Authentication — Real Firebase signInWithPopup
     -------------------------------------------------------------------------- */
  private initGoogleModal(): void {
    const btnGoogle = document.getElementById('btn-google-auth');
    const modal = document.getElementById('google-setup-modal');
    const btnCloseModal = document.getElementById('btn-close-google-modal');

    // Role selection inside fallback modal (if popup blocked)
    const gRoleLearner = document.getElementById('g-role-learner');
    const gRoleEducator = document.getElementById('g-role-educator');
    let chosenRole: UserRole = 'learner';

    gRoleLearner?.addEventListener('click', () => {
      this.playClickSound();
      chosenRole = 'learner';
      gRoleLearner.classList.add('active');
      gRoleEducator?.classList.remove('active');
    });

    gRoleEducator?.addEventListener('click', () => {
      this.playClickSound();
      chosenRole = 'educator';
      gRoleEducator.classList.add('active');
      gRoleLearner?.classList.remove('active');
    });

    // Primary Google Auth Button — Real Google popup & First-Time Registration Detection
    btnGoogle?.addEventListener('click', async () => {
      this.playClickSound();
      this.showToast('Menghubungkan ke Akun Google...', 'info');

      try {
        const res = await authenticateWithGoogle();
        this.playSuccessSound();

        // 1. If existing user with complete profile -> Direct to dashboard
        if (!res.isNewUser && res.isProfileComplete && res.role) {
          const userDoc = res.userDoc!;
          const profile: UserProfile = {
            userId: res.uid,
            fullName: userDoc.fullName || res.displayName,
            email: userDoc.email || res.email,
            role: userDoc.role,
            provider: 'google',
            photoURL: userDoc.photoURL || res.photoURL,
            schoolName: userDoc.schoolName,
            studentId: userDoc.studentId,
            teacherId: userDoc.teacherId,
            grade: userDoc.grade,
            department: userDoc.department,
            isProfileComplete: true,
            createdAt: typeof userDoc.createdAt === 'string' ? userDoc.createdAt : new Date().toISOString(),
            updatedAt: typeof userDoc.updatedAt === 'string' ? userDoc.updatedAt : new Date().toISOString()
          };

          this.setLoggedInUser(profile);
          this.showToast(`Selamat datang kembali, ${profile.fullName}!`, 'success');
        } else {
          // 2. New Google user OR incomplete profile -> Redirect to Complete Registration page
          this.showToast(`Autentikasi Google berhasil! Silakan lengkapi profil Anda.`, 'info');
          this.openCompleteRegistration(res.uid, res.displayName, res.email, res.photoURL);
        }
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        console.error('Real Google Auth error:', err);
        if (e?.code === 'auth/popup-closed-by-user') {
          this.showToast('Login Google dibatalkan oleh pengguna.', 'info');
        } else if (e?.code === 'auth/popup-blocked') {
          this.showToast('Pop-up login diblokir browser. Izinkan pop-up di address bar lalu coba lagi.', 'warning');
        } else if (e?.code === 'auth/unauthorized-domain') {
          this.showToast('Domain localhost belum diizinkan di Firebase Console > Authentication > Settings > Authorized domains.', 'warning');
        } else if (e?.code === 'auth/operation-not-allowed') {
          this.showToast('Google Sign-In belum di-ENABLE di Firebase Console.', 'warning');
        } else {
          this.showToast(`Gagal login Google (${e?.code || 'Error'}). Silakan periksa koneksi internet atau gunakan login email.`, 'warning');
        }
      }
    });

    btnCloseModal?.addEventListener('click', () => {
      this.playClickSound();
      modal?.classList.add('hidden');
    });
  }

  /**
   * Complete Registration Page logic (First-time detection handler)
   */
  private openCompleteRegistration(uid: string, fullName: string, email: string, photoURL: string): void {
    this.pendingGoogleUser = { uid, fullName, email, photoURL };
    this.switchView('complete-profile');

    const previewPhoto = document.getElementById('reg-photo-preview') as HTMLImageElement;
    const emailDisplay = document.getElementById('reg-auth-email-display');
    const inputFullName = document.getElementById('reg-fullname') as HTMLInputElement;
    const inputEmail = document.getElementById('reg-email') as HTMLInputElement;
    const groupStudentId = document.getElementById('reg-group-student-id');
    const groupTeacherId = document.getElementById('reg-group-teacher-id');
    const groupGrade = document.getElementById('reg-group-grade');
    const roleStudentBtn = document.getElementById('reg-role-student');
    const roleTeacherBtn = document.getElementById('reg-role-teacher');

    if (previewPhoto) previewPhoto.src = photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || 'U')}&background=4285F4&color=fff`;
    if (emailDisplay) emailDisplay.textContent = email;
    if (inputFullName) inputFullName.value = fullName;
    if (inputEmail) inputEmail.value = email;

    // Role switcher logic in registration form
    const setRole = (r: UserRole) => {
      this.regChosenRole = r;
      if (r === 'learner') {
        roleStudentBtn?.classList.add('active');
        roleTeacherBtn?.classList.remove('active');
        groupStudentId?.classList.remove('hidden');
        groupTeacherId?.classList.add('hidden');
        groupGrade?.classList.remove('hidden');
      } else {
        roleTeacherBtn?.classList.add('active');
        roleStudentBtn?.classList.remove('active');
        groupStudentId?.classList.add('hidden');
        groupTeacherId?.classList.remove('hidden');
        groupGrade?.classList.add('hidden');
      }
    };

    roleStudentBtn?.addEventListener('click', () => { this.playClickSound(); setRole('learner'); });
    roleTeacherBtn?.addEventListener('click', () => { this.playClickSound(); setRole('educator'); });

    // Initial setup with student default
    setRole('learner');

    // Registration Form Submission Handler
    const form = document.getElementById('form-complete-profile') as HTMLFormElement;
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (!this.pendingGoogleUser) return;

        const name = (document.getElementById('reg-fullname') as HTMLInputElement)?.value.trim();
        const school = (document.getElementById('reg-school') as HTMLInputElement)?.value.trim();
        const dept = (document.getElementById('reg-dept') as HTMLInputElement)?.value.trim();
        const studentId = (document.getElementById('reg-student-id') as HTMLInputElement)?.value.trim();
        const teacherId = (document.getElementById('reg-teacher-id') as HTMLInputElement)?.value.trim();
        const grade = (document.getElementById('reg-grade') as HTMLSelectElement)?.value;

        if (!name || !school || !dept) {
          this.showToast('Harap lengkapi semua bidang yang bertanda wajib.', 'warning');
          return;
        }

        const submitBtn = document.getElementById('btn-submit-registration') as HTMLButtonElement;
        const btnText = document.getElementById('btn-reg-text');
        if (submitBtn) submitBtn.disabled = true;
        if (btnText) btnText.textContent = 'Menyimpan ke Cloud Firestore...';

        try {
          const profileDoc: Parameters<typeof saveCompletedUserProfile>[0] = {
            uid: this.pendingGoogleUser.uid,
            fullName: name,
            email: this.pendingGoogleUser.email,
            photoURL: this.pendingGoogleUser.photoURL,
            role: this.regChosenRole,
            provider: 'google',
            schoolName: school,
            department: dept,
            ...(this.regChosenRole === 'learner' ? { studentId, grade } : { teacherId }),
            isProfileComplete: true
          };

          await saveCompletedUserProfile(profileDoc);
          this.playSuccessSound();

          const activeProfile: UserProfile = {
            userId: this.pendingGoogleUser.uid,
            fullName: name,
            email: this.pendingGoogleUser.email,
            role: this.regChosenRole,
            provider: 'google',
            photoURL: this.pendingGoogleUser.photoURL,
            schoolName: school,
            department: dept,
            studentId: this.regChosenRole === 'learner' ? studentId : undefined,
            teacherId: this.regChosenRole === 'educator' ? teacherId : undefined,
            grade: this.regChosenRole === 'learner' ? grade : undefined,
            isProfileComplete: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };

          this.pendingGoogleUser = null;
          this.setLoggedInUser(activeProfile);
          this.showToast(`Pendaftaran profil berhasil disimpan! Selamat datang, ${name} 🎉`, 'success');
        } catch (saveErr) {
          console.error('Error saving profile in Firestore:', saveErr);
          this.showToast('Gagal menyimpan profil ke Firestore. Silakan coba lagi.', 'warning');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
          if (btnText) btnText.textContent = 'Simpan Profil & Buka Dashboard';
        }
      };
    }
  }

  /* --------------------------------------------------------------------------
     6. Student Main Page (Flashcards, Game Arena, Quizzes, Vault)
     -------------------------------------------------------------------------- */
  private initStudentDashboard(): void {
    // Student Sub-tabs (Support both .s-tab-btn and .duo-nav-item)
    const sTabBtns = document.querySelectorAll('.s-tab-btn[data-stab], .duo-nav-item[data-stab]');
    sTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playClickSound();
        const stab = btn.getAttribute('data-stab');
        
        // Update active class on both tab buttons and sidebar nav items
        document.querySelectorAll('.s-tab-btn[data-stab], .duo-nav-item').forEach(b => {
          if (b.getAttribute('data-stab') === stab) {
            b.classList.add('active');
          } else {
            b.classList.remove('active');
          }
        });

        document.querySelectorAll('.s-tab-pane').forEach(p => p.classList.add('hidden'));
        document.getElementById(`pane-${stab}`)?.classList.remove('hidden');

        if (stab === 'games') {
          if (!this.miniGames) {
            this.miniGames = new MiniGamesModule('mini-games-root-container', {
              onXPUpdated: (xpGained, _total) => {
                this.studentXP += xpGained;
                this.masteredCount = Math.min(24, this.masteredCount + 1);

                // Record game played today for challenge
                const studentId = this.currentUser?.userId || 'guest';
                const todayStr = new Date().toISOString().split('T')[0];
                const prev = parseInt(localStorage.getItem(`daki_games_today_${studentId}_${todayStr}`) || '0', 10);
                localStorage.setItem(`daki_games_today_${studentId}_${todayStr}`, String(prev + 1));

                this.renderStudentDashboard();
                this.showToast(`+${xpGained} XP berhasil tersinkron ke profil!`, 'success');
              },
              playAudio: (type) => {
                if (type === 'click') this.playClickSound();
                else if (type === 'success') this.playSuccessSound();
                else if (type === 'wrong') this.playWrongSound();
                else if (type === 'purr') this.playMascotPurr();
              },
              showToast: (msg, type) => {
                this.showToast(msg, type);
              }
            });
          }
          if (this.currentUser) {
            this.miniGames.setUserContext(this.currentUser.userId, this.currentUser.email);
          }
          this.miniGames.renderGameSelectionHub();
        }
      });
    });

    // Tombol Navigasi Dashboard Khusus Siswa & Guru
    document.getElementById('duo-nav-student-dashboard')?.addEventListener('click', () => {
      this.playClickSound();
      document.querySelectorAll('.s-tab-pane').forEach(p => p.classList.add('hidden'));
      document.getElementById('pane-student-dashboard')?.classList.remove('hidden');
      document.querySelectorAll('.duo-nav-item').forEach(b => b.classList.remove('active'));
      document.getElementById('duo-nav-student-dashboard')?.classList.add('active');
    });

    // Flashcard Flip
    const flashcard = document.getElementById('interactive-flashcard');
    flashcard?.addEventListener('click', () => {
      this.playClickSound();
      flashcard.classList.toggle('flipped');
    });

    // Student Classroom Join Form
    this.initStudentClassroomsHub();

    // Pronunciation Speaker
    document.getElementById('btn-speak-fc')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const word = document.getElementById('fc-word')?.textContent || '';
      this.speakEnglishWord(word);
    });

    // Flashcard Navigation & Master Action
    document.getElementById('btn-fc-prev')?.addEventListener('click', () => {
      this.playClickSound();
      const vocabs = dataStore.getVocabularies();
      this.currentFlashcardIndex = (this.currentFlashcardIndex - 1 + vocabs.length) % vocabs.length;
      this.updateFlashcardView();
    });

    document.getElementById('btn-fc-master')?.addEventListener('click', (e) => {
      this.playSuccessSound();
      this.studentXP += 50;
      this.masteredCount = Math.min(8, this.masteredCount + 1);
      const targetBtn = e.currentTarget as HTMLElement;
      const rect = targetBtn ? targetBtn.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2 };
      MotionFX.burstXP(rect.left + 50, rect.top, 18, '+50 XP');
      this.showToast('+50 XP! Kosakata berhasil dikuasai.', 'success');

      const vocabs = dataStore.getVocabularies();
      this.currentFlashcardIndex = (this.currentFlashcardIndex + 1) % vocabs.length;
      this.updateFlashcardView();
    });

    // Daily Streak Topbar Pill Click: Show Streak status modal on demand
    document.getElementById('duo-streak-pill')?.addEventListener('click', () => {
      this.playClickSound();
      this.showDailyStreakModal(this.studentStreak);
    });

    // Reset All Progress Button Handler
    document.getElementById('btn-reset-user-progress')?.addEventListener('click', async () => {
      this.playClickSound();
      if (!confirm('Apakah Anda yakin ingin mereset semua progress belajar, XP, streak, dan evaluasi kuis menjadi 0?')) {
        return;
      }
      await this.resetAllUserProgress();
    });

    // Game Restart
    document.getElementById('btn-restart-game')?.addEventListener('click', () => {
      this.playClickSound();
      this.startVocabBlitzGame();
    });
  }

  private renderStudentDashboard(): void {
    if (!this.currentUser) return;

    // Header info
    const nameEl = document.getElementById('s-user-name');
    const emailEl = document.getElementById('s-user-email');
    const avatarTxt = document.getElementById('s-user-avatar-txt');
    const avatarImg = document.getElementById('s-user-avatar-img') as HTMLImageElement;

    if (nameEl) nameEl.textContent = this.currentUser.fullName;
    if (emailEl) emailEl.textContent = this.currentUser.email;

    if (this.currentUser.photoURL && avatarImg) {
      avatarImg.src = this.currentUser.photoURL;
      avatarImg.classList.remove('hidden');
      avatarTxt?.classList.add('hidden');
    } else if (avatarTxt) {
      avatarTxt.textContent = this.currentUser.fullName.split(' ').map(n => n[0]).slice(0, 2).join('');
      avatarTxt.classList.remove('hidden');
      avatarImg?.classList.add('hidden');
    }

    // Load fresh progress directly from Firestore for the authenticated user
    if (this.currentUser.userId) {
      ProgressService.getProgress(this.currentUser.userId).then((progress) => {
        if (progress) {
          this.studentXP = progress.totalXP || this.studentXP;
          this.masteredCount = Math.min(24, progress.vocabularyLearned || this.masteredCount);
          this.studentStreak = progress.learningStreak || 0;
          this.syncStreakVisuals(this.studentStreak);

          const valXp = document.getElementById('s-val-xp');
          const valWords = document.getElementById('s-val-words');
          const valXpDetail = document.getElementById('s-val-xp-detail');
          const valWordsDetail = document.getElementById('s-val-words-detail');
          const valLevelDetail = document.getElementById('s-val-level-detail');
          if (valXp) valXp.textContent = `${this.studentXP.toLocaleString()} XP`;
          if (valWords) valWords.textContent = `${this.masteredCount} Kata`;
          if (valXpDetail) valXpDetail.textContent = `${this.studentXP.toLocaleString()} XP`;
          if (valWordsDetail) valWordsDetail.textContent = `${this.masteredCount} Kata`;
          if (valLevelDetail) valLevelDetail.textContent = ProgressService.calculateLevel(this.studentXP);
        }
      }).catch(err => console.warn('ProgressService.getProgress load error:', err));
    }

    this.renderLearningPathNodes();
    this.updateFlashcardView();
    this.renderStudentQuizzes();
    this.renderStudentVault();
    this.renderStudentEnrolledClasses();
    this.renderDailyChallenges();
  }

  /* --------------------------------------------------------------------------
     Daily Challenges Widget Dynamic Renderer
     -------------------------------------------------------------------------- */
  private renderDailyChallenges(): void {
    const studentId = this.currentUser?.userId || 'guest';
    const todayStr = new Date().toISOString().split('T')[0];

    // Challenge 1: 50 XP today
    // Calculate XP gained today from submissions or current session
    const xpGoal = 50;
    const currentXP = this.studentXP || 0;
    const xpPercent = Math.min(100, Math.round((currentXP / xpGoal) * 100));

    const xpBar = document.getElementById('challenge-xp-bar');
    const xpReward = document.getElementById('challenge-xp-reward');
    if (xpBar) xpBar.style.width = `${xpPercent}%`;
    if (xpReward) {
      if (xpPercent >= 100) {
        xpReward.innerHTML = '✅';
        xpReward.style.color = 'var(--success-green)';
      } else {
        xpReward.innerHTML = '💎 +10';
        xpReward.style.color = '#1CB0F6';
      }
    }

    // Challenge 2: Selesaikan 1 game kosakata
    const gamesCompletedToday = parseInt(localStorage.getItem(`daki_games_today_${studentId}_${todayStr}`) || '0', 10);
    const gamePercent = gamesCompletedToday >= 1 ? 100 : 0;

    const gameBar = document.getElementById('challenge-game-bar');
    const gameReward = document.getElementById('challenge-game-reward');
    if (gameBar) gameBar.style.width = `${gamePercent}%`;
    if (gameReward) {
      if (gamePercent >= 100) {
        gameReward.innerHTML = '✅';
        gameReward.style.color = 'var(--success-green)';
      } else {
        gameReward.innerHTML = '⏳';
        gameReward.style.color = 'var(--text-muted)';
      }
    }
  }

  /* --------------------------------------------------------------------------
     Reset All User Progress System
     -------------------------------------------------------------------------- */
  private async resetAllUserProgress(): Promise<void> {
    const studentId = this.currentUser?.userId || 'guest';
    const studentEmail = this.currentUser?.email || '';

    // 1. Reset local state
    this.studentXP = 0;
    this.masteredCount = 0;
    this.studentStreak = 0;
    this.currentFlashcardIndex = 0;
    this.viewingChapterId = 1;

    // 2. Reset Quest Progression
    QuestService.resetUserProgress(studentId);
    if (studentId !== 'guest') {
      QuestService.resetUserProgress('guest');
    }

    // 3. Reset Submissions & Student scores in DataStore
    dataStore.resetProgressOnly();

    // 4. Reset in Firestore via ProgressService
    if (this.currentUser?.userId) {
      await ProgressService.resetProgress(this.currentUser.userId);
    }

    // 5. Clean up local streak flags & challenge flags
    localStorage.removeItem(`daki_last_login_date_${studentId}`);
    localStorage.removeItem(`daki_streak_claimed_${studentId}`);
    const todayStr = new Date().toISOString().split('T')[0];
    localStorage.removeItem(`daki_games_today_${studentId}_${todayStr}`);
    localStorage.removeItem(`daki_games_today_guest_${todayStr}`);

    // 6. Update all UI elements immediately
    this.syncStreakVisuals(0);

    const valXp = document.getElementById('s-val-xp');
    const valWords = document.getElementById('s-val-words');
    const valXpDetail = document.getElementById('s-val-xp-detail');
    const valWordsDetail = document.getElementById('s-val-words-detail');
    const valLevelDetail = document.getElementById('s-val-level-detail');
    const accEl = document.getElementById('dash-accuracy-val');
    const consEl = document.getElementById('dash-consistency-val');

    if (valXp) valXp.textContent = '0 XP';
    if (valWords) valWords.textContent = '0 Kata';
    if (valXpDetail) valXpDetail.textContent = '0 XP';
    if (valWordsDetail) valWordsDetail.textContent = '0 Kata';
    if (valLevelDetail) valLevelDetail.textContent = 'Level 1: Novice Mechanic';
    if (accEl) accEl.textContent = '0%';
    if (consEl) consEl.textContent = '0 / 10';

    this.renderLearningPathNodes();
    this.updateFlashcardView();
    this.renderStudentQuizzes();
    this.renderStudentVault();
    this.renderStudentEnrolledClasses();
    this.renderDailyChallenges();

    this.playSuccessSound();
    this.showToast('Seluruh progress belajar, XP, streak, dan evaluasi kuis telah berhasil di-reset ke 0!', 'success');
  }

  /* --------------------------------------------------------------------------
     Daily Streak & Visual Synchronizer
     -------------------------------------------------------------------------- */
  private syncStreakVisuals(streak: number): void {
    const isLit = streak > 0;

    // Update numbers
    const topStreak = document.getElementById('s-val-streak');
    const detailStreak = document.getElementById('s-val-streak-detail');
    const gamesStreak = document.getElementById('games-top-streak');
    const quizStreak = document.getElementById('quiz-top-streak');
    const qrStreak = document.getElementById('qr-streak-val');

    if (topStreak) topStreak.textContent = `${streak}`;
    if (detailStreak) detailStreak.textContent = `${streak} Hari`;
    if (gamesStreak) gamesStreak.textContent = `${streak}`;
    if (quizStreak) quizStreak.textContent = `${streak}`;
    if (qrStreak) qrStreak.textContent = `${streak} Hari`;

    // Update Fire Icons (Grayscale when 0, Glowing Orange Flame when > 0)
    const icons = [
      document.getElementById('duo-streak-icon'),
      document.getElementById('detail-streak-icon'),
      document.getElementById('games-streak-icon'),
      document.getElementById('quiz-streak-icon'),
      document.getElementById('qr-streak-icon')
    ];

    icons.forEach(icon => {
      if (!icon) return;
      if (isLit) {
        icon.style.filter = 'none';
        icon.style.textShadow = '0 0 10px rgba(255, 150, 0, 0.8), 0 0 20px rgba(234, 88, 12, 0.6)';
        icon.style.transform = 'scale(1.15)';
      } else {
        icon.style.filter = 'grayscale(1) opacity(0.4)';
        icon.style.textShadow = 'none';
        icon.style.transform = 'scale(1)';
      }
    });

    // Update pill color
    const streakPill = document.getElementById('duo-streak-pill');
    if (streakPill) {
      streakPill.style.color = isLit ? '#FF9600' : '#94A3B8';
    }
  }

  private handleDailyStreakCheck(): void {
    if (!this.currentUser?.userId || this.currentUser.role === 'educator') return;

    const studentId = this.currentUser.userId;
    const todayStr = new Date().toISOString().split('T')[0];
    const claimedDate = localStorage.getItem(`daki_streak_claimed_${studentId}`);

    // If already claimed today in this browser, don't pop up again
    if (claimedDate === todayStr) {
      ProgressService.getProgress(studentId).then(p => {
        if (p) {
          this.studentStreak = p.learningStreak || 0;
          this.syncStreakVisuals(this.studentStreak);
        }
      });
      return;
    }

    // Trigger daily login reward & streak update
    ProgressService.recordDailyLogin(studentId).then(({ streak, isNewStreakDay }) => {
      this.studentStreak = streak;
      this.syncStreakVisuals(streak);
      localStorage.setItem(`daki_streak_claimed_${studentId}`, todayStr);

      if (isNewStreakDay) {
        // Award +20 daily login XP
        this.studentXP += 20;
        ProgressService.awardGameXP(studentId, 20, 0);
        this.renderStudentDashboard();

        // Show streak modal
        this.showDailyStreakModal(streak);
      }
    });
  }

  private showDailyStreakModal(streak: number): void {
    const modal = document.getElementById('modal-daily-streak');
    const countEl = document.getElementById('streak-modal-count');
    const titleEl = document.getElementById('streak-modal-title');
    const descEl = document.getElementById('streak-modal-desc');

    if (countEl) countEl.textContent = `${streak} HARI`;
    if (titleEl) titleEl.textContent = streak > 1 ? `Streak ${streak} Hari Menyala! 🔥` : 'Streak Hari Pertama Menyala! 🔥';
    if (descEl) {
      descEl.textContent = streak > 1
        ? `Luar biasa! Kamu telah login ${streak} hari berturut-turut. Terus pertahankan api belajarmu!`
        : 'Selamat! Kamu telah menyalakan api belajarmu hari ini. Login kembali besok untuk melipatgandakan streak!';
    }

    modal?.classList.remove('hidden');
    this.playSuccessSound();

    // Burst celebration particles
    MotionFX.burstXP(window.innerWidth / 2, window.innerHeight / 2, 25, `🔥 STREAK ${streak} HARI!`);

    const btnClaim = document.getElementById('btn-claim-streak');
    if (btnClaim) {
      btnClaim.onclick = () => {
        this.playClickSound();
        modal?.classList.add('hidden');
      };
    }
  }

  private updateFlashcardView(): void {
    const vocabs = dataStore.getVocabularies();
    if (vocabs.length === 0) return;

    const current = vocabs[this.currentFlashcardIndex % vocabs.length];

    const fcPart = document.getElementById('fc-part');
    const fcWord = document.getElementById('fc-word');
    const fcPhonetic = document.getElementById('fc-phonetic');
    const fcMeaning = document.getElementById('fc-meaning');
    const fcExample = document.getElementById('fc-example');
    const fcProgressTxt = document.getElementById('fc-progress-txt');
    const fcProgressBar = document.getElementById('fc-progress-bar');
    const valXp = document.getElementById('s-val-xp');
    const valWords = document.getElementById('s-val-words');

    if (fcPart) fcPart.textContent = current.partOfSpeech.toUpperCase();
    if (fcWord) fcWord.textContent = current.word;
    if (fcPhonetic) fcPhonetic.textContent = current.pronunciation;
    if (fcMeaning) fcMeaning.textContent = current.meaning;
    if (fcExample) fcExample.textContent = `"${current.exampleSentence}"`;

    if (fcProgressTxt) fcProgressTxt.textContent = `${this.masteredCount} dari 8 Kata`;
    if (fcProgressBar) fcProgressBar.style.width = `${(this.masteredCount / 8) * 100}%`;
    if (valXp) valXp.textContent = `${this.studentXP.toLocaleString()} XP`;
    if (valWords) valWords.textContent = `${this.masteredCount} Kata`;

    // Reset card flip
    document.getElementById('interactive-flashcard')?.classList.remove('flipped');
  }

  private initDedicatedGamesPage(): void {
    // Sync active topbar profile chip
    const nameEl = document.getElementById('games-user-name');
    const roleEl = document.getElementById('games-user-role');
    const avatarTxt = document.getElementById('games-user-avatar-txt');
    const avatarImg = document.getElementById('games-user-avatar-img') as HTMLImageElement;

    if (this.currentUser) {
      if (nameEl) nameEl.textContent = this.currentUser.fullName;
      if (roleEl) roleEl.textContent = this.currentUser.role === 'educator' ? 'Guru' : 'Siswa';
      if (this.currentUser.photoURL && avatarImg) {
        avatarImg.src = this.currentUser.photoURL;
        avatarImg.classList.remove('hidden');
        avatarTxt?.classList.add('hidden');
      } else if (avatarTxt) {
        avatarTxt.textContent = this.currentUser.fullName.split(' ').map(n => n[0]).slice(0, 2).join('');
        avatarTxt.classList.remove('hidden');
        avatarImg?.classList.add('hidden');
      }

      // Sync stats in topbar
      const streakEl = document.getElementById('games-top-streak');
      const xpEl = document.getElementById('games-top-xp');
      const wordsEl = document.getElementById('games-top-words');
      if (streakEl) streakEl.textContent = `${this.studentStreak}`;
      if (xpEl) xpEl.textContent = `${this.studentXP.toLocaleString()}`;
      if (wordsEl) wordsEl.textContent = `${this.masteredCount}`;
      this.syncStreakVisuals(this.studentStreak);
    }

    if (!this.miniGames) {
      this.miniGames = new MiniGamesModule('mini-games-root-container', {
        onXPUpdated: (xpGained, _total) => {
          this.studentXP += xpGained;
          this.masteredCount = Math.min(24, this.masteredCount + 1);

          // Record game played today for challenge
          const studentId = this.currentUser?.userId || 'guest';
          const todayStr = new Date().toISOString().split('T')[0];
          const prev = parseInt(localStorage.getItem(`daki_games_today_${studentId}_${todayStr}`) || '0', 10);
          localStorage.setItem(`daki_games_today_${studentId}_${todayStr}`, String(prev + 1));

          this.renderStudentDashboard();
          this.showToast(`+${xpGained} XP berhasil tersinkron ke profil!`, 'success');
        },
        playAudio: (type) => {
          if (type === 'click') this.playClickSound();
          else if (type === 'success') this.playSuccessSound();
          else if (type === 'wrong') this.playWrongSound();
          else if (type === 'purr') this.playMascotPurr();
        },
        showToast: (msg, type) => {
          this.showToast(msg, type);
        }
      });
    }
    if (this.currentUser) {
      this.miniGames.setUserContext(this.currentUser.userId, this.currentUser.email);
    }
    this.miniGames.renderGameSelectionHub();
  }

  /* --------------------------------------------------------------------------
     CHAPTER & DAILY QUEST PROGRESSION ENGINE (5 QUESTIONS PER CHAPTER)
     -------------------------------------------------------------------------- */
  private initQuestRunner(): void {
    // Chapter Navigation Buttons
    document.getElementById('btn-chapter-prev')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.viewingChapterId > 1) {
        this.viewingChapterId--;
        this.renderLearningPathNodes();
      }
    });

    document.getElementById('btn-chapter-next')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.viewingChapterId < 5) {
        this.viewingChapterId++;
        this.renderLearningPathNodes();
      }
    });

    // Chapter Navigation Buttons for Teacher
    document.getElementById('btn-chapter-prev-teacher')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.viewingChapterId > 1) {
        this.viewingChapterId--;
        this.renderLearningPathNodes();
      }
    });

    document.getElementById('btn-chapter-next-teacher')?.addEventListener('click', () => {
      this.playClickSound();
      if (this.viewingChapterId < 5) {
        this.viewingChapterId++;
        this.renderLearningPathNodes();
      }
    });

    // Abort Quest
    document.getElementById('btn-abort-quest')?.addEventListener('click', () => {
      this.playClickSound();
      document.getElementById('view-quest-runner')?.classList.add('hidden');
      if (this.currentUser?.role === 'educator') {
        document.getElementById('view-teacher-main')?.classList.remove('hidden');
      } else {
        document.getElementById('view-student-main')?.classList.remove('hidden');
      }
      this.renderLearningPathNodes();
    });

    // Teacher Open Quest Button
    document.getElementById('btn-teacher-open-quest')?.addEventListener('click', () => {
      this.playClickSound();
      this.launchQuestChapter(1, 0);
    });

    // Quest Action Button (Submit Answer / Next Question)
    document.getElementById('btn-qr-action')?.addEventListener('click', () => {
      this.handleQuestAction();
    });
  }

  private renderLearningPathNodes(): void {
    const containers = [
      document.getElementById('duo-stepping-path-container'),
      document.getElementById('duo-stepping-path-container-teacher')
    ].filter((c): c is HTMLElement => !!c);

    if (containers.length === 0) return;

    const userId = this.currentUser?.userId || 'guest';
    const progress = QuestService.getUserProgress(userId);
    const chapter = QuestService.getChapter(this.viewingChapterId);

    // Update banner texts for both student and teacher headers
    const updateBanners = (suffix: string = '') => {
      const unitBadge = document.getElementById(`quest-unit-badge${suffix}`);
      const chapterTitle = document.getElementById(`quest-chapter-title${suffix}`);
      const chapterDesc = document.getElementById(`quest-chapter-desc${suffix}`);
      const chapterInd = document.getElementById(`quest-chapter-indicator${suffix}`);
      const pathHeader = document.getElementById(`quest-path-header${suffix}`);

      if (unitBadge) unitBadge.textContent = chapter.unitTitle;
      if (chapterTitle) chapterTitle.textContent = chapter.chapterTitle;
      if (chapterDesc) chapterDesc.textContent = suffix ? 'Pratinjau dan mainkan 5 soal tantangan interaktif per chapter yang dihadapi siswa.' : chapter.description;
      if (chapterInd) chapterInd.textContent = `CH ${this.viewingChapterId}/5`;
      if (pathHeader) {
        pathHeader.style.background = chapter.themeColor;
        pathHeader.style.border = 'none';
        pathHeader.style.boxShadow = 'var(--md-elevation-2)';
      }
    };

    updateBanners('');
    updateBanners('-teacher');

    const isChapterCompleted = progress.completedChapters.includes(this.viewingChapterId);
    const isCurrentActiveChapter = progress.currentChapterId === this.viewingChapterId;

    containers.forEach(container => {
      container.innerHTML = '';

      chapter.questions.forEach((q, idx) => {
        // Determine node status
        let nodeState: 'completed' | 'current' | 'locked' = 'locked';

        // For educator, allow previewing all nodes without locking them out
        if (this.currentUser?.role === 'educator') {
          nodeState = idx === 0 ? 'current' : 'completed';
        } else if (isChapterCompleted) {
          nodeState = 'completed';
        } else if (isCurrentActiveChapter) {
          if (idx < progress.currentQuestionIndex) {
            nodeState = 'completed';
          } else if (idx === progress.currentQuestionIndex) {
            nodeState = 'current';
          } else {
            nodeState = 'locked';
          }
        } else if (this.viewingChapterId < progress.currentChapterId) {
          nodeState = 'completed';
        } else {
          nodeState = 'locked';
        }

        const nodeDiv = document.createElement('div');
        const offsetClass = idx % 2 === 1 ? 'offset-right' : (idx === 2 ? 'offset-left' : '');
        nodeDiv.className = `path-node ${nodeState} ${offsetClass}`;
        nodeDiv.setAttribute('data-step', String(q.questionNumber));

        const typeIcon = q.type === 'matching' ? '⚡' : (q.type === 'scramble' ? '🧩' : (q.type === 'picture' ? '🖼️' : '🎯'));
        const stateIcon = nodeState === 'completed' ? '⭐' : (nodeState === 'current' ? '▶' : '🔒');

        nodeDiv.innerHTML = `
          ${nodeState === 'current' ? '<div class="node-callout">MULAI SEKARANG!</div>' : ''}
          <button type="button" class="node-btn ${nodeState === 'current' ? 'pulse' : ''}" ${nodeState === 'locked' ? 'disabled' : ''}>
            <span class="node-icon">${stateIcon}</span>
          </button>
          <span class="node-title">${q.title}</span>
          <span class="node-sub">${nodeState === 'completed' ? 'Selesai (+20 XP)' : (nodeState === 'current' ? `Tantangan Aktif (${typeIcon})` : 'Terkunci')}</span>
        `;

        if (nodeState !== 'locked') {
          const btn = nodeDiv.querySelector('button');
          btn?.addEventListener('click', () => {
            this.playClickSound();
            this.launchQuestChapter(this.viewingChapterId, idx);
          });
        }

        container.appendChild(nodeDiv);

        // Connector if not last
        if (idx < chapter.questions.length - 1) {
          const conn = document.createElement('div');
          conn.className = 'path-connector';
          container.appendChild(conn);
        }
      });

      // Checkpoint Chest at end of Chapter
      const chestConn = document.createElement('div');
      chestConn.className = 'path-connector';
      container.appendChild(chestConn);

      const chestNode = document.createElement('div');
      chestNode.className = `path-node ${isChapterCompleted || this.currentUser?.role === 'educator' ? 'completed' : 'locked'} offset-right`;
      chestNode.innerHTML = `
        <button type="button" class="node-btn chest-btn">
          <span class="node-icon">${isChapterCompleted || this.currentUser?.role === 'educator' ? '🏆' : '🎁'}</span>
        </button>
        <span class="node-title">Chapter ${this.viewingChapterId} Checkpoint Trophy</span>
        <span class="node-sub">${isChapterCompleted || this.currentUser?.role === 'educator' ? 'Kuasai Penuh (+100 XP)' : '+100 Bonus XP'}</span>
      `;
      container.appendChild(chestNode);
    });
  }

  private launchQuestChapter(chapterId: number, startQuestionIndex: number = 0): void {
    this.activeQuestChapter = QuestService.getChapter(chapterId);
    this.activeQuestQuestionIdx = startQuestionIndex;
    this.questSelectedMatching = {};
    this.questMatchedPairsCount = 0;
    this.questScrambleAnswer = [];
    this.questQuizSelectedIdx = null;

    // Show Quest Runner View
    document.querySelectorAll('.dashboard-viewport').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-quest-runner')?.classList.remove('hidden');

    // Ensure Pixi floating tokens/canvas are hidden while playing Quest runner so background gears/words don't bleed through
    PixiVisualEngine.getInstance().setVisibility(false);

    // Header updates
    const titleEl = document.getElementById('qr-header-title');
    if (titleEl) titleEl.textContent = `MISI HARIAN · CHAPTER ${chapterId}: ${this.activeQuestChapter.chapterTitle.toUpperCase()}`;

    const userId = this.currentUser?.userId || 'guest';
    const progress = QuestService.getUserProgress(userId);

    const streakVal = document.getElementById('qr-streak-val');
    const scoreVal = document.getElementById('qr-score-val');
    if (streakVal) streakVal.textContent = `${this.studentStreak} Hari`;
    if (scoreVal) scoreVal.textContent = `${this.studentXP} XP`;

    this.renderCurrentQuestQuestion();
  }

  private renderCurrentQuestQuestion(): void {
    if (!this.activeQuestChapter) return;
    const q = this.activeQuestChapter.questions[this.activeQuestQuestionIdx];
    if (!q) return;

    // Reset feedback and action state
    const feedbackBanner = document.getElementById('qr-feedback-banner');
    if (feedbackBanner) {
      feedbackBanner.className = 'hidden';
      feedbackBanner.innerHTML = '';
    }

    const actionBtn = document.getElementById('btn-qr-action');
    const actionBtnText = document.getElementById('btn-qr-action-text');
    if (actionBtn) {
      actionBtn.setAttribute('data-action-mode', 'check');
      actionBtn.style.background = 'var(--md-sys-color-primary)';
      actionBtn.style.border = 'none';
      actionBtn.style.boxShadow = 'var(--md-elevation-1)';
    }
    if (actionBtnText) actionBtnText.textContent = 'Periksa Jawaban';

    // Step Badge & Mode
    const stepBadge = document.getElementById('qr-step-badge');
    const modeIndicator = document.getElementById('qr-mode-indicator');
    if (stepBadge) stepBadge.textContent = `SOAL ${q.questionNumber} DARI 5`;
    if (modeIndicator) {
      const modeNames: Record<string, string> = {
        matching: 'MODE: PASANGKAN KATA (MATCH WORD)',
        scramble: 'MODE: SUSUN HURUF (GUESS WORD)',
        quiz: 'MODE: KUIS PILIHAN GANDA (QUIZ)',
        picture: 'MODE: TEBAK GAMBAR (PICTURE ID)'
      };
      modeIndicator.textContent = modeNames[q.type] || 'MODE PERMAINAN';
    }

    // Title & Prompt
    const qTitle = document.getElementById('qr-question-title');
    const qPrompt = document.getElementById('qr-question-prompt');
    if (qTitle) qTitle.textContent = q.title;
    if (qPrompt) qPrompt.textContent = q.prompt;

    // Progress Bar
    const progressPercent = document.getElementById('qr-progress-percent');
    const progressBarFill = document.getElementById('qr-progress-bar-fill');
    const percent = Math.round(((this.activeQuestQuestionIdx + 1) / 5) * 100);
    if (progressPercent) progressPercent.textContent = `${percent}%`;
    if (progressBarFill) progressBarFill.style.width = `${percent}%`;

    // Dynamic Arena
    const arena = document.getElementById('qr-dynamic-arena');
    if (!arena) return;
    arena.innerHTML = '';

    if (q.type === 'matching') {
      this.renderQuestMatchingArena(arena, q);
    } else if (q.type === 'scramble') {
      this.renderQuestScrambleArena(arena, q);
    } else if (q.type === 'quiz') {
      this.renderQuestQuizArena(arena, q);
    } else if (q.type === 'picture') {
      this.renderQuestPictureArena(arena, q);
    }
  }

  private renderQuestMatchingArena(container: HTMLElement, q: QuestQuestion): void {
    this.questSelectedMatching = {};
    this.questMatchedPairsCount = 0;
    const pairs = q.matchingPairs || [];
    const leftWords = pairs.map(p => p.left);
    const rightMeanings = pairs.map(p => p.right).sort(() => Math.random() - 0.5);

    const wrap = document.createElement('div');
    wrap.className = 'matching-columns-container';
    wrap.style.display = 'grid';
    wrap.style.gridTemplateColumns = '1fr 1fr';
    wrap.style.gap = '1.5rem';

    // Left Column (English words)
    const leftCol = document.createElement('div');
    leftCol.className = 'matching-column';
    leftCol.innerHTML = '<div class="col-header-label">KOSAKATA BAHASA INGGRIS</div>';
    leftWords.forEach(word => {
      const pill = document.createElement('div');
      pill.className = 'match-card-pill';
      pill.setAttribute('data-word', word);
      pill.innerHTML = `<strong>${word}</strong>`;
      pill.addEventListener('click', () => {
        this.playClickSound();
        if (pill.classList.contains('matched')) return;
        leftCol.querySelectorAll('.match-card-pill').forEach(p => p.classList.remove('selected'));
        pill.classList.add('selected');
        this.questSelectedMatching.left = word;
        this.checkMatchingPairSelection(pairs, wrap);
      });
      leftCol.appendChild(pill);
    });

    // Right Column (Indonesian meanings)
    const rightCol = document.createElement('div');
    rightCol.className = 'matching-column';
    rightCol.innerHTML = '<div class="col-header-label">ARTI &amp; DEFINISI INDONESIA</div>';
    rightMeanings.forEach(meaning => {
      const pill = document.createElement('div');
      pill.className = 'match-card-pill';
      pill.setAttribute('data-meaning', meaning);
      pill.innerHTML = `<span>${meaning}</span>`;
      pill.addEventListener('click', () => {
        this.playClickSound();
        if (pill.classList.contains('matched')) return;
        rightCol.querySelectorAll('.match-card-pill').forEach(p => p.classList.remove('selected'));
        pill.classList.add('selected');
        this.questSelectedMatching.right = meaning;
        this.checkMatchingPairSelection(pairs, wrap);
      });
      rightCol.appendChild(pill);
    });

    wrap.appendChild(leftCol);
    wrap.appendChild(rightCol);
    container.appendChild(wrap);
  }

  private checkMatchingPairSelection(pairs: { left: string; right: string }[], wrap: HTMLElement): void {
    if (!this.questSelectedMatching.left || !this.questSelectedMatching.right) return;

    const left = this.questSelectedMatching.left;
    const right = this.questSelectedMatching.right;
    const matched = pairs.some(p => p.left === left && p.right === right);

    const leftPill = wrap.querySelector(`.match-card-pill[data-word="${left}"]`) as HTMLElement;
    const rightPill = wrap.querySelector(`.match-card-pill[data-meaning="${right}"]`) as HTMLElement;

    if (matched) {
      this.playSuccessSound();
      leftPill?.classList.remove('selected');
      rightPill?.classList.remove('selected');
      leftPill?.classList.add('matched');
      rightPill?.classList.add('matched');
      this.questMatchedPairsCount++;
      this.questSelectedMatching = {};

      if (this.questMatchedPairsCount >= pairs.length) {
        this.showQuestFeedback(true, '🎉 Luar biasa! Semua pasangan kata berhasil dicocokkan dengan akurat.');
      }
    } else {
      this.playWrongSound();
      leftPill?.classList.add('shake');
      rightPill?.classList.add('shake');
      setTimeout(() => {
        leftPill?.classList.remove('shake', 'selected');
        rightPill?.classList.remove('shake', 'selected');
        this.questSelectedMatching = {};
      }, 500);
    }
  }

  private renderQuestScrambleArena(container: HTMLElement, q: QuestQuestion): void {
    this.questScrambleAnswer = [];
    const tiles = q.scrambleTiles || [];

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="scramble-answer-tray" id="quest-answer-tray" style="min-height: 70px; background: #F8FAFC; border: 2px dashed #CBD5E1; border-radius: 16px; display: flex; align-items: center; justify-content: center; gap: 0.6rem; padding: 1rem; margin-bottom: 1.5rem;">
        <span class="empty-tray-placeholder" style="color: #94A3B8; font-weight: 700;">Klik huruf di bawah untuk menyusun kata</span>
      </div>
      <div class="scramble-tiles-tray" id="quest-tiles-tray" style="display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; margin-bottom: 1.5rem;">
      </div>
      <div style="display: flex; justify-content: center;">
        <button type="button" class="btn-clear-scramble" id="btn-quest-clear-tiles" style="border: 2px solid #E2E8F0; padding: 0.6rem 1.2rem; border-radius: 12px; font-weight: 700; cursor: pointer;">
          ↺ Reset Huruf
        </button>
      </div>
    `;

    const tilesTray = wrap.querySelector('#quest-tiles-tray') as HTMLElement;
    const answerTray = wrap.querySelector('#quest-answer-tray') as HTMLElement;

    tiles.forEach((letter) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'scramble-letter-tile';
      tile.textContent = letter;
      tile.addEventListener('click', () => {
        this.playClickSound();
        if (tile.style.visibility === 'hidden') return;
        tile.style.visibility = 'hidden';
        this.questScrambleAnswer.push(letter);
        this.renderQuestScrambleAnswer(answerTray, tilesTray, q);
      });
      tilesTray.appendChild(tile);
    });

    wrap.querySelector('#btn-quest-clear-tiles')?.addEventListener('click', () => {
      this.playClickSound();
      this.questScrambleAnswer = [];
      tilesTray.querySelectorAll('button').forEach(b => (b.style.visibility = 'visible'));
      this.renderQuestScrambleAnswer(answerTray, tilesTray, q);
    });

    container.appendChild(wrap);
  }

  private renderQuestScrambleAnswer(answerTray: HTMLElement, tilesTray: HTMLElement, q: QuestQuestion): void {
    if (this.questScrambleAnswer.length === 0) {
      answerTray.innerHTML = '<span class="empty-tray-placeholder" style="color: #94A3B8; font-weight: 700;">Klik huruf di bawah untuk menyusun kata</span>';
      return;
    }

    answerTray.innerHTML = '';
    this.questScrambleAnswer.forEach((letter, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'answer-letter-chip';
      chip.textContent = letter;
      chip.addEventListener('click', () => {
        this.playClickSound();
        this.questScrambleAnswer.splice(idx, 1);
        // Restore one tile of this letter
        const hiddenTile = Array.from(tilesTray.querySelectorAll('button')).find(b => b.textContent === letter && b.style.visibility === 'hidden');
        if (hiddenTile) hiddenTile.style.visibility = 'visible';
        this.renderQuestScrambleAnswer(answerTray, tilesTray, q);
      });
      answerTray.appendChild(chip);
    });

    // Check if word completed
    if (this.questScrambleAnswer.join('') === q.originalWord?.replace(/\s+/g, '')) {
      this.playSuccessSound();
      this.showQuestFeedback(true, `⭐ Sempurna! Kosakata "${q.vocab.word}" (${q.vocab.meaning}) berhasil tersusun.`);
    }
  }

  private renderQuestQuizArena(container: HTMLElement, q: QuestQuestion): void {
    this.questQuizSelectedIdx = null;
    const options = q.quizOptions || [];

    const grid = document.createElement('div');
    grid.className = 'quiz-options-grid';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = '1fr 1fr';
    grid.style.gap = '1rem';

    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-option-btn';
      btn.innerHTML = `
        <span class="opt-letter">${String.fromCharCode(65 + idx)}</span>
        <span class="opt-label">${opt}</span>
      `;
      btn.addEventListener('click', () => {
        this.playClickSound();
        grid.querySelectorAll('.quiz-option-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.questQuizSelectedIdx = idx;
      });
      grid.appendChild(btn);
    });

    container.appendChild(grid);
  }

  private renderQuestPictureArena(container: HTMLElement, q: QuestQuestion): void {
    this.questQuizSelectedIdx = null;
    const options = q.quizOptions || [];

    const wrap = document.createElement('div');
    wrap.style.display = 'grid';
    wrap.style.gridTemplateColumns = '1fr 1fr';
    wrap.style.gap = '1.75rem';
    wrap.style.alignItems = 'center';

    // Left picture frame
    const frame = document.createElement('div');
    frame.className = 'picture-frame-wrapper';
    frame.style.background = '#ffffff';
    frame.style.border = '2px solid #E2E8F0';
    frame.style.borderRadius = '20px';
    frame.style.padding = '1.5rem';
    frame.style.display = 'flex';
    frame.style.alignItems = 'center';
    frame.style.justifyContent = 'center';
    frame.style.minHeight = '240px';
    frame.innerHTML = `<img src="${q.pictureUrl}" alt="Komponen Teknik" style="max-width: 100%; max-height: 200px; object-fit: contain;" />`;

    // Right options
    const grid = document.createElement('div');
    grid.style.display = 'flex';
    grid.style.flexDirection = 'column';
    grid.style.gap = '0.75rem';

    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-option-btn';
      btn.innerHTML = `
        <span class="opt-letter">${String.fromCharCode(65 + idx)}</span>
        <span class="opt-label">${opt}</span>
      `;
      btn.addEventListener('click', () => {
        this.playClickSound();
        grid.querySelectorAll('.quiz-option-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.questQuizSelectedIdx = idx;
      });
      grid.appendChild(btn);
    });

    wrap.appendChild(frame);
    wrap.appendChild(grid);
    container.appendChild(wrap);
  }

  private handleQuestAction(): void {
    const actionBtn = document.getElementById('btn-qr-action');
    const mode = actionBtn?.getAttribute('data-action-mode');

    if (mode === 'next') {
      this.playClickSound();
      this.advanceQuestStep();
      return;
    }

    // Verify current answer
    if (!this.activeQuestChapter) return;
    const q = this.activeQuestChapter.questions[this.activeQuestQuestionIdx];
    if (!q) return;

    if (q.type === 'matching') {
      const totalPairs = q.matchingPairs?.length || 0;
      if (this.questMatchedPairsCount < totalPairs) {
        this.playWrongSound();
        this.showToast('Cocokkan semua pasangan kata terlebih dahulu!', 'warning');
        return;
      }
      this.showQuestFeedback(true, 'Pasangan kata berhasil dicocokkan!');
    } else if (q.type === 'scramble') {
      const joined = this.questScrambleAnswer.join('');
      if (joined === q.originalWord?.replace(/\s+/g, '')) {
        this.showQuestFeedback(true, `Ejaan "${q.vocab.word}" tepat!`);
      } else {
        this.playWrongSound();
        this.showQuestFeedback(false, `Jawaban belum tepat. Coba susun kembali sesuai petunjuk.`);
      }
    } else if (q.type === 'quiz' || q.type === 'picture') {
      if (this.questQuizSelectedIdx === null) {
        this.playWrongSound();
        this.showToast('Pilih salah satu jawaban terlebih dahulu!', 'warning');
        return;
      }
      const isCorrect = this.questQuizSelectedIdx === q.correctIndex;
      if (isCorrect) {
        this.showQuestFeedback(true, `Jawaban benar! ${q.vocab.word}: ${q.vocab.meaning}`);
      } else {
        this.playWrongSound();
        this.showQuestFeedback(false, `Kurang tepat. Jawaban yang benar adalah: ${q.vocab.word}`);
      }
    }
  }

  private showQuestFeedback(isSuccess: boolean, message: string): void {
    const banner = document.getElementById('qr-feedback-banner');
    const actionBtn = document.getElementById('btn-qr-action');
    const actionBtnText = document.getElementById('btn-qr-action-text');

    if (banner) {
      banner.classList.remove('hidden');
      if (isSuccess) {
        banner.style.background = '#F0FDF4';
        banner.style.color = '#15803D';
        banner.style.border = '2px solid #86EFAC';
        banner.innerHTML = `✅ ${message}`;
        this.playSuccessSound();
      } else {
        banner.style.background = '#FEF2F2';
        banner.style.color = '#B91C1C';
        banner.style.border = '2px solid #FCA5A5';
        banner.innerHTML = `⚠️ ${message}`;
      }
    }

    if (isSuccess && actionBtn && actionBtnText) {
      actionBtn.setAttribute('data-action-mode', 'next');
      actionBtn.style.background = 'var(--md-sys-color-primary)';
      actionBtn.style.border = 'none';
      actionBtn.style.boxShadow = 'var(--md-elevation-1)';
      actionBtnText.textContent = this.activeQuestQuestionIdx >= 4 ? 'Selesaikan Chapter 🎉' : 'Lanjut Soal Berikutnya';
    }
  }

  private advanceQuestStep(): void {
    if (!this.activeQuestChapter) return;
    const qNum = this.activeQuestQuestionIdx + 1;
    const userId = this.currentUser?.userId || 'guest';

    // Award XP
    this.studentXP += 20;
    this.masteredCount = Math.min(24, this.masteredCount + 1);
    QuestService.completeQuestion(userId, this.activeQuestChapter.chapterId, qNum, 20);

    if (this.activeQuestQuestionIdx >= 4) {
      // Completed chapter!
      this.studentXP += 100;
      this.playSuccessSound();
      this.showToast(`🎉 Selamat! Anda telah menuntaskan Chapter ${this.activeQuestChapter.chapterId} (+100 Bonus XP)!`, 'success');

      // Return to path
      document.getElementById('view-quest-runner')?.classList.add('hidden');
      if (this.currentUser?.role === 'educator') {
        document.getElementById('view-teacher-main')?.classList.remove('hidden');
      } else {
        document.getElementById('view-student-main')?.classList.remove('hidden');
      }
      this.renderLearningPathNodes();
      this.renderStudentDashboard();
      return;
    }

    this.activeQuestQuestionIdx++;
    this.renderCurrentQuestQuestion();
  }

  /* --------------------------------------------------------------------------
     Dedicated Full-Page Student Quiz Assessment & Multi-Type Question Player
     -------------------------------------------------------------------------- */
  private initDedicatedQuizPage(): void {
    // Sync active quiz topbar profile chip
    const nameEl = document.getElementById('quiz-user-name');
    const roleEl = document.getElementById('quiz-user-role');
    const avatarTxt = document.getElementById('quiz-user-avatar-txt');
    const avatarImg = document.getElementById('quiz-user-avatar-img') as HTMLImageElement;

    if (this.currentUser) {
      if (nameEl) nameEl.textContent = this.currentUser.fullName;
      if (roleEl) roleEl.textContent = this.currentUser.role === 'educator' ? 'Guru' : 'Siswa';
      if (this.currentUser.photoURL && avatarImg) {
        avatarImg.src = this.currentUser.photoURL;
        avatarImg.classList.remove('hidden');
        avatarTxt?.classList.add('hidden');
      } else if (avatarTxt) {
        avatarTxt.textContent = this.currentUser.fullName.split(' ').map(n => n[0]).slice(0, 2).join('');
        avatarTxt.classList.remove('hidden');
        avatarImg?.classList.add('hidden');
      }

      // Sync stats in topbar
      const streakEl = document.getElementById('quiz-top-streak');
      const xpEl = document.getElementById('quiz-top-xp');
      const wordsEl = document.getElementById('quiz-top-words');
      if (streakEl) streakEl.textContent = `${this.studentStreak}`;
      if (xpEl) xpEl.textContent = `${this.studentXP.toLocaleString()}`;
      if (wordsEl) wordsEl.textContent = `${this.masteredCount}`;
      this.syncStreakVisuals(this.studentStreak);
    }
    const grid = document.getElementById('dedicated-quizzes-grid');
    const playerEl = document.getElementById('dedicated-quiz-player');
    const resultEl = document.getElementById('dedicated-quiz-result');
    if (!grid) return;

    grid.classList.remove('hidden');
    playerEl?.classList.add('hidden');
    resultEl?.classList.add('hidden');
    grid.innerHTML = '';

    // Clear active timer if running
    if (this.activeQuizTimerInterval) {
      clearInterval(this.activeQuizTimerInterval);
      this.activeQuizTimerInterval = null;
    }

    const studentId = this.currentUser?.userId || 'std_test_01';
    const studentEmail = this.currentUser?.email || '';
    const studentClasses = dataStore.getStudentClassrooms(studentId, studentEmail);
    const studentClassIds = studentClasses.map(c => c.classId);
    
    // Get published quizzes available to this student
    const allCustomQuizzes = dataStore.getCustomQuizzes({ publishedOnly: true });

    // If an active filter is set (user clicked on a specific classroom card)
    const targetFilterClass = this.activeQuizFilterClassId 
      ? studentClasses.find(c => c.classId === this.activeQuizFilterClassId) || dataStore.getClassroomById(this.activeQuizFilterClassId)
      : null;

    let availableQuizzes = allCustomQuizzes.filter(
      q => q.targetClassId === 'all' || studentClassIds.includes(q.targetClassId)
    );

    if (this.activeQuizFilterClassId) {
      availableQuizzes = availableQuizzes.filter(
        q => q.targetClassId === 'all' || q.targetClassId === this.activeQuizFilterClassId
      );
    }

    // Render Filter Bar / Header
    const filterBar = document.createElement('div');
    filterBar.className = 'quiz-filter-bar';
    filterBar.style.gridColumn = '1 / -1';
    filterBar.style.display = 'flex';
    filterBar.style.justifyContent = 'space-between';
    filterBar.style.alignItems = 'center';
    filterBar.style.flexWrap = 'wrap';
    filterBar.style.gap = '1rem';
    filterBar.style.background = '#ffffff';
    filterBar.style.padding = '1rem 1.25rem';
    filterBar.style.borderRadius = '16px';
    filterBar.style.border = '2px solid #E5E7EB';
    filterBar.style.borderBottom = '4px solid #CBD5E1';
    filterBar.style.marginBottom = '1.25rem';

    const filterInfo = document.createElement('div');
    filterInfo.style.display = 'flex';
    filterInfo.style.alignItems = 'center';
    filterInfo.style.gap = '0.75rem';

    if (targetFilterClass) {
      filterInfo.innerHTML = `
        <span style="font-size: 1.5rem;">🏛️</span>
        <div>
          <div style="font-size: 0.72rem; font-family: var(--font-mono); font-weight: 800; color: var(--duo-blue); text-transform: uppercase;">Menampilkan Kuis Untuk Kelas:</div>
          <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary);">${targetFilterClass.className} (${targetFilterClass.grade} • ${targetFilterClass.department})</div>
        </div>
      `;
    } else {
      filterInfo.innerHTML = `
        <span style="font-size: 1.5rem;">📚</span>
        <div>
          <div style="font-size: 0.72rem; font-family: var(--font-mono); font-weight: 800; color: var(--text-muted); text-transform: uppercase;">Daftar Semua Tugas &amp; Kuis:</div>
          <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary);">Semua Kelas (${studentClasses.length} Kelas yang Diikuti)</div>
        </div>
      `;
    }

    const filterActions = document.createElement('div');
    filterActions.style.display = 'flex';
    filterActions.style.gap = '0.5rem';

    if (this.activeQuizFilterClassId) {
      const btnClearFilter = document.createElement('button');
      btnClearFilter.type = 'button';
      btnClearFilter.className = 'btn-theme-pill';
      btnClearFilter.style.padding = '0.45rem 0.9rem';
      btnClearFilter.style.fontSize = '0.78rem';
      btnClearFilter.style.fontWeight = '700';
      btnClearFilter.innerHTML = '✕ Tampilkan Semua Kelas';
      btnClearFilter.addEventListener('click', () => {
        this.playClickSound();
        this.activeQuizFilterClassId = null;
        this.initDedicatedQuizPage();
      });
      filterActions.appendChild(btnClearFilter);
    }

    filterBar.appendChild(filterInfo);
    filterBar.appendChild(filterActions);
    grid.appendChild(filterBar);

    if (availableQuizzes.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'empty-classes-box';
      emptyDiv.style.gridColumn = '1 / -1';
      emptyDiv.style.padding = '3rem 1.5rem';
      emptyDiv.style.textAlign = 'center';
      emptyDiv.style.background = '#ffffff';
      emptyDiv.style.border = '1px dashed var(--border-subtle)';
      emptyDiv.style.borderRadius = 'var(--radius-card)';
      emptyDiv.innerHTML = `
        <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">📝</div>
        <h3 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 0.35rem;">Belum Ada Kuis Terbit</h3>
        <p style="font-size: 0.85rem; color: var(--text-muted); max-width: 440px; margin: 0 auto;">
          ${targetFilterClass 
            ? `Belum ada kuis yang terbit untuk kelas "${targetFilterClass.className}".` 
            : 'Guru Anda belum mempublikasikan kuis untuk kelas yang Anda ikuti. Silakan cek kembali beberapa saat lagi.'}
        </p>
      `;
      grid.appendChild(emptyDiv);
      return;
    }

    availableQuizzes.forEach((quiz) => {
      const alreadySubmitted = dataStore.getStudentSubmissionForQuiz(studentId, quiz.quizId, studentEmail);
      const card = document.createElement('div');
      card.className = 'quiz-card';
      card.innerHTML = `
        <div>
          <div class="quiz-card-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
            <span class="badge-part-speech" style="display: inline-flex; align-items: center; gap: 0.35rem; font-weight: 800; font-size: 0.75rem; padding: 0.35rem 0.65rem; border-radius: 8px; color: ${alreadySubmitted ? '#15803d' : 'var(--tbsm-accent)'}; background: ${alreadySubmitted ? '#DCFCE7' : '#F1F5F9'};">
              ${alreadySubmitted ? '✅ SELESAI' : '📝 TUGAS TERSEDIA'}
            </span>
            <span style="font-family: var(--font-mono); font-size: 0.7rem; font-weight: 700; color: var(--text-muted)">
              ${quiz.timeLimitMinutes === 0 ? 'TAK TERHINGGA ♾️' : `${quiz.timeLimitMinutes} MENIT`}
            </span>
          </div>
          <h4 style="font-size: 1.15rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.35rem;">${quiz.title}</h4>
          <p style="font-size: 0.82rem; color: var(--text-secondary); line-height: 1.4; margin-bottom: 0.75rem;">${quiz.description || 'Evaluasi penguasaan kosakata teknis & bengkel.'}</p>
          <div class="quiz-meta-row" style="display: flex; flex-wrap: wrap; gap: 0.75rem; font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">
            <span>📝 ${quiz.totalQuestions} Soal (${quiz.totalPoints} Poin)</span>
            <span>🏛️ ${quiz.targetClassName || 'Semua Kelas'}</span>
          </div>
          ${alreadySubmitted ? `
            <div style="margin-top: 0.85rem; padding: 0.65rem 0.85rem; background: #F0FDF4; border: 1.5px solid #86EFAC; border-radius: 12px; font-family: var(--font-mono); font-size: 0.75rem; color: #15803D; font-weight: 700; display: flex; justify-content: space-between; align-items: center;">
              <span>✓ Nilai Anda: <strong>${alreadySubmitted.score}/${alreadySubmitted.maxScore}</strong> (${alreadySubmitted.percentage}%)</span>
              <span style="color: #047857; font-weight: 800;">+${alreadySubmitted.xpEarned} XP</span>
            </div>
          ` : ''}
        </div>
        <button type="button" class="btn-theme-primary btn-start-quiz" data-qid="${quiz.quizId}" style="margin-top: 1.25rem; width: 100%; display: flex; justify-content: center; align-items: center; gap: 0.5rem; background: ${alreadySubmitted ? '#3B82F6' : 'var(--duo-green)'}; border-bottom-color: ${alreadySubmitted ? '#1D4ED8' : 'var(--duo-green-dark)'};">
          <span>${alreadySubmitted ? 'Kerjakan Ulang / Evaluasi' : 'Mulai Mengerjakan Kuis'}</span>
          <span>→</span>
        </button>
      `;

      card.querySelector('.btn-start-quiz')?.addEventListener('click', () => {
        this.playClickSound();
        this.startDedicatedQuizSession(quiz);
      });

      grid.appendChild(card);
    });

    // Wire review toggle button
    const btnToggleReview = document.getElementById('btn-qr-toggle-review');
    btnToggleReview?.addEventListener('click', () => {
      this.playClickSound();
      const reviewBox = document.getElementById('qr-review-container');
      if (reviewBox) {
        reviewBox.classList.toggle('hidden');
        btnToggleReview.textContent = reviewBox.classList.contains('hidden')
          ? 'Lihat Pembahasan Jawaban'
          : 'Sembunyikan Pembahasan';
      }
    });

    // Wire back to hub from completion screen
    document.getElementById('btn-qr-back-hub')?.addEventListener('click', () => {
      this.playClickSound();
      this.initDedicatedQuizPage();
    });
  }

  private startDedicatedQuizSession(quiz: CustomQuizItem): void {
    this.activeCustomQuiz = quiz;
    this.activeQuestionIndex = 0;
    this.userAnswers = {};

    const grid = document.getElementById('dedicated-quizzes-grid');
    const playerEl = document.getElementById('dedicated-quiz-player');
    const resultEl = document.getElementById('dedicated-quiz-result');

    grid?.classList.add('hidden');
    resultEl?.classList.add('hidden');
    playerEl?.classList.remove('hidden');

    // Abort button
    const btnAbort = document.getElementById('btn-abort-active-quiz');
    if (btnAbort) {
      btnAbort.onclick = () => {
        this.playClickSound();
        if (confirm('Yakin ingin membatalkan kuis? Jawaban belum tersimpan.')) {
          if (this.activeQuizTimerInterval) {
            clearInterval(this.activeQuizTimerInterval);
            this.activeQuizTimerInterval = null;
          }
          this.initDedicatedQuizPage();
        }
      };
    }

    // Countdown Timer (Supports 0 for infinite / no limit)
    const timerEl = document.getElementById('tq-timer');
    if (this.activeQuizTimerInterval) clearInterval(this.activeQuizTimerInterval);

    if (quiz.timeLimitMinutes === 0) {
      // Tak terhingga (Unlimited duration): stopwatch count-up
      this.remainingSeconds = 0;
      if (timerEl) timerEl.textContent = '♾️ Tanpa Batas';

      this.activeQuizTimerInterval = window.setInterval(() => {
        this.remainingSeconds++;
        if (timerEl) {
          const m = Math.floor(this.remainingSeconds / 60).toString().padStart(2, '0');
          const s = (this.remainingSeconds % 60).toString().padStart(2, '0');
          timerEl.textContent = `⏱️ ${m}:${s}`;
        }
      }, 1000);
    } else {
      // Countdown Timer
      this.remainingSeconds = (quiz.timeLimitMinutes || 5) * 60;
      this.activeQuizTimerInterval = window.setInterval(() => {
        this.remainingSeconds--;
        if (timerEl) {
          const m = Math.floor(this.remainingSeconds / 60).toString().padStart(2, '0');
          const s = (this.remainingSeconds % 60).toString().padStart(2, '0');
          timerEl.textContent = `${m}:${s}`;
        }

        if (this.remainingSeconds <= 0) {
          if (this.activeQuizTimerInterval) clearInterval(this.activeQuizTimerInterval);
          this.showToast('Waktu pengerjaan kuis telah habis! Mengirimkan jawaban...', 'warning');
          this.finishQuizSession();
        }
      }, 1000);
    }

    this.renderActiveCustomQuestion();

    // Next / Finish button handler
    const btnNext = document.getElementById('btn-tq-next');
    if (btnNext) {
      btnNext.onclick = () => {
        this.playClickSound();
        if (!this.activeCustomQuiz) return;
        const currentQ = this.activeCustomQuiz.questions[this.activeQuestionIndex];

        // Save current question's answer before proceeding
        const answered = this.captureCurrentQuestionAnswer(currentQ);
        if (!answered) {
          this.showToast('Harap berikan jawaban sebelum melanjutkan ke soal berikutnya.', 'warning');
          return;
        }

        this.activeQuestionIndex++;
        if (this.activeQuestionIndex < this.activeCustomQuiz.questions.length) {
          this.renderActiveCustomQuestion();
        } else {
          // Finished all questions
          this.finishQuizSession();
        }
      };
    }
  }

  private renderActiveCustomQuestion(): void {
    if (!this.activeCustomQuiz) return;
    const q = this.activeCustomQuiz.questions[this.activeQuestionIndex];
    if (!q) return;

    const titleEl = document.getElementById('tq-title');
    const idxEl = document.getElementById('tq-question-idx');
    const typeBadge = document.getElementById('tq-type-badge');
    const textEl = document.getElementById('tq-question-text');
    const dynamicBody = document.getElementById('tq-dynamic-question-body');
    const nextTxt = document.getElementById('btn-tq-next-txt');
    const progressBar = document.getElementById('tq-progress-bar');

    if (titleEl) titleEl.textContent = this.activeCustomQuiz.title;
    if (idxEl) idxEl.textContent = `SOAL ${this.activeQuestionIndex + 1} DARI ${this.activeCustomQuiz.questions.length}`;
    if (textEl) textEl.textContent = q.prompt;

    if (nextTxt) {
      nextTxt.textContent = this.activeQuestionIndex === this.activeCustomQuiz.questions.length - 1
        ? 'Selesaikan Kuis & Kumpulkan Jawaban'
        : 'Lanjut ke Soal Berikutnya';
    }

    if (progressBar) {
      const pct = ((this.activeQuestionIndex + 1) / this.activeCustomQuiz.questions.length) * 100;
      progressBar.style.width = `${pct}%`;
    }

    if (!dynamicBody) return;
    dynamicBody.innerHTML = '';

    // Render by Question Type
    switch (q.type) {
      case 'multiple_choice': {
        if (typeBadge) typeBadge.textContent = 'PILIHAN GANDA';
        const optWrap = document.createElement('div');
        optWrap.className = 'quiz-player-options-grid';
        optWrap.style.display = 'flex';
        optWrap.style.flexDirection = 'column';
        optWrap.style.gap = '0.75rem';
        optWrap.style.margin = '1.5rem 0';

        (q.options || []).forEach((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'quiz-player-opt-btn';
          if (this.userAnswers[q.questionId] === idx) {
            btn.classList.add('selected');
          }
          btn.innerHTML = `
            <span class="opt-key-circle">${String.fromCharCode(65 + idx)}</span>
            <span class="opt-key-text">${opt}</span>
          `;
          btn.addEventListener('click', () => {
            this.playClickSound();
            optWrap.querySelectorAll('.quiz-player-opt-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            this.userAnswers[q.questionId] = idx;
          });
          optWrap.appendChild(btn);
        });
        dynamicBody.appendChild(optWrap);
        break;
      }

      case 'picture_based': {
        if (typeBadge) typeBadge.textContent = 'BERBASIS GAMBAR';
        const picWrap = document.createElement('div');
        picWrap.style.marginBottom = '1.5rem';

        if (q.imageURL) {
          const img = document.createElement('img');
          img.src = q.imageURL;
          img.alt = 'Question Reference';
          img.style.maxHeight = '240px';
          img.style.width = 'auto';
          img.style.borderRadius = 'var(--radius-input)';
          img.style.border = '1px solid var(--border-subtle)';
          img.style.marginBottom = '1.25rem';
          img.style.display = 'block';
          picWrap.appendChild(img);
        }

        const optWrap = document.createElement('div');
        optWrap.className = 'quiz-player-options-grid';
        optWrap.style.display = 'flex';
        optWrap.style.flexDirection = 'column';
        optWrap.style.gap = '0.75rem';

        (q.options || []).forEach((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'quiz-player-opt-btn';
          if (this.userAnswers[q.questionId] === idx) {
            btn.classList.add('selected');
          }
          btn.innerHTML = `
            <span class="opt-key-circle">${String.fromCharCode(65 + idx)}</span>
            <span class="opt-key-text">${opt}</span>
          `;
          btn.addEventListener('click', () => {
            this.playClickSound();
            optWrap.querySelectorAll('.quiz-player-opt-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            this.userAnswers[q.questionId] = idx;
          });
          optWrap.appendChild(btn);
        });

        picWrap.appendChild(optWrap);
        dynamicBody.appendChild(picWrap);
        break;
      }

      case 'true_false': {
        if (typeBadge) typeBadge.textContent = 'BENAR / SALAH (TRUE OR FALSE)';
        const tfWrap = document.createElement('div');
        tfWrap.style.display = 'grid';
        tfWrap.style.gridTemplateColumns = '1fr 1fr';
        tfWrap.style.gap = '1.25rem';
        tfWrap.style.margin = '2rem 0';

        const makeTfBtn = (val: boolean, label: string, color: string) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'quiz-player-opt-btn tf-opt-btn';
          btn.style.padding = '1.5rem 1rem';
          btn.style.textAlign = 'center';
          btn.style.display = 'flex';
          btn.style.flexDirection = 'column';
          btn.style.alignItems = 'center';
          btn.style.gap = '0.5rem';

          if (this.userAnswers[q.questionId] === val) {
            btn.classList.add('selected');
          }

          btn.innerHTML = `
            <span style="font-size: 2rem;">${val ? '✅' : '❌'}</span>
            <span style="font-size: 1.15rem; font-weight: 800; color: ${color};">${label}</span>
          `;

          btn.addEventListener('click', () => {
            this.playClickSound();
            tfWrap.querySelectorAll('.tf-opt-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            this.userAnswers[q.questionId] = val;
          });

          return btn;
        };

        tfWrap.appendChild(makeTfBtn(true, 'TRUE (BENAR)', 'var(--success-green)'));
        tfWrap.appendChild(makeTfBtn(false, 'FALSE (SALAH)', 'var(--coral-accent)'));
        dynamicBody.appendChild(tfWrap);
        break;
      }

      case 'fill_blank': {
        if (typeBadge) typeBadge.textContent = 'ISIAN SINGKAT (FILL IN THE BLANK)';
        const inputWrap = document.createElement('div');
        inputWrap.style.margin = '1.5rem 0';

        const prevAns = this.userAnswers[q.questionId] || '';
        const inputEl = document.createElement('input');
        inputEl.type = 'text';
        inputEl.id = `input-fill-${q.questionId}`;
        inputEl.className = 'quiz-fill-input';
        inputEl.placeholder = 'Ketik jawaban bahasa Inggris di sini...';
        inputEl.value = prevAns;

        inputEl.addEventListener('input', () => {
          this.userAnswers[q.questionId] = inputEl.value.trim();
        });

        const hint = document.createElement('p');
        hint.style.fontSize = '0.78rem';
        hint.style.color = 'var(--text-muted)';
        hint.style.marginTop = '0.5rem';
        hint.textContent = '💡 Tips: Ketik kata dengan ejaan yang tepat (tidak sensitif huruf besar/kecil).';

        inputWrap.appendChild(inputEl);
        inputWrap.appendChild(hint);
        dynamicBody.appendChild(inputWrap);

        // Autofocus
        setTimeout(() => inputEl.focus(), 100);
        break;
      }

      case 'matching': {
        if (typeBadge) typeBadge.textContent = 'MENJODOHKAN PASANGAN (MATCHING)';
        const matchingWrap = document.createElement('div');
        matchingWrap.style.margin = '1.5rem 0';

        const pairs = q.matchingPairs || [];
        const rightOptions = pairs.map(p => p.right).sort(() => Math.random() - 0.5);

        const currentMatchingAns: Record<string, string> = this.userAnswers[q.questionId] || {};

        pairs.forEach((p, idx) => {
          const row = document.createElement('div');
          row.className = 'quiz-matching-row';
          row.style.alignItems = 'center';
          row.style.background = '#fbfbfb';
          row.style.padding = '0.85rem 1rem';
          row.style.borderRadius = 'var(--radius-input)';
          row.style.border = '1px solid var(--border-subtle)';
          row.style.marginBottom = '0.75rem';

          const leftEl = document.createElement('div');
          leftEl.innerHTML = `<strong>${idx + 1}. ${p.left}</strong>`;

          const selectEl = document.createElement('select');
          selectEl.className = 'theme-select-pill';
          selectEl.style.width = '100%';

          const defaultOpt = document.createElement('option');
          defaultOpt.value = '';
          defaultOpt.textContent = '-- Pilih Pasangan Arti --';
          selectEl.appendChild(defaultOpt);

          rightOptions.forEach(opt => {
            const optEl = document.createElement('option');
            optEl.value = opt;
            optEl.textContent = opt;
            if (currentMatchingAns[p.left] === opt) {
              optEl.selected = true;
            }
            selectEl.appendChild(optEl);
          });

          selectEl.addEventListener('change', () => {
            this.playClickSound();
            currentMatchingAns[p.left] = selectEl.value;
            this.userAnswers[q.questionId] = currentMatchingAns;
          });

          row.appendChild(leftEl);
          row.appendChild(selectEl);
          matchingWrap.appendChild(row);
        });

        dynamicBody.appendChild(matchingWrap);
        break;
      }
    }
  }

  private captureCurrentQuestionAnswer(q: QuizQuestionItem): boolean {
    const val = this.userAnswers[q.questionId];

    if (q.type === 'fill_blank') {
      const inputEl = document.getElementById(`input-fill-${q.questionId}`) as HTMLInputElement | null;
      if (inputEl && inputEl.value.trim()) {
        this.userAnswers[q.questionId] = inputEl.value.trim();
        return true;
      }
      return !!val;
    }

    if (q.type === 'matching') {
      const ansObj = this.userAnswers[q.questionId] || {};
      const pairs = q.matchingPairs || [];
      // At least one pair matched
      return Object.keys(ansObj).length > 0 && pairs.some(p => !!ansObj[p.left]);
    }

    return val !== undefined && val !== null;
  }

  private finishQuizSession(): void {
    if (!this.activeCustomQuiz) return;
    if (this.activeQuizTimerInterval) {
      clearInterval(this.activeQuizTimerInterval);
      this.activeQuizTimerInterval = null;
    }

    this.playSuccessSound();

    let totalScore = 0;
    let maxPossibleScore = 0;
    let correctCount = 0;
    const reviewItems: { question: string; isCorrect: boolean; yourAnswer: string; correctAnswer: string; explanation?: string }[] = [];

    this.activeCustomQuiz.questions.forEach((q) => {
      const pts = q.points || 20;
      maxPossibleScore += pts;
      const userAns = this.userAnswers[q.questionId];
      let isCorrect = false;
      let userAnsDisplay = '-';
      let correctAnsDisplay = '-';

      switch (q.type) {
        case 'multiple_choice':
        case 'picture_based': {
          const opts = q.options || [];
          isCorrect = userAns === q.correctOptionIndex;
          userAnsDisplay = userAns !== undefined ? opts[userAns] || '-' : 'Tidak dijawab';
          correctAnsDisplay = opts[q.correctOptionIndex || 0] || '-';
          break;
        }

        case 'true_false': {
          isCorrect = userAns === q.correctBool;
          userAnsDisplay = userAns !== undefined ? (userAns ? 'TRUE' : 'FALSE') : 'Tidak dijawab';
          correctAnsDisplay = q.correctBool ? 'TRUE' : 'FALSE';
          break;
        }

        case 'fill_blank': {
          const typed = (userAns || '').toString().trim().toLowerCase();
          const accepted = (q.acceptedAnswers || []).map(a => a.trim().toLowerCase());
          isCorrect = accepted.includes(typed);
          userAnsDisplay = userAns || 'Tidak diisi';
          correctAnsDisplay = (q.acceptedAnswers || []).join(' / ');
          break;
        }

        case 'matching': {
          const matchedObj: Record<string, string> = userAns || {};
          const pairs = q.matchingPairs || [];
          let pairCorrect = 0;
          pairs.forEach(p => {
            if (matchedObj[p.left] === p.right) {
              pairCorrect++;
            }
          });
          isCorrect = pairCorrect === pairs.length;
          userAnsDisplay = `${pairCorrect} dari ${pairs.length} pasangan cocok`;
          correctAnsDisplay = 'Semua pasangan cocok sempurna';
          break;
        }
      }

      if (isCorrect) {
        totalScore += pts;
        correctCount++;
      }

      reviewItems.push({
        question: q.prompt,
        isCorrect,
        yourAnswer: userAnsDisplay,
        correctAnswer: correctAnsDisplay,
        explanation: q.explanation
      });
    });

    const percentage = maxPossibleScore > 0 ? Math.round((totalScore / maxPossibleScore) * 100) : 0;
    const xpGained = totalScore;

    // Record submission to DataStore & Firestore
    const studentId = this.currentUser?.userId || 'std_test_01';
    const studentName = this.currentUser?.fullName || 'Siswa DAKI';
    const studentEmail = this.currentUser?.email || 'siswa@daki.app';

    const submission: QuizSubmissionItem = {
      submissionId: `sub_${Date.now()}`,
      quizId: this.activeCustomQuiz.quizId,
      quizTitle: this.activeCustomQuiz.title,
      studentId,
      studentName,
      studentEmail,
      classId: this.activeCustomQuiz.targetClassId,
      answers: this.userAnswers,
      score: totalScore,
      maxScore: maxPossibleScore,
      percentage,
      xpEarned: xpGained,
      correctAnswersCount: correctCount,
      totalQuestions: this.activeCustomQuiz.questions.length,
      submittedAt: new Date().toISOString()
    };

    dataStore.addQuizSubmission(submission);
    recordQuizSubmissionInFirestore(submission);

    // Update local profile stats
    this.studentXP += xpGained;
    this.renderStudentDashboard();

    // Show completion screen
    const playerEl = document.getElementById('dedicated-quiz-player');
    const resultEl = document.getElementById('dedicated-quiz-result');
    playerEl?.classList.add('hidden');
    resultEl?.classList.remove('hidden');

    const qrTitle = document.getElementById('qr-quiz-title');
    const qrScore = document.getElementById('qr-score');
    const qrPct = document.getElementById('qr-percentage');
    const qrXp = document.getElementById('qr-xp');
    const qrCorrect = document.getElementById('qr-correct');
    const qrTotal = document.getElementById('qr-total-q');
    const reviewList = document.getElementById('qr-review-list');

    if (qrTitle) qrTitle.textContent = this.activeCustomQuiz.title;
    if (qrScore) qrScore.textContent = `${totalScore} / ${maxPossibleScore}`;
    if (qrPct) qrPct.textContent = `${percentage}% Akurasi`;
    if (qrXp) qrXp.textContent = `+${xpGained} XP`;
    if (qrCorrect) qrCorrect.textContent = `${correctCount} Soal`;
    if (qrTotal) qrTotal.textContent = `dari ${this.activeCustomQuiz.questions.length} pertanyaan`;

    // Render review items
    if (reviewList) {
      reviewList.innerHTML = '';
      reviewItems.forEach((rev, idx) => {
        const itemBox = document.createElement('div');
        itemBox.style.padding = '0.85rem';
        itemBox.style.borderRadius = 'var(--radius-input)';
        itemBox.style.background = '#ffffff';
        itemBox.style.border = `1px solid ${rev.isCorrect ? 'var(--success-green)' : 'var(--coral-accent)'}`;
        itemBox.innerHTML = `
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.35rem;">
            <strong>Soal ${idx + 1}: ${rev.question}</strong>
            <span style="font-weight: 700; color: ${rev.isCorrect ? 'var(--success-green)' : 'var(--coral-accent)'}">
              ${rev.isCorrect ? '✓ BENAR' : '✗ SALAH'}
            </span>
          </div>
          <div style="font-size: 0.82rem; color: var(--text-secondary); margin-bottom: 0.25rem;">
            Jawaban Anda: <span style="font-weight: 600; color: ${rev.isCorrect ? 'var(--success-green)' : 'var(--coral-accent)'}">${rev.yourAnswer}</span>
          </div>
          ${!rev.isCorrect ? `
            <div style="font-size: 0.82rem; color: var(--success-green); margin-bottom: 0.25rem;">
              Kunci Jawaban: <span style="font-weight: 600;">${rev.correctAnswer}</span>
            </div>
          ` : ''}
          ${rev.explanation ? `
            <div style="font-size: 0.76rem; font-style: italic; color: var(--text-muted); margin-top: 0.35rem;">
              Pembahasan: ${rev.explanation}
            </div>
          ` : ''}
        `;
        reviewList.appendChild(itemBox);
      });
    }

    this.showToast(`Kuis Selesai! Skor: ${totalScore}/${maxPossibleScore} (+${xpGained} XP)`, 'success');
  }

  private renderStudentQuizzes(): void {
    // Keep backwards compatibility for any embedded dashboard lists
    const grid = document.getElementById('student-quizzes-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const quizzes = dataStore.getCustomQuizzes({ publishedOnly: true });
    quizzes.forEach((q) => {
      const card = document.createElement('div');
      card.className = 'quiz-card';
      card.innerHTML = `
        <div>
          <div class="quiz-card-header">
            <span class="badge-part-speech" style="color: var(--tbsm-accent)">TERSEDIA</span>
            <span style="font-family: var(--font-mono); font-size: 0.65rem; color: var(--text-muted)">${q.timeLimitMinutes} MENIT</span>
          </div>
          <h4>${q.title}</h4>
          <p>${q.description}</p>
          <div class="quiz-meta-row">
            <span>📝 ${q.totalQuestions} Soal Evaluasi</span>
            <span>⏱️ Batas: ${q.timeLimitMinutes} Menit</span>
          </div>
        </div>
        <button type="button" class="btn-start-quiz" data-qid="${q.quizId}">
          Buka di Assessment Hub →
        </button>
      `;

      card.querySelector('.btn-start-quiz')?.addEventListener('click', () => {
        this.playClickSound();
        const quizHubBtn = document.getElementById('btn-goto-quiz-page');
        quizHubBtn?.click();
      });

      grid.appendChild(card);
    });
  }

  private renderStudentVault(): void {
    const tbody = document.getElementById('student-vault-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const vocabs = dataStore.getVocabularies();
    vocabs.forEach(item => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${item.word}</strong></td>
        <td><code style="font-family: var(--font-mono); color: var(--text-muted)">${item.pronunciation}</code></td>
        <td><span class="badge-part-speech">${item.partOfSpeech}</span></td>
        <td>${item.meaning}</td>
        <td>${item.category}</td>
        <td><span class="badge-diff diff-${item.difficulty}">${item.difficulty}</span></td>
        <td>
          <button type="button" class="btn-table-action" title="Dengarkan pelafalan">
            🔊
          </button>
        </td>
      `;
      tr.querySelector('button')?.addEventListener('click', () => {
        this.speakEnglishWord(item.word);
      });
      tbody.appendChild(tr);
    });
  }

  /* --------------------------------------------------------------------------
     Student Classrooms Hub (Join Class by Code & View Enrolled Classes)
     -------------------------------------------------------------------------- */
  private initStudentClassroomsHub(): void {
    const joinForm = document.getElementById('form-student-join-class') as HTMLFormElement | null;
    joinForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputCode = document.getElementById('input-join-class-code') as HTMLInputElement | null;
      if (!inputCode) return;
      const code = inputCode.value.trim().toUpperCase();
      if (!code) {
        this.showToast('Masukkan kode kelas yang valid.', 'warning');
        return;
      }

      this.playClickSound();
      const studentId = this.currentUser?.userId || 'std_test_01';
      const studentName = this.currentUser?.fullName || 'Siswa DAKI';
      const studentEmail = this.currentUser?.email || 'siswa@daki.app';

      // 1. Check local dataStore first
      let res = dataStore.joinClassroomByCode(code, {
        studentId,
        studentName,
        studentEmail,
        photoURL: this.currentUser?.photoURL
      });

      // 2. If not found in local memory, query Firestore directly (cross-browser / cross-account sync)
      if (!res.success && res.message.includes('tidak ditemukan')) {
        try {
          const remoteClass = await getClassroomByJoinCodeFromFirestore(code);
          if (remoteClass) {
            dataStore.syncClassrooms([remoteClass]);
            res = dataStore.joinClassroomByCode(code, {
              studentId,
              studentName,
              studentEmail,
              photoURL: this.currentUser?.photoURL
            });
          }
        } catch (fetchErr) {
          console.warn('Error querying class from Firestore:', fetchErr);
        }
      }

      if (!res.success) {
        this.showToast(res.message, 'warning');
        return;
      }

      // Sync with Firestore in background
      if (res.classroom) {
        joinClassroomInFirestore({
          membershipId: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          classId: res.classroom.classId,
          studentId,
          studentName,
          studentEmail,
          photoURL: this.currentUser?.photoURL,
          joinedAt: new Date().toISOString()
        });
      }

      this.playSuccessSound();
      this.showToast(res.message, 'success');
      inputCode.value = '';
      this.renderStudentEnrolledClasses();
    });
  }

  private renderStudentEnrolledClasses(): void {
    const grid = document.getElementById('student-enrolled-classes-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const studentId = this.currentUser?.userId || 'std_test_01';
    const studentEmail = this.currentUser?.email || '';
    let classes = dataStore.getStudentClassrooms(studentId, studentEmail);

    if (classes.length === 0) {
      grid.innerHTML = `
        <div class="empty-classes-box" style="grid-column: 1 / -1; padding: 2.5rem 1rem; text-align: center; background: #ffffff; border: 1px dashed var(--border-subtle); border-radius: var(--radius-card);">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">🏛️</div>
          <h4 style="font-size: 1rem; font-weight: 700; margin-bottom: 0.25rem;">Belum Bergabung ke Kelas</h4>
          <p style="font-size: 0.8rem; color: var(--text-muted); max-width: 380px; margin: 0 auto;">Masukkan kode kelas dari guru Anda di atas untuk mengakses bank kuis dan evaluasi berkala.</p>
        </div>
      `;

      // Fallback: If classes list is empty locally, query Firestore in background to restore enrolled classes
      if (this.currentUser?.userId || this.currentUser?.email) {
        fetchClassMembersFromFirestore().then(cloudMembers => {
          if (cloudMembers.length > 0) {
            dataStore.syncClassMembers(cloudMembers);
            const refetched = dataStore.getStudentClassrooms(studentId, studentEmail);
            if (refetched.length > 0) {
              this.renderStudentEnrolledClasses();
            }
          }
        });
      }
      return;
    }

    classes.forEach(c => {
      const card = document.createElement('div');
      card.className = 'enrolled-class-card';
      card.style.cursor = 'pointer';

      // Check how many quizzes available in this class and how many completed
      const classQuizzes = dataStore.getCustomQuizzes({ classId: c.classId, publishedOnly: true });
      const completedCount = classQuizzes.filter(q => !!dataStore.getStudentSubmissionForQuiz(studentId, q.quizId, studentEmail)).length;
      const totalQuizzes = classQuizzes.length;

      card.innerHTML = `
        <div class="enrolled-class-top" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
          <span class="badge-part-speech" style="color: var(--tbsm-accent)">${c.grade} • ${c.department}</span>
          <span class="class-join-tag" style="font-family: var(--font-mono); font-size: 0.75rem; background: #f1f5f9; padding: 0.2rem 0.6rem; border-radius: 8px; font-weight: 700; color: var(--text-secondary);">KODE: ${c.joinCode}</span>
        </div>
        <h4 style="font-size: 1.15rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.35rem;">${c.className}</h4>
        <p style="font-size: 0.8rem; color: var(--text-secondary); margin: 0.2rem 0 1rem; line-height: 1.4;">${c.description || 'Kelas pembelajaran kosakata teknis & bengkel.'}</p>
        
        <div style="margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; background: ${completedCount > 0 && completedCount === totalQuizzes ? 'rgba(34, 197, 94, 0.08)' : '#F8FAFC'}; border: 1px solid ${completedCount > 0 && completedCount === totalQuizzes ? '#86EFAC' : '#E2E8F0'}; border-radius: 12px; padding: 0.55rem 0.85rem;">
          <div style="font-size: 0.78rem; font-weight: 700; color: ${completedCount > 0 && completedCount === totalQuizzes ? 'var(--success-green)' : 'var(--text-secondary)'};">
            ${completedCount > 0 && completedCount === totalQuizzes ? '✅ Semua Kuis Selesai' : `📝 ${completedCount} dari ${totalQuizzes} Kuis Selesai`}
          </div>
          <span style="font-size: 0.72rem; font-family: var(--font-mono); font-weight: 800; color: var(--duo-blue);">
            Lihat Kuis →
          </span>
        </div>

        <div class="class-card-meta-row" style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-light); padding-top: 0.75rem; font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted); margin-top: auto;">
          <span>👨‍🏫 Guru: ${c.teacherName}</span>
          <span>👥 ${c.studentCount || 0} Siswa</span>
        </div>
      `;

      // When classroom is clicked: directly open the Quiz list filtered to this class
      card.addEventListener('click', () => {
        this.playClickSound();
        this.activeQuizFilterClassId = c.classId;
        this.switchView('quiz');
      });

      grid.appendChild(card);
    });
  }

  /* --------------------------------------------------------------------------
     7. Teacher Main Page (Classrooms, Custom Quiz Builder, Monitoring & Vocab)
     -------------------------------------------------------------------------- */
  private initTeacherDashboard(): void {
    // Teacher Sub-tabs & Duo Sidebar Items
    const tTabBtns = document.querySelectorAll('.s-tab-btn[data-ttab], #view-teacher-main .duo-nav-item[data-ttab]');
    tTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playClickSound();
        const ttab = btn.getAttribute('data-ttab');
        
        document.querySelectorAll('.s-tab-btn[data-ttab], #view-teacher-main .duo-nav-item[data-ttab]').forEach(b => {
          if (b.getAttribute('data-ttab') === ttab) {
            b.classList.add('active');
          } else {
            b.classList.remove('active');
          }
        });

        document.querySelectorAll('.t-tab-pane').forEach(p => p.classList.add('hidden'));
        document.getElementById(`tpane-${ttab}`)?.classList.remove('hidden');

        if (ttab === 'learn') this.renderLearningPathNodes();
        else if (ttab === 'classes') this.renderTeacherClassrooms();
        else if (ttab === 'quizzes') this.renderTeacherCustomQuizzes();
        else if (ttab === 'analytics') this.renderTeacherMonitoring();
        else if (ttab === 'vocab') this.renderTeacherDashboard();
      });
    });

    // Add Vocabulary Modal
    const addVocabModal = document.getElementById('add-vocab-modal');
    document.getElementById('btn-open-add-vocab')?.addEventListener('click', () => {
      this.playClickSound();
      addVocabModal?.classList.remove('hidden');
    });
    document.getElementById('btn-close-add-vocab')?.addEventListener('click', () => {
      this.playClickSound();
      addVocabModal?.classList.add('hidden');
    });

    document.getElementById('form-add-vocab')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const word = (document.getElementById('vocab-input-word') as HTMLInputElement).value.trim();
      const pron = (document.getElementById('vocab-input-pron') as HTMLInputElement).value.trim();
      const pos = (document.getElementById('vocab-input-pos') as HTMLSelectElement).value;
      const diff = (document.getElementById('vocab-input-diff') as HTMLSelectElement).value as 'Beginner' | 'Intermediate' | 'Advanced';
      const meaning = (document.getElementById('vocab-input-meaning') as HTMLInputElement).value.trim();
      const example = (document.getElementById('vocab-input-example') as HTMLInputElement).value.trim();

      dataStore.addVocabulary({
        word,
        meaning,
        pronunciation: pron || `/${word.toLowerCase()}/`,
        partOfSpeech: pos,
        category: 'General',
        difficulty: diff,
        exampleSentence: example
      });

      this.playSuccessSound();
      addVocabModal?.classList.add('hidden');
      (e.target as HTMLFormElement).reset();
      this.showToast(`Kosakata "${word}" berhasil ditambahkan ke bank kurikulum!`, 'success');
      this.renderTeacherDashboard();
    });

    // Wire Classroom Management
    this.initClassroomManagement();

    // Wire Custom Quiz Builder
    this.initCustomQuizBuilder();

    // Wire Teacher Right Widgets
    document.getElementById('card-teacher-quick-quiz')?.addEventListener('click', () => {
      this.playClickSound();
      (document.querySelector('.duo-nav-item[data-ttab="quizzes"]') as HTMLElement)?.click();
      document.getElementById('btn-open-create-quiz')?.click();
    });
    document.getElementById('btn-teacher-widget-quiz')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.playClickSound();
      (document.querySelector('.duo-nav-item[data-ttab="quizzes"]') as HTMLElement)?.click();
      document.getElementById('btn-open-create-quiz')?.click();
    });

    document.getElementById('card-teacher-quick-class')?.addEventListener('click', () => {
      this.playClickSound();
      (document.querySelector('.duo-nav-item[data-ttab="classes"]') as HTMLElement)?.click();
      document.getElementById('btn-open-create-class')?.click();
    });
    document.getElementById('btn-teacher-widget-class')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.playClickSound();
      (document.querySelector('.duo-nav-item[data-ttab="classes"]') as HTMLElement)?.click();
      document.getElementById('btn-open-create-class')?.click();
    });

    document.getElementById('btn-teacher-test-quest')?.addEventListener('click', () => {
      this.playClickSound();
      this.launchQuestChapter(1, 0);
    });

    // Wire Student Performance Modal close
    document.getElementById('btn-close-student-detail')?.addEventListener('click', () => {
      this.playClickSound();
      document.getElementById('student-detail-modal')?.classList.add('hidden');
    });
  }

  /* --------------------------------------------------------------------------
     A. Classroom Management System
     -------------------------------------------------------------------------- */
  private initClassroomManagement(): void {
    const classModal = document.getElementById('create-class-modal');
    const btnOpenCreate = document.getElementById('btn-open-create-class');
    const btnCloseCreate = document.getElementById('btn-close-create-class');
    const formCreate = document.getElementById('form-create-class') as HTMLFormElement | null;
    const classEditId = document.getElementById('class-edit-id') as HTMLInputElement | null;
    const modalHeading = document.getElementById('modal-class-heading');
    const btnSubmitTxt = document.getElementById('btn-submit-class-txt');

    btnOpenCreate?.addEventListener('click', () => {
      this.playClickSound();
      formCreate?.reset();
      if (classEditId) classEditId.value = '';
      if (modalHeading) modalHeading.textContent = 'Buat Kelas Baru';
      if (btnSubmitTxt) btnSubmitTxt.textContent = 'Simpan & Terbitkan Kelas';
      classModal?.classList.remove('hidden');
    });

    btnCloseCreate?.addEventListener('click', () => {
      this.playClickSound();
      classModal?.classList.add('hidden');
    });

    // ── Generate Random Join Code Button for Teacher ───────────────────────
    document.getElementById('btn-generate-class-code')?.addEventListener('click', () => {
      this.playClickSound();
      const codeInput = document.getElementById('class-input-code') as HTMLInputElement | null;
      if (codeInput) {
        const prefixes = ['TBSM', 'OTOM', 'MESIN', 'DAKI', 'ENG', 'MECH'];
        const pfx = prefixes[Math.floor(Math.random() * prefixes.length)];
        const num = Math.floor(10 + Math.random() * 90);
        const generated = `${pfx}${num}`;
        codeInput.value = generated;
        this.showToast(`Kode baru berhasil digenerate: ${generated}`, 'success');
      }
    });

    // Form submit: Create or Edit Classroom
    formCreate?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (document.getElementById('class-input-name') as HTMLInputElement).value.trim();
      const grade = (document.getElementById('class-input-grade') as HTMLSelectElement).value;
      const dept = (document.getElementById('class-input-dept') as HTMLSelectElement).value;
      const code = (document.getElementById('class-input-code') as HTMLInputElement).value.trim();
      const desc = (document.getElementById('class-input-desc') as HTMLInputElement).value.trim();
      const editId = classEditId?.value;

      const teacherId = this.currentUser?.userId || 'teacher_01';
      const teacherName = this.currentUser?.fullName || 'Mr. Edward Clark';

      if (editId) {
        // Edit existing
        const updated = dataStore.updateClassroom(editId, {
          className: name,
          grade,
          department: dept,
          description: desc,
          ...(code ? { joinCode: code.toUpperCase() } : {})
        });
        if (updated) {
          saveClassroomToFirestore(updated);
        }
        this.showToast(`Kelas "${name}" berhasil diperbarui!`, 'success');
      } else {
        // Create new
        const newClass = dataStore.addClassroom({
          teacherId,
          teacherName,
          className: name,
          grade,
          department: dept,
          joinCode: code,
          description: desc
        });
        saveClassroomToFirestore(newClass);
        this.showToast(`Kelas "${name}" berhasil dibuat dengan Kode Gabung: ${newClass.joinCode}!`, 'success');
      }

      this.playSuccessSound();
      classModal?.classList.add('hidden');
      formCreate.reset();
      this.renderTeacherDashboard();
    });

    // Class Members Modal close
    document.getElementById('btn-close-class-members')?.addEventListener('click', () => {
      this.playClickSound();
      document.getElementById('class-members-modal')?.classList.add('hidden');
    });
  }

  private renderTeacherClassrooms(): void {
    const grid = document.getElementById('teacher-classrooms-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const teacherId = this.currentUser?.userId || 'teacher_01';
    const classrooms = dataStore.getClassrooms(teacherId);

    if (classrooms.length === 0) {
      grid.innerHTML = `
        <div class="empty-classes-box" style="grid-column: 1 / -1; padding: 3rem 1.5rem; text-align: center; background: #ffffff; border: 1px dashed var(--border-subtle); border-radius: var(--radius-card);">
          <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">🏛️</div>
          <h4 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 0.35rem;">Belum Ada Kelas yang Dibuat</h4>
          <p style="font-size: 0.82rem; color: var(--text-muted); max-width: 420px; margin: 0 auto 1.25rem;">Klik tombol "+ Buat Kelas Baru" di kanan atas untuk membuat ruang belajar dan menghasilkan kode gabung bagi siswa.</p>
        </div>
      `;
      return;
    }

    classrooms.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'classroom-teacher-card';
      card.innerHTML = `
        <div class="class-card-header">
          <div class="class-grade-tag">${c.grade} • ${c.department}</div>
          <div class="class-code-chip" title="Klik untuk salin kode gabung">
            <span>KODE: <strong>${c.joinCode}</strong></span>
            <span class="copy-icon">📋</span>
          </div>
        </div>
        <h4 class="class-card-title">${c.className}</h4>
        <p class="class-card-desc">${c.description || 'Fokus penguasaan materi teknis otomotif dan keselamatan kerja.'}</p>
        
        <div class="class-stats-strip">
          <div class="cs-item">
            <span class="cs-num">${c.studentCount || 0}</span>
            <span class="cs-label">Siswa Terdaftar</span>
          </div>
          <div class="cs-item">
            <span class="cs-num">${dataStore.getCustomQuizzes({ classId: c.classId }).length}</span>
            <span class="cs-label">Paket Kuis</span>
          </div>
        </div>

        <div class="class-card-actions">
          <button type="button" class="btn-class-action btn-view-members" data-cid="${c.classId}">
            👥 Anggota Siswa
          </button>
          <button type="button" class="btn-class-action btn-edit-class" data-cid="${c.classId}">
            ✏️ Edit
          </button>
          <button type="button" class="btn-class-action delete btn-delete-class" data-cid="${c.classId}">
            🗑️ Hapus
          </button>
        </div>
      `;

      // Copy join code handler
      card.querySelector('.class-code-chip')?.addEventListener('click', () => {
        this.playClickSound();
        navigator.clipboard?.writeText(c.joinCode);
        this.showToast(`Kode gabung "${c.joinCode}" berhasil disalin ke clipboard!`, 'info');
      });

      // View members
      card.querySelector('.btn-view-members')?.addEventListener('click', () => {
        this.playClickSound();
        this.openClassMembersModal(c);
      });

      // Edit class
      card.querySelector('.btn-edit-class')?.addEventListener('click', () => {
        this.playClickSound();
        this.openEditClassModal(c);
      });

      // Delete class
      card.querySelector('.btn-delete-class')?.addEventListener('click', () => {
        this.playClickSound();
        if (confirm(`Yakin ingin menghapus kelas "${c.className}"? Seluruh data keanggotaan kelas ini akan dihapus.`)) {
          dataStore.deleteClassroom(c.classId);
          deleteClassroomFromFirestore(c.classId);
          this.showToast(`Kelas "${c.className}" berhasil dihapus.`, 'info');
          this.renderTeacherDashboard();
        }
      });

      grid.appendChild(card);
    });
  }

  private openEditClassModal(c: ClassroomItem): void {
    const classModal = document.getElementById('create-class-modal');
    const classEditId = document.getElementById('class-edit-id') as HTMLInputElement | null;
    const modalHeading = document.getElementById('modal-class-heading');
    const btnSubmitTxt = document.getElementById('btn-submit-class-txt');

    if (classEditId) classEditId.value = c.classId;
    if (modalHeading) modalHeading.textContent = `Edit Kelas: ${c.className}`;
    if (btnSubmitTxt) btnSubmitTxt.textContent = 'Simpan Perubahan';

    const inputName = document.getElementById('class-input-name') as HTMLInputElement | null;
    const inputGrade = document.getElementById('class-input-grade') as HTMLSelectElement | null;
    const inputDept = document.getElementById('class-input-dept') as HTMLSelectElement | null;
    const inputCode = document.getElementById('class-input-code') as HTMLInputElement | null;
    const inputDesc = document.getElementById('class-input-desc') as HTMLInputElement | null;

    if (inputName) inputName.value = c.className;
    if (inputGrade) inputGrade.value = c.grade;
    if (inputDept) inputDept.value = c.department;
    if (inputCode) inputCode.value = c.joinCode;
    if (inputDesc) inputDesc.value = c.description || '';

    classModal?.classList.remove('hidden');
  }

  private openClassMembersModal(cls: ClassroomItem): void {
    const modal = document.getElementById('class-members-modal');
    const heading = document.getElementById('cm-class-name');
    const codeTag = document.getElementById('cm-class-code');
    const tbody = document.getElementById('cm-members-tbody');

    if (heading) heading.textContent = `Anggota: ${cls.className}`;
    if (codeTag) codeTag.textContent = `KODE GABUNG: ${cls.joinCode}`;

    const renderMembersList = () => {
      if (!tbody) return;
      tbody.innerHTML = '';
      const members = dataStore.getClassMembers(cls.classId);

      if (members.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 2rem 1rem;">
              Belum ada siswa yang bergabung. Bagikan kode <strong>${cls.joinCode}</strong> kepada siswa Anda.
            </td>
          </tr>
        `;
        return;
      }

      members.forEach((m) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${m.studentName}</strong></td>
          <td style="font-family: var(--font-mono); color: var(--text-muted)">${m.studentEmail}</td>
          <td style="font-size: 0.78rem; color: var(--text-secondary)">${m.joinedAt}</td>
          <td>
            <button type="button" class="btn-table-action delete btn-remove-member" title="Keluarkan siswa dari kelas">
              Keluarkan
            </button>
          </td>
        `;

        tr.querySelector('.btn-remove-member')?.addEventListener('click', () => {
          this.playClickSound();
          if (confirm(`Keluarkan siswa "${m.studentName}" dari kelas "${cls.className}"?`)) {
            dataStore.removeStudentFromClass(cls.classId, m.studentId);
            removeClassMemberFromFirestore(m.membershipId);
            this.showToast(`Siswa "${m.studentName}" telah dikeluarkan dari kelas.`, 'info');
            renderMembersList();
            this.renderTeacherClassrooms();
          }
        });

        tbody.appendChild(tr);
      });
    };

    renderMembersList();
    modal?.classList.remove('hidden');
  }

  /* --------------------------------------------------------------------------
     B. Custom Quiz Builder (5 Question Types & Publishing)
     -------------------------------------------------------------------------- */
  private initCustomQuizBuilder(): void {
    const qbModal = document.getElementById('custom-quiz-builder-modal');
    const btnOpenBuilder = document.getElementById('btn-open-create-quiz');
    const btnCloseBuilder = document.getElementById('btn-close-quiz-builder');
    const formBuilder = document.getElementById('form-custom-quiz-builder') as HTMLFormElement | null;
    const btnSaveDraft = document.getElementById('btn-save-quiz-draft');

    btnOpenBuilder?.addEventListener('click', () => {
      this.playClickSound();
      this.openQuizBuilder();
    });

    btnCloseBuilder?.addEventListener('click', () => {
      this.playClickSound();
      qbModal?.classList.add('hidden');
    });

    // Question Addition Buttons
    document.getElementById('btn-add-q-mc')?.addEventListener('click', () => {
      this.playClickSound();
      this.addQuestionToBuilder('multiple_choice');
    });

    document.getElementById('btn-add-q-tf')?.addEventListener('click', () => {
      this.playClickSound();
      this.addQuestionToBuilder('true_false');
    });

    document.getElementById('btn-add-q-matching')?.addEventListener('click', () => {
      this.playClickSound();
      this.addQuestionToBuilder('matching');
    });

    document.getElementById('btn-add-q-fill')?.addEventListener('click', () => {
      this.playClickSound();
      this.addQuestionToBuilder('fill_blank');
    });

    document.getElementById('btn-add-q-pic')?.addEventListener('click', () => {
      this.playClickSound();
      this.addQuestionToBuilder('picture_based');
    });

    // Save as Draft
    btnSaveDraft?.addEventListener('click', () => {
      this.playClickSound();
      this.saveQuizFromBuilder('draft');
    });

    // Form submit: Publish Quiz
    formBuilder?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.playSuccessSound();
      this.saveQuizFromBuilder('published');
    });
  }

  private openQuizBuilder(existingQuiz?: CustomQuizItem): void {
    const qbModal = document.getElementById('custom-quiz-builder-modal');
    const editIdEl = document.getElementById('qb-edit-quiz-id') as HTMLInputElement | null;
    const modalTitle = document.getElementById('qb-modal-title');
    const selectClass = document.getElementById('qb-target-class') as HTMLSelectElement | null;

    // Populate Target Class dropdown with teacher's classes
    if (selectClass) {
      selectClass.innerHTML = '<option value="all">Semua Kelas Terdaftar</option>';
      const teacherId = this.currentUser?.userId || 'teacher_01';
      const classrooms = dataStore.getClassrooms(teacherId);
      classrooms.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.classId;
        opt.textContent = `${c.className} (${c.grade})`;
        selectClass.appendChild(opt);
      });
    }

    if (existingQuiz) {
      if (editIdEl) editIdEl.value = existingQuiz.quizId;
      if (modalTitle) modalTitle.textContent = `Edit Kuis: ${existingQuiz.title}`;
      (document.getElementById('qb-title') as HTMLInputElement).value = existingQuiz.title;
      (document.getElementById('qb-desc') as HTMLTextAreaElement).value = existingQuiz.description;
      if (selectClass) selectClass.value = existingQuiz.targetClassId;
      (document.getElementById('qb-time-limit') as HTMLSelectElement).value = String(existingQuiz.timeLimitMinutes);
      (document.getElementById('qb-deadline') as HTMLInputElement).value = existingQuiz.deadline || '2026-11-30';
      (document.getElementById('qb-allow-review') as HTMLInputElement).checked = existingQuiz.allowReview;

      this.builderQuestions = JSON.parse(JSON.stringify(existingQuiz.questions));
    } else {
      if (editIdEl) editIdEl.value = '';
      if (modalTitle) modalTitle.textContent = 'Custom Quiz Builder';
      (document.getElementById('qb-title') as HTMLInputElement).value = '';
      (document.getElementById('qb-desc') as HTMLTextAreaElement).value = '';
      (document.getElementById('qb-time-limit') as HTMLSelectElement).value = '10';
      (document.getElementById('qb-deadline') as HTMLInputElement).value = '2026-11-30';
      (document.getElementById('qb-allow-review') as HTMLInputElement).checked = true;

      // Start with 1 default question
      this.builderQuestions = [
        {
          questionId: `q_${Date.now()}_1`,
          type: 'multiple_choice',
          prompt: 'What tool is designed to tighten nuts and bolts with precise calibrated torque?',
          points: 20,
          options: ['Torque Wrench', 'Impact Screwdriver', 'Adjustable Spanner', 'Ball Peen Hammer'],
          correctOptionIndex: 0,
          explanation: 'A torque wrench provides accurate fastener tightness to meet technical workshop specs.'
        }
      ];
    }

    this.renderBuilderQuestionsList();
    qbModal?.classList.remove('hidden');
  }

  private addQuestionToBuilder(type: QuestionType): void {
    const qId = `q_${Date.now()}_${this.builderQuestions.length + 1}`;
    let newQ: QuizQuestionItem;

    switch (type) {
      case 'multiple_choice':
        newQ = {
          questionId: qId,
          type: 'multiple_choice',
          prompt: 'Pertanyaan pilihan ganda baru...',
          points: 20,
          options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
          correctOptionIndex: 0,
          explanation: 'Penjelasan jawaban benar.'
        };
        break;

      case 'true_false':
        newQ = {
          questionId: qId,
          type: 'true_false',
          prompt: 'Pernyataan teknis: Sebuah busi (spark plug) menyalakan campuran bahan bakar dan udara di silinder mesin.',
          points: 20,
          correctBool: true,
          explanation: 'Benar, spark plug menghasilkan percikan bunga api tegangan tinggi untuk memicu pembakaran.'
        };
        break;

      case 'matching':
        newQ = {
          questionId: qId,
          type: 'matching',
          prompt: 'Jodohkan istilah komponen otomotif dengan fungsinya:',
          points: 20,
          matchingPairs: [
            { left: 'Piston', right: 'Mengubah tenaga gas ekspansi menjadi gerak mekanis' },
            { left: 'Carburetor', right: 'Mencampur udara dan bahan bakar dalam proporsi tepat' },
            { left: 'Brake Caliper', right: 'Menjepit kampas rem pada piringan cakram' }
          ],
          explanation: 'Semua pasangan mencerminkan fungsi kerja mekanik komponen sepeda motor.'
        };
        break;

      case 'fill_blank':
        newQ = {
          questionId: qId,
          type: 'fill_blank',
          prompt: 'Ketik kosakata bahasa Inggris: Proses pelumasan mesin untuk mengurangi gesekan antar komponen disebut _________.',
          points: 20,
          acceptedAnswers: ['lubrication', 'lubricate', 'lubricating'],
          explanation: 'Lubrication berasal dari kata kerja lubricate.'
        };
        break;

      case 'picture_based':
        newQ = {
          questionId: qId,
          type: 'picture_based',
          prompt: 'Identifikasi alat ukur presisi pada gambar berikut yang digunakan untuk mengukur diameter luar dan dalam:',
          points: 20,
          imageURL: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=600&auto=format&fit=crop&q=80',
          options: ['Vernier Caliper', 'Welding Torch', 'Torque Wrench', 'Multimeter'],
          correctOptionIndex: 0,
          explanation: 'Vernier Caliper (jangka sorong) digunakan untuk mengukur ketebalan dan diameter presisi.'
        };
        break;
    }

    this.builderQuestions.push(newQ);
    this.renderBuilderQuestionsList();
    this.showToast(`Soal tipe "${type}" berhasil ditambahkan!`, 'info');
  }

  private renderBuilderQuestionsList(): void {
    const container = document.getElementById('qb-questions-list');
    const countEl = document.getElementById('qb-questions-count');
    if (!container) return;

    if (countEl) countEl.textContent = `${this.builderQuestions.length} Soal`;
    container.innerHTML = '';

    this.builderQuestions.forEach((q, idx) => {
      const card = document.createElement('div');
      card.className = 'qb-question-card';
      card.innerHTML = `
        <div class="qb-q-header">
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <span style="font-weight: 800; font-size: 0.95rem;">Soal #${idx + 1}</span>
            <span class="qb-q-type-badge">${q.type.toUpperCase().replace('_', ' ')}</span>
          </div>
          <button type="button" class="btn-remove-q" data-idx="${idx}">Hapus Soal 🗑️</button>
        </div>

        <div class="form-group" style="margin-top: 0.85rem;">
          <label>PERTANYAAN / PETUNJUK SOAL</label>
          <div class="input-wrap">
            <input type="text" class="qb-prompt-input" value="${q.prompt}" />
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 120px 1fr; gap: 0.85rem;">
          <div class="form-group">
            <label>POIN</label>
            <div class="input-wrap">
              <input type="number" class="qb-points-input" value="${q.points}" min="5" max="100" />
            </div>
          </div>
          <div class="form-group">
            <label>PENJELASAN / PEMBAHASAN (OPTIONAL)</label>
            <div class="input-wrap">
              <input type="text" class="qb-exp-input" value="${q.explanation || ''}" placeholder="Pembahasan setelah kuis selesai..." />
            </div>
          </div>
        </div>

        <div class="qb-type-custom-body" id="qb-custom-body-${idx}">
          <!-- Type-specific options editor -->
        </div>
      `;

      // Live bind prompt and points
      card.querySelector('.qb-prompt-input')?.addEventListener('input', (e) => {
        this.builderQuestions[idx].prompt = (e.target as HTMLInputElement).value;
      });
      card.querySelector('.qb-points-input')?.addEventListener('input', (e) => {
        this.builderQuestions[idx].points = parseInt((e.target as HTMLInputElement).value) || 20;
      });
      card.querySelector('.qb-exp-input')?.addEventListener('input', (e) => {
        this.builderQuestions[idx].explanation = (e.target as HTMLInputElement).value;
      });

      // Remove button
      card.querySelector('.btn-remove-q')?.addEventListener('click', () => {
        this.playClickSound();
        if (this.builderQuestions.length <= 1) {
          this.showToast('Kuis harus memiliki minimal 1 soal.', 'warning');
          return;
        }
        this.builderQuestions.splice(idx, 1);
        this.renderBuilderQuestionsList();
      });

      // Render type specific editors
      const customBody = card.querySelector(`#qb-custom-body-${idx}`) as HTMLElement;
      this.renderTypeSpecificEditor(q, idx, customBody);

      container.appendChild(card);
    });
  }

  private renderTypeSpecificEditor(q: QuizQuestionItem, qIdx: number, container: HTMLElement): void {
    if (!container) return;

    if (q.type === 'multiple_choice' || q.type === 'picture_based') {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '0.75rem';

      if (q.type === 'picture_based') {
        const picGroup = document.createElement('div');
        picGroup.className = 'form-group';
        picGroup.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: baseline;">
            <label>GAMBAR SOAL (MAKSIMAL 2 MB)</label>
            <span style="font-size: 0.68rem; color: var(--coral-accent); font-family: var(--font-mono);">Format: JPG, PNG, WebP &bull; Max 2MB</span>
          </div>
          <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.45rem;">
            <div class="input-wrap" style="flex: 1;">
              <input type="text" class="qb-img-url-input" value="${q.imageURL || ''}" placeholder="Ketik URL gambar atau pilih file..." />
            </div>
            <label class="btn-theme-pill" style="cursor: pointer; padding: 0.6rem 0.9rem; font-size: 0.75rem; white-space: nowrap; margin: 0; display: inline-flex; align-items: center;">
              <span>📁 Upload File</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="qb-img-file-input" style="display: none;" />
            </label>
          </div>
          <div class="qb-img-preview-wrap" style="${q.imageURL ? 'display: block;' : 'display: none;'} margin-top: 0.5rem;">
            <img src="${q.imageURL || ''}" alt="Preview" class="qb-preview-img" style="max-height: 140px; border-radius: var(--radius-input); border: 1px solid var(--border-subtle); object-fit: contain; background: #ffffff;" />
          </div>
        `;

        const urlInput = picGroup.querySelector('.qb-img-url-input') as HTMLInputElement | null;
        const fileInput = picGroup.querySelector('.qb-img-file-input') as HTMLInputElement | null;
        const previewWrap = picGroup.querySelector('.qb-img-preview-wrap') as HTMLElement | null;
        const previewImg = picGroup.querySelector('.qb-preview-img') as HTMLImageElement | null;

        urlInput?.addEventListener('input', (e) => {
          const val = (e.target as HTMLInputElement).value.trim();
          this.builderQuestions[qIdx].imageURL = val;
          if (previewImg && previewWrap) {
            if (val) {
              previewImg.src = val;
              previewWrap.style.display = 'block';
            } else {
              previewWrap.style.display = 'none';
            }
          }
        });

        fileInput?.addEventListener('change', () => {
          const file = fileInput.files?.[0];
          if (!file) return;

          // Validasi ukuran file tidak boleh lebih dari 2 MB (2 * 1024 * 1024 bytes)
          const MAX_SIZE_BYTES = 2 * 1024 * 1024;
          if (file.size > MAX_SIZE_BYTES) {
            const sizeInMB = (file.size / (1024 * 1024)).toFixed(2);
            this.showToast(`Ukuran gambar terlalu besar (${sizeInMB} MB). Maksimal ukuran gambar adalah 2 MB.`, 'warning');
            fileInput.value = '';
            return;
          }

          const reader = new FileReader();
          reader.onload = (loadEvt) => {
            const dataUrl = loadEvt.target?.result as string;
            this.builderQuestions[qIdx].imageURL = dataUrl;
            if (urlInput) urlInput.value = `[File Uploaded: ${file.name} - ${(file.size / 1024).toFixed(0)} KB]`;
            if (previewImg && previewWrap) {
              previewImg.src = dataUrl;
              previewWrap.style.display = 'block';
            }
            this.showToast(`Gambar "${file.name}" berhasil dimuat (${(file.size / 1024).toFixed(0)} KB).`, 'success');
          };
          reader.readAsDataURL(file);
        });

        wrap.appendChild(picGroup);
      }

      const optsLabel = document.createElement('label');
      optsLabel.style.display = 'block';
      optsLabel.style.fontSize = '0.75rem';
      optsLabel.style.fontWeight = '700';
      optsLabel.style.color = 'var(--text-muted)';
      optsLabel.style.marginBottom = '0.4rem';
      optsLabel.textContent = 'PILIHAN JAWABAN (PILIH RADIO UNTUK KUNCI JAWABAN BENAR):';
      wrap.appendChild(optsLabel);

      (q.options || []).forEach((opt, oIdx) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '0.5rem';
        row.style.marginBottom = '0.45rem';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `correct_q_${qIdx}`;
        radio.checked = q.correctOptionIndex === oIdx;
        radio.title = 'Tandai sebagai kunci jawaban benar';
        radio.addEventListener('change', () => {
          this.builderQuestions[qIdx].correctOptionIndex = oIdx;
        });

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'join-code-input';
        input.style.flex = '1';
        input.style.padding = '0.45rem 0.75rem';
        input.style.fontSize = '0.85rem';
        input.value = opt;
        input.placeholder = `Pilihan ${String.fromCharCode(65 + oIdx)}`;
        input.addEventListener('input', () => {
          if (this.builderQuestions[qIdx].options) {
            this.builderQuestions[qIdx].options![oIdx] = input.value;
          }
        });

        const btnRemoveOpt = document.createElement('button');
        btnRemoveOpt.type = 'button';
        btnRemoveOpt.innerHTML = '&times;';
        btnRemoveOpt.title = 'Hapus pilihan ini';
        btnRemoveOpt.style.background = 'transparent';
        btnRemoveOpt.style.border = 'none';
        btnRemoveOpt.style.color = 'var(--text-muted)';
        btnRemoveOpt.style.fontSize = '1.25rem';
        btnRemoveOpt.style.cursor = 'pointer';
        btnRemoveOpt.style.padding = '0 0.35rem';
        btnRemoveOpt.addEventListener('click', () => {
          if ((this.builderQuestions[qIdx].options || []).length <= 2) {
            this.showToast('Minimal harus ada 2 opsi pilihan jawaban.', 'warning');
            return;
          }
          this.builderQuestions[qIdx].options!.splice(oIdx, 1);
          if (this.builderQuestions[qIdx].correctOptionIndex! >= (this.builderQuestions[qIdx].options || []).length) {
            this.builderQuestions[qIdx].correctOptionIndex = 0;
          }
          this.renderBuilderQuestionsList();
        });

        row.appendChild(radio);
        row.appendChild(input);
        row.appendChild(btnRemoveOpt);
        wrap.appendChild(row);
      });

      // Tombol Tambah Opsi Jawaban
      const btnAddOpt = document.createElement('button');
      btnAddOpt.type = 'button';
      btnAddOpt.className = 'btn-theme-pill';
      btnAddOpt.style.marginTop = '0.4rem';
      btnAddOpt.style.fontSize = '0.75rem';
      btnAddOpt.textContent = '+ Tambah Opsi Pilihan';
      btnAddOpt.addEventListener('click', () => {
        this.playClickSound();
        if (!this.builderQuestions[qIdx].options) {
          this.builderQuestions[qIdx].options = [];
        }
        const nextChar = String.fromCharCode(65 + this.builderQuestions[qIdx].options!.length);
        this.builderQuestions[qIdx].options!.push(`Pilihan ${nextChar}`);
        this.renderBuilderQuestionsList();
      });
      wrap.appendChild(btnAddOpt);

      container.appendChild(wrap);
    } else if (q.type === 'true_false') {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '0.75rem';
      wrap.innerHTML = `
        <label style="display: block; font-size: 0.75rem; font-weight: 700; color: var(--text-muted); margin-bottom: 0.4rem;">
          KUNCI JAWABAN BENAR:
        </label>
        <div style="display: flex; gap: 1.5rem;">
          <label style="display: flex; align-items: center; gap: 0.4rem; cursor: pointer; font-weight: 700;">
            <input type="radio" name="tf_q_${qIdx}" value="true" ${q.correctBool === true ? 'checked' : ''} />
            <span style="color: var(--success-green);">TRUE (Benar)</span>
          </label>
          <label style="display: flex; align-items: center; gap: 0.4rem; cursor: pointer; font-weight: 700;">
            <input type="radio" name="tf_q_${qIdx}" value="false" ${q.correctBool === false ? 'checked' : ''} />
            <span style="color: var(--coral-accent);">FALSE (Salah)</span>
          </label>
        </div>
      `;
      wrap.querySelectorAll(`input[name="tf_q_${qIdx}"]`).forEach(r => {
        r.addEventListener('change', (e) => {
          this.builderQuestions[qIdx].correctBool = (e.target as HTMLInputElement).value === 'true';
        });
      });
      container.appendChild(wrap);
    } else if (q.type === 'fill_blank') {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '0.75rem';
      wrap.innerHTML = `
        <div class="form-group">
          <label>KUNCI JAWABAN DITERIMA (PISAHKAN DENGAN KOMA JIKA LEBIH DARI SATU)</label>
          <div class="input-wrap">
            <input type="text" class="qb-fill-answers" value="${(q.acceptedAnswers || []).join(', ')}" placeholder="Contoh: spark plug, sparkplug" />
          </div>
        </div>
      `;
      wrap.querySelector('.qb-fill-answers')?.addEventListener('input', (e) => {
        const raw = (e.target as HTMLInputElement).value;
        this.builderQuestions[qIdx].acceptedAnswers = raw.split(',').map(s => s.trim()).filter(Boolean);
      });
      container.appendChild(wrap);
    } else if (q.type === 'matching') {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '0.75rem';
      wrap.innerHTML = `
        <label style="display: block; font-size: 0.75rem; font-weight: 700; color: var(--text-muted); margin-bottom: 0.4rem;">
          PASANGAN MENJODOHKAN (KIRI: ISTILAH INGGRIS | KANAN: ARTI/FUNGSI):
        </label>
      `;

      (q.matchingPairs || []).forEach((p, pIdx) => {
        const pairRow = document.createElement('div');
        pairRow.style.display = 'grid';
        pairRow.style.gridTemplateColumns = '1fr 1.5fr auto';
        pairRow.style.gap = '0.5rem';
        pairRow.style.alignItems = 'center';
        pairRow.style.marginBottom = '0.45rem';

        const leftIn = document.createElement('input');
        leftIn.type = 'text';
        leftIn.className = 'join-code-input';
        leftIn.style.padding = '0.45rem 0.75rem';
        leftIn.style.fontSize = '0.85rem';
        leftIn.value = p.left;
        leftIn.placeholder = 'Istilah Inggris';
        leftIn.addEventListener('input', () => {
          if (this.builderQuestions[qIdx].matchingPairs) {
            this.builderQuestions[qIdx].matchingPairs![pIdx].left = leftIn.value;
          }
        });

        const rightIn = document.createElement('input');
        rightIn.type = 'text';
        rightIn.className = 'join-code-input';
        rightIn.style.padding = '0.45rem 0.75rem';
        rightIn.style.fontSize = '0.85rem';
        rightIn.value = p.right;
        rightIn.placeholder = 'Definisi / Arti';
        rightIn.addEventListener('input', () => {
          if (this.builderQuestions[qIdx].matchingPairs) {
            this.builderQuestions[qIdx].matchingPairs![pIdx].right = rightIn.value;
          }
        });

        const btnRemovePair = document.createElement('button');
        btnRemovePair.type = 'button';
        btnRemovePair.innerHTML = '&times;';
        btnRemovePair.title = 'Hapus pasangan ini';
        btnRemovePair.style.background = 'transparent';
        btnRemovePair.style.border = 'none';
        btnRemovePair.style.color = 'var(--text-muted)';
        btnRemovePair.style.fontSize = '1.25rem';
        btnRemovePair.style.cursor = 'pointer';
        btnRemovePair.style.padding = '0 0.35rem';
        btnRemovePair.addEventListener('click', () => {
          if ((this.builderQuestions[qIdx].matchingPairs || []).length <= 2) {
            this.showToast('Minimal harus ada 2 pasangan yang dijodohkan.', 'warning');
            return;
          }
          this.builderQuestions[qIdx].matchingPairs!.splice(pIdx, 1);
          this.renderBuilderQuestionsList();
        });

        pairRow.appendChild(leftIn);
        pairRow.appendChild(rightIn);
        pairRow.appendChild(btnRemovePair);
        wrap.appendChild(pairRow);
      });

      // Tombol Tambah Pasangan
      const btnAddPair = document.createElement('button');
      btnAddPair.type = 'button';
      btnAddPair.className = 'btn-theme-pill';
      btnAddPair.style.marginTop = '0.4rem';
      btnAddPair.style.fontSize = '0.75rem';
      btnAddPair.textContent = '+ Tambah Pasangan Istilah';
      btnAddPair.addEventListener('click', () => {
        this.playClickSound();
        if (!this.builderQuestions[qIdx].matchingPairs) {
          this.builderQuestions[qIdx].matchingPairs = [];
        }
        this.builderQuestions[qIdx].matchingPairs!.push({
          left: `Istilah ${this.builderQuestions[qIdx].matchingPairs!.length + 1}`,
          right: 'Arti / Fungsi'
        });
        this.renderBuilderQuestionsList();
      });
      wrap.appendChild(btnAddPair);

      container.appendChild(wrap);
    }
  }

  private saveQuizFromBuilder(status: 'draft' | 'published'): void {
    const editId = (document.getElementById('qb-edit-quiz-id') as HTMLInputElement).value;
    const title = (document.getElementById('qb-title') as HTMLInputElement).value.trim();
    const desc = (document.getElementById('qb-desc') as HTMLTextAreaElement).value.trim();
    const targetClassId = (document.getElementById('qb-target-class') as HTMLSelectElement).value;
    const timeLimitSelect = document.getElementById('qb-time-limit') as HTMLSelectElement;
    const timeLimit = parseInt(timeLimitSelect?.value ?? '10');
    const deadline = (document.getElementById('qb-deadline') as HTMLInputElement).value;
    const allowReview = (document.getElementById('qb-allow-review') as HTMLInputElement).checked;

    if (!title) {
      this.showToast('Harap isi judul kuis.', 'warning');
      return;
    }

    if (this.builderQuestions.length === 0) {
      this.showToast('Kuis harus memiliki minimal 1 pertanyaan.', 'warning');
      return;
    }

    const teacherId = this.currentUser?.userId || 'teacher_01';
    const teacherName = this.currentUser?.fullName || 'Mr. Edward Clark';
    const targetClass = targetClassId === 'all' ? undefined : dataStore.getClassroomById(targetClassId);
    const targetClassName = targetClass ? targetClass.className : 'Semua Kelas';

    const totalPoints = this.builderQuestions.reduce((sum, q) => sum + (q.points || 20), 0);

    if (editId) {
      // Update existing
      const updated = dataStore.updateCustomQuiz(editId, {
        title,
        description: desc,
        targetClassId,
        targetClassName,
        timeLimitMinutes: timeLimit,
        deadline,
        status,
        allowReview,
        questions: this.builderQuestions,
        totalPoints,
        totalQuestions: this.builderQuestions.length
      });
      if (updated) {
        saveCustomQuizToFirestore(updated);
      }
      this.showToast(`Kuis "${title}" berhasil diperbarui (${status === 'published' ? 'Terbit' : 'Draf'})!`, 'success');
    } else {
      // Create new
      const newQuiz = dataStore.addCustomQuiz({
        teacherId,
        teacherName,
        title,
        description: desc,
        targetClassId,
        targetClassName,
        timeLimitMinutes: timeLimit,
        deadline,
        status,
        allowReview,
        questions: this.builderQuestions,
        totalPoints,
        totalQuestions: this.builderQuestions.length
      });
      saveCustomQuizToFirestore(newQuiz);
      this.showToast(`Kuis "${title}" berhasil ${status === 'published' ? 'diterbitkan ke kelas' : 'disimpan sebagai draf'}!`, 'success');
    }

    document.getElementById('custom-quiz-builder-modal')?.classList.add('hidden');
    this.renderTeacherDashboard();
  }

  private renderTeacherCustomQuizzes(): void {
    const list = document.getElementById('teacher-custom-quizzes-list');
    if (!list) return;
    list.innerHTML = '';

    const teacherId = this.currentUser?.userId || 'teacher_01';
    const quizzes = dataStore.getCustomQuizzes({ teacherId });

    if (quizzes.length === 0) {
      list.innerHTML = `
        <div class="empty-classes-box" style="padding: 3rem 1.5rem; text-align: center; background: #ffffff; border: 1px dashed var(--border-subtle); border-radius: var(--radius-card);">
          <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">📝</div>
          <h4 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 0.35rem;">Belum Ada Custom Quiz</h4>
          <p style="font-size: 0.82rem; color: var(--text-muted); max-width: 420px; margin: 0 auto;">Klik "+ Buat Custom Quiz Baru" untuk merancang paket soal dengan 5 tipe pertanyaan interaktif.</p>
        </div>
      `;
      return;
    }

    quizzes.forEach((q) => {
      const card = document.createElement('div');
      card.className = 'custom-quiz-studio-card';
      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
          <div>
            <span class="badge-part-speech" style="color: ${q.status === 'published' ? 'var(--success-green)' : 'var(--text-muted)'}">
              ${q.status === 'published' ? '● PUBLISHED' : '○ DRAFT'}
            </span>
            <span class="badge-part-speech" style="color: var(--tbsm-accent); margin-left: 0.4rem;">
              TARGET: ${q.targetClassName || 'Semua Kelas'}
            </span>
          </div>
          <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">${q.createdAt}</span>
        </div>

        <h4 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 0.35rem;">${q.title}</h4>
        <p style="font-size: 0.82rem; color: var(--text-secondary); margin-bottom: 1rem;">${q.description || 'Tidak ada deskripsi.'}</p>

        <div style="display: flex; gap: 1.25rem; font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-muted); margin-bottom: 1.25rem;">
          <span>📝 ${q.totalQuestions} Soal (${q.totalPoints} Poin)</span>
          <span>⏱️ ${q.timeLimitMinutes === 0 ? 'Tak Terhingga ♾️' : `${q.timeLimitMinutes} Menit`}</span>
          <span>📅 Batas: ${q.deadline || '-'}</span>
        </div>

        <div style="display: flex; gap: 0.6rem; border-top: 1px solid var(--border-light); padding-top: 0.85rem;">
          <button type="button" class="btn-class-action btn-edit-quiz" data-qid="${q.quizId}">
            ✏️ Edit Soal
          </button>
          <button type="button" class="btn-class-action btn-toggle-publish" data-qid="${q.quizId}">
            ${q.status === 'published' ? '🔒 Tarik ke Draf' : '🚀 Terbitkan'}
          </button>
          <button type="button" class="btn-class-action delete btn-delete-quiz" data-qid="${q.quizId}">
            🗑️ Hapus
          </button>
        </div>
      `;

      // Edit Quiz
      card.querySelector('.btn-edit-quiz')?.addEventListener('click', () => {
        this.playClickSound();
        this.openQuizBuilder(q);
      });

      // Toggle Publish Status
      card.querySelector('.btn-toggle-publish')?.addEventListener('click', () => {
        this.playClickSound();
        const nextStatus = q.status === 'published' ? 'draft' : 'published';
        dataStore.updateCustomQuiz(q.quizId, { status: nextStatus });
        this.showToast(`Status kuis diubah menjadi ${nextStatus.toUpperCase()}.`, 'info');
        this.renderTeacherDashboard();
      });

      // Delete Quiz
      card.querySelector('.btn-delete-quiz')?.addEventListener('click', () => {
        this.playClickSound();
        if (confirm(`Hapus kuis "${q.title}"?`)) {
          dataStore.deleteCustomQuiz(q.quizId);
          deleteCustomQuizFromFirestore(q.quizId);
          this.showToast(`Kuis "${q.title}" telah dihapus.`, 'info');
          this.renderTeacherDashboard();
        }
      });

      list.appendChild(card);
    });
  }

  /* --------------------------------------------------------------------------
     C. Student Monitoring & Detail Analytics
     -------------------------------------------------------------------------- */
  private renderTeacherMonitoring(): void {
    const tbody = document.getElementById('teacher-monitoring-tbody');
    const selectFilter = document.getElementById('select-filter-monitoring-class') as HTMLSelectElement | null;
    if (!tbody) return;
    tbody.innerHTML = '';

    const teacherId = this.currentUser?.userId || 'teacher_01';
    const classes = dataStore.getClassrooms(teacherId);

    // Populate filter dropdown
    if (selectFilter) {
      const curVal = selectFilter.value;
      selectFilter.innerHTML = '<option value="all">Semua Kelas Binaan</option>';
      classes.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.classId;
        opt.textContent = `${c.className} (${c.studentCount || 0} Siswa)`;
        selectFilter.appendChild(opt);
      });
      selectFilter.value = curVal || 'all';

      selectFilter.onchange = () => {
        this.renderTeacherMonitoring();
      };
    }

    const students = dataStore.getStudents();
    const filterClassId = selectFilter?.value || 'all';

    // Find class members for filtered class
    const members = filterClassId === 'all'
      ? classes.flatMap(c => dataStore.getClassMembers(c.classId))
      : dataStore.getClassMembers(filterClassId);

    if (members.length === 0 && students.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2rem 1rem;">
            Belum ada data siswa pada kelas ini.
          </td>
        </tr>
      `;
      return;
    }

    // Merge members with student score data
    const studentRows = members.length > 0 
      ? members.map(m => {
          const s = students.find(std => std.email === m.studentEmail) || {
            studentId: m.studentId,
            studentName: m.studentName,
            email: m.studentEmail,
            totalScore: 1250,
            vocabularyLearned: 18,
            quizzesCompleted: 2,
            lastActive: 'Aktif hari ini'
          };
          const cls = dataStore.getClassroomById(m.classId);
          return { ...s, studentName: m.studentName, className: cls?.className || 'TBSM' };
        })
      : students.map(s => ({ ...s, className: 'Umum' }));

    studentRows.forEach((s) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${s.studentName}</strong><br><small style="font-family: var(--font-mono); color: var(--text-muted)">${s.email}</small></td>
        <td><span class="badge-part-speech">${s.className}</span></td>
        <td><strong style="color: var(--tbsm-accent)">${s.totalScore.toLocaleString()} XP</strong></td>
        <td>${s.vocabularyLearned} Kata</td>
        <td>${s.quizzesCompleted} Kuis</td>
        <td><span style="font-size: 0.76rem; color: var(--text-secondary)">● ${s.lastActive}</span></td>
        <td>
          <button type="button" class="btn-table-action btn-view-perf" data-sid="${s.studentId}">
            📊 Detail Performa
          </button>
        </td>
      `;

      tr.querySelector('.btn-view-perf')?.addEventListener('click', () => {
        this.playClickSound();
        this.openStudentDetailModal(s.studentId);
      });

      tbody.appendChild(tr);
    });
  }

  private openStudentDetailModal(studentId: string): void {
    const modal = document.getElementById('student-detail-modal');
    const perf = dataStore.getStudentDetailPerformance(studentId);
    if (!perf) return;

    const nameEl = document.getElementById('sd-name');
    const emailEl = document.getElementById('sd-email');
    const avatarTxt = document.getElementById('sd-avatar-txt');
    const avatarImg = document.getElementById('sd-avatar-img') as HTMLImageElement;
    const levelEl = document.getElementById('sd-level');
    const xpEl = document.getElementById('sd-xp');
    const wordsEl = document.getElementById('sd-words');
    const quizzesEl = document.getElementById('sd-quizzes');
    const tbody = document.getElementById('sd-submissions-tbody');

    if (nameEl) nameEl.textContent = perf.studentName;
    if (emailEl) emailEl.textContent = perf.studentEmail;
    if (levelEl) levelEl.textContent = perf.currentLevel;
    if (xpEl) xpEl.textContent = `${perf.totalScore.toLocaleString()} XP`;
    if (wordsEl) wordsEl.textContent = `${perf.vocabularyLearned} Kata`;
    if (quizzesEl) quizzesEl.textContent = `${perf.quizzesCompleted} Kuis`;

    if (perf.photoURL && avatarImg) {
      avatarImg.src = perf.photoURL;
      avatarImg.classList.remove('hidden');
      avatarTxt?.classList.add('hidden');
    } else if (avatarTxt) {
      avatarTxt.textContent = perf.studentName.split(' ').map(n => n[0]).slice(0, 2).join('');
      avatarTxt.classList.remove('hidden');
      avatarImg?.classList.add('hidden');
    }

    if (tbody) {
      tbody.innerHTML = '';
      if (perf.recentSubmissions.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1.5rem 1rem;">
              Belum ada riwayat pengumpulan kuis dari siswa ini.
            </td>
          </tr>
        `;
      } else {
        perf.recentSubmissions.forEach(sub => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${sub.quizTitle}</strong></td>
            <td style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted)">${sub.submittedAt}</td>
            <td><strong>${sub.score} / ${sub.maxScore}</strong></td>
            <td><span class="badge-part-speech" style="color: ${sub.percentage >= 70 ? 'var(--success-green)' : 'var(--coral-accent)'}">${sub.percentage}%</span></td>
            <td><strong style="color: var(--tbsm-accent)">+${sub.xpEarned} XP</strong></td>
          `;
          tbody.appendChild(tr);
        });
      }
    }

    modal?.classList.remove('hidden');
  }

  private renderTeacherDashboard(): void {
    if (!this.currentUser) return;

    // Header info
    const nameEl = document.getElementById('t-user-name');
    const emailEl = document.getElementById('t-user-email');
    const avatarTxt = document.getElementById('t-user-avatar-txt');
    const avatarImg = document.getElementById('t-user-avatar-img') as HTMLImageElement;

    if (nameEl) nameEl.textContent = this.currentUser.fullName;
    if (emailEl) emailEl.textContent = this.currentUser.email;

    if (this.currentUser.photoURL && avatarImg) {
      avatarImg.src = this.currentUser.photoURL;
      avatarImg.classList.remove('hidden');
      avatarTxt?.classList.add('hidden');
    } else if (avatarTxt) {
      avatarTxt.textContent = this.currentUser.fullName.split(' ').map(n => n[0]).slice(0, 2).join('');
      avatarTxt.classList.remove('hidden');
      avatarImg?.classList.add('hidden');
    }

    // Load fresh progress directly from Firestore for the authenticated user
    if (this.currentUser.userId) {
      ProgressService.getProgress(this.currentUser.userId).then((progress) => {
        if (progress) {
          this.studentXP = progress.totalXP || this.studentXP;
          this.masteredCount = Math.min(24, progress.vocabularyLearned || this.masteredCount);
          const valXp = document.getElementById('s-val-xp');
          const valWords = document.getElementById('s-val-words');
          const valXpDetail = document.getElementById('s-val-xp-detail');
          const valWordsDetail = document.getElementById('s-val-words-detail');
          if (valXp) valXp.textContent = `${this.studentXP.toLocaleString()} XP`;
          if (valWords) valWords.textContent = `${45 + this.masteredCount} Kata`;
          if (valXpDetail) valXpDetail.textContent = `${this.studentXP.toLocaleString()} XP`;
          if (valWordsDetail) valWordsDetail.textContent = `${45 + this.masteredCount} Kata`;
        }
      }).catch(err => console.warn('ProgressService.getProgress load error:', err));
    }

    // Metrics
    const teacherId = this.currentUser.userId;
    const classes = dataStore.getClassrooms(teacherId);
    const quizzes = dataStore.getCustomQuizzes({ teacherId, publishedOnly: true });
    const submissions = dataStore.getSubmissions();
    const students = dataStore.getStudents();

    const statClasses = document.getElementById('t-stat-classes');
    const statStudents = document.getElementById('t-stat-students');
    const statQuizzes = document.getElementById('t-stat-quizzes');
    const statSubmissions = document.getElementById('t-stat-submissions');

    const topClasses = document.getElementById('t-top-classes');
    const topStudents = document.getElementById('t-top-students');
    const topQuizzes = document.getElementById('t-top-quizzes');

    const totalStudentsCount = classes.reduce((sum, c) => sum + (c.studentCount || 0), 0) || students.length;

    if (statClasses) statClasses.textContent = String(classes.length);
    if (statStudents) statStudents.textContent = String(totalStudentsCount);
    if (statQuizzes) statQuizzes.textContent = String(quizzes.length);
    if (statSubmissions) statSubmissions.textContent = String(submissions.length);

    if (topClasses) topClasses.textContent = `${classes.length} Kelas`;
    if (topStudents) topStudents.textContent = `${totalStudentsCount} Siswa`;
    if (topQuizzes) topQuizzes.textContent = `${quizzes.length} Kuis`;

    // Render Sub-Views
    this.renderTeacherClassrooms();
    this.renderTeacherCustomQuizzes();
    this.renderTeacherMonitoring();

    // Render Vocab Table
    const vocabs = dataStore.getVocabularies();
    const tbodyVocab = document.getElementById('teacher-vocab-tbody');
    if (tbodyVocab) {
      tbodyVocab.innerHTML = '';
      vocabs.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${item.word}</strong></td>
          <td><code style="font-family: var(--font-mono); color: var(--text-muted)">${item.pronunciation}</code></td>
          <td><span class="badge-part-speech">${item.partOfSpeech}</span></td>
          <td>${item.meaning}</td>
          <td><span class="badge-diff diff-${item.difficulty}">${item.difficulty}</span></td>
          <td style="font-style: italic; color: var(--text-secondary); max-width: 240px;">"${item.exampleSentence}"</td>
          <td>
            <button type="button" class="btn-table-action delete" title="Hapus Kosakata">
              Hapus
            </button>
          </td>
        `;

        tr.querySelector('.delete')?.addEventListener('click', () => {
          this.playClickSound();
          dataStore.deleteVocabulary(item.vocabularyId);
          this.showToast(`Kosakata "${item.word}" telah dihapus.`, 'info');
          this.renderTeacherDashboard();
        });

        tbodyVocab.appendChild(tr);
      });
    }
  }

  /* --------------------------------------------------------------------------
     8. Notifications
     -------------------------------------------------------------------------- */
  private showToast(msg: string, type: 'info' | 'success' | 'warning' = 'info'): void {
    const shelf = document.getElementById('toast-shelf');
    if (!shelf) return;
    const toast = document.createElement('div');
    toast.className = 'studio-toast';
    toast.innerHTML = `
      <span class="toast-dot ${type}"></span>
      <span>${msg}</span>
    `;
    shelf.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }
}

// Instantiate upon DOM readiness
document.addEventListener('DOMContentLoaded', () => {
  new DakiStudioApp();
});
