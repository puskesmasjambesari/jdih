// ==========================================================================
// Laporan Kegiatan Akreditasi Puskesmas Builder Pro v3.0 by Anwar Hidayat
// Modul 2/5: Mesin Live-Sync 29 Smart Tools Bab I s.d. V (Single Source of
//            Truth untuk Tabel Utama Laporan), Auto-Deteksi Gap ke RTL/TL,
//            dan Penerima Data Terstruktur dari AI Assistant
// ==========================================================================

var activeSmartToolId = 'T19_CKG_WILAYAH';
var smartToolStateStore = {};
var smartToolSubTabStore = {};
var smartToolPreviewTimer = null;

// ==========================================================================
// KATALOG DEFINISI 29 SMART TOOLS (BAB I s.d. BAB V KMK 165/2023 x ILP)
// ==========================================================================

var SMART_TOOLS_DEF = {
    T01_USG_PKP: {
        id: 'T01_USG_PKP', bab: 'Bab I (1.1.1 / 1.5.1 / 2.1.3)',
        name: 'Prioritas Masalah USG & Gap Perencanaan',
        type: 'usg',
        desc: 'Menghitung Gap (%) = Target - Capaian dan Skor USG = Urgency (1-5) + Seriousness (1-5) + Growth (1-5) terurut otomatis sebagai dasar RUK/RPK.',
        tableTitle: 'Tabel 1. Hasil Penentuan Prioritas Masalah (Metode USG) & Analisis Gap',
        defaultRows: [
            { masalah: 'Cakupan Skrining CKG Usia Dewasa Masih Rendah', target: 80, capaian: 64.2, u: 5, s: 4, g: 5, ket: 'Prioritas akselerasi CKG jemput bola' },
            { masalah: 'Kepatuhan Kebersihan Tangan (INM) < 85%', target: 85, capaian: 82.5, u: 5, s: 5, g: 4, ket: 'Prioritas uji coba PDSA PPI' },
            { masalah: 'Cakupan Investigasi Kontak TBC Belum 100%', target: 90, capaian: 72, u: 4, s: 5, g: 4, ket: 'Perlu dukungan kader TB desa' }
        ]
    },
    T02_SKM_IKM: {
        id: 'T02_SKM_IKM', bab: 'Bab I (1.1.2)',
        name: 'Survei Kepuasan Pasien (SKM 9 Unsur) & IKM',
        type: 'skm',
        desc: 'Rumus PermenPANRB No. 14/2017: NRR Tertimbang = NRR x (1/9); Nilai IKM = Jumlah NRR Tertimbang x 25 (A >=88,31; B 76,61-88,30; C 65-76,60; D <65). Otomatis mendeteksi 2 unsur terendah.',
        tableTitle: 'Tabel 1. Hasil Pengukuran Survei Kepuasan Masyarakat (SKM 9 Unsur)',
        defaultRows: [
            { kode: 'U1', unsur: 'Persyaratan Pelayanan', nrr: 3.55, resp: 165 },
            { kode: 'U2', unsur: 'Sistem, Mekanisme & Prosedur', nrr: 3.48, resp: 165 },
            { kode: 'U3', unsur: 'Waktu Penyelesaian Pelayanan', nrr: 3.12, resp: 165 },
            { kode: 'U4', unsur: 'Biaya / Tarif Pelayanan', nrr: 3.82, resp: 165 },
            { kode: 'U5', unsur: 'Produk Spesifikasi Jenis Pelayanan', nrr: 3.50, resp: 165 },
            { kode: 'U6', unsur: 'Kompetensi Pelaksana', nrr: 3.60, resp: 165 },
            { kode: 'U7', unsur: 'Perilaku Pelaksana (Ramah/Sopan)', nrr: 3.64, resp: 165 },
            { kode: 'U8', unsur: 'Penanganan Pengaduan, Saran & Masukan', nrr: 3.45, resp: 165 },
            { kode: 'U9', unsur: 'Sarana dan Prasarana Pelayanan', nrr: 3.28, resp: 165 }
        ]
    },
    T03_KODE_ETIK: {
        id: 'T03_KODE_ETIK', bab: 'Bab I (1.2.1)',
        name: 'Evaluasi Kode Etik Perilaku & Delegasi Wewenang',
        type: 'ratio',
        desc: 'Menghitung kepatuhan kode etik & tata nilai pegawai serta kelengkapan surat pendelegasian wewenang manajerial berjenjang.',
        tableTitle: 'Tabel 1. Evaluasi Kepatuhan Kode Etik Perilaku & Pendelegasian Wewenang',
        defaultRows: [
            { nama: 'Pegawai Memenuhi Kode Etik & Tata Nilai (Kategori Baik)', num: 53, den: 55, target: 95, mode: 'gte', ket: '2 staf diberi pembinaan disiplin ringan' },
            { nama: 'Kejadian Cuti/Dinas Manajerial Ber-Surat Delegasi Sah', num: 12, den: 12, target: 100, mode: 'gte', ket: '100% terdokumentasi tertulis' }
        ]
    },
    T04_DOC_CTRL: {
        id: 'T04_DOC_CTRL', bab: 'Bab I (1.2.2)',
        name: 'Checklist Pengendalian Dokumen & Arsip (JDIH)',
        type: 'checklist',
        desc: 'Audit 6 syarat pengendalian dokumen tata naskah (Nomor Baku, Tinjauan Berkala, Riwayat Revisi, Distribusi Mutakhir, Daftar Eksternal, Penarikan/Retensi Dokumen Usang).',
        tableTitle: 'Tabel 1. Audit Pengendalian Dokumen & Arsip Terkendali (JDIH)',
        checkItems: ['No. Baku', 'Tinjauan', 'Revisi', 'Distribusi', 'Eksternal', 'Retensi'],
        defaultRows: [
            { nama: 'Dokumen SK & Kebijakan Kepala Puskesmas', unit: 'Klaster 1 / JDIH', checks: [true, true, true, true, true, true], catatan: 'Seluruh SK terverifikasi QR JDIH' },
            { nama: 'Pedoman & Panduan Layanan (ILP & Mutu)', unit: 'Klaster 1-5', checks: [true, true, true, true, true, true], catatan: 'Tersedia digital & cetak unit' },
            { nama: 'Standar Operasional Prosedur (SOP) Unit', unit: 'Semua Ruang', checks: [true, true, true, true, false, true], catatan: 'Update referensi eksternal PMK 19/2024' },
            { nama: 'Kerangka Acuan (KAP/KAK) & Bukti Rekaman', unit: 'Semua Klaster', checks: [true, true, true, true, true, true], catatan: 'Arsip bukti terindeks per tahun' }
        ]
    },
    T05_JARINGAN: {
        id: 'T05_JARINGAN', bab: 'Bab I (1.2.3)',
        name: 'Evaluasi Pembinaan Jaringan & Jejaring Fasyankes',
        type: 'ratio',
        desc: 'Menghitung cakupan pembinaan jaringan (Pustu/Polindes/Posyandu) & jejaring swasta (Klinik/TPMD/Apotek) serta kepatuhan pelaporan program prioritas.',
        tableTitle: 'Tabel 1. Capaian Indikator Pembinaan Jaringan dan Jejaring Puskesmas',
        defaultRows: [
            { nama: 'Jaringan Pelayanan (Pustu & Polindes) Dibina', num: 9, den: 9, target: 100, mode: 'gte', ket: 'Seluruh 9 desa telah dibina' },
            { nama: 'Jejaring Swasta (Klinik/TPMD/TPMB/Apotek) Dibina', num: 11, den: 12, target: 85, mode: 'gte', ket: '1 TPMD dijadwalkan ulang' },
            { nama: 'Jejaring Rutin Melapor Kasus KIA/TB/Imunisasi/CKG', num: 10, den: 12, target: 80, mode: 'gte', ket: 'Penguatan pelaporan PPM SITB' }
        ]
    },
    T06_SIP_AUDIT: {
        id: 'T06_SIP_AUDIT', bab: 'Bab I (1.2.4)',
        name: 'Audit Sistem Informasi (SIP/RME/ASIK/CKG)',
        type: 'ratio',
        desc: 'Mengukur ketepatan waktu kirim, kelengkapan variabel, validitas data & kepatuhan backup/keamanan sistem informasi Puskesmas.',
        tableTitle: 'Tabel 1. Audit Penyelenggaraan Sistem Informasi Puskesmas (SIP)',
        defaultRows: [
            { nama: 'Ketepatan Waktu Pelaporan Rutin (RME/ASIK/SITB/e-PPGBM)', num: 24, den: 24, target: 100, mode: 'gte', ket: 'Terkirim sebelum batas waktu' },
            { nama: 'Kelengkapan & Validitas Variabel Data Terkirim', num: 96, den: 100, target: 95, mode: 'gte', ket: 'Tervalidasi di Lokmin Bulanan' },
            { nama: 'Kepatuhan Backup Data & Proteksi Hak Akses (UU PDP)', num: 12, den: 12, target: 100, mode: 'gte', ket: 'Backup mingguan terenkripsi' }
        ]
    },
    T07_DILEMA_ETIK: {
        id: 'T07_DILEMA_ETIK', bab: 'Bab I (1.2.5)',
        name: 'Pencatatan & Penyelesaian Dilema Etik UKP/UKM',
        type: 'etik',
        desc: 'Log anonim kasus dilema etik pelayanan, pelibatan pasien/keluarga/Toma/Toga, bentuk dukungan pimpinan & status penyelesaian (target <= 2 hari kerja).',
        tableTitle: 'Tabel 1. Log Anonim Penyelesaian Dilema Etik Pelayanan UKP/UKM',
        defaultRows: [
            { kode: 'ETIK-01 (Anonim)', kasus: 'Penolakan imunisasi dasar karena keraguan keyakinan', pihak: 'Orang tua, Toma, Toga, Bidan', dukungan: 'Advokasi kultural & edukasi fatwa MUI bersama Kapus/Kades', hari: 2, status: 'Terselesaikan' }
        ]
    },
    T08_ABK_KREDENSIAL: {
        id: 'T08_ABK_KREDENSIAL', bab: 'Bab I (1.3.1)',
        name: 'Analisis Beban Kerja (ABK) & Kredensial Nakes',
        type: 'abk',
        desc: 'Menghitung otomatis kesenjangan SDM (Tersedia - Kebutuhan ABK) dan persentase tenaga klinis yang memiliki SPK & RKK aktif hasil kredensial.',
        tableTitle: 'Tabel 1. Rekapitulasi ABK, Kesenjangan SDM & Status Kredensial (SPK/RKK)',
        defaultRows: [
            { profesi: 'Dokter Umum', butuh: 3, ada: 2, kredensial: 2, ket: 'Usulan tambah 1 dokter ke Dinkes' },
            { profesi: 'Dokter Gigi', butuh: 1, ada: 1, kredensial: 1, ket: 'Memenuhi standar PMK 19/2024' },
            { profesi: 'Perawat', butuh: 14, ada: 14, kredensial: 14, ket: '100% ber-SPK & RKK aktif' },
            { profesi: 'Bidan', butuh: 15, ada: 15, kredensial: 15, ket: '100% ber-SPK & RKK aktif' },
            { profesi: 'Apoteker / TTK', butuh: 3, ada: 2, kredensial: 2, ket: 'Usulan 1 TTK melalui BLUD' },
            { profesi: 'ATLM / Sanitarian / Nutrisionis', butuh: 6, ada: 6, kredensial: 6, ket: 'Seluruh tenaga penunjang lengkap' }
        ]
    },
    T09_SKP_KEPUASAN_PEG: {
        id: 'T09_SKP_KEPUASAN_PEG', bab: 'Bab I (1.3.2)',
        name: 'Penilaian Kinerja (SKP) & Survei Kepuasan Pegawai',
        type: 'survey_dim',
        desc: 'Menghitung skor kepuasan pegawai (well-being) per dimensi (Target >= 80%) dan mendeteksi dimensi terendah untuk perbaikan manajemen SDM.',
        tableTitle: 'Tabel 1. Hasil Survei Kepuasan Pegawai (Well-Being) & Evaluasi Kinerja',
        targetPct: 80,
        defaultRows: [
            { dimensi: 'Kepemimpinan & Dukungan Manajemen', positif: 47, total: 52, ket: 'Komunikasi pimpinan terbuka' },
            { dimensi: 'Keseimbangan Beban Kerja Antar-Klaster', positif: 39, total: 52, ket: 'Perlu redistribusi tugas tambahan' },
            { dimensi: 'Kerja Sama Tim & Lingkungan Kerja', positif: 48, total: 52, ket: 'Suasana kerja kondusif' },
            { dimensi: 'Kesempatan Pengembangan Kompetensi', positif: 44, total: 52, ket: 'Dukungan Pelataran Sehat baik' },
            { dimensi: 'Kesejahteraan & Transparansi Kompensasi', positif: 41, total: 52, ket: 'Evaluasi indeks jasa BLUD' }
        ]
    },
    T10_FILE_KEPEGAWAIAN: {
        id: 'T10_FILE_KEPEGAWAIAN', bab: 'Bab I (1.3.3–1.3.4)',
        name: 'Checklist 10 Item File Kepegawaian & Peringatan STR/SIP',
        type: 'kepegawaian',
        desc: 'Audit 10 komponen wajib KMK 165/2023 (Ijazah, STR, SIP, Uraian Tugas/RKK, Sertifikat, Pengalaman, SKP, Keb. Diklat, Eval Diklat, Orientasi) + peringatan dini otomatis bila SIP habis < 180 hari.',
        tableTitle: 'Tabel 1. Audit 10 Komponen File Kepegawaian & Status Masa Berlaku STR/SIP',
        checkItems: ['Ijazah', 'STR', 'SIP', 'Ur.Tugas', 'Sertif', 'Penglm', 'SKP', 'TNA', 'EvDiklat', 'Orient'],
        defaultRows: [
            { nama: 'dr. Contoh Medis', profesi: 'Dokter', sipExp: '2028-06-30', checks: [true, true, true, true, true, true, true, true, true, true] },
            { nama: 'Anwar Hidayat, Amd.Kep', profesi: 'Perawat', sipExp: '2028-12-30', checks: [true, true, true, true, true, true, true, true, true, true] },
            { nama: 'Bd. Contoh Bidan', profesi: 'Bidan', sipExp: '2027-03-15', checks: [true, true, true, true, true, true, true, true, false, true] }
        ]
    },
    T11_ORIENTASI: {
        id: 'T11_ORIENTASI', bab: 'Bab I (1.3.5)',
        name: 'Evaluasi Pre-Test vs Post-Test Orientasi Pegawai/Magang',
        type: 'orientasi',
        desc: 'Menghitung selisih kenaikan pemahaman (Post-Test - Pre-Test) dan status kelulusan otomatis (Lulus jika Post-Test >= 75; di bawah 75 wajib Remedial OJT).',
        tableTitle: 'Tabel 1. Hasil Evaluasi (Pre-Test vs Post-Test) Orientasi Pegawai / Magang',
        defaultRows: [
            { nama: 'Pegawai Baru A', status: 'Pegawai Baru', unit: 'Klaster 2 (KIA)', pre: 60, post: 88 },
            { nama: 'Pegawai Mutasi B', status: 'Alih Tugas', unit: 'IGD / Lintas Klaster', pre: 68, post: 90 },
            { nama: 'Mahasiswa Magang C', status: 'Magang', unit: 'Laboratorium', pre: 55, post: 82 }
        ]
    },
    T12_HRA_K3: {
        id: 'T12_HRA_K3', bab: 'Bab I (1.3.6)',
        name: 'Kalkulator HRA K3 (Health Risk Assessment) & Pajanan',
        type: 'hra',
        desc: 'Menghitung Tingkat Risiko K3 = Likelihood (1-5) x Severity (1-5) -> Rendah (1-4), Sedang (5-9), Tinggi (10-16), Ekstrem (17-25) + Hierarki Pengendalian.',
        tableTitle: 'Tabel 1. Hasil Health Risk Assessment (HRA) K3 Puskesmas & Pengendalian Risiko',
        defaultRows: [
            { area: 'IGD & Ruang Tindakan', bahaya: 'Biologi: Tertusuk jarum / pajanan darah (HBV/HIV)', l: 3, s: 5, kontrol: 'Safety box, larangan recapping, APD lengkap, vaksinasi Hep-B & SOP PPP' },
            { area: 'Ruang Laboratorium & TB', bahaya: 'Biologi/Kimia: Aerosol sputum TB & tumpahan reagen', l: 3, s: 4, kontrol: 'Ventilasi/exhaust, masker N95, ruang dahak & Spill Kit' },
            { area: 'Loket & Administrasi RME', bahaya: 'Ergonomi: Nyeri punggung/mata akibat duduk & layar', l: 4, s: 2, kontrol: 'Kursi ergonomis, peregangan tiap 2 jam & pencahayaan standar' }
        ]
    },
    T13_MFK_INSPEKSI: {
        id: 'T13_MFK_INSPEKSI', bab: 'Bab I (1.4.1–1.4.2)',
        name: 'Inspeksi Fasilitas MFK, Disabilitas & Kode Darurat',
        type: 'ratio',
        desc: 'Mengukur kelaikan bangunan/prasarana/akses disabilitas, identifikasi pengunjung/alih daya, serta waktu respon simulasi Code Red & Code Blue.',
        tableTitle: 'Tabel 1. Hasil Inspeksi Fasilitas Berkala, Akses Disabilitas & Kode Darurat',
        defaultRows: [
            { nama: 'Item Inspeksi Bangunan, Prasarana & Keamanan Laik', num: 38, den: 40, target: 95, mode: 'gte', ket: '2 perbaikan minor plafon & lampu' },
            { nama: 'Ketersediaan Akses Disabilitas (Ramp, Handrail, Kursi Roda)', num: 5, den: 5, target: 100, mode: 'gte', ket: 'Terpelihara & bebas hambatan' },
            { nama: 'Waktu Respon Simulasi Code Blue (Target <= 3 Menit)', num: 2.2, den: 1, target: 3, mode: 'lte_raw', ket: '2 menit 12 detik (Memenuhi)' }
        ]
    },
    T14_B3_IPAL: {
        id: 'T14_B3_IPAL', bab: 'Bab I (1.4.3)',
        name: 'Neraca Limbah B3 (Festronik) & Pemantauan IPAL',
        type: 'b3',
        desc: 'Menghitung otomatis Neraca Limbah B3: Sisa Akhir (kg) = Stok Awal + Timbulan - Diangkut Pihak Ketiga (sesuai Manifest Festronik) dan kesesuaian mutu IPAL.',
        tableTitle: 'Tabel 1. Neraca Pengelolaan Limbah B3 (Festronik) & Pemantauan IPAL',
        defaultRows: [
            { jenis: 'Limbah Infeksius (Kantong Kuning)', awal: 4.5, timbul: 42.0, angkut: 44.0, manifest: 'FST-2026-061', ket: 'Terangkut rutin pihak ke-3 berizin' },
            { jenis: 'Limbah Benda Tajam (Safety Box <=3/4)', awal: 2.0, timbul: 11.5, angkut: 12.0, manifest: 'FST-2026-061', ket: 'Tersegel & berlabel simbol B3' },
            { jenis: 'Limbah Farmasi / Reagen Kimia', awal: 1.0, timbul: 3.5, angkut: 4.0, manifest: 'FST-2026-061', ket: 'MSDS & Spill Kit tersedia lengkap' }
        ]
    },
    T15_HVA_APAR: {
        id: 'T15_HVA_APAR', bab: 'Bab I (1.4.4–1.4.5)',
        name: 'Kalkulator HVA Bencana (%) & Inspeksi APAR',
        type: 'hva',
        desc: 'Rumus Kaiser Permanente HVA: Skor Risiko (%) = (Prob/3) x ((Dampak Manusia+Properti+Bisnis + Kesiapan+Respon Int+Eks)/18) x 100%. Otomatis mengurutkan prioritas bencana tertinggi.',
        tableTitle: 'Tabel 1. Hazard Vulnerability Assessment (HVA) Prioritas Bencana Puskesmas',
        defaultRows: [
            { ancaman: 'Kebakaran Arus Pendek / Gedung', prob: 2, manusia: 3, properti: 3, bisnis: 2, siap: 2, rInt: 1, rEks: 1 },
            { ancaman: 'Gempa Bumi / Erupsi Gunung Api', prob: 2, manusia: 2, properti: 2, bisnis: 2, siap: 2, rInt: 2, rEks: 1 },
            { ancaman: 'Wabah / KLB Penyakit Menular', prob: 2, manusia: 2, properti: 0, bisnis: 2, siap: 1, rInt: 1, rEks: 1 },
            { ancaman: 'Angin Kencang / Pohon Tumbang', prob: 2, manusia: 1, properti: 2, bisnis: 1, siap: 2, rInt: 1, rEks: 1 }
        ]
    },
    T16_ASPAK_UTILITAS: {
        id: 'T16_ASPAK_UTILITAS', bab: 'Bab I (1.4.6–1.4.8)',
        name: 'Kalibrasi Alkes (ASPAK), Utilitas 24/7 & Diklat MFK',
        type: 'ratio',
        desc: 'Menghitung % validasi ASPAK, % alkes wajib kalibrasi berstatus laik aktif, % uptime utilitas listrik/air/gas medik 24/7, dan % staf teredukasi MFK.',
        tableTitle: 'Tabel 1. Capaian Manajemen Alkes (ASPAK/Kalibrasi), Utilitas 24/7 & Pendidikan MFK',
        defaultRows: [
            { nama: 'Alkes Wajib Kalibrasi Berstatus Laik & Sertifikat Aktif', num: 28, den: 28, target: 100, mode: 'gte', ket: 'Dikalibrasi BPFK & terinput ASPAK' },
            { nama: 'Ketersediaan Utilitas Air, Listrik/Genset & Oksigen 24/7', num: 720, den: 720, target: 100, mode: 'gte', ket: 'Uji air bersih memenuhi baku mutu' },
            { nama: 'Pegawai Mengikuti Pendidikan / IHT MFK Sesuai Rencana', num: 53, den: 55, target: 95, mode: 'gte', ket: '2 staf cuti dijadwalkan susulan' }
        ]
    },
    T17_PKP_AUDIT_RTM_TPCB: {
        id: 'T17_PKP_AUDIT_RTM_TPCB', bab: 'Bab I (1.6.1–1.7.1) & Bab II (2.8)',
        name: 'PKP, Lokmin, Audit Internal, 6 Agenda RTM & TPCB',
        type: 'ratio',
        desc: 'Kalkulator serbaguna untuk skor PKP, kesepakatan Lokmin, kepatuhan Audit Internal & % Close LKS, 6 agenda wajib RTM, serta % penyelesaian umpan balik TPCB/PPS.',
        tableTitle: 'Tabel 1. Rekapitulasi Evaluasi PKP, Lokmin, Audit Internal, RTM & TPCB',
        defaultRows: [
            { nama: 'Skor Kepatuhan Audit Internal Lintas Klaster (Rata-Rata)', num: 89, den: 100, target: 80, mode: 'gte', ket: 'Zona Hijau (>= 80%)' },
            { nama: 'Penyelesaian & Verifikasi Temuan Audit Internal (Close)', num: 14, den: 15, target: 90, mode: 'gte', ket: '1 temuan sarpras eskalasi RTM' },
            { nama: 'Kelengkapan Pembahasan 6 Agenda Wajib RTM (1.6.3 e)', num: 6, den: 6, target: 100, mode: 'gte', ket: 'Dipimpin Ketua Tim Mutu' },
            { nama: 'Penyelesaian Rekomendasi Umpan Balik TPCB Dinkes / PPS', num: 5, den: 5, target: 100, mode: 'gte', ket: 'Dilaporkan kembali ke Dinkes' }
        ]
    },
    T18_SMD_SUPERVISI: {
        id: 'T18_SMD_SUPERVISI', bab: 'Bab II (2.1–2.4 & 2.8.1–2.8.2)',
        name: 'Tabulasi SMD/MMD, Akses Jadwal & Supervisi UKM',
        type: 'ratio',
        desc: 'Menghitung cakupan desa SMD/MMD, ketepatan jadwal & info perubahan jadwal, serta perbandingan skor Analisis Mandiri vs Supervisi Lapangan UKM.',
        tableTitle: 'Tabel 1. Rekapitulasi SMD/MMD, Akses Jadwal & Skor Supervisi Lapangan UKM',
        defaultRows: [
            { nama: 'Desa Melaksanakan SMD & MMD Partisipatif', num: 9, den: 9, target: 100, mode: 'gte', ket: 'Terintegrasi data CKG & RUK' },
            { nama: 'Kegiatan UKM Terlaksana Tepat Jadwal / Ada Bukti Info Ubah', num: 45, den: 45, target: 100, mode: 'gte', ket: 'Bukti WA grup kader tersimpan' },
            { nama: 'Skor Kepatuhan Supervisi Lapangan terhadap KAK & SOP', num: 92, den: 100, target: 90, mode: 'gte', ket: 'Didahului analisis mandiri pelaksana' }
        ]
    },
    T19_CKG_WILAYAH: {
        id: 'T19_CKG_WILAYAH', bab: 'Bab II (2.5 — Transformasi CKG Pengganti PIS-PK)',
        name: 'Kalkulator Cakupan, Risiko & Intervensi Lanjut CKG (5 Siklus Hidup)',
        type: 'ckg',
        desc: 'Program PIS-PK telah dihapus & digantikan CKG. Menghitung otomatis % Cakupan CKG, % Prevalensi Faktor Risiko, dan % Intervensi Lanjut lintas 5 siklus hidup (ASIK/SatuSehat).',
        tableTitle: 'Tabel 1. Rekapitulasi Capaian Skrining CKG (5 Siklus Hidup), Temuan Risiko & Intervensi Lanjut',
        defaultRows: [
            { kelompok: 'Bayi Baru Lahir (SHK & BBL)', sasaran: 205, periksa: 198, risiko: 3, intervensi: 3 },
            { kelompok: 'Balita & Anak Prasekolah', sasaran: 920, periksa: 782, risiko: 67, intervensi: 64 },
            { kelompok: 'Anak Usia Sekolah & Remaja', sasaran: 1450, periksa: 1218, risiko: 144, intervensi: 134 },
            { kelompok: 'Usia Dewasa (18–59 Tahun)', sasaran: 3650, periksa: 2344, risiko: 635, intervensi: 568 },
            { kelompok: 'Lanjut Usia (>= 60 Tahun)', sasaran: 1275, periksa: 1248, risiko: 510, intervensi: 474 }
        ]
    },
    T20_UKM_ESENSIAL_PENG: {
        id: 'T20_UKM_ESENSIAL_PENG', bab: 'Bab II (2.5.3–2.7.1)',
        name: 'Kalkulator Indikator UKM Esensial, GERMAS & Pengembangan',
        type: 'ratio',
        desc: 'Menghitung otomatis persentase capaian Promkes (Posyandu Aktif), Kesling (STBM/TFU/TPP), Kesga, Gizi (D/S, ASI, MP-ASI), P2P (SKDR/ABJ), Lansia & UKM Pengembangan.',
        tableTitle: 'Tabel 1. Perhitungan Indikator Kinerja Utama UKM Esensial & Pengembangan',
        defaultRows: [
            { nama: 'Posyandu Aktif Siklus Hidup (Promkes)', num: 41, den: 45, target: 85, mode: 'gte', ket: '4 Posyandu butuh pelatihan kader' },
            { nama: 'TFU & TPP Memenuhi Syarat IKL (Kesling)', num: 52, den: 60, target: 85, mode: 'gte', ket: 'Pembinaan ulang 8 TPP TMS' },
            { nama: 'Partisipasi Penimbangan Balita D/S (Gizi)', num: 1590, den: 1850, target: 85, mode: 'gte', ket: 'Sweeping balita tidak datang timbang' },
            { nama: 'Pelayanan ODGJ Berat Sesuai Standar SPM (Keswa)', num: 34, den: 34, target: 100, mode: 'gte', ket: '100% terpantau obat rutin' }
        ]
    },
    T21_AUDIT_UKP_KLINIS: {
        id: 'T21_AUDIT_UKP_KLINIS', bab: 'Bab III (3.1–3.7)',
        name: 'Audit UKP Klinis (General Consent, SOAP, IGD, Anestesi, Gizi, PRB)',
        type: 'ratio',
        desc: 'Menghitung kepatuhan pelayanan klinis mulai Pendaftaran, Kajian Awal, IGD, Anestesi Lokal, Gizi Rawat Inap (PAGT), Resume Medis, SBAR, Rasio Rujukan Non-Spesialistik (<2%), & PRB.',
        tableTitle: 'Tabel 1. Hasil Audit Kepatuhan Mutu Pelayanan Klinis (UKP)',
        defaultRows: [
            { nama: 'Kelengkapan General Consent Rajal Pertama & Ranap', num: 60, den: 60, target: 100, mode: 'gte', ket: '100% patuh di loket & ranap' },
            { nama: 'Kelengkapan Kajian Awal Paripurna (SOAP & Nyeri) & IC', num: 58, den: 60, target: 100, mode: 'gte', ket: '2 RM asesmen nyeri belum terisi' },
            { nama: 'Kepatuhan Triase IGD, Stabilisasi & Serah Terima SBAR', num: 25, den: 25, target: 100, mode: 'gte', ket: 'Seluruh rujukan emergensi stabil' },
            { nama: 'Rasio Rujukan Non-Spesialistik / RNS (Target < 2%)', num: 4, den: 320, target: 2, mode: 'lte', ket: '1,3% — Memenuhi standar BPJS' },
            { nama: 'Tindak Lanjut & Formulir Pemantauan Pasien PRB', num: 48, den: 48, target: 100, mode: 'gte', ket: '100% dikaji ulang dokter' }
        ]
    },
    T22_AUDIT_RME: {
        id: 'T22_AUDIT_RME', bab: 'Bab III (3.8.1)',
        name: 'Audit Kelengkapan 10 Tahapan Rekam Medis (RME / KLPCM)',
        type: 'ratio',
        desc: 'Mengukur kelengkapan isi RME/RM (KLPCM), pencatatan riwayat alergi obat, kode ICD-10, nama/waktu/TTD PPA, serta kepatuhan koreksi tanpa menghapus catatan.',
        tableTitle: 'Tabel 1. Hasil Audit Kelengkapan & Tata Kelola Rekam Medis (RME / KLPCM)',
        defaultRows: [
            { nama: 'Kelengkapan Identitas, Anamnesis, Fisik & Diagnosis ICD-10', num: 89, den: 90, target: 100, mode: 'gte', ket: '1 berkas kode sekunder belum lengkap' },
            { nama: 'Kepatuhan Pencatatan Riwayat Alergi Obat / ESO', num: 87, den: 90, target: 100, mode: 'gte', ket: 'Aktifkan field wajib alergi di RME' },
            { nama: 'Kelengkapan Nama, Waktu Pemeriksaan & Tanda Tangan PPA', num: 90, den: 90, target: 100, mode: 'gte', ket: '100% patuh' },
            { nama: 'Kepatuhan Tata Cara Koreksi & Bebas Singkatan Terlarang', num: 90, den: 90, target: 100, mode: 'gte', ket: 'Audit trail RME aktif' }
        ]
    },
    T23_LAB_FARMASI: {
        id: 'T23_LAB_FARMASI', bab: 'Bab III (3.9–3.10)',
        name: 'Evaluasi Laboratorium (PMI/PME/TAT) & Farmasi (Fornas/POR)',
        type: 'ratio',
        desc: 'Menghitung ketepatan TAT & nilai kritis Lab, ketersediaan reagen/obat esensial, kesesuaian Formularium, POR (antibiotik ISPA <20% & diare <8%), serta kepatuhan obat emergensi.',
        tableTitle: 'Tabel 1. Evaluasi Kinerja Pelayanan Laboratorium dan Kefarmasian',
        defaultRows: [
            { nama: 'Lab: Ketepatan Waktu Lapor Hasil (TAT) Sesuai Standar', num: 342, den: 350, target: 95, mode: 'gte', ket: '97,7% selesai tepat waktu' },
            { nama: 'Lab: Pelaporan Nilai Kritis dengan Metode TBAK (<=30 Mnt)', num: 14, den: 14, target: 100, mode: 'gte', ket: '100% tercatat di RM' },
            { nama: 'Farmasi: Kesesuaian Peresepan terhadap Formularium Puskesmas', num: 980, den: 1000, target: 95, mode: 'gte', ket: '98,0% sesuai Forpus' },
            { nama: 'Farmasi (POR): Antibiotik pada ISPA Non-Pneumonia (< 20%)', num: 18, den: 150, target: 20, mode: 'lte', ket: '12,0% — Penggunaan obat rasional' },
            { nama: 'Farmasi: Pemantauan & Penggantian Obat Emergensi Tepat Waktu', num: 6, den: 6, target: 100, mode: 'gte', ket: '6 unit kit emergensi tersegel' }
        ]
    },
    T24_PPN_EPIDEMIOLOGI: {
        id: 'T24_PPN_EPIDEMIOLOGI', bab: 'Bab IV (4.1–4.5)',
        name: 'Kalkulator 5 PPN (Stunting, AKI/AKB, Imunisasi, TBC, PTM)',
        type: 'ppn',
        desc: 'Menghitung indikator kunci 5 Program Prioritas Nasional termasuk Prevalensi Stunting, ANC K6/Partograf, IDL & Drop Out Imunisasi DPT1-3 (<5%), TB Treatment Coverage/Success Rate/TPT, serta SPM PTM.',
        tableTitle: 'Tabel 1. Capaian Indikator Epidemiologi 5 Program Prioritas Nasional (PPN)',
        defaultRows: [
            { program: 'Stunting (4.1)', indikator: 'Prevalensi Balita Stunting (PB/U < -2SD, Target <= 14%)', num: 196, den: 1750, target: 14, mode: 'lte', ket: '11,2% — Di bawah batas nasional' },
            { program: 'AKI/AKB (4.2)', indikator: 'Cakupan ANC K6 10T & Persalinan Fasyankes (SPM)', num: 204, den: 210, target: 100, mode: 'gte', ket: '97,1% — Pelacakan 6 bumil pindahan' },
            { program: 'Imunisasi (4.3)', indikator: 'Drop Out Rate DPT-HB-Hib 1 ke 3 (Target < 5%)', num: 6, den: 195, target: 5, mode: 'lte', ket: '3,1% — Sweeping 6 bayi DOFU' },
            { program: 'TBC (4.4)', indikator: 'Keberhasilan Pengobatan TBC SO / Success Rate (INM >=90%)', num: 24, den: 26, target: 90, mode: 'gte', ket: '92,3% — 100% terentri SITB' },
            { program: 'PTM (4.5)', indikator: 'Pelayanan Penderita Hipertensi & DM Sesuai Standar', num: 690, den: 750, target: 100, mode: 'gte', ket: '92,0% — Penguatan Pandu PTM & CKG' }
        ]
    },
    T25_INM_IMPP_IMPEL: {
        id: 'T25_INM_IMPP_IMPEL', bab: 'Bab V (5.1.1–5.1.4)',
        name: 'Kalkulator INM (6 Indikator), IMPP, IMPEL & Validasi Data',
        type: 'inm',
        desc: 'Menghitung capaian (Num/Den x 100%) terpisah untuk INM, IMPP & IMPEL sekaligus menghitung Kesahihan Validasi Data (Data Cocok / Sampel >= 90% = Sahih) & status PDSA.',
        tableTitle: 'Tabel 1. Pengukuran & Validasi Kesahihan Data Indikator Mutu (INM, IMPP & IMPEL)',
        defaultRows: [
            { kat: 'INM', nama: 'Kepatuhan Kebersihan Tangan (5 Momen WHO)', num: 495, den: 600, target: 85, valSampel: 40, valCocok: 38 },
            { kat: 'INM', nama: 'Kepatuhan Penggunaan APD Sesuai Indikasi', num: 240, den: 240, target: 100, valSampel: 30, valCocok: 30 },
            { kat: 'INM', nama: 'Kepatuhan Identifikasi Pasien', num: 300, den: 300, target: 100, valSampel: 30, valCocok: 29 },
            { kat: 'INM', nama: 'Keberhasilan Pengobatan Pasien TB SO', num: 24, den: 26, target: 90, valSampel: 26, valCocok: 26 },
            { kat: 'INM', nama: 'Ibu Hamil Mendapat ANC Sesuai Standar', num: 98, den: 98, target: 100, valSampel: 20, valCocok: 19 },
            { kat: 'IMPP', nama: 'Cakupan Investigasi Kontak Kasus Indeks TBC', num: 22, den: 26, target: 90, valSampel: 26, valCocok: 26 },
            { kat: 'IMPEL', nama: 'Kelengkapan Pengisian RME Rawat Jalan (Unit RM)', num: 87, den: 90, target: 100, valSampel: 30, valCocok: 29 }
        ]
    },
    T26_MR_FMEA: {
        id: 'T26_MR_FMEA', bab: 'Bab V (5.2.1–5.2.2)',
        name: 'Kalkulator Risk Register & Analisis FMEA (RPN)',
        type: 'fmea',
        desc: 'Menghitung otomatis RPN Awal = Severity (1-10) x Occurrence (1-10) x Detectability (1-10), RPN Akhir pasca redesain proses, dan % Penurunan RPN (Target >= 30%).',
        tableTitle: 'Tabel 1. Analisis Efek Modus Kegagalan (FMEA) Proses Berisiko Tinggi',
        defaultRows: [
            { proses: 'Penyerahan Obat High Alert/LASA di Farmasi', modus: 'Salah ambil obat kemasan mirip saat antrean padat', s1: 8, o1: 4, d1: 5, redesain: 'Stiker LASA/Tallman Lettering, rak terpisah & double-check', s2: 8, o2: 2, d2: 2 },
            { proses: 'Pelaporan Nilai Kritis Laboratorium ke Poli/IGD', modus: 'Hasil kritis terlambat dibaca dokter pengirim', s1: 9, o1: 3, d1: 4, redesain: 'Alert merah RME + telepon wajib TBAK <= 30 menit', s2: 9, o2: 1, d2: 2 },
            { proses: 'Pengelolaan Vaksin Rantai Dingin saat Listrik Padam', modus: 'Suhu lemari es keluar rentang 2-8C', s1: 8, o1: 3, d1: 4, redesain: 'Genset ATS otomatis, alarm suhu & coolpack siaga', s2: 8, o2: 1, d2: 2 }
        ]
    },
    T27_AUDIT_6SKP: {
        id: 'T27_AUDIT_6SKP', bab: 'Bab V (5.3.1–5.3.6)',
        name: 'Audit Kepatuhan 6 Sasaran Keselamatan Pasien (SKP 1–6)',
        type: 'ratio',
        desc: 'Audit terpadu 6 SKP: (1) Identifikasi 2 identitas, (2) Komunikasi SBAR/TBAK, (3) Obat High Alert/LASA, (4) Universal Protocol/Time-Out, (5) Cuci Tangan WHO, (6) Risiko Jatuh.',
        tableTitle: 'Tabel 1. Rekapitulasi Audit Kepatuhan 6 Sasaran Keselamatan Pasien (SKP)',
        defaultRows: [
            { nama: 'SKP 1: Ketepatan Identifikasi Pasien (Min 2 Identitas)', num: 100, den: 100, target: 100, mode: 'gte', ket: 'Patuh di loket, poli, lab & farmasi' },
            { nama: 'SKP 2: Komunikasi Efektif (SBAR/TBAK & Nilai Kritis)', num: 38, den: 40, target: 100, mode: 'gte', ket: '2 catatan telepon kurang paraf konfirmasi' },
            { nama: 'SKP 3: Keamanan Obat High Alert, LASA & Psikotropika', num: 30, den: 30, target: 100, mode: 'gte', ket: 'Pelabelan & penyimpanan 100% sesuai' },
            { nama: 'SKP 4: Universal Protocol (Penandaan, Verifikasi & Time-Out)', num: 24, den: 24, target: 100, mode: 'gte', ket: 'Patuh di Poli Gigi, IGD & KB' },
            { nama: 'SKP 5: Kebersihan Tangan 5 Momen WHO (>= 85%)', num: 171, den: 200, target: 85, mode: 'gte', ket: '85,5% — Memenuhi target nasional' },
            { nama: 'SKP 6: Penapisan Risiko Jatuh (Get Up & Go / Morse)', num: 60, den: 60, target: 100, mode: 'gte', ket: 'Area tangga/lantai licin sudah diberi anti-slip' }
        ]
    },
    T28_IKP_BUDAYA_KP: {
        id: 'T28_IKP_BUDAYA_KP', bab: 'Bab V (5.4.1–5.4.2)',
        name: 'Grading Risiko IKP (Penentu RCA/KNKP) & Survei Budaya KP',
        type: 'ikp_budaya',
        desc: '2-in-1: (Tab 1) Matriks Grading Risiko IKP otomatis menentukan Warna Bands (Biru/Hijau = Investigasi Sederhana; Kuning/Merah/Sentinel = RCA 45 Hari & Wajib Lapor KNKP); (Tab 2) Survei Budaya Keselamatan Pasien tahunan (Target >= 75%).',
        tableTitle: 'Tabel 1. Grading Risiko Insiden Keselamatan Pasien (IKP) & Survei Budaya Keselamatan',
        defaultIkp: [
            { kode: 'IKP-01 (Anonim)', jenis: 'KNC', unit: 'Farmasi', uraian: 'Obat nama mirip (LASA) terdeteksi saat double-check sebelum diserahkan', dampak: 1, prob: 3 },
            { kode: 'IKP-02 (Anonim)', jenis: 'KTC', unit: 'Poli Umum', uraian: 'Kesalahan penulisan dosis di resep namun tidak menimbulkan cedera', dampak: 2, prob: 2 }
        ],
        defaultBudaya: [
            { dimensi: 'Kerja Sama Tim di dalam Unit Layanan', positif: 44, total: 50, ket: 'Budaya kuat' },
            { dimensi: 'Keterbukaan Komunikasi & Feedback Kesalahan', positif: 41, total: 50, ket: 'Budaya kuat' },
            { dimensi: 'Respon Tidak Menyalahkan (Non-Punitive) atas Insiden', positif: 35, total: 50, ket: 'Perlu penguatan just culture' },
            { dimensi: 'Dukungan Pimpinan terhadap Keselamatan Pasien', positif: 45, total: 50, ket: 'Komitmen pimpinan tinggi' },
            { dimensi: 'Frekuensi & Kemudahan Pelaporan Insiden (SP2KPP)', positif: 39, total: 50, ket: 'Sosialisasi pelaporan KNC/KPCS' }
        ]
    },
    T29_PPI_ICRA_KLB: {
        id: 'T29_PPI_ICRA_KLB', bab: 'Bab V (5.5.1–5.5.6)',
        name: 'ICRA PPI (Program & Konstruksi), Kewaspadaan & Outbreak/KLB',
        type: 'ppi_icra',
        desc: '3-in-1: (Tab 1) ICRA Program Infeksi (Prob x Dampak x Sistem, maks 125); (Tab 2) Matriks ICRA Konstruksi (Tipe A-D x Risiko Pasien -> Kelas I–IV); (Tab 3) Kalkulator Outbreak/KLB (Attack Rate & CFR).',
        tableTitle: 'Tabel 1. Kajian Risiko Infeksi (ICRA PPI) & Evaluasi Pengendalian Infeksi',
        defaultIcra: [
            { risiko: 'Ketidakpatuhan Kebersihan Tangan 5 Momen WHO', p: 4, d: 4, s: 3, strategi: 'PDSA handrub meja, reminder RME & audit bulanan' },
            { risiko: 'Transmisi Airborne pada Pelayanan Pasien Suspek TBC', p: 3, d: 5, s: 2, strategi: 'Ruang periksa ventilasi/exhaust, masker bedah/N95 & pemisahan alur' },
            { risiko: 'Dekontaminasi Alat Semikritikal/Kritikal (Spaulding)', p: 2, d: 5, s: 2, strategi: 'Audit SOP pre-cleaning, DTT/autoclave & indikator sterilisasi' }
        ],
        defaultKonstruksi: [
            { pekerjaan: 'Renovasi Plafon & Pengecatan Koridor Poli', tipe: 'C', kelompok: 'Tinggi', mitigasi: 'Sekat plastik kedap debu, pengaturan aliran udara & pembersihan basah harian' }
        ],
        defaultKlb: [
            { lokasi: 'Dusun Krajan (Suspek Diare Akut)', populasi: 420, kasus: 24, meninggal: 0, kriteria: 'Peningkatan >= 2x periode lalu' }
        ]
    }
};

// ==========================================================================
// INISIALISASI, SINKRONISASI KATALOG & LIVE-SYNC KE PREVIEW
// ==========================================================================

function getToolData(toolId) {
    if (!smartToolStateStore[toolId]) {
        var def = SMART_TOOLS_DEF[toolId];
        if (!def) return {};
        if (def.type === 'ikp_budaya') {
            smartToolStateStore[toolId] = {
                ikp: JSON.parse(JSON.stringify(def.defaultIkp || [])),
                budaya: JSON.parse(JSON.stringify(def.defaultBudaya || []))
            };
        } else if (def.type === 'ppi_icra') {
            smartToolStateStore[toolId] = {
                icra: JSON.parse(JSON.stringify(def.defaultIcra || [])),
                konstruksi: JSON.parse(JSON.stringify(def.defaultKonstruksi || [])),
                klb: JSON.parse(JSON.stringify(def.defaultKlb || []))
            };
        } else {
            smartToolStateStore[toolId] = {
                rows: JSON.parse(JSON.stringify(def.defaultRows || []))
            };
        }
    }
    return smartToolStateStore[toolId];
}

function triggerLiveSmartToolPreview() {
    scheduleAutoSave();
    clearTimeout(smartToolPreviewTimer);
    smartToolPreviewTimer = setTimeout(function () {
        if (typeof updatePreview === 'function') updatePreview('modul-utama');
    }, 90);
}

function initSmartToolsModule() {
    var sel = document.getElementById('smartToolSelector');
    if (sel) {
        var keys = Object.keys(SMART_TOOLS_DEF);
        var html = '';
        for (var i = 0; i < keys.length; i++) {
            var d = SMART_TOOLS_DEF[keys[i]];
            html += '<option value="' + escapeHtml(d.id) + '">' + escapeHtml(d.id.split('_')[0] + ' • ' + d.name + ' [' + d.bab + ']') + '</option>';
        }
        sel.innerHTML = html;
    }

    var lap = getActiveLap();
    var initId = (lap && lap.activeToolId && SMART_TOOLS_DEF[lap.activeToolId]) ? lap.activeToolId : 'T19_CKG_WILAYAH';
    selectSmartTool(initId, true);
}

function syncSmartToolsForActiveCatalog(explicitRecord) {
    var lap = getActiveLap();
    var rec = explicitRecord || findCatalogById(lap.catalogId) || null;
    var relatedBar = document.getElementById('smartToolRelatedBar');
    var relatedIds = [];

    if (rec && rec.id_tool_utama && SMART_TOOLS_DEF[rec.id_tool_utama]) {
        relatedIds.push({ id: rec.id_tool_utama, main: true });
        (rec.id_tool_pendukung || []).forEach(function (pid) {
            if (SMART_TOOLS_DEF[pid] && pid !== rec.id_tool_utama) relatedIds.push({ id: pid, main: false });
        });
    } else if (lap.activeToolId && SMART_TOOLS_DEF[lap.activeToolId]) {
        relatedIds.push({ id: lap.activeToolId, main: true });
    }

    if (relatedBar) {
        relatedBar.innerHTML = relatedIds.map(function (it) {
            var td = SMART_TOOLS_DEF[it.id];
            var shortLbl = (it.main ? 'Utama: ' : 'Pendukung: ') + td.name.split('(')[0].trim().slice(0, 34);
            return '<button type="button" class="tool-related-chip' + (it.id === activeSmartToolId ? ' active' : '') + '" onclick="selectSmartTool(\'' + it.id + '\')">' +
                '<i class="fa-solid ' + (it.main ? 'fa-star' : 'fa-link') + '"></i> ' + escapeHtml(shortLbl) + '</button>';
        }).join('');
    }
}

function selectSmartTool(toolId, keepCurrentTitle) {
    if (!SMART_TOOLS_DEF[toolId]) return;
    activeSmartToolId = toolId;

    var lap = getActiveLap();
    lap.activeToolId = toolId;

    if (!keepCurrentTitle) {
        lap.mainTableTitle = SMART_TOOLS_DEF[toolId].tableTitle;
        var inpT = document.getElementById('lapMainTableTitle');
        if (inpT) inpT.value = lap.mainTableTitle;
    }

    var sel = document.getElementById('smartToolSelector');
    if (sel) sel.value = toolId;

    var chips = document.querySelectorAll('.tool-related-chip');
    for (var i = 0; i < chips.length; i++) {
        chips[i].classList.toggle('active', chips[i].getAttribute('onclick').indexOf("'" + toolId + "'") >= 0);
    }

    renderSmartToolUI();
    if (!keepCurrentTitle) triggerLiveSmartToolPreview();
}

function setSmartToolSubTab(toolId, tabKey) {
    smartToolSubTabStore[toolId] = tabKey;
    renderSmartToolUI();
    triggerLiveSmartToolPreview();
}

// ==========================================================================
// FUNGSI KALKULASI KHUSUS (HVA, HRA, IKP GRADING, ICRA, STR/SIP)
// ==========================================================================

function calcHvaScore(r) {
    var p = Math.max(0, Math.min(3, Number(r.prob) || 0));
    var impact = (Number(r.manusia) || 0) + (Number(r.properti) || 0) + (Number(r.bisnis) || 0);
    var prep = (Number(r.siap) || 0) + (Number(r.rInt) || 0) + (Number(r.rEks) || 0);
    var pct = (p / 3) * ((impact + prep) / 18) * 100;
    var level = pct >= 50 ? 'Tinggi' : (pct >= 25 ? 'Sedang' : 'Rendah');
    var cls = pct >= 50 ? 'lvl-merah' : (pct >= 25 ? 'lvl-kuning' : 'lvl-hijau');
    return { impact: impact, prep: prep, pct: pct, level: level, cls: cls };
}

function calcHraRisk(l, s) {
    var score = (Number(l) || 1) * (Number(s) || 1);
    if (score >= 17) return { score: score, label: 'Ekstrem', cls: 'lvl-ext' };
    if (score >= 10) return { score: score, label: 'Tinggi', cls: 'lvl-high' };
    if (score >= 5) return { score: score, label: 'Sedang', cls: 'lvl-med' };
    return { score: score, label: 'Rendah', cls: 'lvl-ok' };
}

function calcIkpGrading(jenis, dampak, prob) {
    var d = Math.max(1, Math.min(5, Number(dampak) || 1));
    var p = Math.max(1, Math.min(5, Number(prob) || 1));
    if (String(jenis).toUpperCase() === 'SENTINEL') {
        return { band: 'Merah (Sentinel)', cls: 'lvl-merah', investigasi: 'RCA Komprehensif (<=45 Hari) — Wajib Lapor KNKP', knkp: 'Wajib Lapor KNKP' };
    }
    var score = d * p;
    var isRed = (d === 5 && p >= 2) || (d === 4 && p >= 3) || (d === 3 && p === 5);
    var isYellow = !isRed && ((d === 5 && p === 1) || (d === 4 && p <= 2) || (d === 3 && p >= 3) || (d === 2 && p >= 4) || (d === 1 && p === 5));
    var isGreen = !isRed && !isYellow && (score >= 4 || (d === 3 && p <= 2));
    var knkp = (String(jenis).toUpperCase() === 'KTD') ? 'Wajib Lapor KNKP (KTD)' : 'Internal SP2KPP';

    if (isRed) return { band: 'Merah (Ekstrem)', cls: 'lvl-merah', investigasi: 'RCA Komprehensif (<=45 Hari)', knkp: knkp };
    if (isYellow) return { band: 'Kuning (Tinggi)', cls: 'lvl-kuning', investigasi: 'RCA Komprehensif (<=45 Hari)', knkp: knkp };
    if (isGreen) return { band: 'Hijau (Moderat)', cls: 'lvl-hijau', investigasi: 'Investigasi Sederhana (<=2 Minggu)', knkp: knkp };
    return { band: 'Biru (Rendah)', cls: 'lvl-biru', investigasi: 'Investigasi Sederhana (<=1 Minggu)', knkp: knkp };
}

function calcIcraConstructionClass(tipe, kelompok) {
    var matrix = {
        Rendah:          { A: 'Kelas I',  B: 'Kelas II',  C: 'Kelas II',  D: 'Kelas III/IV' },
        Sedang:          { A: 'Kelas I',  B: 'Kelas II',  C: 'Kelas III', D: 'Kelas IV' },
        Tinggi:          { A: 'Kelas I',  B: 'Kelas II',  C: 'Kelas III/IV', D: 'Kelas IV' },
        'Sangat Tinggi': { A: 'Kelas II', B: 'Kelas III/IV', C: 'Kelas III/IV', D: 'Kelas IV' }
    };
    return (matrix[kelompok] || matrix.Tinggi)[tipe] || 'Kelas III';
}

function calcDaysUntilISO(isoDateStr) {
    if (!isoDateStr) return null;
    var target = new Date(isoDateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    var now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

// ==========================================================================
// MUTATOR BARIS LIVE-SYNC (ANTI-HILANG FOKUS KURSOR SAAT MENGETIK)
// ==========================================================================

function updateSmartRowBadgeOnly(toolId, bucket, idx) {
    var badgeEl = document.getElementById('stRowBadge_' + idx);
    var def = SMART_TOOLS_DEF[toolId];
    var st = getToolData(toolId);
    var arr = bucket ? st[bucket] : st.rows;
    if (!badgeEl || !def || !arr || !arr[idx]) return;
    var r = arr[idx];

    if (def.type === 'hva') {
        var hv = calcHvaScore(r);
        badgeEl.className = 'st-risk-badge ' + hv.cls;
        badgeEl.textContent = formatPercentID(hv.pct) + ' (' + hv.level + ')';
    } else if (def.type === 'hra') {
        var hr = calcHraRisk(r.l, r.s);
        badgeEl.className = 'st-risk-badge ' + hr.cls;
        badgeEl.textContent = 'Skor ' + hr.score + ' (' + hr.label + ')';
    } else if (def.type === 'fmea') {
        var rpn1 = (Number(r.s1) || 1) * (Number(r.o1) || 1) * (Number(r.d1) || 1);
        var rpn2 = (Number(r.s2) || 1) * (Number(r.o2) || 1) * (Number(r.d2) || 1);
        var drop = rpn1 > 0 ? ((rpn1 - rpn2) / rpn1) * 100 : 0;
        badgeEl.className = 'st-risk-badge ' + (drop >= 30 ? 'lvl-ok' : 'lvl-med');
        badgeEl.textContent = 'RPN ' + rpn1 + ' → ' + rpn2 + ' (-' + formatPercentID(drop) + ')';
    } else if (def.type === 'inm') {
        var pI = (Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0;
        var vI = (Number(r.valSampel) || 0) > 0 ? ((Number(r.valCocok) || 0) / (Number(r.valSampel) || 1)) * 100 : 100;
        badgeEl.className = 'st-risk-badge ' + (pI >= r.target ? 'lvl-ok' : 'lvl-med');
        badgeEl.textContent = formatPercentID(pI) + ' | Val: ' + formatPercentID(vI);
    } else if (def.type === 'ckg') {
        var cak = (Number(r.sasaran) || 0) > 0 ? ((Number(r.periksa) || 0) / (Number(r.sasaran) || 1)) * 100 : 0;
        badgeEl.className = 'st-risk-badge ' + (cak >= 80 ? 'lvl-ok' : 'lvl-med');
        badgeEl.textContent = formatPercentID(cak);
    } else if (def.type === 'usg') {
        var tot = (Number(r.u) || 0) + (Number(r.s) || 0) + (Number(r.g) || 0);
        badgeEl.className = 'st-risk-badge lvl-high';
        badgeEl.textContent = 'Skor USG: ' + tot;
    } else if (def.type === 'ikp_budaya') {
        if (bucket === 'ikp') {
            var g = calcIkpGrading(r.jenis, r.dampak, r.prob);
            badgeEl.className = 'st-risk-badge ' + g.cls;
            badgeEl.textContent = g.band;
            var decEl = document.getElementById('stIkpDec_' + idx);
            if (decEl) decEl.innerHTML = '<strong>Keputusan:</strong> ' + escapeHtml(g.investigasi + ' • ' + g.knkp);
        } else {
            var pb = (Number(r.total) || 0) > 0 ? ((Number(r.positif) || 0) / (Number(r.total) || 1)) * 100 : 0;
            badgeEl.className = 'st-risk-badge ' + (pb >= 75 ? 'lvl-ok' : 'lvl-med');
            badgeEl.textContent = formatPercentID(pb);
        }
    } else if (def.type === 'ppi_icra') {
        if (bucket === 'icra') {
            var sc = (Number(r.p) || 1) * (Number(r.d) || 1) * (Number(r.s) || 1);
            badgeEl.className = 'st-risk-badge ' + (sc >= 36 ? 'lvl-merah' : (sc >= 18 ? 'lvl-kuning' : 'lvl-hijau'));
            badgeEl.textContent = 'Skor: ' + sc;
        } else if (bucket === 'konstruksi') {
            badgeEl.textContent = calcIcraConstructionClass(r.tipe, r.kelompok);
        } else {
            var ar = (Number(r.populasi) || 0) > 0 ? ((Number(r.kasus) || 0) / (Number(r.populasi) || 1)) * 100 : 0;
            var cfr = (Number(r.kasus) || 0) > 0 ? ((Number(r.meninggal) || 0) / (Number(r.kasus) || 1)) * 100 : 0;
            badgeEl.textContent = 'AR ' + formatPercentID(ar) + ' | CFR ' + formatPercentID(cfr);
        }
    } else if (def.type === 'ratio' || def.type === 'ppn') {
        var isRaw = (r.mode === 'lte_raw');
        var val = isRaw ? (Number(r.num) || 0) : ((Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0);
        var ok = (r.mode === 'lte' || isRaw) ? (val <= (Number(r.target) || 0)) : (val >= (Number(r.target) || 0));
        badgeEl.className = 'st-risk-badge ' + (ok ? 'lvl-ok' : 'lvl-med');
        badgeEl.textContent = isRaw ? formatNumberID(val) : formatPercentID(val);
    }
}

function updateSmartRow(toolId, bucket, idx, field, val, isNum) {
    var st = getToolData(toolId);
    var arr = bucket ? st[bucket] : st.rows;
    if (!arr || !arr[idx]) return;
    arr[idx][field] = isNum ? (parseFloat(val) || 0) : val;
    updateSmartRowBadgeOnly(toolId, bucket, idx);
    renderSmartToolSummaryAndBadge();
    triggerLiveSmartToolPreview();
}

function toggleSmartCheck(toolId, idx, cIdx, checked) {
    var st = getToolData(toolId);
    if (!st.rows || !st.rows[idx]) return;
    if (!st.rows[idx].checks) st.rows[idx].checks = [];
    st.rows[idx].checks[cIdx] = !!checked;
    renderSmartToolUI();
    triggerLiveSmartToolPreview();
}

function addSmartRow(toolId, bucket) {
    var def = SMART_TOOLS_DEF[toolId];
    var st = getToolData(toolId);
    var arr = bucket ? st[bucket] : st.rows;
    if (!def || !arr) return;

    if (def.type === 'usg') arr.push({ masalah: 'Masalah baru...', target: 100, capaian: 75, u: 4, s: 4, g: 4, ket: '' });
    else if (def.type === 'skm') arr.push({ kode: 'U' + (arr.length + 1), unsur: 'Unsur tambahan', nrr: 3.5, resp: 150 });
    else if (def.type === 'checklist') arr.push({ nama: 'Dokumen baru', unit: 'Unit', checks: def.checkItems.map(function () { return true; }), catatan: '' });
    else if (def.type === 'kepegawaian') arr.push({ nama: 'Nama Pegawai', profesi: 'Nakes', sipExp: '2028-12-31', checks: def.checkItems.map(function () { return true; }) });
    else if (def.type === 'etik') arr.push({ kode: 'ETIK-0' + (arr.length + 1) + ' (Anonim)', kasus: '', pihak: '', dukungan: '', hari: 1, status: 'Terselesaikan' });
    else if (def.type === 'abk') arr.push({ profesi: 'Jenis Tenaga', butuh: 2, ada: 2, kredensial: 2, ket: '' });
    else if (def.type === 'survey_dim') arr.push({ dimensi: 'Dimensi Baru', positif: 40, total: 50, ket: '' });
    else if (def.type === 'orientasi') arr.push({ nama: 'Nama Peserta', status: 'Pegawai Baru', unit: 'Unit', pre: 60, post: 85 });
    else if (def.type === 'hra') arr.push({ area: 'Area/Unit', bahaya: 'Potensi bahaya kerja', l: 2, s: 3, kontrol: 'APD & SOP' });
    else if (def.type === 'b3') arr.push({ jenis: 'Jenis Limbah B3', awal: 0, timbul: 5, angkut: 5, manifest: '', ket: '' });
    else if (def.type === 'hva') arr.push({ ancaman: 'Ancaman Bencana Baru', prob: 1, manusia: 2, properti: 2, bisnis: 1, siap: 1, rInt: 1, rEks: 1 });
    else if (def.type === 'ckg') arr.push({ kelompok: 'Desa / Kelompok Baru', sasaran: 200, periksa: 160, risiko: 30, intervensi: 28 });
    else if (def.type === 'ppn') arr.push({ program: 'PPN', indikator: 'Indikator Baru', num: 90, den: 100, target: 90, mode: 'gte', ket: '' });
    else if (def.type === 'inm') arr.push({ kat: 'IMPEL', nama: 'Indikator Mutu Unit Baru', num: 95, den: 100, target: 100, valSampel: 20, valCocok: 19 });
    else if (def.type === 'fmea') arr.push({ proses: 'Proses Kritis', modus: 'Modus kegagalan', s1: 7, o1: 4, d1: 4, redesain: 'Tindakan redesain', s2: 7, o2: 2, d2: 2 });
    else if (def.type === 'ikp_budaya') {
        if (bucket === 'ikp') arr.push({ kode: 'IKP-0' + (arr.length + 1) + ' (Anonim)', jenis: 'KNC', unit: 'Unit', uraian: '', dampak: 1, prob: 2 });
        else arr.push({ dimensi: 'Dimensi Budaya KP', positif: 40, total: 50, ket: '' });
    } else if (def.type === 'ppi_icra') {
        if (bucket === 'icra') arr.push({ risiko: 'Risiko Infeksi Baru', p: 3, d: 3, s: 2, strategi: 'Mitigasi PPI' });
        else if (bucket === 'konstruksi') arr.push({ pekerjaan: 'Pekerjaan Renovasi', tipe: 'B', kelompok: 'Sedang', mitigasi: 'Pengendalian debu' });
        else arr.push({ lokasi: 'Desa / Unit', populasi: 200, kasus: 10, meninggal: 0, kriteria: 'Peningkatan >=2x' });
    } else {
        arr.push({ nama: 'Indikator Baru', num: 90, den: 100, target: 90, mode: 'gte', ket: '' });
    }

    renderSmartToolUI();
    triggerLiveSmartToolPreview();
}

function removeSmartRow(toolId, bucket, idx) {
    var st = getToolData(toolId);
    var arr = bucket ? st[bucket] : st.rows;
    if (!arr) return;
    arr.splice(idx, 1);
    renderSmartToolUI();
    triggerLiveSmartToolPreview();
}

// ==========================================================================
// EKSPOR TABEL UTAMA, RINGKASAN & AUTO-DETEKSI GAP KE RTL/TL
// ==========================================================================

function buildSmartToolExport(toolId) {
    var id = toolId || activeSmartToolId;
    var def = SMART_TOOLS_DEF[id];
    if (!def) return null;
    var st = getToolData(id);
    var cols = [], rows = [], summary = '', badge = 'Live';

    if (def.type === 'usg') {
        cols = ['No', 'Permasalahan', 'Target (%)', 'Capaian (%)', 'Gap (%)', 'U+S+G', 'Peringkat & Keterangan'];
        var sorted = (st.rows || []).map(function (r) {
            var gap = Math.round(((Number(r.target) || 0) - (Number(r.capaian) || 0)) * 10) / 10;
            var tot = (Number(r.u) || 0) + (Number(r.s) || 0) + (Number(r.g) || 0);
            return { r: r, gap: gap, tot: tot };
        }).sort(function (a, b) { return b.tot - a.tot; });
        rows = sorted.map(function (it, idx) {
            return [String(idx + 1), it.r.masalah, formatNumberID(it.r.target) + '%', formatNumberID(it.r.capaian) + '%', formatNumberID(it.gap) + '%', it.r.u + '+' + it.r.s + '+' + it.r.g + ' = ' + it.tot, 'Prioritas ' + (idx + 1) + (it.r.ket ? (' — ' + it.r.ket) : '')];
        });
        summary = sorted.length ? ('Prioritas Utama USG (#1): "' + sorted[0].r.masalah + '" (Skor USG ' + sorted[0].tot + '/15, Gap ' + formatNumberID(sorted[0].gap) + '%).') : 'Belum ada data USG.';
        badge = sorted.length ? ('Top USG: ' + sorted[0].tot + '/15') : '0 Item';
    }
    else if (def.type === 'skm') {
        cols = ['Kode', 'Unsur Pelayanan (PermenPANRB 14/2017)', 'Responden', 'NRR Unsur', 'NRR Tertimbang', 'Kategori'];
        var sumTert = 0, ranked = [];
        rows = (st.rows || []).map(function (r) {
            var nrr = Number(r.nrr) || 0;
            var tert = nrr * (1 / Math.max(1, st.rows.length));
            sumTert += tert;
            ranked.push({ label: r.kode + ' (' + r.unsur + ')', nrr: nrr });
            var kat = nrr >= 3.53 ? 'Sangat Baik' : (nrr >= 3.06 ? 'Baik' : (nrr >= 2.6 ? 'Kurang Baik' : 'Tidak Baik'));
            return [r.kode, r.unsur, String(r.resp || 0), nrr.toFixed(2).replace('.', ','), tert.toFixed(3).replace('.', ','), kat];
        });
        var ikm = sumTert * 25;
        var mutu = ikm >= 88.31 ? 'A (Sangat Baik)' : (ikm >= 76.61 ? 'B (Baik)' : (ikm >= 65 ? 'C (Kurang Baik)' : 'D (Tidak Baik)'));
        ranked.sort(function (a, b) { return a.nrr - b.nrr; });
        var lowest = ranked.slice(0, 2).map(function (x) { return x.label + ' [' + x.nrr.toFixed(2) + ']'; }).join(' & ');
        rows.push({ rowClass: 'summary-total-row', cells: [{ text: 'TOTAL NILAI INDEKS KEPUASAN MASYARAKAT (IKM)', colSpan: 4, style: 'text-align:right;' }, { text: sumTert.toFixed(3).replace('.', ','), className: 'cell-center' }, { text: ikm.toFixed(2).replace('.', ',') + ' — ' + mutu, className: 'cell-center' }] });
        summary = 'Nilai IKM = ' + ikm.toFixed(2).replace('.', ',') + ' — Mutu Pelayanan ' + mutu + '. Dua unsur terendah prioritas perbaikan: ' + (lowest || '-') + '.';
        badge = 'IKM: ' + ikm.toFixed(1).replace('.', ',');
    }
    else if (def.type === 'checklist') {
        cols = ['No', 'Jenis Dokumen / Objek', 'Unit', 'Item Terpenuhi', 'Kelengkapan (%)', 'Status', 'Catatan'];
        var totPct = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var totalC = def.checkItems.length;
            var okC = (r.checks || []).filter(Boolean).length;
            var pct = totalC > 0 ? (okC / totalC) * 100 : 0;
            totPct += pct;
            return [String(idx + 1), r.nama, r.unit, okC + '/' + totalC, formatPercentID(pct), pct === 100 ? 'Lengkap' : 'Belum Lengkap', r.catatan || ''];
        });
        var avg = rows.length ? (totPct / rows.length) : 0;
        summary = 'Rata-rata kepatuhan pengendalian dokumen & arsip (JDIH): ' + formatPercentID(avg) + ' pada ' + rows.length + ' kelompok dokumen.';
        badge = formatPercentID(avg);
    }
    else if (def.type === 'kepegawaian') {
        cols = ['No', 'Nama Pegawai', 'Profesi', '10 Item Wajib', 'Kelengkapan (%)', 'Habis SIP', 'Status Peringatan STR/SIP'];
        var sumP = 0, warnCount = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var ok = (r.checks || []).filter(Boolean).length;
            var pct = (ok / 10) * 100;
            sumP += pct;
            var days = calcDaysUntilISO(r.sipExp);
            var warnTxt = 'Aktif Aman';
            if (days !== null && days < 0) { warnTxt = 'KEDALUWARSA (' + Math.abs(days) + ' hr lalu)'; warnCount++; }
            else if (days !== null && days <= 180) { warnTxt = 'PERINGATAN DINI (' + days + ' hr lagi)'; warnCount++; }
            else if (days !== null && days <= 365) { warnTxt = 'Siapkan Perpanjangan (' + days + ' hr)'; }
            return [String(idx + 1), r.nama, r.profesi, ok + '/10', formatPercentID(pct), r.sipExp || '-', warnTxt];
        });
        var avgK = rows.length ? (sumP / rows.length) : 0;
        summary = 'Rata-rata kelengkapan 10 komponen file kepegawaian: ' + formatPercentID(avgK) + '. Peringatan dini SIP (<180 hari/ED): ' + warnCount + ' pegawai.';
        badge = warnCount > 0 ? (warnCount + ' Peringatan SIP') : ('Lengkap ' + formatPercentID(avgK));
    }
    else if (def.type === 'etik') {
        cols = ['No', 'Kode Kasus (Anonim)', 'Uraian Dilema Etik', 'Pihak Terlibat', 'Dukungan Pimpinan', 'Respon', 'Status'];
        rows = (st.rows || []).map(function (r, idx) {
            return [String(idx + 1), r.kode, r.kasus, r.pihak, r.dukungan, String(r.hari || 0) + ' Hr', r.status];
        });
        summary = 'Total ' + rows.length + ' kasus dilema etik terdokumentasi anonim dan ditindaklanjuti sesuai prosedur dengan dukungan pimpinan.';
        badge = rows.length + ' Kasus';
    }
    else if (def.type === 'abk') {
        cols = ['No', 'Profesi / Jabatan', 'Butuh ABK', 'Tersedia', 'Kesenjangan', 'Ber-SPK/RKK', 'Keterangan / Usulan'];
        var sumB = 0, sumA = 0, sumK = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var b = Number(r.butuh) || 0, a = Number(r.ada) || 0, k = Number(r.kredensial) || 0;
            sumB += b; sumA += a; sumK += k;
            var gap = a - b;
            return [String(idx + 1), r.profesi, String(b), String(a), (gap > 0 ? '+' : '') + gap, k + '/' + a + ' (' + formatPercentID(a > 0 ? (k / a) * 100 : 0) + ')', r.ket || ''];
        });
        var gapTot = sumA - sumB, kredPct = sumA > 0 ? (sumK / sumA) * 100 : 0;
        rows.push({ rowClass: 'summary-total-row', cells: [{ text: 'TOTAL SDM & KREDENSIAL', colSpan: 2, style: 'text-align:right;' }, { text: String(sumB), className: 'cell-center' }, { text: String(sumA), className: 'cell-center' }, { text: (gapTot > 0 ? '+' : '') + gapTot, className: 'cell-center' }, { text: formatPercentID(kredPct), className: 'cell-center' }, { text: '' }] });
        summary = 'Total SDM Tersedia ' + sumA + ' vs Kebutuhan ABK ' + sumB + ' (Kesenjangan: ' + (gapTot >= 0 ? '+' : '') + gapTot + '). Cakupan Kredensial SPK/RKK: ' + formatPercentID(kredPct) + '.';
        badge = 'Gap: ' + gapTot + ' | Kred: ' + formatPercentID(kredPct);
    }
    else if (def.type === 'survey_dim') {
        cols = ['No', 'Dimensi Survei', 'Positif', 'Responden', 'Skor (%)', 'Kategori', 'Catatan'];
        var sumPct = 0, lowArr = [];
        rows = (st.rows || []).map(function (r, idx) {
            var tot = Math.max(1, Number(r.total) || 1);
            var pct = ((Number(r.positif) || 0) / tot) * 100;
            sumPct += pct;
            lowArr.push({ name: r.dimensi, pct: pct });
            return [String(idx + 1), r.dimensi, String(r.positif || 0), String(r.total || 0), formatPercentID(pct), pct >= (def.targetPct || 80) ? 'Baik / Kuat' : 'Perlu Perbaikan', r.ket || ''];
        });
        var avgS = rows.length ? (sumPct / rows.length) : 0;
        lowArr.sort(function (a, b) { return a.pct - b.pct; });
        summary = 'Rata-rata skor survei: ' + formatPercentID(avgS) + ' (Target >= ' + (def.targetPct || 80) + '%). Dimensi prioritas perbaikan: ' + (lowArr[0] ? (lowArr[0].name + ' [' + formatPercentID(lowArr[0].pct) + ']') : '-') + '.';
        badge = 'Skor: ' + formatPercentID(avgS);
    }
    else if (def.type === 'orientasi') {
        cols = ['No', 'Nama Peserta', 'Status', 'Unit Penugasan', 'Pre-Test', 'Post-Test', 'Kenaikan', 'Kelulusan'];
        var lulus = 0, sumGain = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var pre = Number(r.pre) || 0, post = Number(r.post) || 0, gain = post - pre;
            sumGain += gain;
            if (post >= 75) lulus++;
            return [String(idx + 1), r.nama, r.status, r.unit, String(pre), String(post), (gain >= 0 ? '+' : '') + gain, post >= 75 ? 'Lulus' : 'Remedial OJT'];
        });
        summary = 'Kelulusan orientasi: ' + lulus + '/' + rows.length + ' peserta (' + formatPercentID(rows.length ? (lulus / rows.length) * 100 : 0) + ') dengan rata-rata kenaikan +' + formatNumberID(rows.length ? (sumGain / rows.length) : 0) + ' poin.';
        badge = lulus + '/' + rows.length + ' Lulus';
    }
    else if (def.type === 'hra') {
        cols = ['No', 'Area / Aktivitas Kerja', 'Potensi Bahaya K3', 'L', 'S', 'Tingkat Risiko', 'Hierarki Pengendalian'];
        var highCount = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var hr = calcHraRisk(r.l, r.s);
            if (hr.score >= 10) highCount++;
            return [String(idx + 1), r.area, r.bahaya, String(r.l), String(r.s), hr.score + ' (' + hr.label + ')', r.kontrol || ''];
        });
        summary = 'Hasil HRA K3 mengidentifikasi ' + rows.length + ' potensi bahaya kerja dengan ' + highCount + ' risiko kategori Tinggi/Ekstrem yang wajib pengendalian prioritas.';
        badge = highCount + ' Risiko Tinggi';
    }
    else if (def.type === 'b3') {
        cols = ['No', 'Kategori Limbah B3', 'Awal (kg)', 'Timbulan (kg)', 'Diangkut (kg)', 'Sisa (kg)', 'Manifest & Keterangan'];
        var tTimbul = 0, tAngkut = 0, tSisa = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var aw = Number(r.awal) || 0, tb = Number(r.timbul) || 0, ag = Number(r.angkut) || 0;
            var sisa = Math.round((aw + tb - ag) * 100) / 100;
            tTimbul += tb; tAngkut += ag; tSisa += sisa;
            return [String(idx + 1), r.jenis, formatNumberID(aw), formatNumberID(tb), formatNumberID(ag), formatNumberID(sisa), (r.manifest ? r.manifest + ' — ' : '') + (r.ket || '')];
        });
        rows.push({ rowClass: 'summary-total-row', cells: [{ text: 'NERACA TOTAL LIMBAH B3', colSpan: 3, style: 'text-align:right;' }, { text: formatNumberID(tTimbul), className: 'cell-center' }, { text: formatNumberID(tAngkut), className: 'cell-center' }, { text: formatNumberID(tSisa), className: 'cell-center' }, { text: 'Tercatat Festronik KLHK' }] });
        summary = 'Total timbulan Limbah B3 ' + formatNumberID(tTimbul) + ' kg, diangkut pihak ketiga ' + formatNumberID(tAngkut) + ' kg, sisa TPS ' + formatNumberID(tSisa) + ' kg.';
        badge = 'Sisa TPS: ' + formatNumberID(tSisa) + ' kg';
    }
    else if (def.type === 'hva') {
        cols = ['No', 'Ancaman Bencana (HVA)', 'Prob (0-3)', 'Dampak (0-9)', 'Kesiapan (0-9)', 'Skor HVA (%)', 'Prioritas & Kategori'];
        var sHva = (st.rows || []).map(function (r) { return { r: r, res: calcHvaScore(r) }; })
            .sort(function (a, b) { return b.res.pct - a.res.pct; });
        rows = sHva.map(function (it, idx) {
            return [String(idx + 1), it.r.ancaman, String(it.r.prob), String(it.res.impact), String(it.res.prep), formatPercentID(it.res.pct), 'Prioritas ' + (idx + 1) + ' (' + it.res.level + ')'];
        });
        summary = sHva.length ? ('Ancaman HVA Prioritas #1: "' + sHva[0].r.ancaman + '" dengan Skor Risiko ' + formatPercentID(sHva[0].res.pct) + ' (' + sHva[0].res.level + ').') : 'Belum ada data HVA.';
        badge = sHva.length ? ('Top HVA: ' + formatPercentID(sHva[0].res.pct)) : '0 Item';
    }
    else if (def.type === 'ckg') {
        cols = ['No', 'Siklus Hidup / Desa (CKG)', 'Sasaran', 'Diperiksa', 'Cakupan (%)', 'Temuan Risiko (%)', 'Intervensi Lanjut (%)'];
        var sSas = 0, sPer = 0, sRis = 0, sInt = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var sas = Number(r.sasaran) || 0, per = Number(r.periksa) || 0, ris = Number(r.risiko) || 0, itv = Number(r.intervensi) || 0;
            sSas += sas; sPer += per; sRis += ris; sInt += itv;
            var cak = sas > 0 ? (per / sas) * 100 : 0;
            var prev = per > 0 ? (ris / per) * 100 : 0;
            var itvPct = ris > 0 ? (itv / ris) * 100 : 100;
            return [String(idx + 1), r.kelompok, formatNumberID(sas), formatNumberID(per), formatPercentID(cak), formatNumberID(ris) + ' (' + formatPercentID(prev) + ')', formatNumberID(itv) + ' (' + formatPercentID(itvPct) + ')'];
        });
        var totCak = sSas > 0 ? (sPer / sSas) * 100 : 0, totItv = sRis > 0 ? (sInt / sRis) * 100 : 100;
        rows.push({ rowClass: 'summary-total-row', cells: [{ text: 'TOTAL PROGRAM CKG (PENGGANTI PIS-PK)', colSpan: 2, style: 'text-align:right;' }, { text: formatNumberID(sSas), className: 'cell-center' }, { text: formatNumberID(sPer), className: 'cell-center' }, { text: formatPercentID(totCak), className: 'cell-center' }, { text: formatNumberID(sRis), className: 'cell-center' }, { text: formatPercentID(totItv), className: 'cell-center' }] });
        summary = 'Cakupan skrining CKG gabungan ' + formatPercentID(totCak) + ' (' + formatNumberID(sPer) + '/' + formatNumberID(sSas) + '); ditemukan ' + formatNumberID(sRis) + ' sasaran berisiko dengan tingkat intervensi lanjut ' + formatPercentID(totItv) + '.';
        badge = 'CKG: ' + formatPercentID(totCak);
    }
    else if (def.type === 'inm') {
        cols = ['No', 'Kat.', 'Nama Indikator Mutu', 'Num / Den', 'Capaian', 'Target', 'Validasi (>=90%)', 'Status'];
        var okInm = 0, validOk = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var pct = (Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0;
            var vPct = (Number(r.valSampel) || 0) > 0 ? ((Number(r.valCocok) || 0) / (Number(r.valSampel) || 1)) * 100 : 100;
            var capOk = pct >= (Number(r.target) || 0);
            if (capOk) okInm++;
            if (vPct >= 90) validOk++;
            return [String(idx + 1), r.kat, r.nama, r.num + ' / ' + r.den, formatPercentID(pct), '>= ' + r.target + '%', formatPercentID(vPct) + (vPct >= 90 ? ' (Sahih)' : ' (Ulang)'), capOk ? 'Tercapai' : 'Wajib PDSA'];
        });
        summary = okInm + '/' + rows.length + ' indikator mutu (INM/IMPP/IMPEL) mencapai target; ' + validOk + '/' + rows.length + ' indikator tervalidasi sahih (>= 90%).';
        badge = okInm + '/' + rows.length + ' Target';
    }
    else if (def.type === 'fmea') {
        cols = ['No', 'Proses Kritis & Modus Kegagalan', 'RPN Awal', 'Tindakan Redesain Proses', 'RPN Akhir', 'Penurunan RPN'];
        var sumDrop = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var rpn1 = (Number(r.s1) || 1) * (Number(r.o1) || 1) * (Number(r.d1) || 1);
            var rpn2 = (Number(r.s2) || 1) * (Number(r.o2) || 1) * (Number(r.d2) || 1);
            var drop = rpn1 > 0 ? ((rpn1 - rpn2) / rpn1) * 100 : 0;
            sumDrop += drop;
            return [String(idx + 1), r.proses + ' — ' + r.modus, r.s1 + 'x' + r.o1 + 'x' + r.d1 + ' = ' + rpn1, r.redesain, r.s2 + 'x' + r.o2 + 'x' + r.d2 + ' = ' + rpn2, formatPercentID(drop)];
        });
        var avgDrop = rows.length ? (sumDrop / rows.length) : 0;
        summary = 'Analisis FMEA pada ' + rows.length + ' modus kegagalan kritis menghasilkan rata-rata penurunan RPN sebesar ' + formatPercentID(avgDrop) + ' pasca redesain proses.';
        badge = 'Turun ' + formatPercentID(avgDrop);
    }
    else if (def.type === 'ikp_budaya') {
        var tab = smartToolSubTabStore[id] || 'ikp';
        if (tab === 'ikp') {
            cols = ['No', 'Kode (Anonim)', 'Jenis & Unit', 'Kronologi Singkat', 'Grading Risiko', 'Investigasi Wajib & KNKP'];
            var rcaCount = 0;
            rows = (st.ikp || []).map(function (r, idx) {
                var g = calcIkpGrading(r.jenis, r.dampak, r.prob);
                if (g.investigasi.indexOf('RCA') >= 0) rcaCount++;
                return [String(idx + 1), r.kode, r.jenis + ' (' + r.unit + ')', r.uraian, g.band, g.investigasi + ' | ' + g.knkp];
            });
            summary = 'Total ' + rows.length + ' insiden tercatat anonim (SP2KPP); ' + rcaCount + ' insiden memerlukan RCA Komprehensif (<= 45 hari) & sisanya Investigasi Sederhana.';
            badge = rows.length + ' IKP (' + rcaCount + ' RCA)';
        } else {
            cols = ['No', 'Dimensi Survei Budaya Keselamatan Pasien', 'Positif', 'Resp.', 'Skor (%)', 'Kategori', 'Catatan'];
            var sumB = 0;
            rows = (st.budaya || []).map(function (r, idx) {
                var pct = (Number(r.total) || 0) > 0 ? ((Number(r.positif) || 0) / (Number(r.total) || 1)) * 100 : 0;
                sumB += pct;
                return [String(idx + 1), r.dimensi, String(r.positif), String(r.total), formatPercentID(pct), pct >= 75 ? 'Budaya Kuat' : 'Perlu Penguatan', r.ket || ''];
            });
            var avgB = rows.length ? (sumB / rows.length) : 0;
            summary = 'Rata-rata respon positif Survei Budaya Keselamatan Pasien: ' + formatPercentID(avgB) + ' (Target budaya kuat >= 75%).';
            badge = 'Budaya: ' + formatPercentID(avgB);
        }
    }
    else if (def.type === 'ppi_icra') {
        var tabP = smartToolSubTabStore[id] || 'icra';
        if (tabP === 'icra') {
            cols = ['No', 'Risiko Infeksi (ICRA Program PPI)', 'P', 'D', 'S', 'Skor', 'Prioritas & Strategi Mitigasi'];
            var sIcra = (st.icra || []).map(function (r) { return { r: r, sc: (Number(r.p) || 1) * (Number(r.d) || 1) * (Number(r.s) || 1) }; })
                .sort(function (a, b) { return b.sc - a.sc; });
            rows = sIcra.map(function (it, idx) {
                return [String(idx + 1), it.r.risiko, String(it.r.p), String(it.r.d), String(it.r.s), String(it.sc), 'Prioritas ' + (idx + 1) + ' — ' + (it.r.strategi || '')];
            });
            summary = sIcra.length ? ('Risiko Infeksi ICRA Prioritas #1: "' + sIcra[0].r.risiko + '" (Skor ' + sIcra[0].sc + '/125).') : 'Belum ada data ICRA.';
            badge = sIcra.length ? ('Top ICRA: ' + sIcra[0].sc) : '0 Item';
        } else if (tabP === 'konstruksi') {
            cols = ['No', 'Pekerjaan Konstruksi / Renovasi', 'Tipe', 'Risiko Pasien', 'Kelas Kewaspadaan', 'Mitigasi ICRA Konstruksi'];
            rows = (st.konstruksi || []).map(function (r, idx) {
                return [String(idx + 1), r.pekerjaan, 'Tipe ' + r.tipe, r.kelompok, calcIcraConstructionClass(r.tipe, r.kelompok), r.mitigasi || ''];
            });
            summary = 'Evaluasi ICRA Konstruksi mencakup ' + rows.length + ' pekerjaan renovasi dengan penetapan otomatis Kelas Kewaspadaan I–IV.';
            badge = rows.length + ' Renovasi';
        } else {
            cols = ['No', 'Lokasi / Kejadian Outbreak', 'Populasi', 'Kasus', 'Meninggal', 'Attack Rate', 'CFR', 'Kriteria'];
            rows = (st.klb || []).map(function (r, idx) {
                var ar = (Number(r.populasi) || 0) > 0 ? ((Number(r.kasus) || 0) / (Number(r.populasi) || 1)) * 100 : 0;
                var cfr = (Number(r.kasus) || 0) > 0 ? ((Number(r.meninggal) || 0) / (Number(r.kasus) || 1)) * 100 : 0;
                return [String(idx + 1), r.lokasi, String(r.populasi), String(r.kasus), String(r.meninggal), formatPercentID(ar), formatPercentID(cfr), r.kriteria || ''];
            });
            summary = 'Perhitungan epidemiologi Outbreak/KLB selesai untuk ' + rows.length + ' lokasi/klaster kejadian (Attack Rate & CFR terhitung otomatis).';
            badge = rows.length + ' Klaster KLB';
        }
    }
    else {
        var isPpn = (def.type === 'ppn');
        cols = isPpn
            ? ['No', 'Program PPN', 'Indikator Kinerja', 'Num / Den', 'Capaian', 'Target', 'Status & Keterangan']
            : ['No', 'Indikator / Komponen Audit', 'Num / Den', 'Capaian', 'Target', 'Status', 'Keterangan'];
        var okR = 0;
        rows = (st.rows || []).map(function (r, idx) {
            var isRawLte = (r.mode === 'lte_raw');
            var val = isRawLte ? (Number(r.num) || 0) : ((Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0);
            var ok = (r.mode === 'lte' || isRawLte) ? (val <= (Number(r.target) || 0)) : (val >= (Number(r.target) || 0));
            if (ok) okR++;
            var capStr = isRawLte ? formatNumberID(val) : formatPercentID(val);
            var tgtStr = ((r.mode === 'lte' || isRawLte) ? '≤ ' : '≥ ') + r.target + (isRawLte ? '' : '%');
            var stTxt = ok ? 'Tercapai' : 'Belum Tercapai';
            return isPpn
                ? [String(idx + 1), r.program || '', r.indikator || '', r.num + ' / ' + r.den, capStr, tgtStr, stTxt + (r.ket ? (' — ' + r.ket) : '')]
                : [String(idx + 1), r.nama || '', isRawLte ? String(r.num) : (r.num + ' / ' + r.den), capStr, tgtStr, stTxt, r.ket || ''];
        });
        summary = okR + ' dari ' + rows.length + ' indikator memenuhi standar (' + formatPercentID(rows.length ? (okR / rows.length) * 100 : 0) + ').';
        badge = okR + '/' + rows.length + ' Memenuhi';
    }

    return {
        toolId: id,
        toolName: def.name,
        title: def.tableTitle,
        summary: summary,
        badge: badge,
        cols: cols,
        rows: rows
    };
}

function getActiveSmartToolExportData() {
    return buildSmartToolExport(activeSmartToolId);
}

// AUTO-DETEKSI GAP / TEMUAN MERAH DARI TABEL UTAMA UNTUK DITARIK KE RTL & TL
function extractGapsFromActiveSmartTool() {
    var id = activeSmartToolId;
    var def = SMART_TOOLS_DEF[id];
    var lap = getActiveLap();
    var pjDef = lap.penyusun || 'Penanggung Jawab Terkait';
    if (!def) return [];
    var st = getToolData(id);
    var gaps = [];

    function pushGap(masalah, akar, rtl, tl) {
        gaps.push({
            masalah: masalah,
            akarMasalah: akar || 'Analisis akar masalah (5 Whys) berdasarkan temuan lapangan',
            rtl: rtl || 'Susun tindakan perbaikan terukur pada siklus berikutnya',
            realisasiTL: tl || 'Dalam tahap pelaksanaan / koordinasi unit terkait',
            pj: pjDef,
            targetWaktu: 'Bulan berikutnya'
        });
    }

    if (def.type === 'ckg') {
        (st.rows || []).forEach(function (r) {
            var cak = (Number(r.sasaran) || 0) > 0 ? ((Number(r.periksa) || 0) / (Number(r.sasaran) || 1)) * 100 : 0;
            if (cak < 80) pushGap('Cakupan CKG ' + r.kelompok + ' baru ' + formatPercentID(cak) + ' (< 80%)', 'Keterbatasan akses waktu sasaran & jangkauan sosialisasi', 'Selenggarakan CKG jemput bola & optimalkan kader Posyandu/Pustu');
            var itv = (Number(r.risiko) || 0) > 0 ? ((Number(r.intervensi) || 0) / (Number(r.risiko) || 1)) * 100 : 100;
            if (itv < 90) pushGap('Intervensi lanjut CKG ' + r.kelompok + ' baru ' + formatPercentID(itv) + ' (< 90%)', 'Sasaran berisiko belum rutin kontrol ke UKP/Pandu PTM', 'Kunjungan rumah pengingat oleh kader/perawat Pustu berdasarkan daftar by-name');
        });
    } else if (def.type === 'skm') {
        var ranked = (st.rows || []).slice().sort(function (a, b) { return (Number(a.nrr) || 0) - (Number(b.nrr) || 0); });
        ranked.slice(0, 2).forEach(function (r) {
            pushGap('Unsur SKM terendah: ' + r.kode + ' ' + r.unsur + ' (NRR ' + (Number(r.nrr) || 0).toFixed(2) + ')', 'Hambatan kecepatan/kenyamanan layanan pada unsur ' + r.unsur, 'Lakukan perbaikan alur/sarpras spesifik pada unsur ' + r.unsur + ' dan publikasikan perbaikannya');
        });
    } else if (def.type === 'inm') {
        (st.rows || []).forEach(function (r) {
            var pct = (Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0;
            var vPct = (Number(r.valSampel) || 0) > 0 ? ((Number(r.valCocok) || 0) / (Number(r.valSampel) || 1)) * 100 : 100;
            if (pct < (Number(r.target) || 0)) pushGap(r.kat + ' ' + r.nama + ' mencapai ' + formatPercentID(pct) + ' (< target ' + r.target + '%)', 'Kepatuhan pelaksana belum merata pada seluruh jam layanan', 'Jalankan uji coba PDSA 1 bulan & audit rutin champion unit');
            if (vPct < 90) pushGap('Validasi data ' + r.nama + ' baru ' + formatPercentID(vPct) + ' (< 90% sahih)', 'Perbedaan pemahaman definisi operasional pengumpul data', 'Lakukan kalibrasi persepsi definisi operasional & validasi ulang');
        });
    } else if (def.type === 'hva') {
        (st.rows || []).map(function (r) { return { r: r, res: calcHvaScore(r) }; })
            .filter(function (x) { return x.res.pct >= 25; })
            .sort(function (a, b) { return b.res.pct - a.res.pct; })
            .slice(0, 3)
            .forEach(function (x) {
                pushGap('Risiko Bencana HVA ' + x.res.level + ': ' + x.r.ancaman + ' (' + formatPercentID(x.res.pct) + ')', 'Tingginya kerentanan & kebutuhan penguatan kesiapsiagaan tim', 'Laksanakan simulasi, inspeksi proteksi & pembaruan SOP kedaruratan untuk ' + x.r.ancaman);
            });
    } else if (def.type === 'hra') {
        (st.rows || []).forEach(function (r) {
            var hr = calcHraRisk(r.l, r.s);
            if (hr.score >= 10) pushGap('Risiko K3 ' + hr.label + ' di ' + r.area + ': ' + r.bahaya + ' (Skor ' + hr.score + ')', 'Paparan bahaya kerja tinggi saat tindakan operasional', 'Terapkan pengendalian prioritas: ' + (r.kontrol || 'Eliminasi/Rekayasa/APD'));
        });
    } else if (def.type === 'kepegawaian') {
        (st.rows || []).forEach(function (r) {
            var ok = (r.checks || []).filter(Boolean).length;
            var days = calcDaysUntilISO(r.sipExp);
            if (ok < 10) pushGap('File kepegawaian ' + r.nama + ' baru lengkap ' + ok + '/10 komponen', 'Sebagian dokumen evaluasi diklat/sertifikat belum diserahkan ke TU', 'Minta pemutakhiran berkas kurang dalam 14 hari kerja & arsipkan digital');
            if (days !== null && days <= 180) pushGap('Peringatan Dini SIP ' + r.nama + ' (' + (days < 0 ? 'Sudah ED' : ('sisa ' + days + ' hari')) + ')', 'Masa berlaku SIP mendekati/melewati batas', 'Pendampingan segera pemenuhan SKP Plataran Sehat & pengajuan SIP ke DPMPTSP/Dinkes');
        });
    } else if (def.type === 'checklist') {
        (st.rows || []).forEach(function (r) {
            var ok = (r.checks || []).filter(Boolean).length;
            if (ok < def.checkItems.length) pushGap('Pengendalian dokumen ' + r.nama + ' (' + r.unit + ') baru terpenuhi ' + ok + '/' + def.checkItems.length + ' syarat', r.catatan || 'Pembaruan daftar eksternal/distribusi belum menyeluruh', 'Lengkapi item pengendalian yang kurang & verifikasi ulang melalui JDIH');
        });
    } else if (def.type === 'abk') {
        (st.rows || []).forEach(function (r) {
            var gap = (Number(r.ada) || 0) - (Number(r.butuh) || 0);
            if (gap < 0) pushGap('Kekurangan tenaga ' + r.profesi + ' sebanyak ' + Math.abs(gap) + ' orang (Tersedia ' + r.ada + ' vs ABK ' + r.butuh + ')', 'Formasi SDM belum sebanding dengan beban kerja layanan ILP', r.ket || 'Ajukan usulan pemenuhan SDM berbasis ABK ke Dinkes/BLUD');
        });
    } else if (def.type === 'survey_dim') {
        (st.rows || []).forEach(function (r) {
            var pct = (Number(r.total) || 0) > 0 ? ((Number(r.positif) || 0) / (Number(r.total) || 1)) * 100 : 0;
            if (pct < (def.targetPct || 80)) pushGap('Dimensi "' + r.dimensi + '" di bawah target (' + formatPercentID(pct) + ' < ' + (def.targetPct || 80) + '%)', r.ket || 'Masih terdapat hambatan persepsi/lingkungan kerja', 'Susun program penguatan khusus pada dimensi ' + r.dimensi);
        });
    } else if (def.type === 'orientasi') {
        (st.rows || []).forEach(function (r) {
            if ((Number(r.post) || 0) < 75) pushGap('Peserta orientasi ' + r.nama + ' (' + r.unit + ') nilai Post-Test ' + r.post + ' (< 75)', 'Pemahaman SOP/PPK unit belum optimal', 'Laksanakan pendampingan ulang (Remedial OJT) oleh pembimbing unit');
        });
    } else if (def.type === 'usg') {
        (st.rows || []).slice(0, 3).forEach(function (r) {
            pushGap('Masalah Prioritas USG: ' + r.masalah + ' (Capaian ' + r.capaian + '% vs Target ' + r.target + '%)', 'Kesenjangan sumber daya/metode pelaksanaan', r.ket || 'Integrasikan kegiatan pemecahan masalah ke dalam RUK/RPK');
        });
    } else if (def.type === 'fmea') {
        (st.rows || []).forEach(function (r) {
            var rpn1 = (Number(r.s1) || 1) * (Number(r.o1) || 1) * (Number(r.d1) || 1);
            var rpn2 = (Number(r.s2) || 1) * (Number(r.o2) || 1) * (Number(r.d2) || 1);
            pushGap('Modus Kegagalan FMEA: ' + r.proses + ' — ' + r.modus + ' (RPN Awal ' + rpn1 + ')', 'Titik rawan kegagalan pada alur proses berisiko tinggi', r.redesain || 'Terapkan redesain proses & pantau penurunan RPN ke ' + rpn2);
        });
    } else if (def.type === 'ikp_budaya') {
        var tab = smartToolSubTabStore[id] || 'ikp';
        if (tab === 'ikp') {
            (st.ikp || []).forEach(function (r) {
                var g = calcIkpGrading(r.jenis, r.dampak, r.prob);
                pushGap('Insiden ' + r.jenis + ' (' + r.unit + '): ' + r.uraian + ' [' + g.band + ']', 'Celah sistem alur/verifikasi layanan (analisis non-punitive)', g.investigasi + ' & terapkan tindakan korektif sistemik (' + g.knkp + ')');
            });
        } else {
            (st.budaya || []).forEach(function (r) {
                var pct = (Number(r.total) || 0) > 0 ? ((Number(r.positif) || 0) / (Number(r.total) || 1)) * 100 : 0;
                if (pct < 75) pushGap('Dimensi Budaya KP "' + r.dimensi + '" masih ' + formatPercentID(pct) + ' (< 75%)', r.ket || 'Kekhawatiran pelaporan insiden belum sepenuhnya hilang', 'Penguatan just culture, edukasi mutu klinis & kanal pelaporan aman');
            });
        }
    } else if (def.type === 'ppi_icra') {
        var tabP = smartToolSubTabStore[id] || 'icra';
        if (tabP === 'icra') {
            (st.icra || []).forEach(function (r) {
                var sc = (Number(r.p) || 1) * (Number(r.d) || 1) * (Number(r.s) || 1);
                if (sc >= 18) pushGap('Risiko Infeksi ICRA Prioritas: ' + r.risiko + ' (Skor ' + sc + '/125)', 'Potensi transmisi infeksi pada proses pelayanan', r.strategi || 'Terapkan bundel kewaspadaan standar & audit rutin PPI');
            });
        } else if (tabP === 'konstruksi') {
            (st.konstruksi || []).forEach(function (r) {
                pushGap('Risiko Debu/Infeksi Konstruksi: ' + r.pekerjaan + ' (' + calcIcraConstructionClass(r.tipe, r.kelompok) + ')', 'Aktivitas renovasi di area layanan aktif', r.mitigasi || 'Terapkan sekat kedap debu & pemantauan harian ICRA konstruksi');
            });
        } else {
            (st.klb || []).forEach(function (r) {
                pushGap('Kejadian Outbreak/KLB di ' + r.lokasi + ' (' + r.kasus + ' kasus — ' + r.kriteria + ')', 'Sumber penularan aktif pada populasi berisiko', 'Aktivasi TGC/PPI, isolasi kasus, PE pelacakan kontak & desinfeksi lingkungan');
            });
        }
    } else {
        var isPpn = (def.type === 'ppn');
        (st.rows || []).forEach(function (r) {
            var isRaw = (r.mode === 'lte_raw');
            var val = isRaw ? (Number(r.num) || 0) : ((Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0);
            var ok = (r.mode === 'lte' || isRaw) ? (val <= (Number(r.target) || 0)) : (val >= (Number(r.target) || 0));
            if (!ok) {
                var nm = isPpn ? (r.program + ': ' + r.indikator) : r.nama;
                pushGap(nm + ' belum mencapai target (' + (isRaw ? formatNumberID(val) : formatPercentID(val)) + ' vs Target ' + r.target + (isRaw ? '' : '%') + ')', r.ket || 'Hambatan operasional/kepatuhan di unit layanan', 'Susun tindakan korektif terfokus & evaluasi ulang pada periode berikutnya');
            }
        });
    }

    return gaps;
}

// ==========================================================================
// RENDER ANTARMUKA LIVE SMART TOOL DI SIDEBAR (LANGKAH 3)
// ==========================================================================

function renderSmartToolSummaryAndBadge() {
    var exp = buildSmartToolExport(activeSmartToolId);
    if (!exp) return;
    var sumBox = document.getElementById('smartToolSummaryBox');
    var badgeEl = document.getElementById('activeSmartToolBadge');
    if (sumBox) sumBox.innerHTML = '<strong><i class="fa-solid fa-chart-simple"></i> Ringkasan Hitung Otomatis:</strong> ' + escapeHtml(exp.summary);
    if (badgeEl) badgeEl.textContent = exp.badge;
}

function renderSmartToolUI() {
    var def = SMART_TOOLS_DEF[activeSmartToolId];
    var infoEl = document.getElementById('smartToolInfoBox');
    var wsEl = document.getElementById('smartToolWorkspace');
    if (!def || !wsEl) return;

    if (infoEl) infoEl.innerHTML = '<strong>' + escapeHtml(def.name) + '</strong> (' + escapeHtml(def.bab) + ')<br>' + escapeHtml(def.desc);

    var st = getToolData(def.id);
    var html = '';

    if (def.type === 'ikp_budaya') {
        var tabI = smartToolSubTabStore[def.id] || 'ikp';
        html += '<div class="st-subtabs">' +
            '<button type="button" class="st-subtab' + (tabI === 'ikp' ? ' active' : '') + '" onclick="setSmartToolSubTab(\'' + def.id + '\',\'ikp\')">1. Grading IKP (RCA/KNKP)</button>' +
            '<button type="button" class="st-subtab' + (tabI === 'budaya' ? ' active' : '') + '" onclick="setSmartToolSubTab(\'' + def.id + '\',\'budaya\')">2. Survei Budaya KP</button>' +
        '</div>';
        if (tabI === 'ikp') {
            (st.ikp || []).forEach(function (r, idx) {
                var g = calcIkpGrading(r.jenis, r.dampak, r.prob);
                html += '<div class="st-row-card">' +
                    '<div class="st-row-head"><span>' + escapeHtml(r.kode || ('IKP #' + (idx + 1))) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + g.cls + '">' + escapeHtml(g.band) + '</span></span>' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                    '<div class="st-grid-3">' +
                        '<div><span class="st-field-lbl">Jenis IKP</span><select onchange="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'jenis\',this.value)">' +
                            ['KPCS', 'KNC', 'KTC', 'KTD', 'Sentinel'].map(function (j) { return '<option value="' + j + '"' + (r.jenis === j ? ' selected' : '') + '>' + j + '</option>'; }).join('') +
                        '</select></div>' +
                        '<div><span class="st-field-lbl">Dampak (1-5)</span><input type="number" min="1" max="5" value="' + r.dampak + '" oninput="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'dampak\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Prob (1-5)</span><input type="number" min="1" max="5" value="' + r.prob + '" oninput="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'prob\',this.value,true)"></div>' +
                    '</div>' +
                    '<div class="st-grid-2">' +
                        '<div><span class="st-field-lbl">Kode Anonim</span><input type="text" value="' + escapeHtml(r.kode) + '" oninput="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'kode\',this.value)"></div>' +
                        '<div><span class="st-field-lbl">Unit</span><input type="text" value="' + escapeHtml(r.unit) + '" oninput="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'unit\',this.value)"></div>' +
                    '</div>' +
                    '<div><span class="st-field-lbl">Kronologi Singkat</span><input type="text" value="' + escapeHtml(r.uraian) + '" oninput="updateSmartRow(\'' + def.id + '\',\'ikp\',' + idx + ',\'uraian\',this.value)"></div>' +
                    '<div id="stIkpDec_' + idx + '" style="font-size:0.66rem; margin-top:4px; color:#334155;"><strong>Keputusan:</strong> ' + escapeHtml(g.investigasi + ' • ' + g.knkp) + '</div>' +
                '</div>';
            });
            html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',\'ikp\')"><i class="fa-solid fa-plus"></i> Tambah Baris IKP</button>';
        } else {
            (st.budaya || []).forEach(function (r, idx) {
                var pct = (Number(r.total) || 0) > 0 ? ((Number(r.positif) || 0) / (Number(r.total) || 1)) * 100 : 0;
                html += '<div class="st-row-card">' +
                    '<div class="st-row-head"><span>Dimensi #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (pct >= 75 ? 'lvl-ok' : 'lvl-med') + '">' + formatPercentID(pct) + '</span></span>' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',\'budaya\',' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                    '<div style="margin-bottom:5px;"><span class="st-field-lbl">Dimensi Budaya Keselamatan</span><input type="text" value="' + escapeHtml(r.dimensi) + '" oninput="updateSmartRow(\'' + def.id + '\',\'budaya\',' + idx + ',\'dimensi\',this.value)"></div>' +
                    '<div class="st-grid-3">' +
                        '<div><span class="st-field-lbl">Respon Positif</span><input type="number" min="0" value="' + r.positif + '" oninput="updateSmartRow(\'' + def.id + '\',\'budaya\',' + idx + ',\'positif\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Total Resp.</span><input type="number" min="1" value="' + r.total + '" oninput="updateSmartRow(\'' + def.id + '\',\'budaya\',' + idx + ',\'total\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Catatan</span><input type="text" value="' + escapeHtml(r.ket) + '" oninput="updateSmartRow(\'' + def.id + '\',\'budaya\',' + idx + ',\'ket\',this.value)"></div>' +
                    '</div></div>';
            });
            html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',\'budaya\')"><i class="fa-solid fa-plus"></i> Tambah Dimensi Budaya KP</button>';
        }
    }
    else if (def.type === 'ppi_icra') {
        var tabP = smartToolSubTabStore[def.id] || 'icra';
        html += '<div class="st-subtabs">' +
            '<button type="button" class="st-subtab' + (tabP === 'icra' ? ' active' : '') + '" onclick="setSmartToolSubTab(\'' + def.id + '\',\'icra\')">1. ICRA Program</button>' +
            '<button type="button" class="st-subtab' + (tabP === 'konstruksi' ? ' active' : '') + '" onclick="setSmartToolSubTab(\'' + def.id + '\',\'konstruksi\')">2. ICRA Konstruksi</button>' +
            '<button type="button" class="st-subtab' + (tabP === 'klb' ? ' active' : '') + '" onclick="setSmartToolSubTab(\'' + def.id + '\',\'klb\')">3. Outbreak/KLB</button>' +
        '</div>';
        if (tabP === 'icra') {
            (st.icra || []).forEach(function (r, idx) {
                var sc = (Number(r.p) || 1) * (Number(r.d) || 1) * (Number(r.s) || 1);
                html += '<div class="st-row-card">' +
                    '<div class="st-row-head"><span>Risiko #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (sc >= 36 ? 'lvl-merah' : (sc >= 18 ? 'lvl-kuning' : 'lvl-hijau')) + '">Skor: ' + sc + '</span></span>' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',\'icra\',' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                    '<div style="margin-bottom:5px;"><span class="st-field-lbl">Risiko Infeksi</span><input type="text" value="' + escapeHtml(r.risiko) + '" oninput="updateSmartRow(\'' + def.id + '\',\'icra\',' + idx + ',\'risiko\',this.value)"></div>' +
                    '<div class="st-grid-3">' +
                        '<div><span class="st-field-lbl">Prob (1-5)</span><input type="number" min="1" max="5" value="' + r.p + '" oninput="updateSmartRow(\'' + def.id + '\',\'icra\',' + idx + ',\'p\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Dampak (1-5)</span><input type="number" min="1" max="5" value="' + r.d + '" oninput="updateSmartRow(\'' + def.id + '\',\'icra\',' + idx + ',\'d\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Sistem (1-5)</span><input type="number" min="1" max="5" value="' + r.s + '" oninput="updateSmartRow(\'' + def.id + '\',\'icra\',' + idx + ',\'s\',this.value,true)"></div>' +
                    '</div>' +
                    '<div><span class="st-field-lbl">Strategi Mitigasi</span><input type="text" value="' + escapeHtml(r.strategi) + '" oninput="updateSmartRow(\'' + def.id + '\',\'icra\',' + idx + ',\'strategi\',this.value)"></div>' +
                '</div>';
            });
            html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',\'icra\')"><i class="fa-solid fa-plus"></i> Tambah Risiko ICRA</button>';
        } else if (tabP === 'konstruksi') {
            (st.konstruksi || []).forEach(function (r, idx) {
                var kls = calcIcraConstructionClass(r.tipe, r.kelompok);
                html += '<div class="st-row-card">' +
                    '<div class="st-row-head"><span>Renovasi #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge lvl-high">' + escapeHtml(kls) + '</span></span>' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',\'konstruksi\',' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                    '<div style="margin-bottom:5px;"><span class="st-field-lbl">Pekerjaan Konstruksi</span><input type="text" value="' + escapeHtml(r.pekerjaan) + '" oninput="updateSmartRow(\'' + def.id + '\',\'konstruksi\',' + idx + ',\'pekerjaan\',this.value)"></div>' +
                    '<div class="st-grid-2">' +
                        '<div><span class="st-field-lbl">Tipe Aktivitas</span><select onchange="updateSmartRow(\'' + def.id + '\',\'konstruksi\',' + idx + ',\'tipe\',this.value)">' +
                            ['A', 'B', 'C', 'D'].map(function (t) { return '<option value="' + t + '"' + (r.tipe === t ? ' selected' : '') + '>Tipe ' + t + '</option>'; }).join('') +
                        '</select></div>' +
                        '<div><span class="st-field-lbl">Risiko Pasien</span><select onchange="updateSmartRow(\'' + def.id + '\',\'konstruksi\',' + idx + ',\'kelompok\',this.value)">' +
                            ['Rendah', 'Sedang', 'Tinggi', 'Sangat Tinggi'].map(function (k) { return '<option value="' + k + '"' + (r.kelompok === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
                        '</select></div>' +
                    '</div>' +
                    '<div><span class="st-field-lbl">Mitigasi Debu/Infeksi</span><input type="text" value="' + escapeHtml(r.mitigasi) + '" oninput="updateSmartRow(\'' + def.id + '\',\'konstruksi\',' + idx + ',\'mitigasi\',this.value)"></div>' +
                '</div>';
            });
            html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',\'konstruksi\')"><i class="fa-solid fa-plus"></i> Tambah Pekerjaan Renovasi</button>';
        } else {
            (st.klb || []).forEach(function (r, idx) {
                var ar = (Number(r.populasi) || 0) > 0 ? ((Number(r.kasus) || 0) / (Number(r.populasi) || 1)) * 100 : 0;
                var cfr = (Number(r.kasus) || 0) > 0 ? ((Number(r.meninggal) || 0) / (Number(r.kasus) || 1)) * 100 : 0;
                html += '<div class="st-row-card">' +
                    '<div class="st-row-head"><span>Klaster KLB #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge lvl-merah">AR ' + formatPercentID(ar) + ' | CFR ' + formatPercentID(cfr) + '</span></span>' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',\'klb\',' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                    '<div class="st-grid-2">' +
                        '<div><span class="st-field-lbl">Lokasi / Penyakit</span><input type="text" value="' + escapeHtml(r.lokasi) + '" oninput="updateSmartRow(\'' + def.id + '\',\'klb\',' + idx + ',\'lokasi\',this.value)"></div>' +
                        '<div><span class="st-field-lbl">Kriteria Outbreak</span><input type="text" value="' + escapeHtml(r.kriteria) + '" oninput="updateSmartRow(\'' + def.id + '\',\'klb\',' + idx + ',\'kriteria\',this.value)"></div>' +
                    '</div>' +
                    '<div class="st-grid-3">' +
                        '<div><span class="st-field-lbl">Pop. Berisiko</span><input type="number" min="1" value="' + r.populasi + '" oninput="updateSmartRow(\'' + def.id + '\',\'klb\',' + idx + ',\'populasi\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Jumlah Kasus</span><input type="number" min="0" value="' + r.kasus + '" oninput="updateSmartRow(\'' + def.id + '\',\'klb\',' + idx + ',\'kasus\',this.value,true)"></div>' +
                        '<div><span class="st-field-lbl">Meninggal</span><input type="number" min="0" value="' + r.meninggal + '" oninput="updateSmartRow(\'' + def.id + '\',\'klb\',' + idx + ',\'meninggal\',this.value,true)"></div>' +
                    '</div></div>';
            });
            html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',\'klb\')"><i class="fa-solid fa-plus"></i> Tambah Klaster KLB</button>';
        }
    }
    else if (def.type === 'hva') {
        (st.rows || []).forEach(function (r, idx) {
            var res = calcHvaScore(r);
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>Ancaman #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + res.cls + '">' + formatPercentID(res.pct) + ' (' + res.level + ')</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div style="margin-bottom:5px;"><span class="st-field-lbl">Jenis Ancaman Bencana</span><input type="text" value="' + escapeHtml(r.ancaman) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'ancaman\',this.value)"></div>' +
                '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Prob(0-3)</span><input type="number" min="0" max="3" value="' + r.prob + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'prob\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Manusia(0-3)</span><input type="number" min="0" max="3" value="' + r.manusia + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'manusia\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Prop(0-3)</span><input type="number" min="0" max="3" value="' + r.properti + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'properti\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Bisnis(0-3)</span><input type="number" min="0" max="3" value="' + r.bisnis + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'bisnis\',this.value,true)"></div>' +
                '</div>' +
                '<div class="st-grid-3">' +
                    '<div><span class="st-field-lbl">Kesiapan(0-3)</span><input type="number" min="0" max="3" value="' + r.siap + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'siap\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Resp Int(0-3)</span><input type="number" min="0" max="3" value="' + r.rInt + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'rInt\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Resp Eks(0-3)</span><input type="number" min="0" max="3" value="' + r.rEks + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'rEks\',this.value,true)"></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Ancaman Bencana HVA</button>';
    }
    else if (def.type === 'hra') {
        (st.rows || []).forEach(function (r, idx) {
            var hr = calcHraRisk(r.l, r.s);
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>Bahaya K3 #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + hr.cls + '">Skor ' + hr.score + ' (' + hr.label + ')</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div class="st-grid-2">' +
                    '<div><span class="st-field-lbl">Area / Unit</span><input type="text" value="' + escapeHtml(r.area) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'area\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">Potensi Bahaya</span><input type="text" value="' + escapeHtml(r.bahaya) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'bahaya\',this.value)"></div>' +
                '</div>' +
                '<div class="st-grid-3">' +
                    '<div><span class="st-field-lbl">Likelihood (1-5)</span><input type="number" min="1" max="5" value="' + r.l + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'l\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Severity (1-5)</span><input type="number" min="1" max="5" value="' + r.s + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'s\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Pengendalian</span><input type="text" value="' + escapeHtml(r.kontrol) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kontrol\',this.value)"></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Bahaya K3 (HRA)</button>';
    }
    else if (def.type === 'fmea') {
        (st.rows || []).forEach(function (r, idx) {
            var rpn1 = (Number(r.s1) || 1) * (Number(r.o1) || 1) * (Number(r.d1) || 1);
            var rpn2 = (Number(r.s2) || 1) * (Number(r.o2) || 1) * (Number(r.d2) || 1);
            var drop = rpn1 > 0 ? ((rpn1 - rpn2) / rpn1) * 100 : 0;
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>FMEA #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (drop >= 30 ? 'lvl-ok' : 'lvl-med') + '">RPN ' + rpn1 + ' &rarr; ' + rpn2 + ' (-' + formatPercentID(drop) + ')</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div class="st-grid-2">' +
                    '<div><span class="st-field-lbl">Proses Kritis</span><input type="text" value="' + escapeHtml(r.proses) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'proses\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">Modus Kegagalan</span><input type="text" value="' + escapeHtml(r.modus) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'modus\',this.value)"></div>' +
                '</div>' +
                '<div class="st-grid-3">' +
                    '<div><span class="st-field-lbl">S Awal(1-10)</span><input type="number" min="1" max="10" value="' + r.s1 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'s1\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">O Awal(1-10)</span><input type="number" min="1" max="10" value="' + r.o1 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'o1\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">D Awal(1-10)</span><input type="number" min="1" max="10" value="' + r.d1 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'d1\',this.value,true)"></div>' +
                '</div>' +
                '<div style="margin-bottom:5px;"><span class="st-field-lbl">Redesain Proses / Mitigasi</span><input type="text" value="' + escapeHtml(r.redesain) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'redesain\',this.value)"></div>' +
                '<div class="st-grid-3">' +
                    '<div><span class="st-field-lbl">S Akhir</span><input type="number" min="1" max="10" value="' + r.s2 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'s2\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">O Akhir</span><input type="number" min="1" max="10" value="' + r.o2 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'o2\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">D Akhir</span><input type="number" min="1" max="10" value="' + r.d2 + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'d2\',this.value,true)"></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Baris FMEA</button>';
    }
    else if (def.type === 'inm') {
        (st.rows || []).forEach(function (r, idx) {
            var pct = (Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0;
            var vPct = (Number(r.valSampel) || 0) > 0 ? ((Number(r.valCocok) || 0) / (Number(r.valSampel) || 1)) * 100 : 100;
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>' + escapeHtml(r.kat) + ' #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (pct >= r.target ? 'lvl-ok' : 'lvl-med') + '">' + formatPercentID(pct) + ' | Val: ' + formatPercentID(vPct) + '</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div class="st-grid-2">' +
                    '<div><span class="st-field-lbl">Kategori</span><select onchange="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kat\',this.value)">' +
                        ['INM', 'IMPP', 'IMPEL'].map(function (k) { return '<option value="' + k + '"' + (r.kat === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
                    '</select></div>' +
                    '<div><span class="st-field-lbl">Nama Indikator</span><input type="text" value="' + escapeHtml(r.nama) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'nama\',this.value)"></div>' +
                '</div>' +
                '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Num</span><input type="number" step="any" value="' + r.num + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'num\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Den</span><input type="number" step="any" value="' + r.den + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'den\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Target(%)</span><input type="number" step="any" value="' + r.target + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'target\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Val Cocok/Smp</span><div style="display:flex;gap:2px;"><input type="number" value="' + r.valCocok + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'valCocok\',this.value,true)"><input type="number" value="' + r.valSampel + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'valSampel\',this.value,true)"></div></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Indikator INM/IMPP/IMPEL</button>';
    }
    else if (def.type === 'ckg') {
        (st.rows || []).forEach(function (r, idx) {
            var cak = (Number(r.sasaran) || 0) > 0 ? ((Number(r.periksa) || 0) / (Number(r.sasaran) || 1)) * 100 : 0;
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>' + escapeHtml(r.kelompok) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (cak >= 80 ? 'lvl-ok' : 'lvl-med') + '">' + formatPercentID(cak) + '</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div style="margin-bottom:5px;"><span class="st-field-lbl">Siklus Hidup / Desa</span><input type="text" value="' + escapeHtml(r.kelompok) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kelompok\',this.value)"></div>' +
                '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Sasaran</span><input type="number" value="' + r.sasaran + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'sasaran\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Diperiksa</span><input type="number" value="' + r.periksa + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'periksa\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Berisiko</span><input type="number" value="' + r.risiko + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'risiko\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Intervensi</span><input type="number" value="' + r.intervensi + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'intervensi\',this.value,true)"></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Baris CKG</button>';
    }
    else if (def.type === 'kepegawaian' || def.type === 'checklist') {
        var isPeg = (def.type === 'kepegawaian');
        (st.rows || []).forEach(function (r, idx) {
            var ok = (r.checks || []).filter(Boolean).length;
            var tot = def.checkItems.length;
            var pct = tot > 0 ? (ok / tot) * 100 : 0;
            var days = isPeg ? calcDaysUntilISO(r.sipExp) : null;
            var sipBadge = (isPeg && days !== null && days <= 180) ? ('<span class="st-risk-badge lvl-merah">SIP ' + (days < 0 ? 'ED' : (days + ' hr')) + '</span>') : '';
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>' + escapeHtml(r.nama || ('Item #' + (idx + 1))) + ' <span class="st-risk-badge ' + (pct === 100 ? 'lvl-ok' : 'lvl-med') + '">' + ok + '/' + tot + '</span> ' + sipBadge + '</span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div class="st-grid-2">' +
                    '<div><span class="st-field-lbl">' + (isPeg ? 'Nama Pegawai' : 'Kelompok Dokumen') + '</span><input type="text" value="' + escapeHtml(r.nama) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'nama\',this.value)"></div>' +
                    (isPeg
                        ? '<div><span class="st-field-lbl">Tanggal Habis SIP</span><input type="date" value="' + escapeHtml(r.sipExp || '') + '" onchange="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'sipExp\',this.value); renderSmartToolUI();"></div>'
                        : '<div><span class="st-field-lbl">Unit / Lokasi</span><input type="text" value="' + escapeHtml(r.unit || '') + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'unit\',this.value)"></div>') +
                '</div><div class="st-check-grid">';
            def.checkItems.forEach(function (lbl, ci) {
                var chk = !!(r.checks && r.checks[ci]);
                html += '<label class="st-check-pill"><input type="checkbox"' + (chk ? ' checked' : '') + ' onchange="toggleSmartCheck(\'' + def.id + '\',' + idx + ',' + ci + ',this.checked)"><span>' + escapeHtml(lbl) + '</span></label>';
            });
            html += '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Baris Checklist</button>';
    }
    else if (def.type === 'skm') {
        (st.rows || []).forEach(function (r, idx) {
            html += '<div class="st-row-card" style="padding:5px 7px;">' +
                '<div class="st-grid-3" style="margin-bottom:0; align-items:center;">' +
                    '<div style="grid-column:span 2;"><span class="st-field-lbl">' + escapeHtml(r.kode) + '</span><input type="text" value="' + escapeHtml(r.unsur) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'unsur\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">NRR (1-4)</span><input type="number" step="0.01" min="1" max="4" value="' + r.nrr + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'nrr\',this.value,true)"></div>' +
                '</div></div>';
        });
    }
    else if (def.type === 'usg') {
        (st.rows || []).forEach(function (r, idx) {
            var tot = (Number(r.u) || 0) + (Number(r.s) || 0) + (Number(r.g) || 0);
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>Masalah #' + (idx + 1) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge lvl-high">Skor USG: ' + tot + '</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div style="margin-bottom:5px;"><input type="text" value="' + escapeHtml(r.masalah) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'masalah\',this.value)"></div>' +
                '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Target%</span><input type="number" step="any" value="' + r.target + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'target\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Cap%</span><input type="number" step="any" value="' + r.capaian + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'capaian\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">U/S (1-5)</span><div style="display:flex;gap:2px;"><input type="number" min="1" max="5" value="' + r.u + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'u\',this.value,true)"><input type="number" min="1" max="5" value="' + r.s + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'s\',this.value,true)"></div></div>' +
                    '<div><span class="st-field-lbl">G (1-5)</span><input type="number" min="1" max="5" value="' + r.g + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'g\',this.value,true)"></div>' +
                '</div></div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Masalah USG</button>';
    }
    else if (def.type === 'b3' || def.type === 'abk' || def.type === 'orientasi' || def.type === 'etik' || def.type === 'survey_dim') {
        (st.rows || []).forEach(function (r, idx) {
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>Baris #' + (idx + 1) + '</span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>';
            if (def.type === 'b3') {
                html += '<div style="margin-bottom:5px;"><input type="text" value="' + escapeHtml(r.jenis) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'jenis\',this.value)"></div>' +
                    '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Awal(kg)</span><input type="number" step="0.1" value="' + r.awal + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'awal\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Timbul(kg)</span><input type="number" step="0.1" value="' + r.timbul + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'timbul\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Angkut(kg)</span><input type="number" step="0.1" value="' + r.angkut + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'angkut\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Manifest</span><input type="text" value="' + escapeHtml(r.manifest) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'manifest\',this.value)"></div></div>';
            } else if (def.type === 'abk') {
                html += '<div style="margin-bottom:5px;"><input type="text" value="' + escapeHtml(r.profesi) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'profesi\',this.value)"></div>' +
                    '<div class="st-grid-3">' +
                    '<div><span class="st-field-lbl">Butuh ABK</span><input type="number" value="' + r.butuh + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'butuh\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Tersedia</span><input type="number" value="' + r.ada + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'ada\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Ber-RKK</span><input type="number" value="' + r.kredensial + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kredensial\',this.value,true)"></div></div>';
            } else if (def.type === 'orientasi') {
                html += '<div class="st-grid-2"><div><span class="st-field-lbl">Nama</span><input type="text" value="' + escapeHtml(r.nama) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'nama\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">Unit</span><input type="text" value="' + escapeHtml(r.unit) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'unit\',this.value)"></div></div>' +
                    '<div class="st-grid-2"><div><span class="st-field-lbl">Pre-Test</span><input type="number" value="' + r.pre + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'pre\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Post-Test</span><input type="number" value="' + r.post + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'post\',this.value,true)"></div></div>';
            } else if (def.type === 'etik') {
                html += '<div class="st-grid-2"><div><span class="st-field-lbl">Kode Anonim</span><input type="text" value="' + escapeHtml(r.kode) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kode\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">Respon (Hari)</span><input type="number" value="' + r.hari + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'hari\',this.value,true)"></div></div>' +
                    '<div style="margin-bottom:4px;"><span class="st-field-lbl">Kasus Dilema Etik</span><input type="text" value="' + escapeHtml(r.kasus) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'kasus\',this.value)"></div>' +
                    '<div><span class="st-field-lbl">Dukungan Pimpinan</span><input type="text" value="' + escapeHtml(r.dukungan) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'dukungan\',this.value)"></div>';
            } else {
                html += '<div style="margin-bottom:5px;"><input type="text" value="' + escapeHtml(r.dimensi) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'dimensi\',this.value)"></div>' +
                    '<div class="st-grid-3"><div><span class="st-field-lbl">Positif</span><input type="number" value="' + r.positif + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'positif\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Total Resp.</span><input type="number" value="' + r.total + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'total\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Catatan</span><input type="text" value="' + escapeHtml(r.ket) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'ket\',this.value)"></div></div>';
            }
            html += '</div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Baris Data</button>';
    }
    else {
        var isPpn = (def.type === 'ppn');
        (st.rows || []).forEach(function (r, idx) {
            var isRaw = (r.mode === 'lte_raw');
            var val = isRaw ? (Number(r.num) || 0) : ((Number(r.den) || 0) > 0 ? ((Number(r.num) || 0) / (Number(r.den) || 1)) * 100 : 0);
            var ok = (r.mode === 'lte' || isRaw) ? (val <= (Number(r.target) || 0)) : (val >= (Number(r.target) || 0));
            html += '<div class="st-row-card">' +
                '<div class="st-row-head"><span>' + escapeHtml(isPpn ? r.program : ('Indikator #' + (idx + 1))) + ' <span id="stRowBadge_' + idx + '" class="st-risk-badge ' + (ok ? 'lvl-ok' : 'lvl-med') + '">' + (isRaw ? formatNumberID(val) : formatPercentID(val)) + '</span></span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSmartRow(\'' + def.id + '\',null,' + idx + ')"><i class="fa-solid fa-trash"></i></button></div>' +
                '<div style="margin-bottom:5px;"><input type="text" value="' + escapeHtml(isPpn ? r.indikator : r.nama) + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'' + (isPpn ? 'indikator' : 'nama') + '\',this.value)"></div>' +
                '<div class="st-grid-4">' +
                    '<div><span class="st-field-lbl">Num</span><input type="number" step="any" value="' + r.num + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'num\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Den</span><input type="number" step="any" value="' + r.den + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'den\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Target</span><input type="number" step="any" value="' + r.target + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'target\',this.value,true)"></div>' +
                    '<div><span class="st-field-lbl">Arah</span><select onchange="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'mode\',this.value)">' +
                        '<option value="gte"' + (r.mode === 'gte' ? ' selected' : '') + '>&ge; Tgt</option>' +
                        '<option value="lte"' + (r.mode === 'lte' ? ' selected' : '') + '>&le; Tgt%</option>' +
                        '<option value="lte_raw"' + (r.mode === 'lte_raw' ? ' selected' : '') + '>&le; Nilai</option>' +
                    '</select></div>' +
                '</div>' +
                '<div><span class="st-field-lbl">Keterangan</span><input type="text" value="' + escapeHtml(r.ket || '') + '" oninput="updateSmartRow(\'' + def.id + '\',null,' + idx + ',\'ket\',this.value)"></div>' +
            '</div>';
        });
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:100%;" onclick="addSmartRow(\'' + def.id + '\',null)"><i class="fa-solid fa-plus"></i> Tambah Baris Indikator</button>';
    }

    wsEl.innerHTML = html;
    renderSmartToolSummaryAndBadge();
}

// PENERIMA DATA TERSTRUKTUR DARI AI ASSISTANT UNTUK MEMPERBARUI TABEL SMART TOOL
function applySmartToolDataFromAI(toolId, aiRows, subTab) {
    var def = SMART_TOOLS_DEF[toolId];
    if (!def || !Array.isArray(aiRows) || aiRows.length === 0) return false;
    var st = getToolData(toolId);

    if (def.type === 'ikp_budaya') {
        var b1 = (subTab === 'budaya') ? 'budaya' : 'ikp';
        smartToolSubTabStore[toolId] = b1;
        st[b1] = aiRows;
    } else if (def.type === 'ppi_icra') {
        var b2 = (subTab === 'konstruksi' || subTab === 'klb') ? subTab : 'icra';
        smartToolSubTabStore[toolId] = b2;
        st[b2] = aiRows;
    } else {
        st.rows = aiRows;
    }
    renderSmartToolUI();
    return true;
}
