/**
 * Comprehensive Mechanical, Automotive, and Workshop Vocabulary
 * Tailored for Vocational & Technical Engineering Students
 */

import { VocabularyItem } from './store';

export const COMPREHENSIVE_VOCABULARY: VocabularyItem[] = [
  // --- AUTOMOTIVE & MOTORCYCLE COMPONENTS ---
  {
    vocabularyId: 'voc_spark_plug',
    word: 'Spark Plug',
    meaning: 'Busi (penghasil percikan api pembakaran)',
    pronunciation: '/ˈspɑːk plʌɡ/',
    partOfSpeech: 'noun',
    category: 'Motorcycle Components',
    difficulty: 'Beginner',
    exampleSentence: 'A clean spark plug ensures efficient fuel ignition in the engine cylinder.',
    imageURL: '/illustrations/voc_spark_plug.svg'
  },
  {
    vocabularyId: 'voc_carburetor',
    word: 'Carburetor',
    meaning: 'Karburator (pencampur udara dan bahan bakar)',
    pronunciation: '/ˈkɑː.bər.eɪ.tər/',
    partOfSpeech: 'noun',
    category: 'Engine Components',
    difficulty: 'Intermediate',
    exampleSentence: 'The mechanic adjusted the carburetor jets to balance the air-fuel mixture.',
    imageURL: '/illustrations/voc_carburetor.svg'
  },
  {
    vocabularyId: 'voc_piston',
    word: 'Piston',
    meaning: 'Torak / Piston (pengubah tekanan ekspansi gas menjadi gaya gerak)',
    pronunciation: '/ˈpɪs.tən/',
    partOfSpeech: 'noun',
    category: 'Engine Components',
    difficulty: 'Intermediate',
    exampleSentence: 'The piston slides up and down smoothly inside the cylinder bore.',
    imageURL: '/illustrations/voc_piston.svg'
  },
  {
    vocabularyId: 'voc_crankshaft',
    word: 'Crankshaft',
    meaning: 'Poros engkol (pengubah gerak bolak-balik menjadi gerak putar)',
    pronunciation: '/ˈkræŋk.ʃɑːft/',
    partOfSpeech: 'noun',
    category: 'Engine Components',
    difficulty: 'Advanced',
    exampleSentence: 'The connecting rod transmits explosive power directly to the crankshaft.',
    imageURL: '/illustrations/voc_crankshaft.svg'
  },
  {
    vocabularyId: 'voc_camshaft',
    word: 'Camshaft',
    meaning: 'Poros nok (pengatur waktu buka-tutup katup mesin)',
    pronunciation: '/ˈkæm.ʃɑːft/',
    partOfSpeech: 'noun',
    category: 'Engine Components',
    difficulty: 'Advanced',
    exampleSentence: 'The camshaft lobes push the intake and exhaust valves at precise intervals.',
    imageURL: '/illustrations/voc_camshaft.svg'
  },
  {
    vocabularyId: 'voc_clutch',
    word: 'Clutch',
    meaning: 'Kopling (penghubung dan pemutus putaran mesin ke transmisi)',
    pronunciation: '/klʌtʃ/',
    partOfSpeech: 'noun',
    category: 'Motorcycle Components',
    difficulty: 'Beginner',
    exampleSentence: 'Pull the clutch lever before shifting gears to prevent gear grinding.',
    imageURL: '/illustrations/voc_clutch.svg'
  },
  {
    vocabularyId: 'voc_brake_caliper',
    word: 'Brake Caliper',
    meaning: 'Kaliper rem (penjepit piringan cakram dengan kampas)',
    pronunciation: '/breɪk ˈkæl.ɪ.pər/',
    partOfSpeech: 'noun',
    category: 'Automotive Tools',
    difficulty: 'Intermediate',
    exampleSentence: 'Hydraulic pressure forces the brake caliper pistons against the rotor disc.',
    imageURL: '/illustrations/voc_brake_caliper.svg'
  },
  {
    vocabularyId: 'voc_exhaust_pipe',
    word: 'Exhaust Pipe',
    meaning: 'Knalpot / pipa gas buang mesin',
    pronunciation: '/ɪɡˈzɔːst paɪp/',
    partOfSpeech: 'noun',
    category: 'Motorcycle Components',
    difficulty: 'Beginner',
    exampleSentence: 'The exhaust pipe expels combusted gases through the catalytic converter.',
    imageURL: '/illustrations/voc_exhaust_pipe.svg'
  },

  // --- WORKSHOP & HAND TOOLS ---
  {
    vocabularyId: 'voc_torque_wrench',
    word: 'Torque Wrench',
    meaning: 'Kunci momen / torsi (pengencang baut dengan ukuran kekencangan presisi)',
    pronunciation: '/tɔːk rentʃ/',
    partOfSpeech: 'noun',
    category: 'Automotive Tools',
    difficulty: 'Intermediate',
    exampleSentence: 'Always use a torque wrench when tightening cylinder head bolts to manufacturer specs.',
    imageURL: '/illustrations/voc_torque_wrench.svg'
  },
  {
    vocabularyId: 'voc_vernier_caliper',
    word: 'Vernier Caliper',
    meaning: 'Jangka sorong / sigmat (alat ukur diameter dan kedalaman presisi)',
    pronunciation: '/ˈvɜː.ni.ər ˈkæl.ɪ.pər/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Beginner',
    exampleSentence: 'Measure the piston diameter accurately using a vernier caliper down to 0.05 mm.',
    imageURL: '/illustrations/voc_vernier_caliper.svg'
  },
  {
    vocabularyId: 'voc_micrometer',
    word: 'Micrometer',
    meaning: 'Mikrometer sekrup (alat ukur ketebalan dengan ketelitian 0.01 mm)',
    pronunciation: '/maɪˈkrɒm.ɪ.tər/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Intermediate',
    exampleSentence: 'The technician checked valve clearance with a micrometer gauge.',
    imageURL: '/illustrations/voc_micrometer.svg'
  },
  {
    vocabularyId: 'voc_lathe_machine',
    word: 'Lathe Machine',
    meaning: 'Mesin bubut (mesin perkakas untuk memotong benda kerja berputar)',
    pronunciation: '/leɪð məˈʃiːn/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Intermediate',
    exampleSentence: 'Students shape cylindrical steel shafts using the heavy-duty lathe machine.',
    imageURL: '/illustrations/voc_lathe_machine.svg'
  },
  {
    vocabularyId: 'voc_milling_machine',
    word: 'Milling Machine',
    meaning: 'Mesin frais / milling (mesin pembuat alur dan bidang datar)',
    pronunciation: '/ˈmɪl.ɪŋ məˈʃiːn/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Advanced',
    exampleSentence: 'The milling machine cuts precise keyways and flat surfaces on gear blanks.',
    imageURL: '/illustrations/voc_milling_machine.svg'
  },
  {
    vocabularyId: 'voc_welding_machine',
    word: 'Welding Machine',
    meaning: 'Mesin las (peralatan penyambung logam dengan lelehan busur listrik)',
    pronunciation: '/ˈwel.dɪŋ məˈʃiːn/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Beginner',
    exampleSentence: 'Wear dark protective goggles when operating the arc welding machine.',
    imageURL: '/illustrations/voc_welding_machine.svg'
  },
  {
    vocabularyId: 'voc_multimeter',
    word: 'Multimeter',
    meaning: 'Multimeter / AVO meter (alat ukur tegangan, arus, dan hambatan listrik)',
    pronunciation: '/ˌmʌl.tiˈmiː.tər/',
    partOfSpeech: 'noun',
    category: 'Automotive Tools',
    difficulty: 'Beginner',
    exampleSentence: 'Test battery voltage and stator resistance using a digital multimeter.',
    imageURL: '/illustrations/voc_multimeter.svg'
  },
  {
    vocabularyId: 'voc_bench_vise',
    word: 'Bench Vise',
    meaning: 'Ragum / tanggem meja (alat penjepit benda kerja di meja bengkel)',
    pronunciation: '/bentʃ vaɪs/',
    partOfSpeech: 'noun',
    category: 'Workshop Equipment',
    difficulty: 'Beginner',
    exampleSentence: 'Clamp the steel tube securely into the bench vise before cutting with a hacksaw.',
    imageURL: '/illustrations/voc_bench_vise.svg'
  },

  // --- BASIC MECHANICAL PROCESSES & ACTIONS ---
  {
    vocabularyId: 'voc_lubricate',
    word: 'Lubricate',
    meaning: 'Melumasi (memberikan oli atau gemuk untuk mengurangi gesekan)',
    pronunciation: '/ˈluː.brɪ.keɪt/',
    partOfSpeech: 'verb',
    category: 'Mechanical Processes',
    difficulty: 'Beginner',
    exampleSentence: 'Regularly lubricate drive chains to prevent excessive wear and thermal expansion.',
    imageURL: '/illustrations/voc_lubricate.svg'
  },
  {
    vocabularyId: 'voc_calibrate',
    word: 'Calibrate',
    meaning: 'Mengkalibrasi (menyetel ulang alat ukur sesuai standar acuan)',
    pronunciation: '/ˈkæl.ɪ.breɪt/',
    partOfSpeech: 'verb',
    category: 'Mechanical Processes',
    difficulty: 'Intermediate',
    exampleSentence: 'Technicians must calibrate dial gauges before performing cylinder runout checks.',
    imageURL: '/illustrations/voc_calibrate.svg'
  },
  {
    vocabularyId: 'voc_combustion',
    word: 'Combustion',
    meaning: 'Pembakaran (reaksi kimia cepat antara bahan bakar dan oksigen)',
    pronunciation: '/kəmˈbʌs.tʃən/',
    partOfSpeech: 'noun',
    category: 'Mechanical Processes',
    difficulty: 'Intermediate',
    exampleSentence: 'Complete combustion inside the chamber produces maximum power with lower emissions.',
    imageURL: '/illustrations/voc_combustion.svg'
  },
  {
    vocabularyId: 'voc_transmission',
    word: 'Transmission',
    meaning: 'Transmisi (mekanisme roda gigi pengatur rasio kecepatan dan tenaga)',
    pronunciation: '/trænzˈmɪʃ.ən/',
    partOfSpeech: 'noun',
    category: 'Motorcycle Components',
    difficulty: 'Intermediate',
    exampleSentence: 'A manual transmission allows the rider to match engine revs to road inclination.',
    imageURL: '/illustrations/voc_transmission.svg'
  },

  // --- GENERAL ENGLISH & WORKPLACE COMMUNICATION VOCABULARY ---
  {
    vocabularyId: 'voc_resilience',
    word: 'Resilience',
    meaning: 'Ketangguhan untuk bangkit dari kesulitan',
    pronunciation: '/rɪˈzɪl.jəns/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'Resilience turns small workshop practice into master-level craftsmanship.',
    imageURL: '/illustrations/voc_resilience.svg'
  },
  {
    vocabularyId: 'voc_persevere',
    word: 'Persevere',
    meaning: 'Bertahan gigih menghadapi rintangan',
    pronunciation: '/ˌpɜː.sɪˈvɪər/',
    partOfSpeech: 'verb',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'Engineering apprentices persevere through complex troubleshooting tasks.',
    imageURL: '/illustrations/voc_persevere.svg'
  },
  {
    vocabularyId: 'voc_precision',
    word: 'Precision',
    meaning: 'Ketelitian dan keakuratan tingkat tinggi',
    pronunciation: '/prɪˈsɪʒ.ən/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Mechanical engineering demands supreme precision when machining turbine blades.',
    imageURL: '/illustrations/voc_precision.svg'
  },
  {
    vocabularyId: 'voc_maintenance',
    word: 'Maintenance',
    meaning: 'Pemeliharaan dan perawatan berkala',
    pronunciation: '/ˈmeɪn.tən.əns/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Preventive maintenance minimizes unexpected machinery breakdowns.',
    imageURL: '/illustrations/voc_maintenance.svg'
  },
  {
    vocabularyId: 'voc_collaborate',
    word: 'Collaborate',
    meaning: 'Bekerja sama / berkolaborasi dalam tim',
    pronunciation: '/kəˈlæb.ə.reɪt/',
    partOfSpeech: 'verb',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Mechanics collaborate with electrical technicians to diagnose modern hybrid vehicles.',
    imageURL: '/illustrations/voc_collaborate.svg'
  },
  {
    vocabularyId: 'voc_efficiency',
    word: 'Efficiency',
    meaning: 'Efisiensi / daya guna (kecepatan & penghematan sumber daya)',
    pronunciation: '/ɪˈfɪʃ.ən.si/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'Regular engine tuning maximizes fuel efficiency and lowers running costs.',
    imageURL: '/illustrations/voc_efficiency.svg'
  },
  {
    vocabularyId: 'voc_innovation',
    word: 'Innovation',
    meaning: 'Inovasi / terobosan penemuan baru',
    pronunciation: '/ˌɪn.əˈveɪ.ʃən/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'Technological innovation drives the rapid development of electric vehicles.',
    imageURL: '/illustrations/voc_innovation.svg'
  },
  {
    vocabularyId: 'voc_procedure',
    word: 'Procedure',
    meaning: 'Prosedur / urutan langkah kerja resmi',
    pronunciation: '/prəˈsiː.dʒər/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Always follow the standard operating procedure before turning on the heavy lathe.',
    imageURL: '/illustrations/voc_procedure.svg'
  },
  {
    vocabularyId: 'voc_troubleshoot',
    word: 'Troubleshoot',
    meaning: 'Mencari dan memecahkan sumber masalah / kendala',
    pronunciation: '/ˈtrʌb.əl.ʃuːt/',
    partOfSpeech: 'verb',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'Use a multimeter to troubleshoot electrical faults in the wiring harness.',
    imageURL: '/illustrations/voc_troubleshoot.svg'
  },
  {
    vocabularyId: 'voc_communication',
    word: 'Communication',
    meaning: 'Komunikasi / penyampaian informasi yang jelas',
    pronunciation: '/kəˌmjuː.nɪˈkeɪ.ʃən/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Clear communication between the foreman and workers prevents workshop accidents.',
    imageURL: '/illustrations/voc_communication.svg'
  },
  {
    vocabularyId: 'voc_responsibility',
    word: 'Responsibility',
    meaning: 'Tanggung jawab atas tugas atau keselamatan',
    pronunciation: '/rɪˌspɒn.sɪˈbɪl.ə.ti/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Every student shares responsibility for keeping the workshop floor clean and safe.',
    imageURL: '/illustrations/voc_responsibility.svg'
  },
  {
    vocabularyId: 'voc_adaptable',
    word: 'Adaptable',
    meaning: 'Mampu beradaptasi / menyesuaikan diri dengan perubahan',
    pronunciation: '/əˈdæp.tə.bəl/',
    partOfSpeech: 'adjective',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'An adaptable technician quickly learns how to use new computerized diagnostic tools.',
    imageURL: '/illustrations/voc_adaptable.svg'
  },
  {
    vocabularyId: 'voc_evaluation',
    word: 'Evaluation',
    meaning: 'Evaluasi / penilaian hasil kinerja',
    pronunciation: '/ɪˌvæl.juˈeɪ.ʃən/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Intermediate',
    exampleSentence: 'The teacher conducted a practical evaluation of the students engine reassembly work.',
    imageURL: '/illustrations/voc_evaluation.svg'
  },
  {
    vocabularyId: 'voc_objective',
    word: 'Objective',
    meaning: 'Tujuan utama / sasaran yang ingin dicapai',
    pronunciation: '/əbˈdʒek.tɪv/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Our primary objective is to complete the chassis alignment test within 30 minutes.',
    imageURL: '/illustrations/voc_objective.svg'
  },
  {
    vocabularyId: 'voc_solution',
    word: 'Solution',
    meaning: 'Solusi / pemecahan masalah',
    pronunciation: '/səˈluː.ʃən/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'Replacing the worn gasket provided a permanent solution to the oil leak.',
    imageURL: '/illustrations/voc_solution.svg'
  },
  {
    vocabularyId: 'voc_quality',
    word: 'Quality',
    meaning: 'Kualitas / mutu standar pengerjaan',
    pronunciation: '/ˈkwɒl.ə.ti/',
    partOfSpeech: 'noun',
    category: 'General English',
    difficulty: 'Beginner',
    exampleSentence: 'High quality spare parts guarantee longer engine life and better reliability.',
    imageURL: '/illustrations/voc_quality.svg'
  }
];
