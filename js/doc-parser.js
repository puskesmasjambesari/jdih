/**
 * ============================================================================
 * FILE: js/doc-parser.js
 * Deteksi Otomatis Nomor Dokumen & Metadata dari:
 *   Prioritas 1: File .csv Master (SOP/SK/Pedoman/Panduan/KAP/KAK)
 *   Prioritas 2: Teks Halaman 1-2 File .pdf Digital (PDF.js Client-Side)
 *   Prioritas 3: Opsi OCR Drive API (Server-Side) untuk PDF Hasil Scan Gambar
 * Plus validasi ukuran & cek duplikasi nomor surat ke database tahun berjalan
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;

  /**
   * Regex pola nomor surat & tata naskah dinas Puskesmas Indonesia
   */
  function extractDocNumberFromText(rawText) {
    if (!rawText) return { nomor: '', judulHint: '', confidence: 'NONE' };
    const text = String(rawText).replace(/\r/g, '\n');

    // Pola 1: Eksplisit diawali label Nomor / No. Dokumen / Nomor SK / Nomor SOP
    const explicitPatterns = [
      /(?:No\.?\s*Dokumen|Nomor\s*Dokumen|Nomor\s*Surat|No\.?\s*SOP|No\.?\s*SK|Nomor|No\.)\s*[:=]\s*([A-Z0-9][A-Z0-9.\-\/\s]{3,60})/i,
      /NOMOR\s+([0-9A-Z][0-9A-Z.\-\/]{3,45}(?:\s*TAHUN\s*[0-9]{4})?)/i
    ];

    for (let i = 0; i < explicitPatterns.length; i++) {
      const m = text.match(explicitPatterns[i]);
      if (m && m[1]) {
        const clean = m[1]
          .split('\n')[0]
          .replace(/\s{2,}.*$/, '')
          .replace(/(?:Tgl|Tanggal|Revisi|Halaman|No\.?\s*Revisi).*$/i, '')
          .trim();
        if (clean.length >= 4 && /[0-9]/.test(clean)) {
          return { nomor: clean, judulHint: extractTitleHint(text), confidence: 'HIGH' };
        }
      }
    }

    // Pola 2: Kode klasifikasi arsip pemerintah/kesehatan (400.7.2/..., 440/..., 800/..., SOP/..., SK/...)
    const klasifikasiRegex = /\b((?:000|100|400|440|445|800|900|SOP|SK|KAK|KAP|PED|PAN|KMK|PMK)[0-9A-Z.\-]*\/[0-9A-Z.\-\/]{2,48})\b/i;
    const m2 = text.match(klasifikasiRegex);
    if (m2 && m2[1]) {
      return { nomor: m2[1].trim(), judulHint: extractTitleHint(text), confidence: 'MEDIUM' };
    }

    return { nomor: '', judulHint: extractTitleHint(text), confidence: 'NONE' };
  }

  function extractTitleHint(text) {
    const m = String(text || '').match(/(?:TENTANG|JUDUL\s*DOKUMEN|JUDUL|PERIHAL)\s*[:\-]?\s*\n?\s*([^\n]{5,150})/i);
    return m && m[1] ? m[1].replace(/\s+/g, ' ').trim() : '';
  }

  /**
   * Prioritas 1: Baca file .csv Master di browser (mendukung format key-value maupun tabular)
   */
  function parseCsvFile(file) {
    return new Promise(function (resolve) {
      const reader = new FileReader();
      reader.onload = function () {
        const content = String(reader.result || '');
        const lines = content.split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
        let foundNomor = '';
        let foundJudul = '';

        // Parser baris CSV sederhana yang menghormati tanda kutip
        function splitCsvLine(line) {
          const cols = [];
          let cur = '';
          let inQ = false;
          for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
              if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
              else inQ = !inQ;
            } else if ((ch === ',' || ch === ';') && !inQ) {
              cols.push(cur.trim());
              cur = '';
            } else {
              cur += ch;
            }
          }
          cols.push(cur.trim());
          return cols;
        }

        const keyNomorRegex = /^(no_?dokumen|nomor_?dokumen|nomor_?surat|no_?surat|no_?sop|no_?sk|nomor|doc_?number|sop_?no|sk_?nomor)$/i;
        const keyJudulRegex = /^(judul|judul_?dokumen|judul_?sop|judul_?sk|nama_?dokumen|tentang|title|perihal)$/i;

        // Cek format Header + Data (baris 1 = nama kolom, baris 2 = nilai)
        if (lines.length >= 2) {
          const hCols = splitCsvLine(lines[0]);
          const vCols = splitCsvLine(lines[1]);
          hCols.forEach(function (h, idx) {
            const cleanH = h.replace(/^\uFEFF/, '').trim();
            if (!foundNomor && keyNomorRegex.test(cleanH) && vCols[idx]) foundNomor = vCols[idx];
            if (!foundJudul && keyJudulRegex.test(cleanH) && vCols[idx]) foundJudul = vCols[idx];
          });
        }

        // Cek format Key,Value vertikal (umum dipakai generator SOP/SK/KAP/KAK)
        if (!foundNomor || !foundJudul) {
          for (let i = 0; i < Math.min(lines.length, 80); i++) {
            const cols = splitCsvLine(lines[i]);
            if (cols.length >= 2) {
              const k = cols[0].replace(/^\uFEFF/, '').trim();
              const v = cols[1].trim();
              if (!foundNomor && (keyNomorRegex.test(k) || /nomor\s*(dokumen|surat|sop|sk)/i.test(k)) && v) {
                foundNomor = v;
              }
              if (!foundJudul && (keyJudulRegex.test(k) || /^(judul|tentang)/i.test(k)) && v) {
                foundJudul = v;
              }
            }
          }
        }

        // Fallback: regex pada seluruh 3000 karakter awal CSV
        if (!foundNomor) {
          const rx = extractDocNumberFromText(content.substring(0, 3000));
          foundNomor = rx.nomor;
          if (!foundJudul) foundJudul = rx.judulHint;
        }

        resolve({
          source: 'CSV',
          nomor: foundNomor,
          judulHint: foundJudul,
          isScanPdf: false,
          confidence: foundNomor ? 'HIGH' : 'NONE'
        });
      };
      reader.onerror = function () {
        resolve({ source: 'CSV', nomor: '', judulHint: '', isScanPdf: false, confidence: 'NONE' });
      };
      reader.readAsText(file, 'UTF-8');
    });
  }

  /**
   * Prioritas 2: Baca lapisan teks Halaman 1-2 file .pdf menggunakan PDF.js di browser
   */
  async function parsePdfFile(file) {
    if (!global.pdfjsLib) {
      return { source: 'PDF', nomor: '', judulHint: '', isScanPdf: false, confidence: 'NONE', note: 'PDF.js belum termuat' };
    }

    try {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = JDIH.CONFIG.PDFJS_WORKER_SRC;
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await global.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pagesToRead = Math.min(pdf.numPages, 2);
      let combinedText = '';

      for (let p = 1; p <= pagesToRead; p++) {
        const page = await pdf.getPage(p);
        const txtContent = await page.getTextContent();
        const pageStr = txtContent.items.map(function (it) { return it.str; }).join(' ');
        combinedText += '\n' + pageStr;
      }

      const trimmed = combinedText.replace(/\s+/g, ' ').trim();
      // Jika teks halaman 1-2 kurang dari 35 karakter -> kemungkinan besar PDF hasil scan gambar
      if (trimmed.length < 35) {
        return {
          source: 'PDF',
          nomor: '',
          judulHint: '',
          isScanPdf: true,
          confidence: 'NONE',
          note: 'PDF terdeteksi sebagai gambar pindai (scan) tanpa lapisan teks.'
        };
      }

      const extracted = extractDocNumberFromText(combinedText);
      return {
        source: 'PDF',
        nomor: extracted.nomor,
        judulHint: extracted.judulHint,
        isScanPdf: false,
        confidence: extracted.confidence
      };
    } catch (err) {
      return {
        source: 'PDF',
        nomor: '',
        judulHint: '',
        isScanPdf: false,
        confidence: 'NONE',
        note: 'Tidak dapat membaca teks PDF: ' + err.message
      };
    }
  }

  /**
   * Prioritas 3: Pindai Nomor Surat via OCR Google Drive API di Backend (khusus PDF scan)
   */
  async function runServerOcrOnPdf(file) {
    if (!file) throw new Error('Pilih file PDF terlebih dahulu.');
    if (file.size > JDIH.CONFIG.MAX_UPLOAD_BYTES) {
      throw new Error('Ukuran PDF melebihi 5 MB. Kompres terlebih dahulu sebelum OCR.');
    }
    const base64 = await JDIH.Utils.readFileAsBase64(file);
    const res = await JDIH.API.call('ocr_doc_number', {
      file_name: file.name,
      base64: base64
    }, { timeoutMs: 60000 });

    return {
      source: 'OCR',
      nomor: res.detected_number || '',
      judulHint: res.detected_title_hint || '',
      confidence: res.confidence || 'LOW',
      sampleText: res.sample_text || ''
    };
  }

  /**
   * Validasi ukuran & ekstensi file di browser sebelum dikirim ke GAS
   */
  function validateUploadFile(file, slotRole) {
    if (!file) return { valid: true };
    const name = file.name.toLowerCase();
    if (slotRole === 'csv' && !name.endsWith('.csv')) {
      return { valid: false, message: 'Slot CSV Master hanya menerima berkas berekstensi .csv.' };
    }
    if ((slotRole === 'pdf_draft' || slotRole === 'pdf_sah') && !name.endsWith('.pdf')) {
      return { valid: false, message: 'Slot PDF hanya menerima berkas berekstensi .pdf.' };
    }
    if (file.size > JDIH.CONFIG.MAX_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(2);
      return {
        valid: false,
        message: 'Ukuran berkas ' + mb + ' MB melebihi batas maksimal 5 MB. Kompres PDF (150 DPI) sebelum mengunggah.'
      };
    }
    const warn = file.size > 2.5 * 1024 * 1024
      ? 'Perhatian: Ukuran berkas ' + (file.size / (1024 * 1024)).toFixed(2) + ' MB. Untuk menghemat kuota Drive 15 GB, disarankan kompres di bawah 2 MB.'
      : '';
    return { valid: true, warning: warn };
  }

  /**
   * Cek apakah nomor dokumen sudah ada pada database tahun berjalan
   */
  async function checkDuplicateNumber(nomor, excludeDocId) {
    if (!nomor || !nomor.trim()) return { exists: false, matches: [] };
    return JDIH.API.call('check_doc_number', {
      nomor_dokumen: nomor.trim(),
      exclude_doc_id: excludeDocId || ''
    });
  }

  JDIH.DocParser = {
    parseCsvFile: parseCsvFile,
    parsePdfFile: parsePdfFile,
    runServerOcrOnPdf: runServerOcrOnPdf,
    validateUploadFile: validateUploadFile,
    checkDuplicateNumber: checkDuplicateNumber
  };
})(window);
