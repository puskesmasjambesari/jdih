// ==========================================================================
// KAP & KAK Akreditasi Puskesmas Builder Pro v1.2 by Anwar Hidayat
// Modul 1/4: Konfigurasi Inti, Worker AI, Utilitas, 4 Preset Lengkap & State
// ==========================================================================

// KONFIGURASI PATEN CLOUDFLARE WORKERS (USER TIDAK PERLU INPUT URL / TOKEN)
// Sesuaikan nilai 'url' & 'token' tepat sesuai Worker dan Secret APP_TOKEN Anda
var AI_WORKER_CONFIG = {
    url: 'https://puskesmas-kap-kak-ai.sip-puskesmas-jambesari.workers.dev',
    token: 'Jambesari2027',
    maxTotalBytes: 4 * 1024 * 1024 // Maksimal total file acuan 4 MB
};

var PAPER_SIZES = {
    a4: { w: '210mm', h: '297mm', label: 'A4' },
    f4: { w: '215mm', h: '330mm', label: 'F4' }
};

var FONT_FAMILIES = {
    arial:   { css: 'Arial, Helvetica, sans-serif', label: 'Arial' },
    calibri: { css: 'Calibri, "Segoe UI", "Helvetica Neue", Arial, sans-serif', label: 'Calibri' },
    times:   { css: '"Times New Roman", Times, serif', label: 'Times' }
};

var LINE_SPACINGS = {
    '1':    { css: '1.15', label: '1' },
    '1.15': { css: '1.32', label: '1,15' },
    '1.5':  { css: '1.55', label: '1,5' }
};

var ZOOM_MODES = {
    'fit': { label: 'Fit Lebar' },
    '75':  { label: '75%', scale: 0.75 },
    '85':  { label: '85%', scale: 0.85 },
    '100': { label: '100%', scale: 1.0 }
};

var ROMAN_NUMERALS = [
    'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
    'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'
];

var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

var currentDocMode = 'kap';       // 'kap' | 'kak'
var currentPaperSize = 'a4';      // 'a4' | 'f4'
var currentFontFamily = 'arial';  // 'arial' | 'calibri' | 'times'
var currentFontSize = 11;         // 10 | 11 | 12
var currentLineSpacing = '1.15';  // '1' | '1.15' | '1.5'
var currentPreviewZoom = '100';   // 'fit' | '75' | '85' | '100' (default 100%)
var customLogoDataUrl = '';
var totalRenderedPages = 1;
var lastFocusedTarget = null;
var previewResizeTimer = null;

// ==========================================================================
// UTILITAS DASAR (TANGGAL, ROMAWI, RUPIAH, TERBILANG, HTML)
// ==========================================================================

function getTodayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getDefaultYear() {
    return String(new Date().getFullYear());
}

function getRoman(idx) {
    return ROMAN_NUMERALS[idx] || String(idx + 1);
}

function getUpperAlpha(idx) {
    return String.fromCharCode(65 + (idx % 26));
}

function toSmallRoman(num) {
    var val = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
    var sym = ['m', 'cm', 'd', 'cd', 'c', 'xc', 'l', 'xl', 'x', 'ix', 'v', 'iv', 'i'];
    var n = Math.max(1, parseInt(num, 10) || 1);
    var out = '';
    for (var i = 0; i < val.length; i++) {
        while (n >= val[i]) {
            out += sym[i];
            n -= val[i];
        }
    }
    return out;
}

function normalizeOrientation(val, allowInherit) {
    var v = String(val || '').trim().toLowerCase();
    if (v === 'landscape') return 'landscape';
    if (v === 'portrait') return 'portrait';
    return allowInherit ? 'inherit' : 'portrait';
}

function assembleNomor(depan, urut, unit, tahun) {
    var parts = [];
    if ((depan || '').trim()) parts.push(depan.trim());
    if ((urut || '').trim()) parts.push(urut.trim());
    if ((unit || '').trim()) parts.push(unit.trim());
    if ((tahun || '').trim()) parts.push(tahun.trim());
    return parts.join('/');
}

function formatRupiah(num) {
    var n = Math.round(Number(num) || 0);
    return 'Rp ' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatNumberID(num) {
    var n = Number(num) || 0;
    if (Math.floor(n) === n) {
        return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    return n.toFixed(2).replace('.', ',');
}

function terbilangAngka(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    var huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (n === 0) return 'Nol';
    function rec(x) {
        if (x < 12) return huruf[x];
        if (x < 20) return rec(x - 10) + ' Belas';
        if (x < 100) return rec(Math.floor(x / 10)) + ' Puluh' + (x % 10 ? ' ' + rec(x % 10) : '');
        if (x < 200) return 'Seratus' + (x - 100 ? ' ' + rec(x - 100) : '');
        if (x < 1000) return rec(Math.floor(x / 100)) + ' Ratus' + (x % 100 ? ' ' + rec(x % 100) : '');
        if (x < 2000) return 'Seribu' + (x - 1000 ? ' ' + rec(x - 1000) : '');
        if (x < 1000000) return rec(Math.floor(x / 1000)) + ' Ribu' + (x % 1000 ? ' ' + rec(x % 1000) : '');
        if (x < 1000000000) return rec(Math.floor(x / 1000000)) + ' Juta' + (x % 1000000 ? ' ' + rec(x % 1000000) : '');
        if (x < 1000000000000) return rec(Math.floor(x / 1000000000)) + ' Miliar' + (x % 1000000000 ? ' ' + rec(x % 1000000000) : '');
        return rec(Math.floor(x / 1000000000000)) + ' Triliun' + (x % 1000000000000 ? ' ' + rec(x % 1000000000000) : '');
    }
    return rec(n).replace(/\s+/g, ' ').trim();
}

function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escapeHtmlWithBr(str) {
    return escapeHtml(str).replace(/\r?\n/g, '<br>');
}

function formatTanggalIndo(dateStr) {
    if (!dateStr) return '-';
    var parts = dateStr.split('-');
    if (parts.length !== 3) return escapeHtml(dateStr);
    var bulan = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    var mIdx = parseInt(parts[1], 10) - 1;
    var dNum = parseInt(parts[2], 10);
    if (isNaN(mIdx) || mIdx < 0 || mIdx > 11 || isNaN(dNum)) return escapeHtml(dateStr);
    return dNum + ' ' + bulan[mIdx] + ' ' + parts[0];
}

function getIdentityData() {
    var logoSrc = customLogoDataUrl || 'Lambang_Bondowoso.jpg';
    return {
        logoSrc: logoSrc,
        pemda: (document.getElementById('cfgPemda').value || '').trim(),
        dinas: (document.getElementById('cfgDinas').value || '').trim(),
        puskesmas: (document.getElementById('cfgPuskesmas').value || '').trim(),
        alamat1: (document.getElementById('cfgAlamat1').value || '').trim(),
        alamat2: (document.getElementById('cfgAlamat2').value || '').trim(),
        kota: (document.getElementById('cfgKota').value || '').trim() || 'Bondowoso',
        kaPuskesmas: (document.getElementById('cfgKaPuskesmas').value || '').trim(),
        nipKa: (document.getElementById('cfgNipKa').value || '').trim()
    };
}

function logoImgHtml(cssClass, logoSrc) {
    return '<img src="' + logoSrc + '" alt="Logo Daerah" class="' + cssClass + '" onerror="if(!this.dataset.tried){this.dataset.tried=1;this.src=\'Lambang_Bondowoso (1).jpg\';}else{this.style.visibility=\'hidden\';}" />';
}

// ==========================================================================
// 4 PRESET LENGKAP KAP & KAK (JUDUL, RINGKASAN, ISI, JADWAL, RAB, LAMPIRAN)
// ==========================================================================

function buildPresetKAPMutu() {
    var yr = getDefaultYear();
    return {
        judul: 'PROGRAM PENINGKATAN MUTU DAN KESELAMATAN PASIEN (PMKP) UPTD PUSKESMAS JAMBESARI',
        subjudul: 'Klaster 1 Manajemen — Integrasi Layanan Primer (ILP)',
        klaster: 'Klaster 1 Manajemen (Tim Mutu)',
        sumberDana: 'BLUD UPTD Puskesmas Jambesari',
        penyusun: 'Tim Peningkatan Mutu dan Keselamatan Pasien',
        jabatanPenyusun: 'Ketua Tim Mutu',
        ringkasan: {
            why: 'Masih terdapat kesenjangan kepatuhan kebersihan tangan, identifikasi pasien, kelengkapan RME, serta perlunya siklus audit internal dan RTM terstruktur sesuai Permenkes No. 34/2022 dan Permenkes No. 19/2024.',
            whatOutput: 'Terlaksananya 5 kegiatan pokok PMKP dengan output: 12 laporan INM/IMPP tervalidasi (100% tepat waktu), 2 laporan Audit Internal (penyelesaian RTL >= 90%), 2 dokumen RTM, 1 Register Risiko & FMEA, 12 audit PPI, serta 2 laporan SKM (IKM >= 85).',
            who: 'Penanggung Jawab: Ketua Tim Mutu; Pelaksana: Koordinator KP, Koordinator PPI, Tim Audit Internal, Manajemen Risiko, & PIC Data; Lintas Program: Seluruh Klaster 1–4 & Lintas Klaster.',
            whom: '55 orang seluruh pegawai Puskesmas pada 5 unit klaster layanan (sasaran internal) serta pasien/masyarakat wilayah kerja Kec. Jambesari Darussholah (sampel SKM minimal 300 responden/tahun).',
            when: 'Januari s.d. Desember ' + yr + ' (pengukuran INM & audit PPI 12 kali/tahun; Audit Internal, RTM, & SKM masing-masing 2 kali/tahun; Register Risiko/FMEA 1 kali/tahun).',
            where: 'Aula dan seluruh ruang pelayanan (Klaster 1–4, Rawat Inap, IGD, Farmasi, Laboratorium) UPTD Puskesmas Jambesari.',
            how: 'Siklus perbaikan berkelanjutan PDCA/PDSA: penetapan profil indikator & instrumen (Plan), observasi/audit/rapat sesuai SOP (Do), validasi data & analisis Fishbone/5 Whys (Check/Study), serta tindak lanjut dan revisi regulasi SDCA (Act).',
            budget: 'Total Rp 7.800.000 (Tujuh Juta Delapan Ratus Ribu Rupiah) bersumber dari anggaran BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.'
        },
        sections: [
            {
                judul: 'PENDAHULUAN',
                intro: 'Program Peningkatan Mutu dan Keselamatan Pasien (PMKP) merupakan pilar utama tata kelola klinis dan manajemen di UPTD Puskesmas Jambesari. Sesuai amanat Permenkes Nomor 34 Tahun 2022 tentang Akreditasi Puskesmas dan Permenkes Nomor 19 Tahun 2024 tentang Penyelenggaraan Puskesmas berbasis Integrasi Layanan Primer (ILP), seluruh upaya mutu harus direncanakan secara sistematis dalam rezim perbaikan berkelanjutan PDCA/PDSA (Plan–Do–Check/Study–Act). Kerangka Acuan Program (KAP) Tahun ' + yr + ' ini menjadi dokumen operasional yang mengikat pelaksanaan kegiatan mutu di seluruh klaster pelayanan.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'LATAR BELAKANG',
                intro: 'Berdasarkan hasil Penilaian Kinerja Puskesmas (PKP), capaian Indikator Nasional Mutu (INM), audit internal, serta analisis Insiden Keselamatan Pasien (IKP) tahun sebelumnya di UPTD Puskesmas Jambesari, masih ditemukan kesenjangan (gap) pada kepatuhan kebersihan tangan, kepatuhan penggunaan APD, ketepatan identifikasi pasien di unit rawat inap dan IGD, serta efektivitas tindak lanjut keluhan masyarakat.\n\nAkar permasalahan meliputi belum meratanya supervisi kepatuhan SOP di tingkat klaster, keterbatasan frekuensi audit internal terstruktur, dan belum optimalnya pendokumentasian siklus PDSA atas indikator yang belum mencapai target. Oleh karena itu, disusun KAP PMKP Tahun ' + yr + ' sebagai dasar pelaksanaan kegiatan yang terukur, terjadwal, dan teranggarkan.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'TUJUAN UMUM DAN TUJUAN KHUSUS',
                intro: '',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    {
                        judul: 'Tujuan Umum',
                        isi: 'Meningkatkan mutu pelayanan kesehatan, kepatuhan standar prosedur operasional, serta budaya keselamatan pasien secara berkesinambungan di seluruh klaster pelayanan UPTD Puskesmas Jambesari pada Tahun ' + yr + '.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tujuan Khusus',
                        isi: '1. Mencapai target seluruh 6 Indikator Nasional Mutu (INM) dan Indikator Mutu Prioritas Puskesmas (IMPP) sesuai standar Kemenkes minimal sebesar 100% ketepatan pelaporan bulanan.\n2. Melaksanakan audit internal pada seluruh klaster (Klaster 1–4 dan Lintas Klaster) minimal 2 kali dalam setahun dengan penyelesaian tindak lanjut temuan >= 90%.\n3. Menyelenggarakan Rapat Tinjauan Manajemen (RTM) minimal 2 kali setahun untuk merumuskan keputusan korektif dan preventif (tahap Act).\n4. Mewujudkan pelaporan dan investigasi Insiden Keselamatan Pasien (IKP) 100% tepat waktu (< 2 x 24 jam) serta implementasi manajemen risiko klinis dan non-klinis.',
                        orientation: 'inherit',
                        tables: []
                    }
                ]
            },
            {
                judul: 'KEGIATAN POKOK DAN RINCIAN KEGIATAN',
                intro: 'Program PMKP Tahun ' + yr + ' terdiri atas 5 kegiatan pokok yang saling terintegrasi dalam siklus PDCA/PDSA, dengan kejelasan pelaksana, lintas program, dan keluaran (output) yang wajib dihasilkan:',
                orientation: 'landscape',
                role: 'normal',
                tables: [
                    {
                        judul: 'Tabel 1. Rincian Kegiatan Pokok, Pelaksana, Peran Lintas Program, dan Output Program PMKP',
                        cols: ['No', 'Kegiatan Pokok', 'Rincian Kegiatan', 'Pelaksana / PJ', 'Lintas Program / Sektor', 'Output yang Dihasilkan'],
                        rows: [
                            ['1', 'Pengukuran & Validasi INM dan IMPP', 'Pengumpulan data harian/bulanan, validasi data oleh Tim Mutu, analisis tren grafik, dan unggah ke aplikasi Mutu Fasyankes Kemenkes', 'Koordinator Mutu & PIC Data Unit', 'Seluruh Klaster (1–4) & Lintas Klaster', '12 Laporan bulanan capaian INM/IMPP tervalidasi & grafik tren'],
                            ['2', 'Audit Internal Lintas Klaster', 'Penyusunan rencana audit, pembuatan instrumen daftar tilik, pelaksanaan audit lapangan, verifikasi bukti, dan pemantauan TL', 'Tim Audit Internal Puskesmas', 'PJ Klaster 1–4, PJ Lintas Klaster, Admin', '2 Laporan hasil audit internal & Matriks Tindak Lanjut (RTL)'],
                            ['3', 'Rapat Tinjauan Manajemen (RTM)', 'Paparan capaian mutu, hasil audit internal, umpan balik pelanggan, dan penetapan keputusan perbaikan lintas klaster', 'Ketua Tim Mutu & Kepala Puskesmas', 'Seluruh PJ Klaster, Bendahara, Kasubbag TU', '2 Dokumen Notulensi, Daftar Hadir, & Rekomendasi RTM'],
                            ['4', 'Pelaporan IKP & Manajemen Risiko', 'Identifikasi potensi risiko tiap unit, penyusunan Register Risiko & FMEA, pelaporan IKP, serta investigasi RCA/sederhana', 'Koordinator KP & Manajemen Risiko', 'IGD, Rawat Inap, Farmasi, Lab, KIA, Gigi', '1 Dokumen Register Risiko, 1 Laporan FMEA, & 12 Rekap IKP'],
                            ['5', 'Pencegahan & Pengendalian Infeksi (PPI) & Survei Kepuasan', 'Audit kepatuhan cuci tangan & APD bulanan, monitoring limbah B3, serta pelaksanaan Survei Kepuasan Masyarakat (SKM) semesteran', 'Koordinator PPI & Tim Pengaduan', 'Sanitarian, PJ Ruang Layanan, Masyarakat', '12 Laporan Audit PPI & 2 Laporan Indeks Kepuasan Masyarakat (IKM)']
                        ]
                    }
                ],
                subs: []
            },
            {
                judul: 'CARA MELAKSANAKAN KEGIATAN',
                intro: 'Seluruh kegiatan dilaksanakan menggunakan metode siklus PDCA/PDSA yang terintegrasi dengan standar operasional prosedur (SDCA):',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    {
                        judul: 'Tahap Perencanaan (Plan)',
                        isi: '1. Menetapkan indikator, definisi operasional, profil indikator, instrumen audit, dan target tahunan melalui SK Kepala Puskesmas.\n2. Menyusun Rencana Pelaksanaan Kegiatan (RPK) Bulanan dan Kerangka Acuan Kegiatan (KAK) operasional untuk tiap kegiatan pokok.\n3. Mensosialisasikan instrumen pengukuran dan daftar tilik kepada seluruh PIC Klaster dan penanggung jawab ruangan.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Pelaksanaan (Do)',
                        isi: '1. Melaksanakan pengumpulan data indikator setiap bulan melalui formulir/register terstandar dan observasi langsung (audit 5 momen kebersihan tangan 200 peluang/bulan).\n2. Melaksanakan audit internal semesteran melalui wawancara, telaah dokumen, dan observasi kesesuaian pelaksanaan terhadap SOP.\n3. Menyelenggarakan RTM dan kegiatan pembinaan mutu sesuai jadwal yang ditetapkan.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Pemantauan & Analisis (Check / Study)',
                        isi: '1. Membandingkan hasil capaian aktual dengan target standar (INM/IMPP/IKM) dan melakukan validasi data bila terdapat perubahan instrumen atau hasil ekstrem.\n2. Melakukan analisis akar masalah (Fishbone / 5 Whys) terhadap setiap indikator yang belum tercapai atau temuan ketidaksesuaian audit.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Tindak Lanjut & Standardisasi (Act)',
                        isi: '1. Melaksanakan rencana tindak lanjut perbaikan (PDSA siklus berikutnya) dalam kurun waktu terukur.\n2. Bila intervensi terbukti efektif meningkatkan capaian, hasil perbaikan distandardisasi kembali ke dalam revisi Pedoman, Panduan, atau SOP (siklus kembali ke rezim SDCA).',
                        orientation: 'inherit',
                        tables: []
                    }
                ]
            },
            {
                judul: 'SASARAN',
                intro: 'Sasaran program ditetapkan secara spesifik baik kuantitas maupun target keberhasilannya agar dapat dievaluasi secara objektif:\n1. Sasaran Internal (Sumber Daya Manusia & Unit): Seluruh 55 orang pegawai UPTD Puskesmas Jambesari dan 5 struktur layanan (Klaster 1 Manajemen, Klaster 2 Ibu & Anak, Klaster 3 Dewasa & Lansia, Klaster 4 P2M, serta Lintas Klaster termasuk Rawat Inap, IGD, Farmasi, dan Laboratorium).\n2. Sasaran Eksternal (Pengguna Layanan): Seluruh pasien dan pengunjung layanan dalam gedung serta sasaran kegiatan luar gedung di wilayah kerja Kecamatan Jambesari Darussholah (sampel SKM minimal 150 responden per semester sesuai tabel Krejcie-Morgan).\n3. Target Capaian Output: Kepatuhan kebersihan tangan >= 85%, Kepatuhan penggunaan APD = 100%, Kepatuhan identifikasi pasien = 100%, Pelaporan INM tepat waktu = 100%, Penyelesaian temuan audit internal >= 90%, dan Indeks Kepuasan Masyarakat (IKM) >= 85,00 (Mutu Pelayanan B/Baik).',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'JADWAL PELAKSANAAN KEGIATAN',
                intro: 'Pelaksanaan Program Peningkatan Mutu dan Keselamatan Pasien dilaksanakan sepanjang Tahun Anggaran ' + yr + ' (Januari s.d. Desember ' + yr + ') di UPTD Puskesmas Jambesari sesuai matriks jadwal di bawah ini:',
                orientation: 'landscape',
                role: 'jadwal',
                tables: [],
                subs: []
            },
            {
                judul: 'PEMBIAYAAN / RENCANA ANGGARAN BIAYA (RAB)',
                intro: 'Seluruh kebutuhan pembiayaan pelaksanaan Program PMKP Tahun ' + yr + ' bersumber dari anggaran BLUD UPTD Puskesmas Jambesari dengan rincian volume, frekuensi, dan satuan harga sebagai berikut:',
                orientation: 'landscape',
                role: 'rab',
                tables: [],
                subs: []
            },
            {
                judul: 'EVALUASI PELAKSANAAN KEGIATAN DAN PELAPORAN',
                intro: '1. Evaluasi ketepatan jadwal dan pelaksanaan kegiatan dilakukan setiap bulan oleh Ketua Tim Mutu bersama Penanggung Jawab Klaster pada forum Lokakarya Mini (Lokmin) Bulanan.\n2. Apabila terjadi pergeseran jadwal atau kendala pelaksanaan (keterlambatan pengumpulan data unit atau keterbatasan logistik APD), dilakukan analisis penyebab dan penyesuaian RPK bulan berjalan.\n3. Evaluasi menyeluruh atas efektivitas program dan pencapaian indikator dilakukan setiap 6 bulan (semesteran) melalui Rapat Tinjauan Manajemen (RTM) yang dipimpin langsung oleh Kepala UPTD Puskesmas Jambesari.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'PENCATATAN, PELAPORAN, DAN EVALUASI KEGIATAN',
                intro: '1. Pencatatan: Setiap kegiatan wajib didokumentasikan secara tertib menggunakan format baku akreditasi berupa Undangan, Daftar Hadir, Notulensi, Foto Kegiatan (UDNF), lembar observasi/daftar tilik audit, register risiko, dan formulir pelaporan IKP.\n2. Pelaporan Bulanan: PIC data unit menyerahkan rekapitulasi indikator paling lambat tanggal 3 bulan berikutnya kepada Tim Mutu; Tim Mutu memvalidasi dan mengunggah laporan INM ke portal Kemenkes paling lambat tanggal 10 setiap bulan serta menyerahkan ringkasan ke Kepala Puskesmas.\n3. Pelaporan Semesteran & Tahunan: Laporan hasil Audit Internal, SKM, RTM, dan Evaluasi Akhir Tahun Program PMKP diserahkan kepada Kepala UPTD Puskesmas Jambesari dan ditembuskan kepada Dinas Kesehatan Kabupaten Bondowoso sebagai bahan penyusunan RUK/RPK Tahun ' + (parseInt(yr, 10) + 1) + '.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            }
        ],
        jadwalModule: {
            enabled: true,
            mode: 'gantt12',
            orientation: 'landscape',
            judul: 'Tabel 2. Matriks Jadwal Pelaksanaan Program PMKP Tahun ' + yr,
            rows: [
                { kegiatan: 'Pengukuran, Validasi & Pelaporan INM/IMPP', sasaran: '5 Unit Klaster', pelaksana: 'Tim Mutu & PIC Data', lokasi: 'Semua Unit', frekuensi: '12 Kali/Thn', tanggalWaktu: 'Setiap Tgl 1–10', months: [true,true,true,true,true,true,true,true,true,true,true,true], output: '12 Laporan INM/IMPP' },
                { kegiatan: 'Audit Kepatuhan Cuci Tangan & APD (PPI)', sasaran: '55 Pegawai', pelaksana: 'Koordinator PPI', lokasi: 'Ruang Layanan', frekuensi: '12 Kali/Thn', tanggalWaktu: 'Minggu ke-2/Bln', months: [true,true,true,true,true,true,true,true,true,true,true,true], output: '12 Laporan Audit PPI' },
                { kegiatan: 'Penyusunan Register Risiko & FMEA', sasaran: '5 Unit Klaster', pelaksana: 'Tim Man. Risiko', lokasi: 'Aula Puskesmas', frekuensi: '1 Kali/Thn', tanggalWaktu: 'Februari', months: [false,true,false,false,false,false,false,false,false,false,false,false], output: 'Register Risiko & FMEA' },
                { kegiatan: 'Pelaksanaan Audit Internal Semester I & II', sasaran: '5 Unit Klaster', pelaksana: 'Tim Audit Internal', lokasi: 'Semua Klaster', frekuensi: '2 Kali/Thn', tanggalWaktu: 'Mei & Nov', months: [false,false,false,false,true,false,false,false,false,false,true,false], output: '2 Laporan Audit & RTL' },
                { kegiatan: 'Survei Kepuasan Masyarakat (SKM)', sasaran: '300 Responden', pelaksana: 'Tim Pengaduan/Mutu', lokasi: 'Loket & Poli', frekuensi: '2 Kali/Thn', tanggalWaktu: 'Mei & Nov', months: [false,false,false,false,true,false,false,false,false,false,true,false], output: '2 Laporan Nilai IKM' },
                { kegiatan: 'Rapat Tinjauan Manajemen (RTM) I & II', sasaran: '35 Staf & PJ', pelaksana: 'Kapus & Tim Mutu', lokasi: 'Aula Puskesmas', frekuensi: '2 Kali/Thn', tanggalWaktu: 'Jun & Des', months: [false,false,false,false,false,true,false,false,false,false,false,true], output: '2 Dokumen Rekomendasi RTM' }
            ]
        },
        rabModule: {
            enabled: true,
            orientation: 'landscape',
            judul: 'Tabel 3. Rencana Anggaran Biaya (RAB) Program PMKP Tahun Anggaran ' + yr,
            catatan: 'Sumber Pembiayaan: Anggaran Operasional BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '. Pelaksanaan anggaran mengacu pada standar biaya umum Pemerintah Kabupaten Bondowoso.',
            rows: [
                { uraian: 'Konsumsi Rapat Tinjauan Manajemen (RTM) — Snack & Makan Siang', volume: 35, satuan: 'Org', frekuensi: 2, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BLUD' },
                { uraian: 'Konsumsi Pembukaan & Penutupan Audit Internal (Snack)', volume: 30, satuan: 'Org', frekuensi: 4, satuanFrek: 'Kali', hargaSatuan: 20000, sumberDana: 'BLUD' },
                { uraian: 'Penggandaan Instrumen Daftar Tilik Audit, Kuesioner SKM & Laporan', volume: 12, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Tahun', hargaSatuan: 100000, sumberDana: 'BLUD' },
                { uraian: 'ATK & Media Edukasi Keselamatan Pasien / Poster 5 Momen Cuci Tangan', volume: 1, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Tahun', hargaSatuan: 700000, sumberDana: 'BLUD' }
            ]
        },
        lampirans: [
            {
                judul: 'INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI PROGRAM PMKP',
                intro: 'Lampiran ini menetapkan target indikator keberhasilan program yang wajib dicapai sepanjang Tahun Anggaran ' + yr + ' serta instrumen monitoring dan evaluasi dalam siklus PDCA/PDSA.',
                orientation: 'landscape',
                tables: [
                    {
                        judul: 'Tabel Lampiran 1. Matriks Indikator Target Program PMKP dan Instrumen Monev',
                        cols: ['No', 'Indikator Keberhasilan Program', 'Target', 'Sumber Data / Instrumen Monev', 'Frekuensi Evaluasi', 'Penanggung Jawab'],
                        rows: [
                            ['1', 'Kepatuhan Kebersihan Tangan (INM)', '>= 85%', 'Lembar Observasi 5 Momen WHO', 'Bulanan', 'Koordinator PPI'],
                            ['2', 'Kepatuhan Penggunaan APD (INM)', '100%', 'Daftar Tilik Audit APD Unit', 'Bulanan', 'Koordinator PPI'],
                            ['3', 'Kepatuhan Identifikasi Pasien (INM)', '100%', 'Lembar Audit Identifikasi Pasien', 'Bulanan', 'Koordinator KP'],
                            ['4', 'Ketepatan Waktu Pelaporan INM ke Portal Kemenkes', '100%', 'Rekap Bukti Unggah Portal Mutu Fasyankes', 'Bulanan', 'Ketua Tim Mutu'],
                            ['5', 'Persentase Penyelesaian Tindak Lanjut Audit Internal', '>= 90%', 'Matriks RTL & Berita Acara Verifikasi Auditor', 'Semesteran', 'Ketua Tim Audit Internal'],
                            ['6', 'Indeks Kepuasan Masyarakat (IKM)', '>= 85,00', 'Kuesioner SKM 9 Unsur PermenPANRB', 'Semesteran', 'Tim Pengaduan & Mutu']
                        ]
                    }
                ],
                outro: ''
            }
        ]
    };
}

function buildPresetKAPIlpKlaster2() {
    var yr = getDefaultYear();
    return {
        judul: 'PROGRAM PELAYANAN KESEHATAN KLASTER 2 (IBU, ANAK DAN REMAJA) UPTD PUSKESMAS JAMBESARI',
        subjudul: 'Klaster 2 Ibu, Anak dan Remaja — Integrasi Layanan Primer (ILP)',
        klaster: 'Klaster 2 (Ibu, Anak dan Remaja)',
        sumberDana: 'BOK & BLUD UPTD Puskesmas Jambesari',
        penyusun: 'Tim Klaster 2 (Ibu, Anak dan Remaja)',
        jabatanPenyusun: 'Penanggung Jawab Klaster 2',
        ringkasan: {
            why: 'Data PKP, PWS KIA/Gizi, dan hasil SMD tahun sebelumnya menunjukkan cakupan ANC K6 (86%) dan D/S balita (79%) masih di bawah target SPM, masih terdapat ibu hamil KEK/anemia, balita berat badan tidak naik (T)/stunting, serta kepatuhan konsumsi TTD remaja putri yang belum optimal.',
            whatOutput: 'Terlaksananya 5 kegiatan pokok Klaster 2 dengan output: cakupan K6 & persalinan fasyankes 100%, 36 sesi Kelas Ibu Hamil di 9 desa, pemantauan pertumbuhan pada 45 Posyandu (D/S >= 85%), imunisasi dasar lengkap >= 95%, serta skrining & TTD remaja putri di 12 sekolah (>= 80%).',
            who: 'Penanggung Jawab: PJ Klaster 2; Pelaksana: Dokter, Bidan Koordinator, 9 Bidan Desa, Nutrisionis, Perawat Anak/UKGS, Promkes; Lintas Sektor: Camat, 9 Kepala Desa, TP PKK, Kader Posyandu, & Kepala Sekolah SMP/SMA.',
            whom: '420 ibu hamil, 405 ibu bersalin/nifas & neonatus, 1.850 bayi/balita pada 45 Posyandu, 2.100 anak usia sekolah & remaja (termasuk 680 remaja putri) di 9 desa wilayah kerja Kec. Jambesari Darussholah.',
            when: 'Januari s.d. Desember ' + yr + ' (Posyandu & PWS bulanan 12 kali/tahun; Kelas Ibu Hamil 4 kali/desa di 9 desa = 36 sesi; kunjungan rumah Risti 24 kali/tahun; skrining anak sekolah/remaja 12 kali/tahun).',
            where: 'Ruang Klaster 2 UPTD Puskesmas Jambesari, 9 Pustu/Polindes, 45 Posyandu Siklus Hidup, rumah sasaran Risti, dan 12 sekolah (SD/SMP/SMA/Madrasah) di wilayah kerja.',
            how: 'Pelayanan berbasis siklus hidup ILP dan siklus PDCA/PDSA: pemetaan kohort sasaran/PWS (Plan), pelayanan terpadu dalam & luar gedung bersama kader (Do), audit PWS KIA/e-PPGBM & AMP bulanan (Check/Study), serta sweeping mangkir, PMT lokal, dan rujukan berjenjang (Act).',
            budget: 'Total Rp 17.000.000 (Tujuh Belas Juta Rupiah) bersumber dari dana BOK & BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.'
        },
        sections: [
            {
                judul: 'PENDAHULUAN',
                intro: 'Transformasi layanan kesehatan primer melalui Integrasi Layanan Primer (ILP) sesuai Permenkes Nomor 19 Tahun 2024 menempatkan Klaster 2 (Kesehatan Ibu, Anak, dan Remaja) sebagai garda terdepan pelayanan berbasis siklus hidup sejak masa kehamilan, persalinan, bayi, balita, anak prasekolah, usia sekolah, hingga remaja. Kerangka Acuan Program (KAP) Klaster 2 Tahun ' + yr + ' ini menjadi panduan operasional terukur bagi seluruh petugas dalam gedung, Pustu, dan Posyandu di wilayah kerja UPTD Puskesmas Jambesari.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'LATAR BELAKANG',
                intro: 'Berdasarkan hasil Penilaian Kinerja Puskesmas (PKP), data PWS KIA/Gizi (e-PPGBM), dan Survei Mawas Diri (SMD) tahun sebelumnya di Kecamatan Jambesari Darussholah, masih ditemukan kesenjangan capaian pada kunjungan antenatal terpadu K6 (86% dari target SPM 100%), cakupan balita ditimbang D/S (79% dari target >= 85%), ditemukannya kasus ibu hamil KEK/anemia dan balita dengan berat badan tidak naik (T) berisiko stunting, serta masih rendahnya kepatuhan minum Tablet Tambah Darah (TTD) remaja putri.\n\nAkar masalah meliputi keterlambatan deteksi dini kehamilan risiko tinggi di tingkat desa, belum optimalnya kunjungan rumah pasca-Posyandu oleh kader ILP, serta perlunya penguatan edukasi terpadu di sekolah. Oleh karena itu, disusun KAP Klaster 2 Tahun ' + yr + ' sebagai pedoman operasional berkesinambungan berbasis PDCA/PDSA.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'TUJUAN UMUM DAN TUJUAN KHUSUS',
                intro: '',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    {
                        judul: 'Tujuan Umum',
                        isi: 'Meningkatkan derajat kesehatan ibu hamil, bersalin, nifas, bayi, balita, anak usia sekolah, dan remaja serta mencegah kematian ibu/bayi dan stunting melalui pelayanan Klaster 2 ILP yang bermutu di wilayah kerja UPTD Puskesmas Jambesari Tahun ' + yr + '.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tujuan Khusus',
                        isi: '1. Meningkatkan cakupan pelayanan antenatal terpadu (K6 termasuk pemeriksaan USG dokter & laboratorium) serta persalinan di fasilitas kesehatan mencapai 100% SPM.\n2. Meningkatkan cakupan partisipasi penimbangan balita (D/S >= 85%), imunisasi dasar lengkap (>= 95%), serta tatalaksana balita berat badan tidak naik (T) dan gizi kurang.\n3. Melaksanakan Kelas Ibu Hamil terpadu pada 9 desa (4 pertemuan/desa) dengan peningkatan pengetahuan tanda bahaya kehamilan >= 85% peserta.\n4. Menyelenggarakan penjaringan kesehatan anak sekolah, skrining anemia, dan pemberian TTD remaja putri pada 12 sekolah dengan cakupan >= 80%.',
                        orientation: 'inherit',
                        tables: []
                    }
                ]
            },
            {
                judul: 'KEGIATAN POKOK DAN RINCIAN KEGIATAN',
                intro: 'Program Klaster 2 (Ibu, Anak dan Remaja) Tahun ' + yr + ' meliputi 5 kegiatan pokok terintegrasi dengan kejelasan pelaksana, peran lintas sektor, dan output terukur:',
                orientation: 'landscape',
                role: 'normal',
                tables: [
                    {
                        judul: 'Tabel 1. Rincian Kegiatan Pokok, Pelaksana, Peran Lintas Program/Sektor, dan Output Program Klaster 2',
                        cols: ['No', 'Kegiatan Pokok', 'Rincian Kegiatan', 'Pelaksana / PJ', 'Lintas Program / Sektor', 'Output yang Dihasilkan'],
                        rows: [
                            ['1', 'Pelayanan ANC Terpadu (K6), Persalinan Aman & Nifas', 'Pemeriksaan 10T, USG trimester I & III oleh dokter, skrining triple eliminasi & Hb, perencanaan P4K, kunjungan nifas/neonatal', 'Dokter, Bidan Koordinator & 9 Bidan Desa', 'Laboratorium, Farmasi, Gizi, Kepala Desa', '100% Bumil K6, 100% Persalinan Fasyankes, 12 Laporan PWS KIA'],
                            ['2', 'Pelaksanaan Kelas Ibu Hamil Terpadu (9 Desa)', 'Edukasi kelompok 4 pertemuan/desa (kehamilan, persalinan, nifas/BBL, gizi & senam hamil), pre/post-test, pemasangan stiker P4K', 'Bidan Desa, Nutrisionis, Promkes', 'Kader Posyandu, TP PKK Desa, Perangkat Desa', '36 Sesi Kelas Bumil terlaksana, >= 85% skor post-test meningkat'],
                            ['3', 'Pemantauan Pertumbuhan Balita, Imunisasi & Intervensi Gizi', 'Penimbangan & pengukuran antropometri di 45 Posyandu, imunisasi rutin/kejar, konseling PMBA, pendampingan balita T & PMT lokal', 'Nutrisionis, Koordinator Imunisasi, Bidan Desa', 'Kader Posyandu (225 Org), Desa, Klaster 4', '45 Posyandu aktif/bln (D/S >= 85%), IDL >= 95%, laporan e-PPGBM'],
                            ['4', 'Kunjungan Rumah Bumil Risti & Balita Bermasalah Gizi', 'Pelacakan sasaran mangkir, pemantauan langsung bumil KEK/anemia/preeklampsia & balita weight faltering/stunting, rujukan dokter', 'Tim Klaster 2 (Bidan, Gizi, Perawat)', 'Kader Pustu/Posyandu, RT/RW, Keluarga', '24 Kali kunjungan rumah terdokumentasi & 100% Risti tertangani'],
                            ['5', 'Penjaringan Anak Sekolah, Skrining Anemia & TTD Remaja Putri', 'Penjaringan kesehatan peserta didik kelas 1, 7, 10; pemeriksaan Hb remaja putri; edukasi kespro & gizi; distribusi/pemantauan TTD mingguan', 'PJ Remaja/UKS, Perawat Gigi, Analis Lab, Gizi', '12 Sekolah (SD/SMP/SMA/Madrasah), Guru UKS', '12 Laporan skrining sekolah, >= 80% remaja putri konsumsi TTD rutin']
                        ]
                    }
                ],
                subs: []
            },
            {
                judul: 'CARA MELAKSANAKAN KEGIATAN',
                intro: 'Seluruh rangkaian layanan Klaster 2 dilaksanakan mengikuti standar ILP dan siklus pengendalian PDCA/PDSA:',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    {
                        judul: 'Tahap Perencanaan (Plan)',
                        isi: '1. Pemutakhiran data sasaran riil (kohort ibu hamil, bayi/balita, dan peserta didik) bersama 9 Bidan Desa, Kader Pustu, dan sekolah.\n2. Penyusunan jadwal RPK Bulanan, KAK kegiatan operasional, serta persiapan logistik (buku KIA, vaksin, stik Hb, TTD, alat antropometri terkalibrasi).',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Pelaksanaan (Do)',
                        isi: '1. Pelayanan dalam gedung harian di Ruang Klaster 2 (ANC terpadu, MTBS/MTBM, KB, imunisasi, konsultasi gizi & remaja).\n2. Pelayanan luar gedung melalui Posyandu Siklus Hidup bulanan, Kelas Ibu Hamil di balai desa, penjaringan ke sekolah, dan kunjungan rumah sasaran risiko tinggi.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Pemantauan & Analisis (Check / Study)',
                        isi: '1. Pengolahan dan validasi data PWS KIA, e-PPGBM, dan ASIK Imunisasi setiap akhir bulan untuk memetakan desa dengan cakupan merah/kuning.\n2. Analisis akar masalah desa berkinerja rendah pada pertemuan evaluasi klaster dan Lokmin Bulanan.',
                        orientation: 'inherit',
                        tables: []
                    },
                    {
                        judul: 'Tahap Tindak Lanjut & Standardisasi (Act)',
                        isi: '1. Melakukan sweeping sasaran mangkir (bumil belum K6, balita tidak datang Posyandu, balita belum imunisasi) bersama kader desa.\n2. Merujuk kasus komplikasi kebidanan/gizi buruk ke FKTL serta memperbarui SOP/alur layanan apabila ditemukan hambatan sistemik.',
                        orientation: 'inherit',
                        tables: []
                    }
                ]
            },
            {
                judul: 'SASARAN',
                intro: '1. Sasaran Ibu: 420 ibu hamil serta 405 ibu bersalin, ibu nifas, dan bayi baru lahir di 9 desa wilayah kerja Kecamatan Jambesari Darussholah.\n2. Sasaran Bayi & Balita: 1.850 bayi dan balita usia 0–59 bulan pada 45 Posyandu binaan.\n3. Sasaran Anak Usia Sekolah & Remaja: 2.100 peserta didik (SD/MI, SMP/MTs, SMA/MA) termasuk 680 remaja putri pada 12 institusi pendidikan.\n4. Sasaran Pelaksana & Mitra: 9 Bidan Desa, 225 Kader Posyandu Siklus Hidup, dan 12 Guru UKS.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'JADWAL PELAKSANAAN KEGIATAN',
                intro: 'Pelaksanaan Program Klaster 2 (Ibu, Anak dan Remaja) dijadwalkan sepanjang Januari s.d. Desember ' + yr + ' sesuai matriks berikut:',
                orientation: 'landscape',
                role: 'jadwal',
                tables: [],
                subs: []
            },
            {
                judul: 'PEMBIAYAAN / RENCANA ANGGARAN BIAYA (RAB)',
                intro: 'Kebutuhan pembiayaan Program Klaster 2 Tahun Anggaran ' + yr + ' bersumber dari dana BOK dan BLUD UPTD Puskesmas Jambesari dengan rincian volume, frekuensi, dan harga satuan sebagai berikut:',
                orientation: 'landscape',
                role: 'rab',
                tables: [],
                subs: []
            },
            {
                judul: 'EVALUASI PELAKSANAAN KEGIATAN DAN PELAPORAN',
                intro: '1. Evaluasi ketepatan jadwal, cakupan PWS KIA/Gizi, dan tren status gizi balita dilaksanakan setiap bulan pada rapat internal Klaster 2 dan Lokakarya Mini (Lokmin) Bulanan Puskesmas.\n2. Evaluasi lintas sektor bersama Camat, 9 Kepala Desa, TP PKK, dan perwakilan sekolah dilaksanakan setiap triwulan melalui Lokakarya Mini Lintas Sektor untuk menindaklanjuti dukungan mobilisasi sasaran dan PMT desa.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'PENCATATAN, PELAPORAN, DAN EVALUASI KEGIATAN',
                intro: '1. Pencatatan harian/bulanan dilaksanakan pada Rekam Medis Elektronik (RME), Kohort KIA, aplikasi e-PPGBM, ASIK (Aplikasi Sehat IndonesiaKu), serta kelengkapan bukti kegiatan luar gedung (UDNF, foto geotagging, daftar hadir, pre/post-test, dan SPJ).\n2. Penanggung Jawab Klaster 2 merekapitulasi laporan bulanan paling lambat tanggal 5 bulan berikutnya untuk disampaikan kepada Kepala UPTD Puskesmas Jambesari dan Dinas Kesehatan Kabupaten Bondowoso.\n3. Evaluasi akhir tahun digunakan sebagai dasar analisis masalah dan penyusunan RUK/RPK Klaster 2 Tahun ' + (parseInt(yr, 10) + 1) + '.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            }
        ],
        jadwalModule: {
            enabled: true,
            mode: 'gantt12',
            orientation: 'landscape',
            judul: 'Tabel 2. Matriks Jadwal Pelaksanaan Program Klaster 2 (Ibu, Anak & Remaja) Tahun ' + yr,
            rows: [
                { kegiatan: 'Pelayanan ANC Terpadu (K6) & PWS KIA Bulanan', sasaran: '420 Bumil (9 Desa)', pelaksana: 'Dokter & Bidan', lokasi: 'Puskesmas & Pustu', frekuensi: '12 Kali/Thn', tanggalWaktu: 'Setiap Bulan', months: [true,true,true,true,true,true,true,true,true,true,true,true], output: '12 Laporan PWS KIA (K6 100%)' },
                { kegiatan: 'Kelas Ibu Hamil Terpadu (9 Desa x 4 Sesi)', sasaran: '135 Bumil/Angkatan', pelaksana: 'Bidan, Gizi, Promkes', lokasi: '9 Balai Desa', frekuensi: '36 Sesi/Thn', tanggalWaktu: 'Mar–Nov', months: [false,false,true,true,true,true,true,true,true,true,true,false], output: '36 Sesi UDNF & Pre/Post-Test' },
                { kegiatan: 'Posyandu Siklus Hidup, Pemantauan Gizi & Imunisasi', sasaran: '1.850 Balita (45 Posy)', pelaksana: 'Gizi, Imunisasi, Kader', lokasi: '45 Posyandu', frekuensi: '12 Kali/Thn', tanggalWaktu: 'Setiap Bulan', months: [true,true,true,true,true,true,true,true,true,true,true,true], output: '12 Laporan e-PPGBM & ASIK' },
                { kegiatan: 'Kunjungan Rumah Bumil Risti & Balita Bermasalah Gizi', sasaran: 'Bumil Risti & Balita T', pelaksana: 'Tim Klaster 2', lokasi: 'Rumah Sasaran (9 Desa)', frekuensi: '24 Kali/Thn', tanggalWaktu: '2x / Bulan', months: [true,true,true,true,true,true,true,true,true,true,true,true], output: '24 Laporan Pendampingan' },
                { kegiatan: 'Penjaringan Anak Sekolah, Skrining Hb & TTD Rematri', sasaran: '2.100 Siswa / 680 Rematri', pelaksana: 'PJ UKS, Lab, Gizi', lokasi: '12 Sekolah', frekuensi: '12 Kali/Thn', tanggalWaktu: 'Feb, Agt–Nov', months: [false,true,false,false,false,false,false,true,true,true,true,false], output: '12 Laporan Skrining & TTD' },
                { kegiatan: 'Evaluasi PWS Klaster 2 & Lokmin Lintas Sektor', sasaran: '9 Desa & Lintas Sektor', pelaksana: 'Kapus & PJ Klaster 2', lokasi: 'Aula Puskesmas', frekuensi: '4 Kali/Thn', tanggalWaktu: 'Mar, Jun, Sep, Des', months: [false,false,true,false,false,true,false,false,true,false,false,true], output: '4 Dokumen RTL Lintas Sektor' }
            ]
        },
        rabModule: {
            enabled: true,
            orientation: 'landscape',
            judul: 'Tabel 3. Rencana Anggaran Biaya (RAB) Program Klaster 2 Tahun Anggaran ' + yr,
            catatan: 'Sumber Pembiayaan: Dana Bantuan Operasional Kesehatan (BOK) dan BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.',
            rows: [
                { uraian: 'Transport Petugas Pelaksanaan Kelas Ibu Hamil di 9 Desa (4 Pertemuan/Desa)', volume: 2, satuan: 'Org', frekuensi: 36, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BOK' },
                { uraian: 'Konsumsi Snack Peserta Kelas Ibu Hamil di 9 Desa', volume: 15, satuan: 'Org', frekuensi: 36, satuanFrek: 'Kali', hargaSatuan: 15000, sumberDana: 'BOK' },
                { uraian: 'Transport Petugas Kunjungan Rumah Bumil Risti & Balita Bermasalah Gizi', volume: 2, satuan: 'Org', frekuensi: 24, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BOK' },
                { uraian: 'Transport Petugas Penjaringan Sekolah & Skrining Anemia Remaja Putri', volume: 3, satuan: 'Org', frekuensi: 12, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BOK' },
                { uraian: 'Penggandaan Modul Edukasi, Formulir Skrining, Stiker P4K & Kohort PWS', volume: 1, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Tahun', hargaSatuan: 1100000, sumberDana: 'BLUD' }
            ]
        },
        lampirans: [
            {
                judul: 'INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI PROGRAM KLASTER 2 (IBU, ANAK DAN REMAJA)',
                intro: 'Lampiran ini menetapkan target indikator keberhasilan Program Klaster 2 (Ibu, Anak dan Remaja) Tahun ' + yr + ' beserta instrumen pemantauan dan evaluasi berjenjang.',
                orientation: 'landscape',
                tables: [
                    {
                        judul: 'Tabel Lampiran 1. Matriks Indikator Target Program Klaster 2 dan Instrumen Monev',
                        cols: ['No', 'Indikator Keberhasilan Program', 'Target', 'Sumber Data / Instrumen Monev', 'Frekuensi Evaluasi', 'Penanggung Jawab'],
                        rows: [
                            ['1', 'Cakupan Pelayanan Antenatal Terpadu (K6)', '100%', 'Kohort Ibu & Laporan PWS KIA', 'Bulanan', 'Bidan Koordinator'],
                            ['2', 'Persalinan di Fasilitas Pelayanan Kesehatan (PF)', '100%', 'Register Persalinan & PWS KIA', 'Bulanan', 'Bidan Koordinator'],
                            ['3', 'Partisipasi Penimbangan Balita di Posyandu (D/S)', '>= 85%', 'Aplikasi e-PPGBM & Rekap Posyandu', 'Bulanan', 'Nutrisionis'],
                            ['4', 'Cakupan Imunisasi Dasar Lengkap (IDL)', '>= 95%', 'Aplikasi ASIK & Register Imunisasi', 'Bulanan', 'Koordinator Imunisasi'],
                            ['5', 'Persentase Bumil Risti & Balita T Mendapat Pendampingan', '100%', 'Kartu Kunjungan Rumah & Register Risti', 'Bulanan', 'PJ Klaster 2'],
                            ['6', 'Cakupan Skrining Kesehatan & Konsumsi TTD Remaja Putri', '>= 80%', 'Rekap Penjaringan UKS & Kartu Kontrol TTD', 'Semesteran', 'PJ Remaja / UKS']
                        ]
                    }
                ],
                outro: ''
            }
        ]
    };
}

function buildPresetKAKAuditInternal() {
    var yr = getDefaultYear();
    return {
        judul: 'PELAKSANAAN AUDIT INTERNAL MUTU PELAYANAN SEMESTER I TAHUN ' + yr,
        subjudul: 'Turunan KAP Program Peningkatan Mutu dan Keselamatan Pasien (Klaster 1 Manajemen)',
        klaster: 'Klaster 1 Manajemen (Tim Audit Internal)',
        sumberDana: 'BLUD UPTD Puskesmas Jambesari',
        penyusun: 'Tim Audit Internal UPTD Puskesmas Jambesari',
        jabatanPenyusun: 'Ketua Tim Audit Internal',
        ringkasan: {
            why: 'Masih ditemukan variasi kepatuhan pengisian RME, identifikasi pasien, dan penyimpanan obat emergensi sehingga perlu audit objektif sebelum RTM Semester I.',
            whatOutput: 'Terlaksananya Audit Internal Semester I pada 5 area klaster dengan output: 5 berkas daftar tilik terisi, formulir LKS, Berita Acara, dan 1 Laporan Hasil Audit Internal lengkap dengan RTL.',
            who: 'Pelaksana: 6 orang Tim Auditor Internal; Penanggung Jawab: Ketua Tim Mutu; Koordinasi: seluruh PJ Klaster 1–4 & Lintas Klaster.',
            whom: '5 area layanan (Klaster 1–4 & Lintas Klaster) melibatkan 24 orang perwakilan auditee/PJ unit dan 6 auditor (total 30 orang).',
            when: '18 s.d. 22 Mei ' + yr + ' (5 hari kerja, 1 kali pelaksanaan pada Semester I).',
            where: 'Aula dan seluruh ruang layanan UPTD Puskesmas Jambesari.',
            how: 'Triangulasi bukti (telaah dokumen 30%, wawancara 30%, observasi langsung 40%) menggunakan daftar tilik standar, dilanjutkan analisis akar masalah & kesepakatan RTL.',
            budget: 'Total Rp 1.500.000 (Satu Juta Lima Ratus Ribu Rupiah) bersumber dari dana BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.'
        },
        sections: [
            {
                judul: 'PENDAHULUAN',
                intro: 'Audit internal merupakan mekanisme penilaian objektif dan sistematis yang dilaksanakan oleh tim internal Puskesmas untuk membandingkan kesesuaian pelaksanaan pelayanan dengan standar akreditasi, pedoman, panduan, serta SOP yang berlaku. Kerangka Acuan Kegiatan (KAK) ini merupakan penjabaran operasional dari KAP PMKP Tahun ' + yr + ' khusus untuk pelaksanaan Audit Internal Semester I Tahun ' + yr + ' di UPTD Puskesmas Jambesari.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'LATAR BELAKANG',
                intro: 'Hasil pengukuran INM triwulan sebelumnya dan supervisi ruang layanan menunjukkan masih adanya variasi kepatuhan petugas dalam pengisian Rekam Medis Elektronik (RME), pelaksanaan identifikasi pasien di ruang rawat inap dan IGD, serta penyimpanan obat emergensi. Diperlukan kegiatan Audit Internal Semester I yang terarah untuk memetakan tingkat kepatuhan riil tiap klaster dan merumuskan tindakan korektif berbasis bukti sebelum Rapat Tinjauan Manajemen (RTM).',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'TUJUAN UMUM DAN TUJUAN KHUSUS',
                intro: '',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    { judul: 'Tujuan Umum', isi: 'Memperoleh data objektif mengenai kesesuaian penyelenggaraan pelayanan dan manajemen di seluruh klaster UPTD Puskesmas Jambesari terhadap standar akreditasi dan regulasi internal.', orientation: 'inherit', tables: [] },
                    { judul: 'Tujuan Khusus', isi: '1. Menilai tingkat kepatuhan pelaksanaan SOP prioritas pada 5 area audit (Klaster 1–4 dan Lintas Klaster).\n2. Mengidentifikasi temuan ketidaksesuaian (minor/mayor) beserta akar penyebabnya pada masing-masing unit kerja.\n3. Menyepakati Rencana Tindak Lanjut (RTL) perbaikan terukur dengan batas waktu penyelesaian maksimal 30 hari kerja.', orientation: 'inherit', tables: [] }
                ]
            },
            {
                judul: 'KEGIATAN POKOK DAN RINCIAN KEGIATAN',
                intro: 'Kegiatan pokok adalah Pelaksanaan Audit Internal Mutu Semester I Tahun ' + yr + ', dengan rincian tahapan:\n1. Rapat persiapan Tim Audit Internal: penetapan lingkup, kriteria audit, pembagian auditor independen (auditor tidak mengaudit unitnya sendiri), dan finalisasi instrumen daftar tilik.\n2. Pemberitahuan jadwal dan lingkup audit kepada seluruh Penanggung Jawab Klaster/Unit (auditee) minimal H-7.\n3. Pertemuan pembukaan (opening meeting) bersama Kepala Puskesmas dan seluruh auditee.\n4. Pelaksanaan audit lapangan melalui telaah dokumen, wawancara petugas, dan observasi simulasi/pelayanan pada 5 unit klaster.\n5. Pertemuan penutupan (closing meeting), penandatanganan Berita Acara Temuan Audit, dan penyusunan Laporan Hasil Audit Internal.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'CARA MELAKSANAKAN KEGIATAN',
                intro: '1. Metode pengumpulan bukti menggunakan triangulasi: telaah regulasi/rekam bukti (30%), wawancara petugas (30%), dan observasi langsung proses pelayanan (40%).\n2. Penilaian dilakukan menggunakan instrumen Daftar Tilik Audit terstandar dengan skor kepatuhan (%) untuk memetakan area hijau (>=80%), kuning (60–79%), dan merah (<60%).\n3. Setiap temuan ketidaksesuaian dicatat pada Formulir Laporan Ketidaksesuaian (LKS) untuk dianalisis akar masalahnya bersama auditee guna menyusun rencana PDSA.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'SASARAN',
                intro: '1. Objek Audit (Auditee): 5 area layanan yaitu Klaster 1 Manajemen, Klaster 2 Ibu & Anak, Klaster 3 Usia Dewasa & Lansia, Klaster 4 P2M, serta Lintas Klaster (IGD, Rawat Inap, Farmasi, Laboratorium, Rekam Medis).\n2. Jumlah Peserta: 6 orang Tim Auditor Internal dan 24 orang perwakilan auditee/PJ unit (total 30 orang).\n3. Target Output: 100% unit klaster teraudit sesuai jadwal, 5 berkas daftar tilik terisi lengkap, 1 dokumen Laporan Hasil Audit Internal, dan 100% temuan memiliki RTL yang disepakati.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'JADWAL PELAKSANAAN KEGIATAN',
                intro: 'Kegiatan dilaksanakan selama 5 hari kerja bertempat di Aula dan seluruh ruang pelayanan UPTD Puskesmas Jambesari dengan rincian waktu sebagai berikut:',
                orientation: 'landscape',
                role: 'jadwal',
                tables: [],
                subs: []
            },
            {
                judul: 'PEMBIAYAAN / RENCANA ANGGARAN BIAYA (RAB)',
                intro: 'Biaya pelaksanaan kegiatan dibebankan pada anggaran operasional BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + ' dengan rincian sebagai berikut:',
                orientation: 'portrait',
                role: 'rab',
                tables: [],
                subs: []
            },
            {
                judul: 'EVALUASI PELAKSANAAN KEGIATAN DAN PELAPORAN',
                intro: 'Evaluasi ketepatan waktu, kehadiran auditor/auditee, dan kelengkapan pengisian instrumen dilakukan langsung oleh Koordinator Tim Audit Internal pada hari terakhir pelaksanaan. Hasil audit wajib diverifikasi dan dilaporkan kepada Ketua Tim Mutu paling lambat 7 hari kerja setelah closing meeting.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'PENCATATAN, PELAPORAN, DAN EVALUASI KEGIATAN',
                intro: '1. Seluruh bukti kegiatan (Undangan, Daftar Hadir, Notulensi opening/closing meeting, Daftar Tilik Audit, Formulir LKS, dan Foto dokumentasi) diarsipkan oleh Sekretariat Tim Mutu.\n2. Laporan Hasil Audit Internal disampaikan secara resmi kepada Kepala UPTD Puskesmas Jambesari sebagai agenda wajib pada Rapat Tinjauan Manajemen (RTM) Semester I.\n3. Verifikasi efektivitas tindak lanjut auditee dilakukan 30 hari setelah closing meeting oleh Tim Auditor Internal.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            }
        ],
        jadwalModule: {
            enabled: true,
            mode: 'detail',
            orientation: 'landscape',
            judul: 'Tabel 1. Jadwal Operasional Pelaksanaan Audit Internal Semester I Tahun ' + yr,
            rows: [
                { kegiatan: 'Opening Meeting & Audit Klaster 1 (Manajemen)', sasaran: '30 Org (All PJ & Auditor)', pelaksana: 'Kapus & Tim Auditor', lokasi: 'Aula & Ruang TU', frekuensi: '1 Kali', tanggalWaktu: 'Senin, 18 Mei ' + yr + '\n08.00 – 13.00 WIB', months: [false,false,false,false,true,false,false,false,false,false,false,false], output: 'UDNF Opening & Daftar Tilik K1' },
                { kegiatan: 'Audit Lapangan Klaster 2 (Ibu, Anak & Remaja)', sasaran: '5 Staf Klaster 2', pelaksana: 'Tim Auditor A (3 Org)', lokasi: 'Ruang KIA, KB, Imunisasi', frekuensi: '1 Kali', tanggalWaktu: 'Selasa, 19 Mei ' + yr + '\n08.30 – 13.00 WIB', months: [false,false,false,false,true,false,false,false,false,false,false,false], output: 'Daftar Tilik & LKS Klaster 2' },
                { kegiatan: 'Audit Lapangan Klaster 3 (Dewasa & Lansia) & Klaster 4 (P2M)', sasaran: '6 Staf Klaster 3 & 4', pelaksana: 'Tim Auditor B (3 Org)', lokasi: 'Poli Umum, Lansia, P2M', frekuensi: '1 Kali', tanggalWaktu: 'Rabu, 20 Mei ' + yr + '\n08.30 – 13.00 WIB', months: [false,false,false,false,true,false,false,false,false,false,false,false], output: 'Daftar Tilik & LKS Klaster 3 & 4' },
                { kegiatan: 'Audit Lintas Klaster (IGD, Rawat Inap, Farmasi, Lab, RME)', sasaran: '8 Staf Lintas Klaster', pelaksana: 'Tim Auditor A & B', lokasi: 'IGD, Ranap, Farmasi, Lab', frekuensi: '1 Kali', tanggalWaktu: 'Kamis, 21 Mei ' + yr + '\n08.30 – 13.30 WIB', months: [false,false,false,false,true,false,false,false,false,false,false,false], output: 'Daftar Tilik & LKS Lintas Klaster' },
                { kegiatan: 'Closing Meeting, Penandatanganan BA & Kesepakatan RTL', sasaran: '30 Org (All PJ & Auditor)', pelaksana: 'Kapus & Ketua Tim Audit', lokasi: 'Aula Puskesmas', frekuensi: '1 Kali', tanggalWaktu: 'Jumat, 22 Mei ' + yr + '\n08.30 – 11.30 WIB', months: [false,false,false,false,true,false,false,false,false,false,false,false], output: 'Berita Acara, Matriks RTL & Laporan' }
            ]
        },
        rabModule: {
            enabled: true,
            orientation: 'portrait',
            judul: 'Tabel 2. Rencana Anggaran Biaya (RAB) Kegiatan Audit Internal Semester I',
            catatan: 'Dibebankan pada DPA BLUD UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.',
            rows: [
                { uraian: 'Konsumsi Snack Opening Meeting & Closing Meeting', volume: 30, satuan: 'Org', frekuensi: 2, satuanFrek: 'Kali', hargaSatuan: 20000, sumberDana: 'BLUD' },
                { uraian: 'Penggandaan Instrumen Daftar Tilik Audit & Formulir LKS', volume: 5, satuan: 'Unit', frekuensi: 1, satuanFrek: 'Paket', hargaSatuan: 40000, sumberDana: 'BLUD' },
                { uraian: 'ATK & Penjilidan Laporan Hasil Audit Internal', volume: 1, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Kegiatan', hargaSatuan: 100000, sumberDana: 'BLUD' }
            ]
        },
        lampirans: [
            {
                judul: 'INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI KEGIATAN AUDIT INTERNAL',
                intro: 'Lampiran ini menetapkan target indikator keberhasilan spesifik untuk kegiatan Pelaksanaan Audit Internal Semester I Tahun ' + yr + ' serta instrumen verifikasinya.',
                orientation: 'landscape',
                tables: [
                    {
                        judul: 'Tabel Lampiran 1. Matriks Indikator Target Kegiatan Audit Internal dan Instrumen Monev',
                        cols: ['No', 'Indikator Keberhasilan Kegiatan', 'Target', 'Instrumen / Bukti Verifikasi', 'Waktu Evaluasi', 'Penanggung Jawab'],
                        rows: [
                            ['1', 'Persentase Unit Klaster Teraudit Sesuai Jadwal (5 Area)', '100%', 'Daftar Hadir & Daftar Tilik Audit 5 Area', 'Hari ke-5 (Closing)', 'Ketua Tim Audit Internal'],
                            ['2', 'Tingkat Kehadiran Auditor dan Auditee pada Opening & Closing Meeting', '>= 90%', 'Daftar Hadir Opening & Closing Meeting', 'Hari ke-1 & ke-5', 'Sekretaris Tim Audit'],
                            ['3', 'Kelengkapan Pengisian Instrumen Daftar Tilik & Formulir LKS', '100%', 'Berkas Daftar Tilik & Formulir LKS Terverifikasi', 'H+3 Pasca Audit', 'Ketua Tim Audit Internal'],
                            ['4', 'Persentase Temuan Ketidaksesuaian yang Memiliki RTL Disepakati', '100%', 'Berita Acara & Matriks RTL Bertandatangan', 'Hari ke-5 (Closing)', 'Ketua Tim Audit & Auditee'],
                            ['5', 'Ketepatan Waktu Penyerahan Laporan Hasil Audit kepada Kapus', '<= 7 Hari Kerja', 'Tanda Terima Laporan Hasil Audit Internal', 'H+7 Pasca Audit', 'Ketua Tim Mutu'],
                            ['6', 'Penyelesaian Verifikasi Tindak Lanjut Temuan Audit oleh Auditee', '>= 90%', 'Lembar Verifikasi TL Pasca 30 Hari', 'H+30 Pasca Audit', 'Tim Auditor Internal']
                        ]
                    }
                ],
                outro: ''
            }
        ]
    };
}

function buildPresetKAKIlpKelasBumil() {
    var yr = getDefaultYear();
    return {
        judul: 'PELAKSANAAN KELAS IBU HAMIL TERPADU DESA JAMBESARI TAHUN ' + yr,
        subjudul: 'Turunan KAP Klaster 2 (Pelayanan Kesehatan Ibu, Anak dan Remaja — ILP)',
        klaster: 'Klaster 2 (Ibu, Anak dan Remaja)',
        sumberDana: 'BOK UPTD Puskesmas Jambesari',
        penyusun: 'Tim Pelaksana Kelas Ibu Hamil Klaster 2',
        jabatanPenyusun: 'Penanggung Jawab Klaster 2',
        ringkasan: {
            why: 'Berdasarkan PWS KIA Desa Jambesari triwulan berjalan, masih ditemukan ibu hamil yang belum memahami tanda bahaya kehamilan, persiapan persalinan P4K, serta kecukupan gizi untuk mencegah anemia, KEK, dan BBLR/stunting.',
            whatOutput: 'Terlaksananya 1 angkatan Kelas Ibu Hamil (4 kali pertemuan berurutan) dengan output: >= 90% kehadiran peserta, >= 85% peserta mengalami peningkatan skor pengetahuan (post-test >= 80), 100% terpasang stiker P4K, dan 1 laporan lengkap UDNF.',
            who: 'Pelaksana: 3 petugas Puskesmas (Bidan Koordinator/Bidan Desa, Nutrisionis, Promkes); Pendamping: 2 Kader Posyandu Desa Jambesari; Koordinasi: Pemerintah Desa & TP PKK Desa Jambesari.',
            whom: '15 orang ibu hamil (usia kehamilan 4–36 minggu) di wilayah Desa Jambesari beserta 2 kader Posyandu dan 3 petugas fasilitator (total 20 orang per pertemuan).',
            when: 'Setiap hari Kamis minggu ke-1 s.d. ke-4 Bulan Juni ' + yr + ' (4 kali pertemuan tatap muka, pukul 08.30 – 11.30 WIB).',
            where: 'Balai Desa Jambesari, Kecamatan Jambesari Darussholah, Kabupaten Bondowoso.',
            how: 'Tatap muka kelompok interaktif menggunakan Lembar Balik Kelas Ibu Hamil Kemenkes, Buku KIA, demonstrasi menu gizi seimbang, praktik senam ibu hamil aman, pengisian P4K, serta evaluasi pre-test dan post-test.',
            budget: 'Total Rp 2.150.000 (Dua Juta Seratus Lima Puluh Ribu Rupiah) bersumber dari dana BOK UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.'
        },
        sections: [
            {
                judul: 'PENDAHULUAN',
                intro: 'Kelas Ibu Hamil merupakan sarana belajar bersama tentang kesehatan bagi ibu hamil dalam bentuk tatap muka berkelompok yang bertujuan meningkatkan pengetahuan dan keterampilan ibu beserta suami/keluarga mengenai kehamilan, persalinan aman, perawatan nifas, perawatan bayi baru lahir, serta pencegahan stunting sejak 1.000 Hari Pertama Kehidupan (HPK). Kerangka Acuan Kegiatan (KAK) ini merupakan penjabaran operasional dari KAP Klaster 2 (Ibu, Anak dan Remaja) Tahun ' + yr + ' untuk pelaksanaan Kelas Ibu Hamil di Desa Jambesari.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'LATAR BELAKANG',
                intro: 'Berdasarkan data PWS KIA Desa Jambesari triwulan berjalan, tercatat masih terdapat ibu hamil trimester I–III yang belum menyelesaikan kunjungan antenatal terpadu K6, 4 orang ibu hamil mengalami anemia ringan/KEK, serta masih ada ibu hamil yang belum melengkapi perencanaan persalinan (stiker P4K dan calon pendonor darah).\n\nEdukasi konvensional satu arah di ruang periksa sering kali terbatas waktunya sehingga diperlukan forum Kelas Ibu Hamil terstruktur selama 4 kali pertemuan untuk membangun pemahaman menyeluruh dan keterlibatan aktif keluarga.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'TUJUAN UMUM DAN TUJUAN KHUSUS',
                intro: '',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: [
                    { judul: 'Tujuan Umum', isi: 'Meningkatkan pengetahuan, sikap, dan perilaku ibu hamil beserta keluarga di Desa Jambesari dalam menjaga kehamilan sehat, gizi optimal, dan persalinan aman di fasilitas pelayanan kesehatan.', orientation: 'inherit', tables: [] },
                    { judul: 'Tujuan Khusus', isi: '1. Mencapai tingkat kehadiran peserta ibu hamil minimal >= 90% pada seluruh rangkaian 4 pertemuan.\n2. Meningkatkan skor pengetahuan peserta tentang tanda bahaya kehamilan, gizi seimbang, P4K, dan perawatan BBL (minimal >= 85% peserta memperoleh skor post-test >= 80).\n3. Memastikan 100% peserta memiliki stiker P4K terisi lengkap dan rencana persalinan di fasilitas pelayanan kesehatan.\n4. Melaksanakan skrining tekanan darah, LiLA, dan praktik senam ibu hamil terpandu secara aman pada setiap pertemuan.', orientation: 'inherit', tables: [] }
                ]
            },
            {
                judul: 'KEGIATAN POKOK DAN RINCIAN KEGIATAN',
                intro: 'Kegiatan pokok adalah Pelaksanaan 1 Angkatan Kelas Ibu Hamil Terpadu Desa Jambesari yang terdiri atas 4 kali pertemuan terstruktur:\n1. Pertemuan I: Pemeriksaan Buku KIA/TD/LiLA, pre-test pengetahuan, materi perubahan tubuh & keluhan kehamilan, tanda bahaya kehamilan, serta gizi seimbang & TTD.\n2. Pertemuan II: Materi persiapan persalinan aman di fasyankes, pengisian stiker P4K & kesiapan donor darah, tanda awal persalinan, serta demonstrasi menu isi piringku ibu hamil.\n3. Pertemuan III: Materi perawatan masa nifas, Inisiasi Menyusu Dini (IMD), ASI eksklusif, KB pasca-persalinan, dan perawatan bayi baru lahir (tanda bahaya neonatus).\n4. Pertemuan IV: Materi pencegahan penyakit menular (triple eliminasi), mitos kehamilan, praktik senam ibu hamil terpandu, evaluasi post-test, serta kesepakatan jadwal ANC lanjutan.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'CARA MELAKSANAKAN KEGIATAN',
                intro: '1. Tahap Persiapan (Plan): Bidan Desa bersama Kader Posyandu mendata dan mengundang 15 ibu hamil sasaran, menyiapkan Balai Desa, lembar balik Kelas Ibu Hamil Kemenkes, matras senam, alat ukur TD/LiLA, bahan demo gizi, serta lembar pre-test/post-test.\n2. Tahap Pelaksanaan (Do): Setiap sesi diawali registrasi dan pemeriksaan kesehatan singkat, penyampaian materi interaktif dua arah, diskusi studi kasus dari Buku KIA, demonstrasi gizi/senam hamil, serta pendampingan pengisian P4K.\n3. Tahap Evaluasi (Check/Study): Membandingkan nilai pre-test (Pertemuan I) dengan post-test (Pertemuan IV) serta merekap kehadiran peserta.\n4. Tahap Tindak Lanjut (Act): Ibu hamil yang terdeteksi risiko tinggi (anemia/KEK/hipertensi) atau berhalangan hadir langsung dijadwalkan kunjungan rumah dan konsultasi dokter di Puskesmas.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'SASARAN',
                intro: '1. Sasaran Utama: 15 orang ibu hamil (usia kehamilan 4–36 minggu) yang berdomisili di Desa Jambesari.\n2. Pendamping & Fasilitator: 2 orang Kader Posyandu Desa Jambesari serta 3 orang petugas Puskesmas (Bidan, Nutrisionis, dan Petugas Promkes) sehingga total peserta 20 orang per sesi.\n3. Target Output: 4 sesi pertemuan terlaksana penuh, 15 lembar pre/post-test teranalisis, 15 stiker P4K terisi lengkap, dan 100% bumil Risti teridentifikasi tertindaklanjuti.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'JADWAL PELAKSANAAN KEGIATAN',
                intro: 'Kegiatan Kelas Ibu Hamil dilaksanakan sebanyak 4 kali pertemuan bertempat di Balai Desa Jambesari sesuai rincian jadwal operasional berikut:',
                orientation: 'landscape',
                role: 'jadwal',
                tables: [],
                subs: []
            },
            {
                judul: 'PEMBIAYAAN / RENCANA ANGGARAN BIAYA (RAB)',
                intro: 'Seluruh biaya pelaksanaan kegiatan Kelas Ibu Hamil Desa Jambesari dibebankan pada dana BOK UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + ' dengan rincian sebagai berikut:',
                orientation: 'portrait',
                role: 'rab',
                tables: [],
                subs: []
            },
            {
                judul: 'EVALUASI PELAKSANAAN KEGIATAN DAN PELAPORAN',
                intro: 'Evaluasi kehadiran peserta, keaktifan diskusi, dan peningkatan pengetahuan (pre-test vs post-test) dilakukan oleh Bidan Koordinator bersama PJ Klaster 2 segera setelah Pertemuan IV selesai. Kendala kehadiran sasaran langsung ditindaklanjuti bersama Kader Posyandu.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            },
            {
                judul: 'PENCATATAN, PELAPORAN, DAN EVALUASI KEGIATAN',
                intro: '1. Seluruh hasil kegiatan dicatat pada Buku KIA masing-masing peserta, Kohort Ibu, serta diarsipkan dalam berkas laporan kegiatan lengkap (Undangan, Daftar Hadir, Notulensi, Foto Geotagging, Rekap Pre/Post-Test, dan SPJ BOK).\n2. Laporan pelaksanaan diserahkan kepada Kepala UPTD Puskesmas Jambesari paling lambat 3 hari kerja setelah rangkaian kegiatan berakhir dan dipaparkan pada Lokmin Bulanan.',
                orientation: 'portrait',
                role: 'normal',
                tables: [],
                subs: []
            }
        ],
        jadwalModule: {
            enabled: true,
            mode: 'detail',
            orientation: 'landscape',
            judul: 'Tabel 1. Jadwal Operasional Pelaksanaan Kelas Ibu Hamil Desa Jambesari (4 Pertemuan)',
            rows: [
                { kegiatan: 'Pertemuan I: Pre-Test, Perubahan Kehamilan, Tanda Bahaya & Gizi Bumil', sasaran: '15 Bumil + 2 Kader + 3 Ptg', pelaksana: 'Bidan Desa & Nutrisionis', lokasi: 'Balai Desa Jambesari', frekuensi: '1 Kali', tanggalWaktu: 'Kamis, 4 Juni ' + yr + '\n08.30 – 11.30 WIB', months: [false,false,false,false,false,true,false,false,false,false,false,false], output: 'Rekap Pre-Test, Hasil TD/LiLA & UDNF' },
                { kegiatan: 'Pertemuan II: Persiapan Persalinan Aman, P4K & Demo Menu Gizi Seimbang', sasaran: '15 Bumil + 2 Kader + 3 Ptg', pelaksana: 'Bidan & Nutrisionis', lokasi: 'Balai Desa Jambesari', frekuensi: '1 Kali', tanggalWaktu: 'Kamis, 11 Juni ' + yr + '\n08.30 – 11.30 WIB', months: [false,false,false,false,false,true,false,false,false,false,false,false], output: '15 Stiker P4K Terisi & Demo Menu' },
                { kegiatan: 'Pertemuan III: Perawatan Nifas, IMD/ASI Eksklusif, KB & Perawatan BBL', sasaran: '15 Bumil + 2 Kader + 3 Ptg', pelaksana: 'Bidan Koordinator & Promkes', lokasi: 'Balai Desa Jambesari', frekuensi: '1 Kali', tanggalWaktu: 'Kamis, 18 Juni ' + yr + '\n08.30 – 11.30 WIB', months: [false,false,false,false,false,true,false,false,false,false,false,false], output: 'Daftar Hadir, Buku KIA & Notulensi' },
                { kegiatan: 'Pertemuan IV: Pencegahan Penyakit Menular, Senam Hamil & Post-Test', sasaran: '15 Bumil + 2 Kader + 3 Ptg', pelaksana: 'Bidan, Nutrisionis, Promkes', lokasi: 'Balai Desa Jambesari', frekuensi: '1 Kali', tanggalWaktu: 'Kamis, 25 Juni ' + yr + '\n08.30 – 11.30 WIB', months: [false,false,false,false,false,true,false,false,false,false,false,false], output: 'Rekap Post-Test & Laporan Akhir' }
            ]
        },
        rabModule: {
            enabled: true,
            orientation: 'portrait',
            judul: 'Tabel 2. Rencana Anggaran Biaya (RAB) Kegiatan Kelas Ibu Hamil Desa Jambesari',
            catatan: 'Dibebankan pada DPA Dana BOK UPTD Puskesmas Jambesari Tahun Anggaran ' + yr + '.',
            rows: [
                { uraian: 'Konsumsi Snack Peserta Ibu Hamil, Kader & Petugas (4 Pertemuan)', volume: 20, satuan: 'Org', frekuensi: 4, satuanFrek: 'Kali', hargaSatuan: 15000, sumberDana: 'BOK' },
                { uraian: 'Transport Petugas Fasilitator (Bidan, Nutrisionis, Promkes)', volume: 3, satuan: 'Org', frekuensi: 4, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BOK' },
                { uraian: 'Penggandaan Materi Edukasi, Lembar Pre/Post-Test & Stiker P4K', volume: 15, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Kegiatan', hargaSatuan: 10000, sumberDana: 'BOK' },
                { uraian: 'Bahan Demonstrasi Menu Gizi Seimbang Ibu Hamil (4 Sesi)', volume: 1, satuan: 'Paket', frekuensi: 4, satuanFrek: 'Kali', hargaSatuan: 50000, sumberDana: 'BOK' }
            ]
        },
        lampirans: [
            {
                judul: 'INDIKATOR KEBERHASILAN DAN INSTRUMEN MONITORING EVALUASI KEGIATAN KELAS IBU HAMIL',
                intro: 'Lampiran ini menetapkan target indikator keberhasilan spesifik kegiatan Kelas Ibu Hamil Desa Jambesari Tahun ' + yr + ' serta instrumen evaluasinya.',
                orientation: 'landscape',
                tables: [
                    {
                        judul: 'Tabel Lampiran 1. Matriks Indikator Target Kegiatan Kelas Ibu Hamil dan Instrumen Monev',
                        cols: ['No', 'Indikator Keberhasilan Kegiatan', 'Target', 'Instrumen / Bukti Verifikasi', 'Waktu Evaluasi', 'Penanggung Jawab'],
                        rows: [
                            ['1', 'Tingkat Kehadiran Peserta Ibu Hamil (dari 15 Sasaran)', '>= 90%', 'Daftar Hadir Peserta Pertemuan I–IV', 'Setiap Pertemuan', 'Bidan Desa Jambesari'],
                            ['2', 'Persentase Peserta Mengalami Peningkatan Pengetahuan (Post-Test >= 80)', '>= 85%', 'Lembar Jawaban & Rekap Nilai Pre/Post-Test', 'Pertemuan IV', 'Petugas Promkes & Bidan'],
                            ['3', 'Kepemilikan Stiker P4K & Rencana Persalinan di Fasyankes', '100%', 'Lembar Amanat Persalinan di Buku KIA', 'Pertemuan II & IV', 'Bidan Desa Jambesari'],
                            ['4', 'Persentase Peserta Mengikuti Pemeriksaan TD, LiLA & Senam Hamil Aman', '100%', 'Register Pemeriksaan & Daftar Tilik Senam', 'Setiap Pertemuan', 'Bidan & Nutrisionis'],
                            ['5', 'Tindak Lanjut Bumil Terdeteksi Risiko Tinggi (Anemia/KEK/Hipertensi)', '100%', 'Catatan Rujukan Internal / Kunjungan Rumah', 'H+3 Pasca Sesi', 'PJ Klaster 2'],
                            ['6', 'Ketepatan Waktu Penyerahan Laporan Kegiatan Lengkap (UDNF & SPJ)', '<= 3 Hari Kerja', 'Tanda Terima Laporan kepada Kepala Puskesmas', 'H+3 Pertemuan IV', 'Bidan Desa Jambesari']
                        ]
                    }
                ],
                outro: ''
            }
        ]
    };
}

// ==========================================================================
// STATE UTAMA KAP & KAK
// ==========================================================================

function createInitialState(mode) {
    var isKAK = (mode === 'kak');
    var preset = isKAK ? buildPresetKAKAuditInternal() : buildPresetKAPMutu();
    var yr = getDefaultYear();
    return {
        docKind: isKAK ? 'KERANGKA ACUAN KEGIATAN (KAK)' : 'KERANGKA ACUAN PROGRAM (KAP)',
        shortKind: isKAK ? 'KAK' : 'KAP',
        judul: preset.judul,
        subjudul: preset.subjudul,
        kodeDepan: '400.7',
        noUrut: isKAK ? '012' : '001',
        kodeUnit: '430.9.3.15',
        tahun: yr,
        nomorLengkap: '',
        isManualNomor: false,
        tahunAnggaran: yr,
        tanggal: getTodayISO(),
        klaster: preset.klaster,
        sumberDana: preset.sumberDana,
        penyusun: preset.penyusun,
        jabatanPenyusun: preset.jabatanPenyusun,
        namaPenyusun: 'Anwar Hidayat, Amd.Kep',
        nipPenyusun: '1981230 200312 1 002',
        headingStyle: 'huruf',
        // Default: SEMUA opsi tampilan tercentang KECUALI Pindah Halaman Antar Bagian
        showCover: true,
        showKop: true,
        showPengesahan: true,
        showDaftarIsi: true,
        showRingkasan: true,
        showTtdAkhir: true,
        babNewPage: false,
        showFooter: true,
        ringkasan: preset.ringkasan,
        sections: preset.sections,
        jadwalModule: preset.jadwalModule,
        rabModule: preset.rabModule,
        lampirans: preset.lampirans
    };
}

var kapState = createInitialState('kap');
var kakState = createInitialState('kak');

function getActiveKA() {
    return currentDocMode === 'kak' ? kakState : kapState;
}

// ==========================================================================
// INISIALISASI & SWITCHER NAVBAR (MODE, KERTAS, FONT, SPASI, ZOOM, LOGO)
// ==========================================================================

window.addEventListener('DOMContentLoaded', function () {
    kapState.nomorLengkap = assembleNomor(kapState.kodeDepan, kapState.noUrut, kapState.kodeUnit, kapState.tahun);
    kakState.nomorLengkap = assembleNomor(kakState.kodeDepan, kakState.noUrut, kakState.kodeUnit, kakState.tahun);

    applyPaperSizeStyles(currentPaperSize);
    applyFontStyles();
    applyLineSpacingStyles(currentLineSpacing);
    syncZoomButtonsUI();
    loadKAFormFromState();
    updatePreview();

    if (typeof initSidebarFocusTracking === 'function') {
        initSidebarFocusTracking();
    }
    if (typeof initAiAssistantUI === 'function') {
        initAiAssistantUI();
    }

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            updatePreview();
        });
    }

    window.addEventListener('resize', function () {
        if (currentPreviewZoom !== 'fit') return;
        clearTimeout(previewResizeTimer);
        previewResizeTimer = setTimeout(function () {
            if (typeof applyPreviewZoom === 'function') applyPreviewZoom();
        }, 120);
    });
});

function setDocMode(mode) {
    if (mode !== 'kap' && mode !== 'kak') return;
    currentDocMode = mode;

    var btns = document.querySelectorAll('.doc-btn');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-doc') === mode);
    }

    loadKAFormFromState();
    updatePreview('kop-cover');
}

function setPaperSize(sizeKey) {
    if (!PAPER_SIZES[sizeKey]) return;
    currentPaperSize = sizeKey;
    applyPaperSizeStyles(sizeKey);

    var buttons = document.querySelectorAll('.paper-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-size') === sizeKey);
    }
    updatePreview(lastFocusedTarget);
}

function applyPaperSizeStyles(sizeKey) {
    var cfg = PAPER_SIZES[sizeKey] || PAPER_SIZES.a4;
    document.documentElement.style.setProperty('--page-w', cfg.w);
    document.documentElement.style.setProperty('--page-h', cfg.h);

    var printStyleEl = document.getElementById('dynamicPagePrintStyle');
    if (printStyleEl) {
        printStyleEl.textContent =
            '@page { size: ' + cfg.w + ' ' + cfg.h + '; margin: 0; }\n' +
            '@page portrait-page { size: ' + cfg.w + ' ' + cfg.h + '; margin: 0; }\n' +
            '@page landscape-page { size: ' + cfg.h + ' ' + cfg.w + '; margin: 0; }';
    }
}

function setFontFamily(famKey) {
    if (!FONT_FAMILIES[famKey]) return;
    currentFontFamily = famKey;
    applyFontStyles();
    updatePreview(lastFocusedTarget);
}

function setFontSize(ptVal) {
    if (ptVal !== 10 && ptVal !== 11 && ptVal !== 12) return;
    currentFontSize = ptVal;
    applyFontStyles();
    updatePreview(lastFocusedTarget);
}

function applyFontStyles() {
    var fam = FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial;
    document.documentElement.style.setProperty('--doc-font-family', fam.css);
    document.documentElement.style.setProperty('--doc-font-size', currentFontSize + 'pt');

    var sel = document.getElementById('selFontFamily');
    if (sel) sel.value = currentFontFamily;

    var fBtns = document.querySelectorAll('.font-btn:not(.spacing-btn):not(.zoom-btn)');
    for (var i = 0; i < fBtns.length; i++) {
        fBtns[i].classList.toggle('active', parseInt(fBtns[i].getAttribute('data-font'), 10) === currentFontSize);
    }
}

function setLineSpacing(val) {
    if (!LINE_SPACINGS[val]) return;
    currentLineSpacing = val;
    applyLineSpacingStyles(val);
    updatePreview(lastFocusedTarget);
}

function applyLineSpacingStyles(val) {
    var sp = LINE_SPACINGS[val] || LINE_SPACINGS['1.15'];
    document.documentElement.style.setProperty('--doc-line-height', sp.css);

    var sBtns = document.querySelectorAll('.spacing-btn');
    for (var i = 0; i < sBtns.length; i++) {
        sBtns[i].classList.toggle('active', sBtns[i].getAttribute('data-spacing') === val);
    }
}

function syncZoomButtonsUI() {
    var zBtns = document.querySelectorAll('.zoom-btn');
    for (var i = 0; i < zBtns.length; i++) {
        zBtns[i].classList.toggle('active', zBtns[i].getAttribute('data-zoom') === currentPreviewZoom);
    }
}

function setPreviewZoom(zoomKey) {
    if (!ZOOM_MODES[zoomKey]) return;
    currentPreviewZoom = zoomKey;
    syncZoomButtonsUI();
    if (typeof applyPreviewZoom === 'function') {
        applyPreviewZoom();
    }
    if (typeof updateSummaryBadge === 'function') {
        updateSummaryBadge();
    }
}

function handleLogoUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        customLogoDataUrl = e.target.result;
        updatePreview('kop-cover');
    };
    reader.readAsDataURL(file);
}

function printDocument() {
    updatePreview();
    requestAnimationFrame(function () {
        window.print();
    });
}
