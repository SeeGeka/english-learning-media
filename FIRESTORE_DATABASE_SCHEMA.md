# DAKI English Vocabulary Learning — Firebase Firestore Architecture & Schema

Dokumentasi arsitektur database resmi Cloud Firestore untuk aplikasi **DAKI English Vocabulary Learning**.

---

## 1. Ringkasan Koleksi Cloud Firestore

| Koleksi | Path Dokumen | Keterangan |
|---|---|---|
| **Users** | `users/{uid}` | Profil terdaftar dengan pemisahan atribut Guru vs Siswa. |
| **Classes** | `classes/{classId}` | Data kelas binaan pengajar dengan kode unik (`classCode`). |
| **Class Members** | `classMembers/{membershipId}` | Relasi pendaftaran siswa ke kelas (mencegah keanggotaan duplikat). |
| **Vocabulary** | `vocabulary/{vocabularyId}` | Bank kosakata teknis otomotif, pemesinan, workshop tools, & umum. |
| **Quizzes** | `quizzes/{quizId}` | Paket evaluasi kuis buatan guru (draft / published / closed). |
| **Questions** | `quizzes/{quizId}/questions/{questionId}` | Subkoleksi soal kuis (kunci jawaban dilindungi dari siswa). |
| **Submissions** | `submissions/{submissionId}` | Hasil pengumpulan kuis siswa dan riwayat penilaian. |
| **Student Progress** | `studentProgress/{studentUid}` | Total XP, level, vocabulary learned, dan streak belajar harian. |
| **Game History** | `gameHistory/{gameId}` | Catatan log sesi permainan 4 mode Mini Games Lab. |
| **Achievements** | `users/{uid}/achievements/{achievementId}` | Subkoleksi pencapaian lencana siswa. |

---

## 2. Struktur Schema & Spesifikasi Koleksi

### A. Users Collection (`users`)
- `uid` (string, Primary Key): UID Firebase Authentication
- `fullName` (string): Nama lengkap pengguna
- `email` (string): Alamat email terdaftar
- `photoURL` (string, opsional): Tautan avatar pengguna
- `role` (string): `'student'` | `'teacher'`
- `schoolName` (string, opsional): Nama sekolah / instansi
- `studentId` (string, opsional, khusus siswa): Nomor Induk Siswa (NIS)
- `teacherId` (string, opsional, khusus guru): Nomor Induk Guru (NIP)
- `grade` (string, opsional, khusus siswa): Kelas (misal: "X (Kelas 10)")
- `department` (string, opsional): Jurusan (TBSM, TP, dsb.)
- `isProfileComplete` (boolean): Status kelengkapan profil
- `createdAt` (timestamp): Waktu pembuatan akun
- `updatedAt` (timestamp): Waktu modifikasi terakhir

### B. Classes Collection (`classes`)
- `classId` (string, Primary Key): ID kelas unik
- `className` (string): Nama kelas (misal: "X TBSM 1 (Teknik Otomotif)")
- `classCode` (string): Kode gabung unik 6 karakter (misal: "TBSM10")
- `teacherId` (string): UID guru pemilik kelas
- `teacherName` (string, opsional): Nama pengajar
- `schoolName` (string, opsional): Sekolah
- `grade` (string): Jenjang kelas
- `department` (string): Jurusan kejuruan
- `description` (string, opsional): Penjelasan kurikulum
- `memberCount` (number): Jumlah siswa aktif
- `isActive` (boolean): Status aktif kelas
- `createdAt` (timestamp)
- `updatedAt` (timestamp)

### C. Class Members Collection (`classMembers`)
- `membershipId` (string, Primary Key): `${classId}_${studentUid}` (Mencegah duplikasi siswa di kelas yang sama)
- `classId` (string): ID kelas target
- `studentId` (string): UID siswa anggota
- `teacherId` (string): UID guru wali kelas
- `studentName` (string): Nama siswa
- `studentEmail` (string): Email siswa
- `photoURL` (string, opsional): Avatar siswa
- `joinedAt` (timestamp): Waktu siswa bergabung
- `status` (string): `'active'` | `'archived'`

### D. Vocabulary Collection (`vocabulary`)
- `vocabularyId` (string, Primary Key)
- `word` (string): Kata bahasa Inggris
- `translation` (string): Terjemahan arti bahasa Indonesia
- `pronunciation` (string, opsional): Panduan fonetik pelafalan
- `definition` (string): Definisi kontekstual
- `exampleSentence` (string): Contoh pemakaian dalam kalimat kerja teknis
- `category` (string): `'Automotive'` | `'Mechanical'` | `'Workshop Tools'` | `'General English'`
- `imageURL` (string, opsional): Gambar objek/komponen
- `difficultyLevel` (string): `'Beginner'` | `'Intermediate'` | `'Advanced'`
- `createdAt` (timestamp)

### E. Quizzes Collection (`quizzes`)
- `quizId` (string, Primary Key)
- `title` (string): Judul paket evaluasi
- `description` (string): Petunjuk pengerjaan
- `teacherId` (string): UID pengajar pembuat
- `classId` (string): Target kelas (`classId` spesifik atau `'all'`)
- `duration` (number): Durasi dalam menit (0 = Stopwatch tanpa batas waktu)
- `totalPoints` (number): Total bobot poin
- `startDate` (string, opsional): Tanggal mulai
- `deadline` (string, opsional): Batas pengumpulan
- `status` (string): `'draft'` | `'published'` | `'closed'`
- `allowReview` (boolean): Izin melihat review jawaban setelah pengumpulan
- `createdAt` (timestamp)
- `updatedAt` (timestamp)

### F. Questions Subcollection (`quizzes/{quizId}/questions`)
- `questionId` (string, Primary Key)
- `quizId` (string): Referensi ke kuis induk
- `questionType` (string): `'multiple_choice'` | `'true_false'` | `'matching'` | `'fill_blank'` | `'picture_based'`
- `questionText` (string): Teks pertanyaan
- `imageURL` (string, opsional): URL gambar (maksimal 2 MB)
- `options` (array of string, opsional): Pilihan ganda
- `matchingPairs` (array of object, opsional): Pasangan kata kiri-kanan
- `correctAnswer` (any, diproteksi): Kunci jawaban asli
- `points` (number): Bobot poin
- `order` (number): Urutan soal (1, 2, 3...)
- `createdAt` (timestamp)

### G. Quiz Submissions Collection (`submissions`)
- `submissionId` (string, Primary Key)
- `quizId` (string): ID kuis terkait
- `classId` (string): ID kelas saat siswa mengerjakan
- `studentId` (string): UID siswa pengumpul
- `studentName` (string): Nama siswa
- `answers` (map): Jawaban yang dipilih siswa `{ [questionId]: answer }`
- `score` (number): Skor perolehan
- `totalPoints` (number): Total poin maksimal
- `percentage` (number): Persentase capaian (0 - 100%)
- `xpAwarded` (number): Hadiah XP yang disinkronkan ke profil
- `submittedAt` (timestamp)
- `gradingStatus` (string): `'graded'` | `'pending'` | `'review_required'`

### H. Student Progress Collection (`studentProgress`)
- `studentId` (string, Primary Key): UID siswa
- `totalXP` (number): Akumulasi XP pengalaman belajar
- `currentLevel` (string): Peringkat level (Apprentice, Senior Specialist, dsb.)
- `vocabularyLearned` (number): Total kosakata yang telah dikuasai
- `lessonsCompleted` (number): Pelajaran flashcard yang diselesaikan
- `gamesCompleted` (number): Sesi mini games yang diselesaikan
- `quizzesCompleted` (number): Total kuis yang telah dikumpulkan
- `learningStreak` (number): Jumlah hari berturut-turut belajar
- `lastActivityAt` (timestamp): Waktu aktivitas terakhir
- `updatedAt` (timestamp)

### I. Game History Collection (`gameHistory`)
- `gameId` (string, Primary Key)
- `studentId` (string): UID siswa pemain
- `gameType` (string): `'Word Matching'` | `'Word Scramble'` | `'Vocabulary Quiz'` | `'Picture Guessing'`
- `score` (number): Skor permainan
- `earnedXP` (number): XP yang didapatkan
- `duration` (number): Durasi bermain dalam detik
- `completedAt` (timestamp)

---

## 3. Relasi Database (*Entity Relationships*)
```
[users (Teachers)] 1 ──< N [classes] 1 ──< N [classMembers] >── N 1 [users (Students)]
       │                          │                                       │
       │ 1                        │ 1                                     │ 1
       v                          v                                       v
[quizzes] 1 ──< N [questions]     └──< N [submissions] >── 1 ─────────────┤
                                                                          │ 1
                                                                          v
                                                          [studentProgress (1-to-1)]
                                                                          │ 1
                                                                          v
                                                            [gameHistory (1-to-N)]
```

---

## 4. Konfigurasi Manual yang Wajib di Firebase Console

Jika proyek dideploy atau dihubungkan ke Firebase Cloud langsung:

1. **Firestore Database Creation:**
   - Masuk ke **Firebase Console** > **Build** > **Firestore Database**.
   - Klik **Create database** > pilih lokasi (misal: `asia-southeast2` Jakarta) > pilih mode **Production**.
2. **Deploy Firestore Rules:**
   - Jalankan `firebase deploy --only firestore:rules` atau copy isi file `firestore.rules` ke tab **Rules** di Firebase Console.
3. **Deploy Composite Indexes:**
   - Jalankan `firebase deploy --only firestore:indexes` untuk mengaktifkan index compound query yang tercantum pada `firestore.indexes.json`.
4. **Authentication Provider:**
   - Masuk ke **Authentication** > **Sign-in method** > aktifkan **Email/Password** dan **Google**.
   - Pada tab **Settings** > **Authorized domains**, pastikan `localhost`, `127.0.0.1`, dan domain hosting Anda terdaftar.
