/**
 * Aptivo Mobile Controller
 * Manages the Aptivo Duolingo-style Mobile App Simulator
 * Features:
 *  - Interactive Black Cat Mascot with Googly Eyes that track cursor / finger movement
 *  - Mobile flow screens: Welcome/Splash, Name input, Subject Choice, Home Bento Dashboard, Lessons, Streak, Profile
 *  - Integrated directly with DAKI Vocabulary Data & Firestore User Account
 */

import { MotionFX } from './motionFX';
import { dataStore } from './store';
import { ProgressService } from './progressService';

export class AptivoMobileController {
  private containerEl: HTMLElement | null = null;
  private currentScreen: 'splash' | 'welcome' | 'pick' | 'home' | 'courses' | 'streak' | 'profile' = 'home';
  private currentUserName: string = 'Learner';
  private userXP: number = 1250;
  private currentUserId: string = 'guest';

  constructor() {
    this.containerEl = document.getElementById('view-aptivo-mobile');
    this.initPupilTracking();
    this.initNavEvents();
    this.initScreenActions();
  }

  public setUserContext(uid: string, name: string, xp: number): void {
    this.currentUserId = uid;
    this.currentUserName = name || 'Learner';
    this.userXP = xp || 1250;
    this.updateUIProfile();
  }

  /**
   * Googly Eyes Mouse/Touch tracking
   */
  private initPupilTracking(): void {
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
        const distance = Math.min(8, Math.hypot(deltaX, deltaY) / 15);

        const moveX = Math.cos(angle) * distance;
        const moveY = Math.sin(angle) * distance;

        pupilEl.style.transform = `translate(${moveX}px, ${moveY}px)`;
      });
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchmove', handleMove);
  }

  private initNavEvents(): void {
    const navButtons = document.querySelectorAll('.aptivo-nav-item[data-ascreen]');
    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const screen = btn.getAttribute('data-ascreen') as any;
        if (screen) {
          navButtons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.switchScreen(screen);
        }
      });
    });
  }

  public switchScreen(screen: 'splash' | 'welcome' | 'pick' | 'home' | 'courses' | 'streak' | 'profile'): void {
    this.currentScreen = screen;
    const screens = document.querySelectorAll('.aptivo-screen');
    screens.forEach(s => s.classList.add('hidden'));

    const target = document.getElementById(`ascreen-${screen}`);
    if (target) {
      target.classList.remove('hidden');
      MotionFX.enterView(target);
    }
  }

  private initScreenActions(): void {
    // Mascot click animation & purr
    const mascots = document.querySelectorAll('.black-cat-shape');
    mascots.forEach(m => {
      m.addEventListener('click', () => {
        MotionFX.bounceMascot(m as HTMLElement);
        const rect = m.getBoundingClientRect();
        MotionFX.burstXP(rect.left + rect.width / 2, rect.top, 14, 'Meow! +10 XP');
      });
    });

    // Launch game from mobile bento
    document.getElementById('abento-games')?.addEventListener('click', () => {
      document.getElementById('btn-goto-games-page')?.click();
    });

    document.getElementById('abento-quiz')?.addEventListener('click', () => {
      document.getElementById('btn-goto-quiz-page')?.click();
    });

    // Subject items in Courses tab
    document.querySelectorAll('.aptivo-lesson-row').forEach(row => {
      row.addEventListener('click', () => {
        (row as HTMLElement).style.background = 'var(--aptivo-coral-light)';
        setTimeout(() => {
          (row as HTMLElement).style.background = '';
        }, 300);
      });
    });
  }

  private updateUIProfile(): void {
    const nameLabels = document.querySelectorAll('.aptivo-user-name-display');
    nameLabels.forEach(el => { el.textContent = this.currentUserName; });

    const xpLabels = document.querySelectorAll('.aptivo-user-xp-display');
    xpLabels.forEach(el => { el.textContent = `${this.userXP.toLocaleString()} XP`; });
  }
}
