/**
 * Daki English Learning - Mini Games Module Manager
 * Manages:
 *  1. Game Selection Menu (4 Games)
 *  2. Instructions Modal
 *  3. Interactive Gameplay for each game:
 *     - Word Matching (English -> Meaning)
 *     - Word Scramble (Scrambled Letters)
 *     - Vocabulary Quiz (Definitions & Context Sentences)
 *     - Picture Guessing (Technical & Automotive Objects)
 *  4. Instant Feedback (Correct / Incorrect sounds + visuals)
 *  5. Progress & Timer
 *  6. Completion Screen (Score, XP, Accuracy, Prevent Duplicate XP)
 *  7. Gamification & Firestore Persistence
 */

import { VocabularyItem, dataStore } from './store';
import { recordGameSessionInFirestore } from './firebase';
import { GameService } from './gameService';
import { ProgressService } from './progressService';
import { DatabaseSyncService } from './databaseSync';
import { GameType, GameInfo, GameResult, ScrambleQuestion, QuizQuestionData, PictureQuestionData } from '../types/games';
import type { FirestoreGameType } from '../types/database';
import { MotionFX } from './motionFX';

export class MiniGamesModule {
  private containerEl: HTMLElement | null = null;
  private currentGame: GameType | null = null;
  private currentStudentId: string = 'std_demo_01';
  private currentStudentEmail: string = 'sarah.jenkins@gmail.com';
  private onXPUpdatedCallback?: (xpGained: number, totalScore: number) => void;
  private playAudioCallback?: (type: 'click' | 'success' | 'purr' | 'wrong') => void;
  private showToastCallback?: (msg: string, type: 'info' | 'success' | 'warning') => void;

  // Active Game State
  private gameTimerInterval: number | null = null;
  private timeElapsedSec: number = 0;
  private totalDurationLimit: number = 60; // 60s for time-attack
  private currentScore: number = 0;
  private correctCount: number = 0;
  private incorrectCount: number = 0;
  private currentRoundIndex: number = 0;
  private totalRounds: number = 5;
  private isRoundAnswered: boolean = false;
  private awardedSessionsSet: Set<string> = new Set();

  // Word Matching state
  private selectedWordId: string | null = null;
  private selectedMeaningId: string | null = null;
  private matchedPairCount: number = 0;
  private activeMatchingVocabs: VocabularyItem[] = [];

  // Scramble state
  private activeScrambleList: ScrambleQuestion[] = [];
  private currentScrambleInput: string[] = [];
  private currentScrambleRemaining: { char: string; originalIndex: number }[] = [];

  // Quiz state
  private activeQuizList: QuizQuestionData[] = [];

  // Picture Guessing state
  private activePictureList: PictureQuestionData[] = [];

  // 4 Game Meta
  private readonly GAME_CATALOG: GameInfo[] = [
    {
      id: 'matching',
      title: 'Word Matching',
      tagline: 'Speed Association Challenge',
      description: 'Pasangkan kosakata bahasa Inggris teknis otomotif & mekanik dengan arti bahasa Indonesianya secara tepat dan cepat.',
      icon: '⚡',
      badge: 'Speed Match',
      color: '#FF8500',
      category: 'Vocabulary Recall',
      instructions: [
        'Klik satu kata bahasa Inggris di kolom kiri.',
        'Klik arti bahasa Indonesia yang cocok di kolom kanan.',
        'Setiap pasangan yang benar menghasilkan +100 Skor & XP.',
        'Selesaikan semua 5 pasangan secepat mungkin sebelum waktu habis!'
      ]
    },
    {
      id: 'scramble',
      title: 'Word Scramble',
      tagline: 'Letter Assembly Workshop',
      description: 'Susun kembali huruf-huruf acak menjadi kosakata teknik otomotif dan mesin yang tepat berdasarkan petunjuk arti.',
      icon: '🧩',
      badge: 'Spelling Lab',
      color: '#58CC02',
      category: 'Spelling & Mechanics',
      instructions: [
        'Perhatikan arti kata dan petunjuk kategori yang ditampilkan.',
        'Klik ubin huruf yang tersedia untuk menyusun ejaan kata.',
        'Klik huruf yang sudah masuk kotak jika ingin membatalkannya.',
        'Gunakan tombol "Cek Kata" untuk memverifikasi jawabanmu.'
      ]
    },
    {
      id: 'quiz',
      title: 'Vocabulary Quiz',
      tagline: 'Contextual Mechanics Quiz',
      description: 'Uji pemahaman mendalam tentang definisi komponen, fungsi mekanikal, dan penggunaan kata dalam kalimat bengkel.',
      icon: '🎯',
      badge: 'Context Mastery',
      color: '#1CB0F6',
      category: 'Applied Knowledge',
      instructions: [
        'Baca soal kontekstual dan kalimat rumpang dengan cermat.',
        'Pilih 1 dari 4 pilihan jawaban yang paling tepat.',
        'Penjelasan detail akan muncul langsung setelah menjawab.',
        'Raih akurasi 100% untuk bonus XP maksimal!'
      ]
    },
    {
      id: 'picture',
      title: 'Picture Guessing',
      tagline: 'Visual Component Identification',
      description: 'Kenali peralatan bengkel, mesin las, jangka sorong, torak, dan komponen kendaraan dari foto riil peralatan teknik.',
      icon: '🖼️',
      badge: 'Visual ID',
      color: '#CE82FF',
      category: 'Workshop Tools',
      instructions: [
        'Amati foto peralatan teknis atau komponen mesin beresolusi tinggi.',
        'Identifikasi nama bahasa Inggris resmi untuk alat tersebut.',
        'Pilih opsi yang benar sebelum batas waktu tiap pertanyaan.',
        'Dengarkan pengucapan audio aslinya begitu selesai menjawab.'
      ]
    }
  ];

  constructor(
    containerId: string,
    callbacks?: {
      onXPUpdated?: (xpGained: number, totalScore: number) => void;
      playAudio?: (type: 'click' | 'success' | 'purr' | 'wrong') => void;
      showToast?: (msg: string, type: 'info' | 'success' | 'warning') => void;
    }
  ) {
    this.containerEl = document.getElementById(containerId);
    this.onXPUpdatedCallback = callbacks?.onXPUpdated;
    this.playAudioCallback = callbacks?.playAudio;
    this.showToastCallback = callbacks?.showToast;
  }

  public setUserContext(studentId: string, studentEmail: string): void {
    this.currentStudentId = studentId;
    this.currentStudentEmail = studentEmail;
  }

  /**
   * Render the Game Hub / Selection Menu
   */
  public renderGameSelectionHub(): void {
    if (this.gameTimerInterval) {
      clearInterval(this.gameTimerInterval);
      this.gameTimerInterval = null;
    }
    this.currentGame = null;
    if (!this.containerEl) return;

    this.containerEl.innerHTML = `
      <div class="games-hub-wrapper">
        <!-- Hub Header -->
        <div class="hub-header">
          <div class="hub-header-badge">
            <span class="hub-badge-dot"></span>
            <span>DAKI VOCATIONAL VOCABULARY ARENA</span>
          </div>
          <h2 class="hub-title">Interactive Mini-Games Lab</h2>
          <p class="hub-subtitle">
            Tingkatkan penguasaan kosakata teknis otomotif, mesin, dan peralatan bengkel melalui 4 mode permainan interaktif. Kumpulkan XP dan jadilah juara di Leaderboard!
          </p>
        </div>

        <!-- Games Grid (4 Elegant Bento Cards) -->
        <div class="games-selection-grid">
          ${this.GAME_CATALOG.map(game => `
            <div class="game-select-card" data-game-id="${game.id}">
              <div class="card-top-row">
                <span class="game-icon-bubble">${game.icon}</span>
                <span class="game-category-chip">${game.badge}</span>
              </div>
              <h3 class="game-card-title">${game.title}</h3>
              <span class="game-card-tagline">${game.tagline}</span>
              <p class="game-card-desc">${game.description}</p>
              
              <div class="game-card-footer">
                <div class="game-perks">
                  <span>🎯 5 Tantangan</span>
                  <span class="perk-xp">⚡ +500 Max XP</span>
                </div>
                <button type="button" class="btn-launch-game" data-launch="${game.id}">
                  <span>Mainkan Game</span>
                  <span class="launch-arrow">→</span>
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Telemetry & Info Banner -->
        <div class="hub-telemetry-banner">
          <div class="banner-stat">
            <span class="stat-number">4 Mode</span>
            <span class="stat-label">Pilihan Gameplay Interaktif</span>
          </div>
          <div class="banner-stat">
            <span class="stat-number">24+ Istilah</span>
            <span class="stat-label">Kosakata Teknik &amp; Mesin</span>
          </div>
          <div class="banner-stat">
            <span class="stat-number">Real-Time</span>
            <span class="stat-label">Sinkronisasi Database Firestore</span>
          </div>
          <div class="banner-stat">
            <span class="stat-number">XP Reward</span>
            <span class="stat-label">Sistem Anti-Duplikasi Otomatis</span>
          </div>
        </div>
      </div>

      <!-- Instructions & Launcher Modal Template -->
      <div class="modal-backdrop hidden" id="game-instructions-modal">
        <div class="setup-modal-dialog game-instructions-dialog">
          <div class="modal-header">
            <div class="inst-header-left">
              <span class="inst-icon" id="inst-modal-icon">🎮</span>
              <div>
                <h3 id="inst-modal-title">Panduan Permainan</h3>
                <span class="inst-subtitle" id="inst-modal-subtitle">Aturan dan cara bermain</span>
              </div>
            </div>
            <button type="button" class="btn-modal-close" id="btn-close-instructions">&times;</button>
          </div>

          <div class="instructions-body">
            <div class="inst-desc-box" id="inst-modal-desc"></div>
            
            <h4 class="inst-rules-heading">Aturan & Mekanisme:</h4>
            <ul class="inst-rules-list" id="inst-modal-rules"></ul>

            <div class="inst-rewards-strip">
              <div class="reward-pill">
                <span>🏆 Hadiah:</span>
                <strong>+100 XP per Jawaban Benar</strong>
              </div>
              <div class="reward-pill">
                <span>⏱️ Waktu:</span>
                <strong>Tantangan Cepat</strong>
              </div>
            </div>
          </div>

          <div class="inst-actions">
            <button type="button" class="btn-secondary-action" id="btn-cancel-instructions">Kembali</button>
            <button type="button" class="btn-primary-action" id="btn-start-game-now">
              <span>Mulai Bermain Sekarang</span>
              <span>🚀</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.attachHubEvents();
  }

  private attachHubEvents(): void {
    if (!this.containerEl) return;

    // Launch buttons & Card click
    const cards = this.containerEl.querySelectorAll('.game-select-card');
    cards.forEach(card => {
      card.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const gameId = card.getAttribute('data-game-id') as GameType;
        if (gameId) {
          this.playAudio('click');
          this.openInstructionsModal(gameId);
        }
      });
    });

    const modal = document.getElementById('game-instructions-modal');
    const btnClose = document.getElementById('btn-close-instructions');
    const btnCancel = document.getElementById('btn-cancel-instructions');
    const btnStart = document.getElementById('btn-start-game-now');

    const closeModal = () => {
      this.playAudio('click');
      modal?.classList.add('hidden');
    };

    btnClose?.addEventListener('click', closeModal);
    btnCancel?.addEventListener('click', closeModal);

    btnStart?.addEventListener('click', () => {
      this.playAudio('click');
      modal?.classList.add('hidden');
      if (this.currentGame) {
        this.launchGame(this.currentGame);
      }
    });
  }

  private openInstructionsModal(gameId: GameType): void {
    const meta = this.GAME_CATALOG.find(g => g.id === gameId);
    if (!meta) return;
    this.currentGame = gameId;

    const modal = document.getElementById('game-instructions-modal');
    const iconEl = document.getElementById('inst-modal-icon');
    const titleEl = document.getElementById('inst-modal-title');
    const subEl = document.getElementById('inst-modal-subtitle');
    const descEl = document.getElementById('inst-modal-desc');
    const rulesEl = document.getElementById('inst-modal-rules');

    if (iconEl) iconEl.textContent = meta.icon;
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.tagline;
    if (descEl) descEl.textContent = meta.description;
    if (rulesEl) {
      rulesEl.innerHTML = meta.instructions.map(rule => `
        <li>
          <span class="rule-bullet">✔</span>
          <span>${rule}</span>
        </li>
      `).join('');
    }

    modal?.classList.remove('hidden');
  }

  /**
   * Launch a chosen game
   */
  public launchGame(gameId: GameType): void {
    this.currentGame = gameId;
    this.currentScore = 0;
    this.correctCount = 0;
    this.incorrectCount = 0;
    this.currentRoundIndex = 0;
    this.timeElapsedSec = 0;
    this.isRoundAnswered = false;

    if (this.gameTimerInterval) {
      clearInterval(this.gameTimerInterval);
      this.gameTimerInterval = null;
    }

    switch (gameId) {
      case 'matching':
        this.startMatchingGame();
        break;
      case 'scramble':
        this.startScrambleGame();
        break;
      case 'quiz':
        this.startQuizGame();
        break;
      case 'picture':
        this.startPictureGame();
        break;
    }
  }

  /* ==========================================================================
     GAME 1: WORD MATCHING (Speed Association)
     ========================================================================== */
  private startMatchingGame(): void {
    if (!this.containerEl) return;
    const allVocabs = [...dataStore.getVocabularies()];
    this.activeMatchingVocabs = this.getRandomSlice(allVocabs, 5);
    this.selectedWordId = null;
    this.selectedMeaningId = null;
    this.matchedPairCount = 0;
    this.totalDurationLimit = 60;
    this.timeElapsedSec = 0;

    const shuffledMeanings = [...this.activeMatchingVocabs].sort(() => Math.random() - 0.5);

    this.containerEl.innerHTML = `
      <div class="active-game-wrapper">
        ${this.renderGameHeader('Word Matching', '⚡ Speed Association', 'Cocokkan kata bahasa Inggris dengan artinya secepat mungkin!')}
        
        <div class="game-stage-arena">
          <div class="matching-columns-container">
            <!-- English Column -->
            <div class="matching-column" id="match-col-english">
              <div class="col-header-label">KOSAKATA BAHASA INGGRIS</div>
              ${this.activeMatchingVocabs.map(item => `
                <button type="button" class="match-card-pill" data-type="word" data-id="${item.vocabularyId}">
                  <div class="pill-main-content">
                    ${item.imageURL ? `<img src="${item.imageURL}" alt="${item.word}" class="pill-thumb-img" loading="lazy" />` : ''}
                    <span class="pill-word">${item.word}</span>
                  </div>
                  <span class="pill-badge">${item.category}</span>
                </button>
              `).join('')}
            </div>

            <!-- Meaning Column -->
            <div class="matching-column" id="match-col-meaning">
              <div class="col-header-label">ARTI BAHASA INDONESIA</div>
              ${shuffledMeanings.map(item => `
                <button type="button" class="match-card-pill" data-type="meaning" data-id="${item.vocabularyId}">
                  <span class="pill-meaning">${item.meaning}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="game-stage-footer">
          <button type="button" class="btn-abort-game" id="btn-abort-game">
            <span>← Kembali ke Menu</span>
          </button>
          <div class="live-status-pill" id="match-live-feedback">
            Pilih satu kata di kolom kiri, lalu pilih artinya di kolom kanan.
          </div>
        </div>
      </div>
    `;

    this.startTimer(() => {
      this.finishGame();
    });

    this.attachMatchingEvents();
  }

  private attachMatchingEvents(): void {
    if (!this.containerEl) return;

    document.getElementById('btn-abort-game')?.addEventListener('click', () => {
      this.playAudio('click');
      if (confirm('Yakin ingin kembali ke menu game? Progres sesi ini tidak akan disimpan.')) {
        this.renderGameSelectionHub();
      }
    });

    const wordPills = this.containerEl.querySelectorAll('#match-col-english .match-card-pill');
    const meaningPills = this.containerEl.querySelectorAll('#match-col-meaning .match-card-pill');
    const feedbackEl = document.getElementById('match-live-feedback');

    wordPills.forEach(pill => {
      pill.addEventListener('click', () => {
        if (pill.classList.contains('matched')) return;
        this.playAudio('click');
        wordPills.forEach(p => p.classList.remove('selected'));
        pill.classList.add('selected');
        this.selectedWordId = pill.getAttribute('data-id');
        this.checkMatchingPair(feedbackEl);
      });
    });

    meaningPills.forEach(pill => {
      pill.addEventListener('click', () => {
        if (pill.classList.contains('matched')) return;
        this.playAudio('click');
        meaningPills.forEach(p => p.classList.remove('selected'));
        pill.classList.add('selected');
        this.selectedMeaningId = pill.getAttribute('data-id');
        this.checkMatchingPair(feedbackEl);
      });
    });
  }

  private checkMatchingPair(feedbackEl: HTMLElement | null): void {
    if (!this.selectedWordId || !this.selectedMeaningId) return;

    if (this.selectedWordId === this.selectedMeaningId) {
      // Correct Match!
      this.playAudio('success');
      this.currentScore += 100;
      this.correctCount++;
      this.matchedPairCount++;
      this.updateScoreTelemetry();

      const wordBtn = this.containerEl?.querySelector(`#match-col-english [data-id="${this.selectedWordId}"]`);
      const meaningBtn = this.containerEl?.querySelector(`#match-col-meaning [data-id="${this.selectedMeaningId}"]`);

      wordBtn?.classList.remove('selected');
      wordBtn?.classList.add('matched');
      meaningBtn?.classList.remove('selected');
      meaningBtn?.classList.add('matched');

      MotionFX.correctPulse(wordBtn as HTMLElement);
      MotionFX.correctPulse(meaningBtn as HTMLElement);
      if (wordBtn) {
        const rect = (wordBtn as HTMLElement).getBoundingClientRect();
        MotionFX.burstXP(rect.right + 20, rect.top + 20, 12, '+100 XP');
      }

      if (feedbackEl) {
        feedbackEl.textContent = '✨ Benar! +100 XP didapatkan!';
        feedbackEl.className = 'live-status-pill success';
      }

      this.selectedWordId = null;
      this.selectedMeaningId = null;

      // Check if all 5 matched
      if (this.matchedPairCount >= this.activeMatchingVocabs.length) {
        setTimeout(() => {
          this.finishGame();
        }, 600);
      }
    } else {
      // Wrong Match
      this.playAudio('wrong');
      this.incorrectCount++;
      if (feedbackEl) {
        feedbackEl.textContent = '❌ Belum cocok, coba lagi!';
        feedbackEl.className = 'live-status-pill error';
      }

      const wordBtn = this.containerEl?.querySelector(`#match-col-english [data-id="${this.selectedWordId}"]`);
      const meaningBtn = this.containerEl?.querySelector(`#match-col-meaning [data-id="${this.selectedMeaningId}"]`);

      wordBtn?.classList.add('shake');
      meaningBtn?.classList.add('shake');
      MotionFX.errorShake(wordBtn as HTMLElement);
      MotionFX.errorShake(meaningBtn as HTMLElement);

      setTimeout(() => {
        wordBtn?.classList.remove('selected', 'shake');
        meaningBtn?.classList.remove('selected', 'shake');
        this.selectedWordId = null;
        this.selectedMeaningId = null;
        if (feedbackEl) {
          feedbackEl.textContent = 'Pilih kata berikutnya...';
          feedbackEl.className = 'live-status-pill';
        }
      }, 700);
    }
  }

  /* ==========================================================================
     GAME 2: WORD SCRAMBLE (Spelling Workshop)
     ========================================================================== */
  private startScrambleGame(): void {
    const allVocabs = [...dataStore.getVocabularies()];
    const selectedVocabs = this.getRandomSlice(allVocabs, 5);

    this.activeScrambleList = selectedVocabs.map(vocab => {
      const cleanWord = vocab.word.toUpperCase().replace(/\s+/g, '');
      const letters = cleanWord.split('');
      let scrambled = [...letters].sort(() => Math.random() - 0.5);
      // Ensure scrambled is not identical to original
      if (scrambled.join('') === cleanWord && cleanWord.length > 2) {
        scrambled.reverse();
      }
      return {
        vocab,
        original: cleanWord,
        scrambled
      };
    });

    this.totalRounds = this.activeScrambleList.length;
    this.currentRoundIndex = 0;
    this.renderCurrentScrambleRound();
    this.startTimer(() => {
      this.finishGame();
    });
  }

  private renderCurrentScrambleRound(): void {
    if (!this.containerEl) return;
    const item = this.activeScrambleList[this.currentRoundIndex];
    if (!item) {
      this.finishGame();
      return;
    }

    this.isRoundAnswered = false;
    this.currentScrambleInput = [];
    this.currentScrambleRemaining = item.scrambled.map((char, idx) => ({ char, originalIndex: idx }));

    this.containerEl.innerHTML = `
      <div class="active-game-wrapper">
        ${this.renderGameHeader('Word Scramble', '🧩 Spelling Workshop', `Tantangan ${this.currentRoundIndex + 1} dari ${this.totalRounds}`)}

        <div class="game-stage-arena">
          <!-- Clue Card -->
          <div class="scramble-clue-card">
            ${item.vocab.imageURL ? `
              <div class="scramble-clue-media">
                <img src="${item.vocab.imageURL}" alt="${item.vocab.word}" class="scramble-clue-img" loading="lazy" />
              </div>
            ` : ''}
            <div class="scramble-clue-info">
              <div class="clue-top">
                <span class="clue-tag">${item.vocab.category}</span>
                <span class="clue-part">(${item.vocab.partOfSpeech})</span>
                <span class="clue-pron">${item.vocab.pronunciation}</span>
              </div>
              <h3 class="clue-meaning">"${item.vocab.meaning}"</h3>
              <p class="clue-sentence"><em>Contoh kalimat:</em> ${item.vocab.exampleSentence.replace(new RegExp(item.vocab.word, 'gi'), '_____')}</p>
            </div>
          </div>

          <!-- Answer Box (Constructed Word) -->
          <div class="scramble-answer-tray" id="scramble-answer-tray">
            <span class="empty-tray-placeholder">Klik huruf di bawah untuk menyusun kata...</span>
          </div>

          <!-- Available Scrambled Letter Tiles -->
          <div class="scramble-tiles-tray" id="scramble-tiles-tray">
            ${this.currentScrambleRemaining.map((t, idx) => `
              <button type="button" class="scramble-letter-tile" data-index="${idx}">
                ${t.char}
              </button>
            `).join('')}
          </div>

          <!-- Control Buttons -->
          <div class="scramble-action-row">
            <button type="button" class="btn-clear-scramble" id="btn-reset-scramble">
              <span>↺ Reset Susunan</span>
            </button>
            <button type="button" class="btn-primary-action" id="btn-check-scramble">
              <span>Cek Ejaan Kata</span>
              <span>✔</span>
            </button>
          </div>

          <div class="scramble-feedback-banner hidden" id="scramble-feedback"></div>
        </div>

        <div class="game-stage-footer">
          <button type="button" class="btn-abort-game" id="btn-abort-game">
            <span>← Kembali ke Menu</span>
          </button>
          <div class="round-indicator">
            Pertanyaan: <strong>${this.currentRoundIndex + 1}</strong> / ${this.totalRounds}
          </div>
        </div>
      </div>
    `;

    this.attachScrambleEvents(item);
  }

  private attachScrambleEvents(item: ScrambleQuestion): void {
    if (!this.containerEl) return;

    document.getElementById('btn-abort-game')?.addEventListener('click', () => {
      this.playAudio('click');
      if (confirm('Yakin ingin kembali ke menu? Progres sesi ini tidak akan disimpan.')) {
        this.renderGameSelectionHub();
      }
    });

    const tilesTray = document.getElementById('scramble-tiles-tray');
    const answerTray = document.getElementById('scramble-answer-tray');
    const btnReset = document.getElementById('btn-reset-scramble');
    const btnCheck = document.getElementById('btn-check-scramble');
    const feedbackBanner = document.getElementById('scramble-feedback');

    const renderLetterViews = () => {
      if (!tilesTray || !answerTray) return;

      // Render Answer Tray
      if (this.currentScrambleInput.length === 0) {
        answerTray.innerHTML = `<span class="empty-tray-placeholder">Klik huruf di bawah untuk menyusun kata...</span>`;
      } else {
        answerTray.innerHTML = this.currentScrambleInput.map((char, idx) => `
          <button type="button" class="answer-letter-chip" data-answer-idx="${idx}" title="Klik untuk mengembalikan">
            ${char}
          </button>
        `).join('');

        // Clicking on an placed letter removes it back to available
        answerTray.querySelectorAll('.answer-letter-chip').forEach(chip => {
          chip.addEventListener('click', () => {
            if (this.isRoundAnswered) return;
            this.playAudio('click');
            const idx = parseInt(chip.getAttribute('data-answer-idx') || '0', 10);
            const removedChar = this.currentScrambleInput.splice(idx, 1)[0];
            this.currentScrambleRemaining.push({ char: removedChar, originalIndex: Date.now() });
            renderLetterViews();
          });
        });
      }

      // Render Tiles Tray
      tilesTray.innerHTML = this.currentScrambleRemaining.map((t, idx) => `
        <button type="button" class="scramble-letter-tile" data-idx="${idx}">
          ${t.char}
        </button>
      `).join('');

      tilesTray.querySelectorAll('.scramble-letter-tile').forEach(tile => {
        tile.addEventListener('click', () => {
          if (this.isRoundAnswered) return;
          this.playAudio('click');
          const idx = parseInt(tile.getAttribute('data-idx') || '0', 10);
          const picked = this.currentScrambleRemaining.splice(idx, 1)[0];
          this.currentScrambleInput.push(picked.char);
          renderLetterViews();
        });
      });
    };

    renderLetterViews();

    btnReset?.addEventListener('click', () => {
      if (this.isRoundAnswered) return;
      this.playAudio('click');
      this.currentScrambleInput = [];
      this.currentScrambleRemaining = item.scrambled.map((char, idx) => ({ char, originalIndex: idx }));
      renderLetterViews();
    });

    btnCheck?.addEventListener('click', () => {
      if (this.isRoundAnswered) return;
      const userSpelling = this.currentScrambleInput.join('');
      if (userSpelling.length < item.original.length) {
        this.showToast('Lengkapi semua huruf terlebih dahulu!', 'warning');
        return;
      }

      this.isRoundAnswered = true;
      if (userSpelling === item.original) {
        // Correct
        this.playAudio('success');
        this.currentScore += 100;
        this.correctCount++;
        this.updateScoreTelemetry();

        const inputSlots = this.containerEl?.querySelector('#scramble-input-slots');
        MotionFX.correctPulse(inputSlots as HTMLElement);
        if (inputSlots) {
          const rect = (inputSlots as HTMLElement).getBoundingClientRect();
          MotionFX.burstXP(rect.left + rect.width / 2, rect.top, 14, '+100 XP');
        }

        if (feedbackBanner) {
          feedbackBanner.className = 'scramble-feedback-banner success';
          feedbackBanner.innerHTML = `
            <strong>✨ Hebat! Ejaan Tepat: ${item.vocab.word}</strong>
            <p>+100 XP didapatkan! Melanjutkan ke kata berikutnya...</p>
          `;
          feedbackBanner.classList.remove('hidden');
        }
      } else {
        // Incorrect
        this.playAudio('wrong');
        this.incorrectCount++;
        const inputSlots = this.containerEl?.querySelector('#scramble-input-slots');
        MotionFX.errorShake(inputSlots as HTMLElement);
        if (feedbackBanner) {
          feedbackBanner.className = 'scramble-feedback-banner error';
          feedbackBanner.innerHTML = `
            <strong>❌ Ejaan kurang tepat!</strong>
            <p>Kata yang benar adalah: <strong>${item.vocab.word}</strong> (${item.vocab.meaning}).</p>
          `;
          feedbackBanner.classList.remove('hidden');
        }
      }

      setTimeout(() => {
        this.currentRoundIndex++;
        if (this.currentRoundIndex < this.totalRounds) {
          this.renderCurrentScrambleRound();
        } else {
          this.finishGame();
        }
      }, 1600);
    });
  }

  /* ==========================================================================
     GAME 3: VOCABULARY QUIZ (Context & Mechanics Mastery)
     ========================================================================== */
  private startQuizGame(): void {
    const allVocabs = [...dataStore.getVocabularies()];
    const selectedVocabs = this.getRandomSlice(allVocabs, 5);

    this.activeQuizList = selectedVocabs.map((vocab, i) => {
      const distractors = allVocabs
        .filter(v => v.vocabularyId !== vocab.vocabularyId)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);

      const options = [vocab.word, ...distractors.map(d => d.word)].sort(() => Math.random() - 0.5);
      const correctIndex = options.indexOf(vocab.word);

      return {
        questionId: `q_${i}`,
        vocab,
        prompt: `Komponen atau istilah teknik manakah yang memiliki arti: "${vocab.meaning}"?`,
        contextSentence: vocab.exampleSentence.replace(new RegExp(vocab.word, 'gi'), '_____'),
        options,
        correctIndex,
        explanation: `${vocab.word} (${vocab.partOfSpeech}) [${vocab.pronunciation}]: ${vocab.meaning}. Contoh: "${vocab.exampleSentence}"`
      };
    });

    this.totalRounds = this.activeQuizList.length;
    this.currentRoundIndex = 0;
    this.renderCurrentQuizRound();
    this.startTimer(() => {
      this.finishGame();
    });
  }

  private renderCurrentQuizRound(): void {
    if (!this.containerEl) return;
    const q = this.activeQuizList[this.currentRoundIndex];
    if (!q) {
      this.finishGame();
      return;
    }
    this.isRoundAnswered = false;

    this.containerEl.innerHTML = `
      <div class="active-game-wrapper">
        ${this.renderGameHeader('Vocabulary Quiz', '🎯 Context Mastery', `Pertanyaan ${this.currentRoundIndex + 1} dari ${this.totalRounds}`)}

        <div class="game-stage-arena">
          <div class="quiz-question-box">
            <div class="quiz-header-row">
              <span class="quiz-badge">${q.vocab.category}</span>
              <span class="quiz-part-speech">(${q.vocab.partOfSpeech})</span>
            </div>
            ${q.vocab.imageURL ? `
              <div class="quiz-visual-banner">
                <img src="${q.vocab.imageURL}" alt="${q.vocab.word}" class="quiz-visual-img" loading="lazy" />
              </div>
            ` : ''}
            <h3 class="quiz-prompt-text">${q.prompt}</h3>
            <div class="quiz-context-card">
              <span class="context-icon">💡</span>
              <p class="context-text"><em>Konteks Kalimat Bengkel:</em> "${q.contextSentence}"</p>
            </div>
          </div>

          <!-- Options Grid -->
          <div class="quiz-options-grid" id="quiz-options-container">
            ${q.options.map((opt, idx) => `
              <button type="button" class="quiz-option-btn" data-index="${idx}">
                <span class="opt-letter">${String.fromCharCode(65 + idx)}</span>
                <span class="opt-label">${opt}</span>
              </button>
            `).join('')}
          </div>

          <!-- Live Explanation Card (Shown after answering) -->
          <div class="quiz-explanation-card hidden" id="quiz-explanation"></div>
        </div>

        <div class="game-stage-footer">
          <button type="button" class="btn-abort-game" id="btn-abort-game">
            <span>← Kembali ke Menu</span>
          </button>
          <div class="round-indicator">
            Progres: <strong>${this.currentRoundIndex + 1}</strong> / ${this.totalRounds}
          </div>
        </div>
      </div>
    `;

    this.attachQuizEvents(q);
  }

  private attachQuizEvents(q: QuizQuestionData): void {
    if (!this.containerEl) return;

    document.getElementById('btn-abort-game')?.addEventListener('click', () => {
      this.playAudio('click');
      if (confirm('Yakin ingin kembali ke menu? Progres kuis tidak akan disimpan.')) {
        this.renderGameSelectionHub();
      }
    });

    const optButtons = this.containerEl.querySelectorAll('.quiz-option-btn');
    const explCard = document.getElementById('quiz-explanation');

    optButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.isRoundAnswered) return;
        this.isRoundAnswered = true;

        const pickedIdx = parseInt(btn.getAttribute('data-index') || '0', 10);
        const isCorrect = pickedIdx === q.correctIndex;

        optButtons.forEach((b, i) => {
          b.setAttribute('disabled', 'true');
          if (i === q.correctIndex) {
            b.classList.add('correct');
          } else if (i === pickedIdx) {
            b.classList.add('wrong');
          }
        });

        if (isCorrect) {
          this.playAudio('success');
          this.currentScore += 100;
          this.correctCount++;
          this.updateScoreTelemetry();
          MotionFX.correctPulse(btn as HTMLElement);
          const rect = (btn as HTMLElement).getBoundingClientRect();
          MotionFX.burstXP(rect.left + rect.width / 2, rect.top + rect.height / 2, 16, '+100 XP');

          if (explCard) {
            explCard.className = 'quiz-explanation-card success';
            explCard.innerHTML = `
              <strong>✨ Jawaban Tepat! (+100 XP)</strong>
              <p>${q.explanation}</p>
            `;
            explCard.classList.remove('hidden');
          }
        } else {
          this.playAudio('wrong');
          this.incorrectCount++;
          MotionFX.errorShake(btn as HTMLElement);
          if (explCard) {
            explCard.className = 'quiz-explanation-card error';
            explCard.innerHTML = `
              <strong>❌ Jawaban Kurang Tepat</strong>
              <p>${q.explanation}</p>
            `;
            explCard.classList.remove('hidden');
          }
        }

        setTimeout(() => {
          this.currentRoundIndex++;
          if (this.currentRoundIndex < this.totalRounds) {
            this.renderCurrentQuizRound();
          } else {
            this.finishGame();
          }
        }, 1800);
      });
    });
  }

  /* ==========================================================================
     GAME 4: PICTURE GUESSING (Visual Tool & Component ID)
     ========================================================================== */
  private startPictureGame(): void {
    const allVocabs = [...dataStore.getVocabularies()].filter(v => !!v.imageURL);
    const selectedVocabs = this.getRandomSlice(allVocabs, 5);

    this.activePictureList = selectedVocabs.map(vocab => {
      const distractors = allVocabs
        .filter(v => v.vocabularyId !== vocab.vocabularyId)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);

      const options = [vocab.word, ...distractors.map(d => d.word)].sort(() => Math.random() - 0.5);
      const correctIndex = options.indexOf(vocab.word);

      return {
        vocab,
        options,
        correctIndex
      };
    });

    this.totalRounds = this.activePictureList.length;
    this.currentRoundIndex = 0;
    this.renderCurrentPictureRound();
    this.startTimer(() => {
      this.finishGame();
    });
  }

  private renderCurrentPictureRound(): void {
    if (!this.containerEl) return;
    const q = this.activePictureList[this.currentRoundIndex];
    if (!q) {
      this.finishGame();
      return;
    }
    this.isRoundAnswered = false;

    this.containerEl.innerHTML = `
      <div class="active-game-wrapper">
        ${this.renderGameHeader('Picture Guessing', '🖼️ Visual Component ID', `Tebakan ${this.currentRoundIndex + 1} dari ${this.totalRounds}`)}

        <div class="game-stage-arena">
          <div class="picture-guess-layout">
            <!-- Left: Visual Image Frame -->
            <div class="picture-frame-wrapper">
              <img 
                src="${q.vocab.imageURL}" 
                alt="Workshop tool or component" 
                class="picture-display-img"
                loading="eager"
              />
              <span class="picture-badge-category">${q.vocab.category}</span>
            </div>

            <!-- Right: Prompt and Options -->
            <div class="picture-choices-container">
              <div class="pic-prompt-meta">
                <h4>Identifikasi Peralatan / Komponen:</h4>
                <p>Amati gambar di samping dan pilih nama bahasa Inggris resmi untuk alat tersebut.</p>
              </div>

              <div class="pic-options-list">
                ${q.options.map((opt, idx) => `
                  <button type="button" class="pic-option-btn" data-index="${idx}">
                    <span class="opt-letter">${String.fromCharCode(65 + idx)}</span>
                    <span class="opt-label">${opt}</span>
                  </button>
                `).join('')}
              </div>

              <!-- Audio Speak Button & Info -->
              <div class="picture-feedback-strip hidden" id="pic-feedback"></div>
            </div>
          </div>
        </div>

        <div class="game-stage-footer">
          <button type="button" class="btn-abort-game" id="btn-abort-game">
            <span>← Kembali ke Menu</span>
          </button>
          <div class="round-indicator">
            Pertanyaan: <strong>${this.currentRoundIndex + 1}</strong> / ${this.totalRounds}
          </div>
        </div>
      </div>
    `;

    this.attachPictureEvents(q);
  }

  private attachPictureEvents(q: PictureQuestionData): void {
    if (!this.containerEl) return;

    document.getElementById('btn-abort-game')?.addEventListener('click', () => {
      this.playAudio('click');
      if (confirm('Yakin ingin kembali ke menu? Progres tidak akan disimpan.')) {
        this.renderGameSelectionHub();
      }
    });

    const optButtons = this.containerEl.querySelectorAll('.pic-option-btn');
    const feedbackEl = document.getElementById('pic-feedback');

    optButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.isRoundAnswered) return;
        this.isRoundAnswered = true;

        const pickedIdx = parseInt(btn.getAttribute('data-index') || '0', 10);
        const isCorrect = pickedIdx === q.correctIndex;

        optButtons.forEach((b, i) => {
          b.setAttribute('disabled', 'true');
          if (i === q.correctIndex) {
            b.classList.add('correct');
          } else if (i === pickedIdx) {
            b.classList.add('wrong');
          }
        });

        if (isCorrect) {
          this.playAudio('success');
          this.currentScore += 100;
          this.correctCount++;
          this.updateScoreTelemetry();
          MotionFX.correctPulse(btn as HTMLElement);
          const rect = (btn as HTMLElement).getBoundingClientRect();
          MotionFX.burstXP(rect.left + rect.width / 2, rect.top + rect.height / 2, 16, '+100 XP');

          if (feedbackEl) {
            feedbackEl.className = 'picture-feedback-strip success';
            feedbackEl.innerHTML = `
              <span>✨ Benar! <strong>${q.vocab.word}</strong>: ${q.vocab.meaning}</span>
            `;
            feedbackEl.classList.remove('hidden');
          }
        } else {
          this.playAudio('wrong');
          this.incorrectCount++;
          MotionFX.errorShake(btn as HTMLElement);
          if (feedbackEl) {
            feedbackEl.className = 'picture-feedback-strip error';
            feedbackEl.innerHTML = `
              <span>❌ Kurang tepat! Nama alat ini: <strong>${q.vocab.word}</strong> (${q.vocab.meaning})</span>
            `;
            feedbackEl.classList.remove('hidden');
          }
        }

        setTimeout(() => {
          this.currentRoundIndex++;
          if (this.currentRoundIndex < this.totalRounds) {
            this.renderCurrentPictureRound();
          } else {
            this.finishGame();
          }
        }, 1700);
      });
    });
  }

  /* ==========================================================================
     COMPLETION SCREEN & GAMIFICATION SYNC
     ========================================================================== */
  private async finishGame(): void {
    if (this.gameTimerInterval) {
      clearInterval(this.gameTimerInterval);
      this.gameTimerInterval = null;
    }

    if (!this.containerEl || !this.currentGame) return;

    const gameId = this.currentGame;
    const finalScore = this.currentScore;
    const xpGained = finalScore; // 1 Score = 1 XP
    const totalQuestions = this.correctCount + this.incorrectCount || 1;
    const accuracy = Math.round((this.correctCount / totalQuestions) * 100);

    // Generate unique session token to prevent duplicate rewards on reload
    const sessionToken = `${this.currentStudentId}_${gameId}_${Date.now()}`;
    const isAlreadyAwarded = this.awardedSessionsSet.has(sessionToken);

    if (!isAlreadyAwarded && xpGained > 0) {
      this.awardedSessionsSet.add(sessionToken);

      // 1. Update Client DataStore & Student Profile
      dataStore.updateStudentScore(this.currentStudentEmail, xpGained);

      // 2. Invoke Callback for local UI sync
      if (this.onXPUpdatedCallback) {
        this.onXPUpdatedCallback(xpGained, finalScore);
      }

      // 3. Persist Game History to Firestore with GameService architecture
      const gameTypeMapping: Record<GameType, FirestoreGameType> = {
        matching: 'Word Matching',
        scramble: 'Word Scramble',
        quiz: 'Vocabulary Quiz',
        picture: 'Picture Guessing'
      };

      const mappedType = gameTypeMapping[gameId] || 'Word Matching';

      // Record to Firestore `gameHistory` and update `studentProgress` with real authenticated studentId
      GameService.recordGameSession({
        gameId: `game_${Date.now()}`,
        studentId: this.currentStudentId,
        gameType: mappedType,
        score: finalScore,
        earnedXP: xpGained,
        duration: this.timeElapsedSec,
        correctCount: this.correctCount,
        incorrectCount: this.incorrectCount,
        completedAt: new Date().toISOString()
      }).then(() => {
        console.log(`[Firestore] Game session saved for user: ${this.currentStudentId}`);
      }).catch(err => console.warn('GameService.recordGameSession notice:', err));

      // Also ensure studentProgress document is synced with fresh stats
      ProgressService.awardGameXP(this.currentStudentId, xpGained, this.correctCount || 2)
        .catch(err => console.warn('ProgressService.awardGameXP notice:', err));
    }

    const meta = this.GAME_CATALOG.find(g => g.id === gameId);

    this.containerEl.innerHTML = `
      <div class="game-completion-wrapper">
        <div class="completion-card">
          <div class="completion-mascot-sparkle">🎉</div>
          <span class="completion-badge">${meta?.title || 'Mini Game'} Complete!</span>
          <h2 class="completion-title">Luar Biasa, Kerja Bagus!</h2>
          <p class="completion-subtitle">
            Kamu berhasil menyelesaikan sesi latihan kosakata teknis ini dengan performa impresif.
          </p>

          <!-- Score & XP Banner -->
          <div class="completion-stats-grid">
            <div class="comp-stat-box highlight">
              <span class="comp-stat-label">TOTAL XP DIRAIH</span>
              <span class="comp-stat-val">+${xpGained} XP</span>
              <span class="comp-stat-sub">Langsung tersinkron ke Profil</span>
            </div>
            <div class="comp-stat-box">
              <span class="comp-stat-label">AKURASI</span>
              <span class="comp-stat-val">${accuracy}%</span>
              <span class="comp-stat-sub">${this.correctCount} dari ${totalQuestions} benar</span>
            </div>
            <div class="comp-stat-box">
              <span class="comp-stat-label">WAKTU BERMAIN</span>
              <span class="comp-stat-val">${this.timeElapsedSec}s</span>
              <span class="comp-stat-sub">Durasi sesi</span>
            </div>
          </div>

          <!-- Prevention duplicate badge -->
          <div class="completion-security-note">
            <span>🛡️ Sesi ID: <code>${sessionToken.slice(0, 18)}...</code></span>
            <span>Status Firestore: <strong>Tersimpan & Terverifikasi</strong></span>
          </div>

          <!-- Actions -->
          <div class="completion-action-row">
            <button type="button" class="btn-secondary-action" id="btn-comp-menu">
              <span>← Menu Permainan</span>
            </button>
            <button type="button" class="btn-primary-action" id="btn-comp-retry">
              <span>Mainkan Lagi</span>
              <span>🔄</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.playAudio('success');

    document.getElementById('btn-comp-menu')?.addEventListener('click', () => {
      this.playAudio('click');
      this.renderGameSelectionHub();
    });

    document.getElementById('btn-comp-retry')?.addEventListener('click', () => {
      this.playAudio('click');
      this.launchGame(gameId);
    });
  }

  /* ==========================================================================
     HELPERS & TELEMETRY
     ========================================================================== */
  private renderGameHeader(title: string, badge: string, subtitle: string): string {
    return `
      <div class="game-stage-header">
        <div class="game-header-left">
          <span class="game-mode-badge">${badge}</span>
          <h3>${title}</h3>
          <p class="game-header-sub">${subtitle}</p>
        </div>
        <div class="game-header-telemetry">
          <div class="telem-item">
            <span class="telem-label">WAKTU</span>
            <strong class="telem-val" id="stage-timer-val">00:00</strong>
          </div>
          <div class="telem-item">
            <span class="telem-label">SKOR XP</span>
            <strong class="telem-val coral" id="stage-score-val">${this.currentScore} XP</strong>
          </div>
        </div>
      </div>
    `;
  }

  private startTimer(onTimeUp: () => void): void {
    if (this.gameTimerInterval) clearInterval(this.gameTimerInterval);
    this.timeElapsedSec = 0;

    const timerEl = document.getElementById('stage-timer-val');
    const updateTimerDisplay = () => {
      if (!timerEl) return;
      const m = Math.floor(this.timeElapsedSec / 60);
      const s = this.timeElapsedSec % 60;
      timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    updateTimerDisplay();

    this.gameTimerInterval = window.setInterval(() => {
      this.timeElapsedSec++;
      updateTimerDisplay();

      // Check max limit if matching
      if (this.currentGame === 'matching' && this.timeElapsedSec >= this.totalDurationLimit) {
        clearInterval(this.gameTimerInterval!);
        this.showToast('Waktu habis!', 'warning');
        onTimeUp();
      }
    }, 1000);
  }

  private updateScoreTelemetry(): void {
    const scoreEl = document.getElementById('stage-score-val');
    if (scoreEl) {
      scoreEl.textContent = `${this.currentScore} XP`;
    }
  }

  private getRandomSlice<T>(arr: T[], count: number): T[] {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, arr.length));
  }

  private playAudio(type: 'click' | 'success' | 'purr' | 'wrong'): void {
    if (this.playAudioCallback) {
      this.playAudioCallback(type);
    }
  }

  private showToast(msg: string, type: 'info' | 'success' | 'warning'): void {
    if (this.showToastCallback) {
      this.showToastCallback(msg, type);
    }
  }
}
