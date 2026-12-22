// ==========================================================================
// Laporan Kegiatan Akreditasi Puskesmas Builder Pro v3.0 by Anwar Hidayat
// Modul 1/5: Mesin Relasional 12 CSV (10+2), Pengaturan Periode Fleksibel
//            (Bulanan/Triwulanan/Semesteran/Tahunan/Insidentil) & Tanggal
//            Laporan, State Ringkas v3.0, Collapsible/Resizable Sidebar,
//            serta Auto-Save Lokal (termasuk data Live Smart Tool)
// ==========================================================================

var AI_WORKER_CONFIG = {
    url: 'https://puskesmas-laporan-ai.sip-puskesmas-jambesari.workers.dev',
    token: 'Jambesari2027',
    maxTotalBytes: 4 * 1024 * 1024 // Maksimal total file acuan 4 MB
};

var LOCAL_STORAGE_KEY = 'puskesmas_laporan_builder_pro_v30';
var LAYOUT_STORAGE_KEY = 'puskesmas_laporan_layout_v30';

var CATALOG_ASSETS = {
    master: 'assets/00-master-relasional.csv',
    mapping: 'assets/01-mapping-ilp-akreditasi.csv',
    klasters: [
        'k1-klaster1-manajemen.csv',
        'k2-klaster2-ibu-anak-remaja.csv',
        'k3-klaster3-dewasa-lansia.csv',
        'k4-klaster4-p2m-kesling.csv',
        'k5-lintas-klaster-ukp.csv'
    ],
    babs: [
        'b1-bab1-kmp.csv',
        'b2-bab2-ukm-ckg.csv',
        'b3-bab3-ukp-lab-farmasi.csv',
        'b4-bab4-ppn.csv',
        'b5-bab5-pmp-mutu.csv'
    ]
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

var MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

var PERIOD_META = {
    bulanan: {
        docKind: 'LAPORAN BULANAN',
        shortKind: 'LAP-BLN',
        label: 'Bulanan',
        subLabel: 'Pilih Bulan',
        options: MONTHS_ID,
        buildLabel: function (sub, yr) { return 'Bulan ' + (sub || MONTHS_ID[new Date().getMonth()]) + ' Tahun ' + yr; }
    },
    triwulanan: {
        docKind: 'LAPORAN TRIWULANAN',
        shortKind: 'LAP-TW',
        label: 'Triwulanan',
        subLabel: 'Pilih Triwulan',
        options: ['Triwulan I (Jan–Mar)', 'Triwulan II (Apr–Jun)', 'Triwulan III (Jul–Sep)', 'Triwulan IV (Okt–Des)'],
        buildLabel: function (sub, yr) { return (sub || 'Triwulan I (Jan–Mar)') + ' Tahun ' + yr; }
    },
    semesteran: {
        docKind: 'LAPORAN SEMESTERAN',
        shortKind: 'LAP-SEM',
        label: 'Semesteran',
        subLabel: 'Pilih Semester',
        options: ['Semester I (Jan–Jun)', 'Semester II (Jul–Des)'],
        buildLabel: function (sub, yr) { return (sub || 'Semester I (Jan–Jun)') + ' Tahun ' + yr; }
    },
    tahunan: {
        docKind: 'LAPORAN TAHUNAN',
        shortKind: 'LAP-THN',
        label: 'Tahunan',
        subLabel: '',
        options: [],
        buildLabel: function (sub, yr) { return 'Tahun ' + yr; }
    },
    insidentil: {
        docKind: 'LAPORAN KEGIATAN / INSIDENTIL',
        shortKind: 'LAP-INS',
        label: 'Insidentil',
        subLabel: '',
        options: [],
        buildLabel: function (sub, yr, tgl) { return 'Pelaksanaan Tanggal ' + formatTanggalIndo(tgl || getTodayISO()); }
    }
};

var currentPaperSize = 'a4';
var currentFontFamily = 'arial';
var currentFontSize = 11;
var currentLineSpacing = '1.15';
var currentPreviewZoom = '100';
var currentGuidanceDir = 'by_klaster';

var customLogoDataUrl = '';
var totalRenderedPages = 1;
var lastFocusedTarget = null;
var previewResizeTimer = null;
var autoSaveTimer = null;

var sidebarState = {
    collapsed: false,
    widthPx: 510
};

// Penyimpanan Relasional 12 CSV (10 + 2)
var relationalDB = {
    loadedFilesCount: 0,
    sourceMode: 'loading',
    masterRows: [],
    mappingById: {},
    klasterByKey: {},
    babByKey: {},
    unifiedList: [],
    unifiedById: {}
};

// ==========================================================================
// UTILITAS UMUM (RFC-4180 CSV, TANGGAL, ANGKA, HTML)
// ==========================================================================

function getTodayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getDefaultYear() {
    return String(new Date().getFullYear());
}

function getCurrentMonthName() {
    return MONTHS_ID[new Date().getMonth()] || 'Januari';
}

function normalizeOrientation(val) {
    return String(val || '').trim().toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
}

function formatNumberID(num) {
    var n = Number(num);
    if (isNaN(n)) return '0';
    if (Math.floor(n) === n) return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (Math.round(n * 100) / 100).toString().replace('.', ',');
}

function formatPercentID(num) {
    var n = Number(num);
    if (isNaN(n) || !isFinite(n)) return '0%';
    return (Math.round(n * 10) / 10).toString().replace('.', ',') + '%';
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
    var parts = String(dateStr).split('-');
    if (parts.length !== 3) return escapeHtml(dateStr);
    var mIdx = parseInt(parts[1], 10) - 1;
    var dNum = parseInt(parts[2], 10);
    if (isNaN(mIdx) || mIdx < 0 || mIdx > 11 || isNaN(dNum)) return escapeHtml(dateStr);
    return dNum + ' ' + MONTHS_ID[mIdx] + ' ' + parts[0];
}

function parseRFC4180CSV(text) {
    if (!text) return [];
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], cur = '', inQuotes = false;

    for (var i = 0; i < text.length; i++) {
        var ch = text[i], next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') { cur += '"'; i++; }
            else if (ch === '"') { inQuotes = false; }
            else { cur += ch; }
        } else {
            if (ch === '"') { inQuotes = true; }
            else if (ch === ',') { row.push(cur); cur = ''; }
            else if (ch === '\r' && next === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; }
            else if (ch === '\n' || ch === '\r') { row.push(cur); rows.push(row); row = []; cur = ''; }
            else { cur += ch; }
        }
    }
    if (cur.length > 0 || row.length > 0) {
        row.push(cur);
        rows.push(row);
    }
    return rows;
}

function csvToObjectList(csvText) {
    var rows = parseRFC4180CSV(csvText);
    if (!rows || rows.length < 2) return [];
    var headers = rows[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
    var out = [];
    for (var i = 1; i < rows.length; i++) {
        var r = rows[i];
        if (!r || r.every(function (v) { return !String(v || '').trim(); })) continue;
        var obj = {};
        for (var c = 0; c < headers.length; c++) {
            obj[headers[c]] = r[c] !== undefined ? String(r[c]).trim() : '';
        }
        out.push(obj);
    }
    return out;
}

function splitPipe(str) {
    if (!str) return [];
    return String(str).split('|').map(function (s) { return s.trim(); }).filter(Boolean);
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
// MESIN PEMUAT & INDEKS RELASIONAL 12 FILE CSV (10 + 2)
// ==========================================================================

var FALLBACK_UNIFIED_CATALOG = [
    {
        id_katalog: 'LAP-030', bab: 'Bab II', standar: '2.5 (CKG)', kriteria: '2.5.1-2.5.2 (Pengganti PIS-PK)',
        ep_kode: '2.5.1 (EP b-f); 2.5.2 (EP a-f) — Transformasi CKG', kode_rdows: 'D, W',
        klaster_ilp: 'klaster3', label_klaster: 'Klaster 3 — Usia Dewasa & Lansia',
        unit_tim: 'Koordinator Program CKG & Lintas Klaster', mode_laporan: 'program',
        nama_laporan: 'Program Cek Kesehatan Gratis (CKG — Pengganti PIS-PK), Pemetaan Risiko & Intervensi Lanjut',
        id_tool_utama: 'T19_CKG_WILAYAH', id_tool_pendukung: ['T24_PPN_EPIDEMIOLOGI', 'T06_SIP_AUDIT'],
        regulasi_inti: 'UU 17/2023; PMK 19/2024 (ILP); Juknis CKG Kemenkes; KMK 165/2023',
        regulasi_lengkap: 'UU No. 17/2023 tentang Kesehatan; PP No. 28/2024; PMK No. 19/2024 tentang Penyelenggaraan Puskesmas (ILP); KMK Juknis Pemeriksaan Kesehatan Gratis (CKG); KMK HK.01.07/MENKES/165/2023.',
        kata_kunci_cari: 'ckg cek kesehatan gratis pengganti pis-pk pispk skrining siklus hidup asik 2.5.1 2.5.2',
        bab_ep_pendukung: 'Bab I: 1.1.1, 1.2.4, 1.3.6; Bab II: 2.1.1, 2.5.3; Bab IV: 4.1-4.5',
        jenis_relasi: 'Transformasi Nasional CKG (Pengganti PIS-PK)',
        klaster_pendukung_lp: ['Klaster 2', 'Klaster 4', 'Lintas Klaster (UKP/Lab/Farmasi)', 'Pustu'],
        mitra_lintas_sektor_ls: ['Camat', 'Kepala Desa', 'Kader Posyandu', 'Sekolah', 'Dinkes'],
        standar_ideal_operasional: 'Program PIS-PK telah dihapus dan digantikan Program Cek Kesehatan Gratis (CKG) berbasis 5 siklus hidup ILP dengan pencatatan 100% di ASIK/SatuSehat, pemetaan faktor risiko wilayah, dan intervensi lanjut terintegrasi UKM/UKP.',
        cara_isi_dan_hitung: 'Cakupan CKG (%) = (Diperiksa / Sasaran) x 100%; % Intervensi Lanjut = (Ditindaklanjuti / Total Temuan Berisiko) x 100%.',
        alur_pelaporan_dan_tanggungjawab: 'Tim CKG -> Koordinator CKG -> Lokmin LP/LS -> Kepala Puskesmas -> Dinkes & ASIK.',
        bukti_d_wajib: [
            'Rekap capaian skrining CKG per 5 siklus hidup & desa (ASIK/SatuSehat)',
            'Peta faktor risiko wilayah & pembahasan rencana intervensi lanjut di Lokmin',
            'Bukti intervensi lanjut terintegrasi UKM/UKP & hasil monitoring tindak lanjut'
        ],
        telusur_w_o_s: 'W: Bagaimana pemetaan risiko wilayah pasca penggantian PIS-PK ke CKG & tindak lanjut sasaran berisiko?',
        jebakan_surveior: 'Masih melampirkan data IKS PIS-PK lama tanpa transisi ke CKG; skrining berhenti di angka pemeriksaan tanpa intervensi lanjut.'
    },
    {
        id_katalog: 'LAP-057', bab: 'Bab V', standar: '5.1', kriteria: '5.1.1-5.1.4',
        ep_kode: '5.1.1 (EP b-d); 5.1.2 (EP b-c); 5.1.3 (EP a-e); 5.1.4 (EP a-d)', kode_rdows: 'R, D, O, W',
        klaster_ilp: 'klaster1', label_klaster: 'Klaster 1 — Manajemen (Tim Mutu)',
        unit_tim: 'Ketua Tim Mutu & PIC Indikator Unit', mode_laporan: 'program',
        nama_laporan: 'Pengukuran, Validasi Data, Analisis & PDSA Indikator Mutu (INM, IMPP & IMPEL)',
        id_tool_utama: 'T25_INM_IMPP_IMPEL', id_tool_pendukung: ['T02_SKM_IKM', 'T17_PKP_AUDIT_RTM_TPCB'],
        regulasi_inti: 'PMK 30/2022 (INM); PMK 34/2022; Pedoman TKM Kemenkes; KMK 165/2023',
        regulasi_lengkap: 'PMK No. 30/2022 tentang Indikator Nasional Mutu; PMK No. 34/2022; Pedoman Tata Kelola Mutu Puskesmas; KMK HK.01.07/MENKES/165/2023.',
        kata_kunci_cari: 'mutu inm impp impel validasi data pdsa 5.1.1 5.1.2 5.1.3 5.1.4',
        bab_ep_pendukung: 'Bab I: 1.1.2, 1.6.3 (RTM); Bab IV: 4.2.1, 4.4.1; Bab V: 5.3.1, 5.3.5, 5.5.3',
        jenis_relasi: 'Kendali Mutu Menyeluruh',
        klaster_pendukung_lp: ['Tim Mutu', 'PIC Data Klaster 1-5'],
        mitra_lintas_sektor_ls: ['Dinas Kesehatan', 'Portal Mutu Fasyankes Kemenkes'],
        standar_ideal_operasional: 'Pengukuran bulanan 6 INM, IMPP & IMPEL, validasi data >=90% sahih, analisis tren & uji coba PDSA untuk indikator di bawah target.',
        cara_isi_dan_hitung: 'Capaian (%) = (Num/Den) x 100%; Validasi (%) = (Data Cocok/Sampel) x 100% (>=90% Sahih).',
        alur_pelaporan_dan_tanggungjawab: 'PIC Unit -> Validasi Tim Mutu -> Portal Mutu (<= Tgl 10) -> RTM -> Kepala Puskesmas -> Dinkes.',
        bukti_d_wajib: [
            'Rekap pengukuran INM, IMPP & IMPEL sesuai profil indikator',
            'Hasil validasi data (>=90% sahih) & bukti siklus PDSA',
            'Bukti unggah Portal Mutu Fasyankes & sosialisasi LP/LS'
        ],
        telusur_w_o_s: 'O: Portal Mutu Kemenkes & papan publikasi mutu. W: Kapan validasi wajib dilakukan & hasil PDSA?',
        jebakan_surveior: 'Data INM diunggah tanpa formulir validasi; indikator < target tidak ada bukti uji coba PDSA.'
    },
    {
        id_katalog: 'LAP-016', bab: 'Bab I', standar: '1.4', kriteria: '1.4.4-1.4.5',
        ep_kode: '1.4.4 (EP a-d); 1.4.5 (EP a-c)', kode_rdows: 'D, O, W, S',
        klaster_ilp: 'klaster1', label_klaster: 'Klaster 1 — Manajemen (Tim Mutu/MFK)',
        unit_tim: 'Koordinator MFK & Tim Tanggap Darurat', mode_laporan: 'khusus',
        nama_laporan: 'Kajian HVA Bencana, Inspeksi APAR, Simulasi Kedaruratan/Kebakaran & Debriefing',
        id_tool_utama: 'T15_HVA_APAR', id_tool_pendukung: ['T13_MFK_INSPEKSI'],
        regulasi_inti: 'UU 24/2007; PMK 75/2019; Permenaker 04/1980; KMK 165/2023',
        regulasi_lengkap: 'UU No. 24/2007; PMK No. 75/2019 tentang Krisis Kesehatan; Permenakertrans No. 04/1980 (APAR); KMK HK.01.07/MENKES/165/2023.',
        kata_kunci_cari: 'hva bencana simulasi debriefing kebakaran apar jalur evakuasi 1.4.4 1.4.5',
        bab_ep_pendukung: 'Bab IV: 4.5.1 (KTR); Bab V: 5.2.1 (Risiko Kedaruratan)',
        jenis_relasi: 'Kesiapsiagaan Bencana & Kebakaran',
        klaster_pendukung_lp: ['Seluruh Pegawai', 'Tim Tanggap Darurat', 'Tim Mutu'],
        mitra_lintas_sektor_ls: ['BPBD', 'Damkar', 'Kecamatan'],
        standar_ideal_operasional: 'Pemetaan risiko bencana (HVA), inspeksi proteksi kebakaran, simulasi tahunan + debriefing terdokumentasi & perbaikan sistem.',
        cara_isi_dan_hitung: 'Skor HVA (%) = (Prob/3) x ((Dampak + Kesiapan)/18) x 100%, urutkan prioritas tertinggi.',
        alur_pelaporan_dan_tanggungjawab: 'Tim Tanggap Darurat & PJ MFK -> Ketua Tim Mutu -> Kepala Puskesmas -> RTM.',
        bukti_d_wajib: [
            'Dokumen HVA risiko bencana internal & eksternal',
            'Hasil inspeksi APAR/alarm/jalur evakuasi & laporan simulasi + Debriefing',
            'Bukti perbaikan manajemen kedaruratan/kebakaran pasca debriefing'
        ],
        telusur_w_o_s: 'O: Kartu APAR & jalur evakuasi. S: Peragaan APAR (PASS). W: Hasil debriefing terakhir?',
        jebakan_surveior: 'Ada foto simulasi tanpa dokumen HVA dan tanpa catatan Debriefing.'
    }
];

function updateCatalogStatusPill(text, isReady) {
    var el = document.getElementById('catalogStatusPill');
    if (!el) return;
    el.innerHTML = (isReady
        ? '<i class="fa-solid fa-circle-check"></i> '
        : '<i class="fa-solid fa-triangle-exclamation"></i> ') + escapeHtml(text);
}

function rebuildUnifiedCatalog() {
    var list = [];
    var byId = {};

    for (var i = 0; i < relationalDB.masterRows.length; i++) {
        var m = relationalDB.masterRows[i];
        var id = m.id_katalog;
        if (!id) continue;

        var mp = relationalDB.mappingById[id] || {};
        var kl = relationalDB.klasterByKey[m.file_klaster_csv + '::' + m.id_klaster_ref] || {};
        var bb = relationalDB.babByKey[m.file_bab_csv + '::' + m.id_bab_ref] || {};

        var rec = {
            id_katalog: id,
            file_klaster_csv: m.file_klaster_csv || '',
            id_klaster_ref: m.id_klaster_ref || '',
            file_bab_csv: m.file_bab_csv || '',
            id_bab_ref: m.id_bab_ref || '',
            bab: m.bab || bb.bab || 'Bab I',
            standar: m.standar || bb.standar || '',
            kriteria: m.kriteria || bb.kriteria || '',
            ep_kode: m.ep_kode || bb.ep_kode || '',
            kode_rdows: m.kode_rdows || bb.kode_rdows || 'D, W',
            klaster_ilp: m.klaster_ilp || kl.klaster_ilp || 'klaster1',
            label_klaster: m.label_klaster || 'Klaster 1 — Manajemen',
            unit_tim: m.unit_tim || kl.sub_unit_pelaksana || '',
            mode_laporan: String(m.mode_laporan || 'kegiatan').toLowerCase(),
            nama_laporan: m.nama_laporan || '',
            id_tool_utama: m.id_tool_utama || 'T01_USG_PKP',
            id_tool_pendukung: splitPipe(m.id_tool_pendukung),
            regulasi_inti: m.regulasi_inti || '',
            kata_kunci_cari: (m.kata_kunci_cari || '').toLowerCase(),

            bab_ep_pendukung: mp.bab_ep_pendukung || '',
            jenis_relasi: mp.jenis_relasi || '',
            klaster_pendukung_lp: splitPipe(mp.klaster_pendukung_lp),
            mitra_lintas_sektor_ls: splitPipe(mp.mitra_lintas_sektor_ls),
            dampak_silang_akreditasi: mp.dampak_silang_akreditasi || '',

            standar_ideal_operasional: kl.standar_ideal_operasional || bb.pokok_pikiran_kunci || '',
            panduan_evaluasi_4dimensi: kl.panduan_evaluasi_4dimensi || '',
            panduan_evaluasi_lpls: kl.panduan_evaluasi_lpls || '',
            cara_isi_dan_hitung: kl.cara_isi_dan_hitung || '',
            alur_pelaporan_dan_tanggungjawab: kl.alur_pelaporan_dan_tanggungjawab || '',

            pokok_pikiran_kunci: bb.pokok_pikiran_kunci || '',
            regulasi_lengkap: bb.regulasi_lengkap || m.regulasi_inti || '',
            bukti_d_wajib: splitPipe(bb.bukti_d_wajib),
            telusur_w_o_s: bb.telusur_w_o_s || '',
            jebakan_surveior: bb.jebakan_surveior || '',
            template_indikator_capaian: bb.template_indikator_capaian || '',
            template_rtl_fokus: bb.template_rtl_fokus || ''
        };

        list.push(rec);
        byId[id] = rec;
    }

    if (list.length === 0) {
        for (var j = 0; j < FALLBACK_UNIFIED_CATALOG.length; j++) {
            var fb = FALLBACK_UNIFIED_CATALOG[j];
            list.push(fb);
            byId[fb.id_katalog] = fb;
        }
    }

    relationalDB.unifiedList = list;
    relationalDB.unifiedById = byId;
}

function getAllUnifiedCatalogRecords() {
    return relationalDB.unifiedList.length ? relationalDB.unifiedList : FALLBACK_UNIFIED_CATALOG;
}

function findCatalogById(id) {
    if (!id) return null;
    if (relationalDB.unifiedById[id]) return relationalDB.unifiedById[id];
    for (var i = 0; i < FALLBACK_UNIFIED_CATALOG.length; i++) {
        if (FALLBACK_UNIFIED_CATALOG[i].id_katalog === id) return FALLBACK_UNIFIED_CATALOG[i];
    }
    return null;
}

function fetchCsvTextSafe(path) {
    return fetch(path + '?v=' + Date.now()).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
    });
}

function loadAllRelationalCSVsFromAssets() {
    if (typeof fetch !== 'function') {
        relationalDB.sourceMode = 'fallback';
        rebuildUnifiedCatalog();
        updateCatalogStatusPill(relationalDB.unifiedList.length + ' Bawaan', false);
        notifyCatalogReady();
        return;
    }

    var tasks = [];
    tasks.push(fetchCsvTextSafe(CATALOG_ASSETS.master).then(function (txt) { return { kind: 'master', file: '00-master-relasional.csv', text: txt }; }).catch(function () { return null; }));
    tasks.push(fetchCsvTextSafe(CATALOG_ASSETS.mapping).then(function (txt) { return { kind: 'mapping', file: '01-mapping-ilp-akreditasi.csv', text: txt }; }).catch(function () { return null; }));
    CATALOG_ASSETS.klasters.forEach(function (fn) {
        tasks.push(fetchCsvTextSafe('assets/' + fn).then(function (txt) { return { kind: 'klaster', file: fn, text: txt }; }).catch(function () { return null; }));
    });
    CATALOG_ASSETS.babs.forEach(function (fn) {
        tasks.push(fetchCsvTextSafe('assets/' + fn).then(function (txt) { return { kind: 'bab', file: fn, text: txt }; }).catch(function () { return null; }));
    });

    Promise.all(tasks).then(function (results) {
        var loadedCount = 0;
        relationalDB.masterRows = [];
        relationalDB.mappingById = {};
        relationalDB.klasterByKey = {};
        relationalDB.babByKey = {};

        for (var i = 0; i < results.length; i++) {
            var res = results[i];
            if (!res || !res.text) continue;
            var objs = csvToObjectList(res.text);
            if (!objs.length) continue;
            loadedCount++;

            if (res.kind === 'master') relationalDB.masterRows = objs;
            else if (res.kind === 'mapping') objs.forEach(function (o) { if (o.id_katalog) relationalDB.mappingById[o.id_katalog] = o; });
            else if (res.kind === 'klaster') objs.forEach(function (o) { if (o.id_klaster_ref) relationalDB.klasterByKey[res.file + '::' + o.id_klaster_ref] = o; });
            else if (res.kind === 'bab') objs.forEach(function (o) { if (o.id_bab_ref) relationalDB.babByKey[res.file + '::' + o.id_bab_ref] = o; });
        }

        relationalDB.loadedFilesCount = loadedCount;
        rebuildUnifiedCatalog();

        if (relationalDB.masterRows.length > 0) {
            relationalDB.sourceMode = 'assets';
            updateCatalogStatusPill(loadedCount + '/12 CSV • ' + relationalDB.unifiedList.length + ' EP', true);
        } else {
            relationalDB.sourceMode = 'fallback';
            updateCatalogStatusPill('Offline (' + relationalDB.unifiedList.length + ' Bawaan)', false);
        }
        notifyCatalogReady();
    });
}

function loadCustomCatalogCSVFiles(event) {
    var files = event.target.files;
    if (!files || !files.length) return;

    var readers = [];
    for (var i = 0; i < files.length; i++) {
        (function (f) {
            readers.push(new Promise(function (resolve) {
                var r = new FileReader();
                r.onload = function (e) { resolve({ name: f.name, text: String(e.target.result || '') }); };
                r.onerror = function () { resolve(null); };
                r.readAsText(f, 'UTF-8');
            }));
        })(files[i]);
    }

    Promise.all(readers).then(function (items) {
        var applied = 0;
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it || !it.text) continue;
            var objs = csvToObjectList(it.text);
            if (!objs.length) continue;
            var sample = objs[0];
            if (sample.file_klaster_csv !== undefined && sample.file_bab_csv !== undefined) { relationalDB.masterRows = objs; applied++; }
            else if (sample.bab_ep_pendukung !== undefined && sample.id_mapping !== undefined) { objs.forEach(function (o) { if (o.id_katalog) relationalDB.mappingById[o.id_katalog] = o; }); applied++; }
            else if (sample.id_klaster_ref !== undefined) { objs.forEach(function (o) { if (o.id_klaster_ref) relationalDB.klasterByKey[it.name + '::' + o.id_klaster_ref] = o; }); applied++; }
            else if (sample.id_bab_ref !== undefined) { objs.forEach(function (o) { if (o.id_bab_ref) relationalDB.babByKey[it.name + '::' + o.id_bab_ref] = o; }); applied++; }
        }
        if (applied === 0) { alert('Tidak ada berkas CSV yang dikenali sebagai paket 12 CSV relasional.'); return; }
        relationalDB.sourceMode = 'custom';
        rebuildUnifiedCatalog();
        updateCatalogStatusPill('Kustom (' + applied + ' CSV • ' + relationalDB.unifiedList.length + ' EP)', true);
        notifyCatalogReady();
        alert('Berhasil memuat ' + applied + ' berkas CSV referensi (' + relationalDB.unifiedList.length + ' katalog aktif).');
    });
    event.target.value = '';
}

function notifyCatalogReady() {
    if (typeof onCatalogFilterChange === 'function') onCatalogFilterChange();
    if (typeof syncSmartToolsForActiveCatalog === 'function') syncSmartToolsForActiveCatalog();
}

// ==========================================================================
// COLLAPSIBLE SIDEBAR & RESIZABLE SPLITTER
// ==========================================================================

function loadLayoutPreferences() {
    try {
        var raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.collapsed === 'boolean') sidebarState.collapsed = parsed.collapsed;
        if (parsed && typeof parsed.widthPx === 'number') sidebarState.widthPx = Math.max(360, Math.min(780, parsed.widthPx));
    } catch (e) {}
}

function saveLayoutPreferences() {
    try { localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(sidebarState)); } catch (e) {}
}

function applySidebarLayoutState() {
    document.documentElement.style.setProperty('--sidebar-w', sidebarState.widthPx + 'px');
    var ws = document.getElementById('mainWorkspace');
    var btn = document.getElementById('btnToggleSidebar');
    if (ws) ws.classList.toggle('sidebar-collapsed', !!sidebarState.collapsed);
    if (btn) {
        btn.classList.toggle('is-collapsed', !!sidebarState.collapsed);
        btn.title = sidebarState.collapsed ? 'Tampilkan Panel Editor Sidebar' : 'Sembunyikan Panel Editor (Perluas Preview 100%)';
    }
    if (typeof applyPreviewZoom === 'function') {
        requestAnimationFrame(function () { applyPreviewZoom(); });
    }
}

function toggleSidebarCollapse() {
    sidebarState.collapsed = !sidebarState.collapsed;
    applySidebarLayoutState();
    saveLayoutPreferences();
}

function initWorkspaceSplitter() {
    var splitter = document.getElementById('sidebarSplitter');
    var ws = document.getElementById('mainWorkspace');
    if (!splitter || !ws) return;
    var dragging = false;

    splitter.addEventListener('pointerdown', function (e) {
        if (sidebarState.collapsed || window.innerWidth <= 1120) return;
        dragging = true;
        splitter.classList.add('is-dragging');
        document.body.classList.add('is-resizing-sidebar');
        if (splitter.setPointerCapture) { try { splitter.setPointerCapture(e.pointerId); } catch (err) {} }
        e.preventDefault();
    });

    window.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var wsRect = ws.getBoundingClientRect();
        var padLeft = parseFloat(window.getComputedStyle(ws).paddingLeft) || 0;
        var rawW = e.clientX - wsRect.left - padLeft;
        var maxW = Math.min(780, Math.max(420, wsRect.width - 360));
        var clamped = Math.round(Math.max(360, Math.min(maxW, rawW)));
        sidebarState.widthPx = clamped;
        document.documentElement.style.setProperty('--sidebar-w', clamped + 'px');
    });

    function finishDrag() {
        if (!dragging) return;
        dragging = false;
        splitter.classList.remove('is-dragging');
        document.body.classList.remove('is-resizing-sidebar');
        saveLayoutPreferences();
        if (typeof applyPreviewZoom === 'function') applyPreviewZoom();
    }

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    splitter.addEventListener('dblclick', function () {
        sidebarState.widthPx = 510;
        applySidebarLayoutState();
        saveLayoutPreferences();
    });
}

// ==========================================================================
// STATE RINGKAS LAPORAN v3.0 (COVER -> TABEL UTAMA -> RTL/TL -> MONEV TL)
// ==========================================================================

function createInitialLapState() {
    var yr = getDefaultYear();
    var mName = getCurrentMonthName();
    return {
        catalogId: 'LAP-030',
        periodType: 'bulanan', // 'bulanan' | 'triwulanan' | 'semesteran' | 'tahunan' | 'insidentil'
        periodSub: mName,
        tahunLaporan: yr,
        periodeLabel: 'Bulan ' + mName + ' Tahun ' + yr,
        isManualPeriode: false,
        tanggal: getTodayISO(),

        judul: 'PROGRAM CEK KESEHATAN GRATIS (CKG — PENGGANTI PIS-PK), PEMETAAN RISIKO & INTERVENSI LANJUT',
        subjudul: 'Klaster 3 & Lintas Klaster ILP • Transformasi Standar 2.5 (ASIK / SatuSehat)',
        nomorLengkap: '400.7/005/430.9.3.15/' + yr,
        kodeEP: 'Bab II — Standar 2.5, Kriteria 2.5.1–2.5.2 (Transformasi CKG)',
        kodeRDOWS: 'D, W',
        regulasiInti: 'UU 17/2023; PMK 19/2024 (ILP); Juknis CKG Kemenkes; KMK 165/2023',
        penyusun: 'Koordinator Program CKG & Lintas Klaster ILP',
        lokasi: 'UPTD Puskesmas Jambesari, 9 Pustu & 45 Posyandu Siklus Hidup',
        jabatanPenyusun: 'Koordinator Program CKG / PJ Klaster 3',
        namaPenyusun: 'Anwar Hidayat, Amd.Kep',
        nipPenyusun: '19811230 200312 1 002',

        showCover: true,
        showKop: true,
        sectionNewPage: true,
        showTtd: true,
        showFooter: true,

        // Tabel Utama langsung tersinkron dengan Live Smart Tool
        activeToolId: 'T19_CKG_WILAYAH',
        mainTableOrient: 'landscape',
        mainTableTitle: 'Tabel 1. Rekapitulasi Capaian Skrining CKG (5 Siklus Hidup), Temuan Risiko & Intervensi Lanjut',
        narasiAnalisis: 'Cakupan skrining Cek Kesehatan Gratis (CKG) gabungan mencapai 77,2% (5.790 dari 7.500 sasaran) dengan tingkat intervensi lanjut sebesar 91,5%. Kelompok Bayi Baru Lahir (96,6%) dan Lansia (97,9%) telah melampaui target, sedangkan kelompok Usia Dewasa 18–59 tahun (64,2%) masih di bawah target 80% sehingga memerlukan tindak lanjut percepatan.',
        catatanPelaksanaan: 'Pelayanan CKG dilaksanakan terintegrasi lintas klaster (Klaster 2, 3, 4 & Laboratorium) bersama 9 Kepala Desa dan kader Posyandu Siklus Hidup. Seluruh hasil telah dientri pada aplikasi ASIK/SatuSehat.',

        // Opsi Lanjutan A: RTL & TL
        useRtl: true,
        rtlOrient: 'landscape',
        rtlJudul: 'ANALISIS MASALAH, RENCANA TINDAK LANJUT (RTL) DAN TINDAK LANJUT (TL)',
        rtlRows: [
            {
                masalah: 'Cakupan CKG Usia Dewasa (18–59 Tahun) baru 64,2% (di bawah target 80%)',
                akarMasalah: 'Sebagian besar warga dewasa bekerja di pagi hari sehingga tidak dapat hadir saat jam layanan Puskesmas',
                rtl: 'Menyelenggarakan layanan CKG jemput bola akhir pekan/sore di 3 desa cakupan terendah & instansi kecamatan',
                realisasiTL: 'Surat Edaran Camat diterbitkan & jadwal CKG jemput bola dilaksanakan pada 3 desa prioritas',
                pj: 'Koordinator CKG & PJ Klaster 3',
                targetWaktu: 'Bulan berikutnya'
            },
            {
                masalah: '8,5% sasaran berisiko Hipertensi/DM hasil CKG belum melakukan kontrol rutin ke UKP',
                akarMasalah: 'Sasaran merasa tidak bergejala sehingga menunda kunjungan pengobatan Pandu PTM',
                rtl: 'Penyerahan daftar by-name sasaran berisiko ke 9 Pustu untuk kunjungan rumah pengingat oleh kader',
                realisasiTL: 'Daftar by-name telah diserahkan ke Bidan/Perawat Pustu & edukasi kontrol rutin berjalan',
                pj: 'PJ Klaster 3 & Tim Pustu',
                targetWaktu: 'Berjalan rutin'
            }
        ],

        // Opsi Lanjutan B: Hasil Monitoring terhadap TL
        useMonev: true,
        monevOrient: 'landscape',
        monevJudul: 'HASIL MONITORING DAN EVALUASI TERHADAP TINDAK LANJUT (TL)',
        monevRows: [
            {
                tanggalMonev: getTodayISO(),
                tindakLanjutDimonitor: 'Pelaksanaan CKG jemput bola akhir pekan/sore di 3 desa cakupan terendah',
                indikatorBukti: 'Rekap entri ASIK CKG usia dewasa & daftar hadir jemput bola',
                hasilPascaTL: 'Cakupan CKG usia dewasa meningkat dari 64,2% menjadi 78,5% (+14,3%) dalam 1 bulan',
                status: 'Efektif / Lanjutkan',
                kesimpulanRekomendasi: 'Metode jemput bola akhir pekan terbukti efektif; distandardisasi dalam jadwal RPK bulanan'
            },
            {
                tanggalMonev: getTodayISO(),
                tindakLanjutDimonitor: 'Kunjungan rumah pengingat kontrol Pandu PTM bagi sasaran berisiko HT/DM',
                indikatorBukti: 'Register kunjungan Pandu PTM / RME & buku kunjungan kader Pustu',
                hasilPascaTL: 'Sebanyak 74% sasaran berisiko yang sebelumnya mangkir mulai kontrol rutin & mendapat obat',
                status: 'Tuntas / Terpantau',
                kesimpulanRekomendasi: 'Pertahankan pemantauan bulanan by-name di forum Lokakarya Mini Bulanan'
            }
        ],

        // Opsi Lanjutan C: Dokumentasi Foto
        useFoto: true,
        fotoOrient: 'portrait',
        fotoCols: '2',
        fotoJudul: 'LAMPIRAN DOKUMENTASI FOTO KEGIATAN',
        fotoItems: []
    };
}

var lapState = createInitialLapState();

function getActiveLap() {
    return lapState;
}

// ==========================================================================
// PENGATURAN PERIODE FLEKSIBEL (BULANAN/TRIWULANAN/SEMESTERAN/TAHUNAN/INSIDENTIL)
// ==========================================================================

function syncPeriodButtonsUI() {
    var pType = lapState.periodType || 'bulanan';
    var btns = document.querySelectorAll('.doc-btn[data-period]');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-period') === pType);
    }
    var sel = document.getElementById('lapJenisPeriode');
    if (sel) sel.value = pType;
}

function renderPeriodSubOptionsUI() {
    var pType = lapState.periodType || 'bulanan';
    var meta = PERIOD_META[pType] || PERIOD_META.bulanan;
    var subWrap = document.getElementById('periodSubSelectWrap');
    var lblSub = document.getElementById('lblPeriodSub');
    var selSub = document.getElementById('lapPeriodSub');
    var inpYr = document.getElementById('lapTahunLaporan');

    if (inpYr) inpYr.value = lapState.tahunLaporan || getDefaultYear();

    if (meta.options && meta.options.length > 0) {
        if (subWrap) subWrap.style.display = 'block';
        if (lblSub) lblSub.textContent = meta.subLabel;
        if (selSub) {
            selSub.innerHTML = meta.options.map(function (opt) {
                return '<option value="' + escapeHtml(opt) + '">' + escapeHtml(opt) + '</option>';
            }).join('');
            if (meta.options.indexOf(lapState.periodSub) >= 0) selSub.value = lapState.periodSub;
            else {
                lapState.periodSub = meta.options[0];
                selSub.value = lapState.periodSub;
            }
        }
    } else {
        if (subWrap) subWrap.style.display = 'none';
    }
}

function setPeriodType(typeKey, skipPreview) {
    if (!PERIOD_META[typeKey]) return;
    lapState.periodType = typeKey;
    lapState.isManualPeriode = false;

    var meta = PERIOD_META[typeKey];
    if (meta.options.length > 0 && meta.options.indexOf(lapState.periodSub) === -1) {
        lapState.periodSub = (typeKey === 'bulanan') ? getCurrentMonthName() : meta.options[0];
    }
    if (!lapState.tahunLaporan) lapState.tahunLaporan = getDefaultYear();
    lapState.periodeLabel = meta.buildLabel(lapState.periodSub, lapState.tahunLaporan, lapState.tanggal);

    syncPeriodButtonsUI();
    renderPeriodSubOptionsUI();

    var inpLbl = document.getElementById('lapPeriodeLabel');
    if (inpLbl) inpLbl.value = lapState.periodeLabel;

    scheduleAutoSave();
    if (!skipPreview && typeof updatePreview === 'function') updatePreview('kop-cover');
}

function syncPeriodLabelFromParts() {
    var selSub = document.getElementById('lapPeriodSub');
    var inpYr = document.getElementById('lapTahunLaporan');
    if (selSub && selSub.value) lapState.periodSub = selSub.value;
    if (inpYr) lapState.tahunLaporan = inpYr.value.trim() || getDefaultYear();

    var meta = PERIOD_META[lapState.periodType] || PERIOD_META.bulanan;
    lapState.isManualPeriode = false;
    lapState.periodeLabel = meta.buildLabel(lapState.periodSub, lapState.tahunLaporan, lapState.tanggal);

    var inpLbl = document.getElementById('lapPeriodeLabel');
    if (inpLbl) inpLbl.value = lapState.periodeLabel;

    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview('kop-cover');
}

function onManualPeriodLabelInput(val) {
    lapState.isManualPeriode = true;
    lapState.periodeLabel = val;
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview('kop-cover');
}

// ==========================================================================
// AUTO-SAVE LOKAL (TERMASUK DATA SMART TOOL AKTIF)
// ==========================================================================

function scheduleAutoSave() {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(saveDraftToLocalStorage, 450);
}

function saveDraftToLocalStorage() {
    try {
        var payload = {
            version: '3.0',
            savedAt: new Date().toISOString(),
            currentPaperSize: currentPaperSize,
            currentFontFamily: currentFontFamily,
            currentFontSize: currentFontSize,
            currentLineSpacing: currentLineSpacing,
            currentPreviewZoom: currentPreviewZoom,
            identity: {
                pemda: document.getElementById('cfgPemda') ? document.getElementById('cfgPemda').value : '',
                dinas: document.getElementById('cfgDinas') ? document.getElementById('cfgDinas').value : '',
                puskesmas: document.getElementById('cfgPuskesmas') ? document.getElementById('cfgPuskesmas').value : '',
                alamat1: document.getElementById('cfgAlamat1') ? document.getElementById('cfgAlamat1').value : '',
                alamat2: document.getElementById('cfgAlamat2') ? document.getElementById('cfgAlamat2').value : '',
                kota: document.getElementById('cfgKota') ? document.getElementById('cfgKota').value : '',
                kaPuskesmas: document.getElementById('cfgKaPuskesmas') ? document.getElementById('cfgKaPuskesmas').value : '',
                nipKa: document.getElementById('cfgNipKa') ? document.getElementById('cfgNipKa').value : ''
            },
            lapState: lapState,
            smartToolStateStore: (typeof smartToolStateStore !== 'undefined') ? smartToolStateStore : {},
            smartToolSubTabStore: (typeof smartToolSubTabStore !== 'undefined') ? smartToolSubTabStore : {}
        };

        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
        } catch (quotaErr) {
            var slimState = JSON.parse(JSON.stringify(lapState));
            if (Array.isArray(slimState.fotoItems)) {
                slimState.fotoItems = slimState.fotoItems.map(function (it) {
                    return { caption: it.caption, tanggal: it.tanggal, lokasi: it.lokasi, dataUrl: '' };
                });
            }
            payload.lapState = slimState;
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
        }

        var stEl = document.getElementById('autosaveStatusText');
        if (stEl) {
            var now = new Date();
            var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
            stEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> Tersimpan otomatis (' + hhmm + ')';
        }
    } catch (e) {}
}

function restoreLocalDraftIfAny() {
    try {
        var raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!raw) return false;
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.lapState) return false;

        if (parsed.currentPaperSize && PAPER_SIZES[parsed.currentPaperSize]) currentPaperSize = parsed.currentPaperSize;
        if (parsed.currentFontFamily && FONT_FAMILIES[parsed.currentFontFamily]) currentFontFamily = parsed.currentFontFamily;
        if (parsed.currentFontSize) currentFontSize = parseInt(parsed.currentFontSize, 10) || 11;
        if (parsed.currentLineSpacing && LINE_SPACINGS[parsed.currentLineSpacing]) currentLineSpacing = parsed.currentLineSpacing;
        if (parsed.currentPreviewZoom && ZOOM_MODES[parsed.currentPreviewZoom]) currentPreviewZoom = parsed.currentPreviewZoom;

        if (parsed.identity) {
            var idMap = {
                cfgPemda: parsed.identity.pemda,
                cfgDinas: parsed.identity.dinas,
                cfgPuskesmas: parsed.identity.puskesmas,
                cfgAlamat1: parsed.identity.alamat1,
                cfgAlamat2: parsed.identity.alamat2,
                cfgKota: parsed.identity.kota,
                cfgKaPuskesmas: parsed.identity.kaPuskesmas,
                cfgNipKa: parsed.identity.nipKa
            };
            Object.keys(idMap).forEach(function (k) {
                var el = document.getElementById(k);
                if (el && typeof idMap[k] === 'string' && idMap[k].trim()) el.value = idMap[k];
            });
        }

        lapState = Object.assign(createInitialLapState(), parsed.lapState);

        if (parsed.smartToolStateStore && typeof smartToolStateStore !== 'undefined') {
            smartToolStateStore = parsed.smartToolStateStore;
        }
        if (parsed.smartToolSubTabStore && typeof smartToolSubTabStore !== 'undefined') {
            smartToolSubTabStore = parsed.smartToolSubTabStore;
        }
        return true;
    } catch (e) {
        return false;
    }
}

function resetLocalDraft() {
    if (!confirm('Reset draf laporan ke kondisi awal bawaan v3.0?')) return;
    lapState = createInitialLapState();
    if (typeof smartToolStateStore !== 'undefined') smartToolStateStore = {};
    if (typeof smartToolSubTabStore !== 'undefined') smartToolSubTabStore = {};
    saveDraftToLocalStorage();
    if (typeof selectSmartTool === 'function') selectSmartTool(lapState.activeToolId, true);
    if (typeof loadLapFormFromState === 'function') loadLapFormFromState();
    if (typeof updatePreview === 'function') updatePreview('kop-cover');
}

// ==========================================================================
// INISIALISASI & SWITCHER NAVBAR
// ==========================================================================

window.addEventListener('DOMContentLoaded', function () {
    loadLayoutPreferences();
    restoreLocalDraftIfAny();

    applySidebarLayoutState();
    initWorkspaceSplitter();
    applyPaperSizeStyles(currentPaperSize);
    applyFontStyles();
    applyLineSpacingStyles(currentLineSpacing);
    syncZoomButtonsUI();
    syncPeriodButtonsUI();
    renderPeriodSubOptionsUI();

    if (typeof initSmartToolsModule === 'function') initSmartToolsModule();
    if (typeof loadLapFormFromState === 'function') loadLapFormFromState();
    if (typeof updatePreview === 'function') updatePreview();
    if (typeof initSidebarFocusTracking === 'function') initSidebarFocusTracking();
    if (typeof initAiAssistantUI === 'function') initAiAssistantUI();

    loadAllRelationalCSVsFromAssets();

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            if (typeof updatePreview === 'function') updatePreview();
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

function setPaperSize(sizeKey) {
    if (!PAPER_SIZES[sizeKey]) return;
    currentPaperSize = sizeKey;
    applyPaperSizeStyles(sizeKey);
    var buttons = document.querySelectorAll('.paper-btn');
    for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle('active', buttons[i].getAttribute('data-size') === sizeKey);
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview(lastFocusedTarget);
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
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview(lastFocusedTarget);
}

function setFontSize(ptVal) {
    if (ptVal !== 10 && ptVal !== 11 && ptVal !== 12) return;
    currentFontSize = ptVal;
    applyFontStyles();
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview(lastFocusedTarget);
}

function applyFontStyles() {
    var fam = FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial;
    document.documentElement.style.setProperty('--doc-font-family', fam.css);
    document.documentElement.style.setProperty('--doc-font-size', currentFontSize + 'pt');
    var sel = document.getElementById('selFontFamily');
    if (sel) sel.value = currentFontFamily;
    var fBtns = document.querySelectorAll('.font-btn:not(.spacing-btn):not(.zoom-btn)');
    for (var i = 0; i < fBtns.length; i++) fBtns[i].classList.toggle('active', parseInt(fBtns[i].getAttribute('data-font'), 10) === currentFontSize);
}

function setLineSpacing(val) {
    if (!LINE_SPACINGS[val]) return;
    currentLineSpacing = val;
    applyLineSpacingStyles(val);
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview(lastFocusedTarget);
}

function applyLineSpacingStyles(val) {
    var sp = LINE_SPACINGS[val] || LINE_SPACINGS['1.15'];
    document.documentElement.style.setProperty('--doc-line-height', sp.css);
    var sBtns = document.querySelectorAll('.spacing-btn');
    for (var i = 0; i < sBtns.length; i++) sBtns[i].classList.toggle('active', sBtns[i].getAttribute('data-spacing') === val);
}

function syncZoomButtonsUI() {
    var zBtns = document.querySelectorAll('.zoom-btn');
    for (var i = 0; i < zBtns.length; i++) zBtns[i].classList.toggle('active', zBtns[i].getAttribute('data-zoom') === currentPreviewZoom);
}

function setPreviewZoom(zoomKey) {
    if (!ZOOM_MODES[zoomKey]) return;
    currentPreviewZoom = zoomKey;
    syncZoomButtonsUI();
    scheduleAutoSave();
    if (typeof applyPreviewZoom === 'function') applyPreviewZoom();
    if (typeof updateSummaryBadge === 'function') updateSummaryBadge();
}

function handleLogoUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        customLogoDataUrl = e.target.result;
        if (typeof updatePreview === 'function') updatePreview('kop-cover');
    };
    reader.readAsDataURL(file);
}

function onIdentityChange(focusTarget) {
    scheduleAutoSave();
    if (typeof updatePreview === 'function') updatePreview(focusTarget);
}

function printDocument() {
    if (typeof updatePreview === 'function') updatePreview();
    requestAnimationFrame(function () { window.print(); });
}
