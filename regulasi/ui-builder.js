// ==========================================================================
// Dokumen Akreditasi Puskesmas Builder Pro v2.8 — File 2/4: ui-builder.js
// Berisi:
// 1. Inisialisasi DOM, sidebar resizable (tarik lebar/sempit) & tombol collapse
// 2. Auto-scroll halaman pratinjau mengikuti fokus input sidebar (tanpa ubah warna isi kertas)
// 3. Switcher Mode Dokumen, Kertas (A4/F4), Zoom (Default 100%), Font, Spasi SK, & Logo
// 4. Sinkronisasi form SK (termasuk opsi tampil/sembunyi Memperhatikan) & Pedoman/Panduan
// 5. Builder dinamis Daftar SK, Multi-Lampiran, Tabel Interaktif, & BAB/Sub-BAB (+ tombol AI BAB)
// ==========================================================================

var SIDEBAR_WIDTH_STORAGE_KEY = 'dap_sidebar_width_v28';

// ==========================================================================
// INISIALISASI HALAMAN & EVENT GLOBAL
// ==========================================================================

window.addEventListener('DOMContentLoaded', function () {
    skState.nomorLengkap = assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
    pedomanState.nomorLengkap = assembleNomor(pedomanState.kodeDepan, pedomanState.noUrut, pedomanState.kodeUnit, pedomanState.tahun);
    panduanState.nomorLengkap = assembleNomor(panduanState.kodeDepan, panduanState.noUrut, panduanState.kodeUnit, panduanState.tahun);

    initSidebarResizerAndCollapse();
    setupSidebarAutoFocusTracking();
    applyPaperSizeStyles(currentPaperSize);
    applyFontStyles();
    applySKSpacingStyles(skState.lineSpacing);
    syncUIForCurrentMode();
    updatePreview();

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            updatePreview();
        });
    }
});

window.addEventListener('resize', function () {
    if (resizeZoomTimer) clearTimeout(resizeZoomTimer);
    resizeZoomTimer = setTimeout(function () {
        clampSidebarWidthForViewport();
        applyPreviewZoomLayout();
    }, 80);
});

window.addEventListener('afterprint', function () {
    requestAnimationFrame(function () {
        applyPreviewZoomLayout();
    });
});

window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !aiBusy) {
        var babOverlay = document.getElementById('aiBabModalOverlay');
        if (babOverlay && babOverlay.style.display !== 'none' && typeof closeAIBabModal === 'function') {
            closeAIBabModal();
            return;
        }
        var overlay = document.getElementById('aiModalOverlay');
        if (overlay && overlay.style.display !== 'none' && typeof closeAIModal === 'function') {
            closeAIModal();
        }
    }
});

// ==========================================================================
// SIDEBAR KIRI: RESIZABLE (LEBARKAN / SEMPITKAN) & COLLAPSE / EXPAND
// ==========================================================================

function applySidebarWidth(pxVal, persist) {
    var maxAllowed = Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, window.innerWidth - 340));
    var clamped = Math.max(SIDEBAR_MIN_W, Math.min(maxAllowed, Math.round(pxVal)));
    sidebarWidthPx = clamped;
    document.documentElement.style.setProperty('--sidebar-w', clamped + 'px');
    if (persist) {
        try { localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped)); } catch (ex) {}
    }
}

function clampSidebarWidthForViewport() {
    if (sidebarCollapsed || window.innerWidth <= 1100) return;
    applySidebarWidth(sidebarWidthPx, false);
}

function initSidebarResizerAndCollapse() {
    try {
        var savedW = parseInt(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY) || '', 10);
        if (!isNaN(savedW) && savedW >= SIDEBAR_MIN_W && savedW <= SIDEBAR_MAX_W) {
            sidebarWidthPx = savedW;
        }
    } catch (ex) {}
    applySidebarWidth(sidebarWidthPx, false);

    var resizer = document.getElementById('sidebarResizer');
    if (!resizer) return;

    var dragging = false;
    var startX = 0;
    var startW = sidebarWidthPx;

    function startDrag(clientX) {
        if (sidebarCollapsed || window.innerWidth <= 1100) return;
        dragging = true;
        startX = clientX;
        startW = sidebarWidthPx;
        document.body.classList.add('is-resizing-sidebar');
        resizer.classList.add('is-dragging');
    }

    function moveDrag(clientX) {
        if (!dragging) return;
        var delta = clientX - startX;
        applySidebarWidth(startW + delta, false);
        if (currentPreviewZoom === 'fit') {
            applyPreviewZoomLayout();
        }
    }

    function endDrag() {
        if (!dragging) return;
        dragging = false;
        document.body.classList.remove('is-resizing-sidebar');
        resizer.classList.remove('is-dragging');
        applySidebarWidth(sidebarWidthPx, true);
        requestAnimationFrame(applyPreviewZoomLayout);
    }

    resizer.addEventListener('mousedown', function (e) {
        e.preventDefault();
        startDrag(e.clientX);
    });

    window.addEventListener('mousemove', function (e) {
        if (dragging) moveDrag(e.clientX);
    });

    window.addEventListener('mouseup', function () {
        if (dragging) endDrag();
    });

    resizer.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) {
            startDrag(e.touches[0].clientX);
        }
    }, { passive: true });

    window.addEventListener('touchmove', function (e) {
        if (dragging && e.touches && e.touches[0]) {
            moveDrag(e.touches[0].clientX);
        }
    }, { passive: true });

    window.addEventListener('touchend', function () {
        if (dragging) endDrag();
    });

    // Klik ganda pada handle resizer untuk mengembalikan ke lebar default (460px)
    resizer.addEventListener('dblclick', function () {
        applySidebarWidth(460, true);
        requestAnimationFrame(applyPreviewZoomLayout);
    });
}

function toggleSidebarCollapse(forceState) {
    if (typeof forceState === 'boolean') {
        sidebarCollapsed = forceState;
    } else {
        sidebarCollapsed = !sidebarCollapsed;
    }

    var mainEl = document.getElementById('mainContainer');
    var navBtn = document.getElementById('btnToggleSidebarNav');
    var floatBtn = document.getElementById('btnExpandSidebarFloat');

    if (mainEl) mainEl.classList.toggle('sidebar-collapsed', sidebarCollapsed);
    if (navBtn) {
        navBtn.classList.toggle('is-collapsed', sidebarCollapsed);
        navBtn.title = sidebarCollapsed ? 'Tampilkan Sidebar Editor' : 'Sembunyikan Sidebar Editor';
    }
    if (floatBtn) {
        floatBtn.style.display = sidebarCollapsed ? 'inline-flex' : 'none';
    }

    requestAnimationFrame(function () {
        applyPreviewZoomLayout();
    });
}

// ==========================================================================
// AUTO-SCROLL SIDEBAR -> PREVIEW (PENANDA HALUS HANYA DI LUAR TEPI KERTAS)
// ==========================================================================

function setupSidebarAutoFocusTracking() {
    var sidebar = document.getElementById('sidebarFormArea');
    if (!sidebar) return;

    function detectKeyFromEvent(e) {
        var el = e.target && e.target.closest ? e.target.closest('[data-focus-target]') : null;
        return el ? (el.getAttribute('data-focus-target') || '') : '';
    }

    sidebar.addEventListener('focusin', function (e) {
        var key = detectKeyFromEvent(e);
        if (key) setPreviewFocusKey(key, true);
    });

    sidebar.addEventListener('click', function (e) {
        var target = e.target;
        if (!target) return;
        var tag = (target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
            var key = detectKeyFromEvent(e);
            if (key) setPreviewFocusKey(key, true);
        }
    });

    sidebar.addEventListener('input', function (e) {
        var key = detectKeyFromEvent(e);
        if (key) activePreviewFocusKey = key;
    });

    sidebar.addEventListener('change', function (e) {
        var key = detectKeyFromEvent(e);
        if (key) activePreviewFocusKey = key;
    });

    var previewArea = document.getElementById('previewAreaContainer');
    if (previewArea) {
        previewArea.addEventListener('mousedown', function () {
            clearPreviewFocusRing();
        });
    }
}

function clearPreviewFocusRing() {
    activePreviewFocusKey = '';
    lastScrolledFocusKey = '';
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;
    var oldPages = container.querySelectorAll('.page-zoom-slot.preview-page-active');
    for (var p = 0; p < oldPages.length; p++) {
        oldPages[p].classList.remove('preview-page-active');
    }
}

function setPreviewFocusKey(key, immediateScroll) {
    if (!key) return;
    var isNewKey = (key !== activePreviewFocusKey);
    activePreviewFocusKey = key;
    if (immediateScroll) {
        applyPreviewFocusHighlight(isNewKey || key !== lastScrolledFocusKey);
    }
}

function resolvePreviewTargetElement(rawKey) {
    if (!rawKey) return null;
    var container = document.getElementById('previewAreaContainer');
    if (!container) return null;

    var candidates = [];
    if (rawKey === 'identity-header') {
        candidates = (currentDocMode === 'sk') ? ['sk-kop', 'sk-title'] : ['book-kop', 'book-cover'];
    } else if (rawKey === 'identity-sig') {
        candidates = (currentDocMode === 'sk') ? ['sk-sig'] : ['book-pengesahan', 'book-cover'];
    } else {
        candidates.push(rawKey);
        if (/-tbl-\d+$/.test(rawKey)) {
            candidates.push(rawKey.replace(/-tbl-\d+$/, ''));
        }
        if (/-(intro|outro|isi)$/.test(rawKey)) {
            candidates.push(rawKey.replace(/-(intro|outro|isi)$/, ''));
        }
        if (/^book-sub-(\d+)-\d+/.test(rawKey)) {
            var m = rawKey.match(/^book-sub-(\d+)-\d+/);
            if (m) candidates.push('book-bab-' + m[1]);
        }
    }

    for (var i = 0; i < candidates.length; i++) {
        var found = container.querySelector('[data-preview-key="' + candidates[i] + '"]');
        if (found) return found;
    }
    return null;
}

function applyPreviewFocusHighlight(forceScroll) {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    var oldPages = container.querySelectorAll('.page-zoom-slot.preview-page-active');
    for (var p = 0; p < oldPages.length; p++) {
        oldPages[p].classList.remove('preview-page-active');
    }

    if (!activePreviewFocusKey) return;

    var targetEl = resolvePreviewTargetElement(activePreviewFocusKey);
    if (!targetEl) return;

    var slotEl = targetEl.closest('.page-zoom-slot');
    if (slotEl) {
        slotEl.classList.add('preview-page-active');
    }

    var navEl = document.querySelector('.navbar');
    var navH = navEl ? navEl.offsetHeight : 72;
    var scrollAnchor = targetEl.classList.contains('doc-page') && slotEl ? slotEl : targetEl;
    var rect = scrollAnchor.getBoundingClientRect();

    var viewTop = navH + 14;
    var viewBottom = window.innerHeight - 24;
    var outOfView = (rect.top < viewTop || rect.top > viewBottom - 40);

    if (forceScroll || outOfView) {
        var desiredTop = window.scrollY + rect.top - navH - 26;
        window.scrollTo({
            top: Math.max(0, desiredTop),
            behavior: 'smooth'
        });
        lastScrolledFocusKey = activePreviewFocusKey;
    }
}

// ==========================================================================
// SWITCHER MODE DOKUMEN, UKURAN KERTAS, ZOOM PREVIEW, FONT, SPASI SK, & LOGO
// ==========================================================================

function setDocMode(mode) {
    if (mode !== 'sk' && mode !== 'pedoman' && mode !== 'panduan') return;
    currentDocMode = mode;
    activePreviewFocusKey = '';
    lastScrolledFocusKey = '';

    if (mode === 'sk') {
        currentFontFamily = 'bookman';
        currentFontSize = 12;
    } else {
        currentFontFamily = 'arial';
        currentFontSize = 11;
    }
    applyFontStyles();

    var btns = document.querySelectorAll('.doc-btn');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-doc') === mode);
    }

    var spWrap = document.getElementById('navSpacingWrap');
    if (spWrap) spWrap.style.display = (mode === 'sk') ? 'flex' : 'none';

    syncUIForCurrentMode();
    updatePreview();
}

function setPaperSize(sizeKey) {
    if (!PAPER_SIZES[sizeKey]) return;
    currentPaperSize = sizeKey;
    applyPaperSizeStyles(sizeKey);

    var buttons = document.querySelectorAll('.paper-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-size') === sizeKey);
    }
    updatePreview();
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

function setPreviewZoom(zoomVal) {
    var allowed = ['fit', '0.75', '0.85', '1'];
    if (allowed.indexOf(String(zoomVal)) === -1) return;
    currentPreviewZoom = String(zoomVal);

    var zBtns = document.querySelectorAll('.zoom-btn');
    for (var i = 0; i < zBtns.length; i++) {
        zBtns[i].classList.toggle('active', zBtns[i].getAttribute('data-zoom') === currentPreviewZoom);
    }
    applyPreviewZoomLayout();
}

function applyPreviewZoomLayout() {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    var directPages = [];
    for (var c = 0; c < container.children.length; c++) {
        if (container.children[c].classList && container.children[c].classList.contains('doc-page')) {
            directPages.push(container.children[c]);
        }
    }
    for (var d = 0; d < directPages.length; d++) {
        var pg = directPages[d];
        var slot = document.createElement('div');
        slot.className = 'page-zoom-slot';
        container.insertBefore(slot, pg);
        slot.appendChild(pg);
    }

    var comp = window.getComputedStyle(container);
    var padL = parseFloat(comp.paddingLeft) || 0;
    var padR = parseFloat(comp.paddingRight) || 0;
    var availW = Math.max(240, container.clientWidth - padL - padR - 4);

    var slots = container.querySelectorAll('.page-zoom-slot');
    for (var s = 0; s < slots.length; s++) {
        var sl = slots[s];
        var page = sl.querySelector('.doc-page');
        if (!page) continue;

        var natW = page.offsetWidth;
        var natH = page.offsetHeight;
        if (!natW || !natH) continue;

        var scale = 1;
        if (currentPreviewZoom === 'fit') {
            scale = Math.min(1, availW / natW);
            scale = Math.max(0.3, scale);
        } else {
            scale = parseFloat(currentPreviewZoom) || 1;
        }

        sl.style.width = Math.round(natW * scale) + 'px';
        sl.style.height = Math.round(natH * scale) + 'px';
        page.style.transform = (Math.abs(scale - 1) < 0.002) ? 'none' : ('scale(' + scale.toFixed(4) + ')');
    }
}

function setFontFamily(famKey) {
    if (!FONT_FAMILIES[famKey]) return;
    currentFontFamily = famKey;
    applyFontStyles();
    updatePreview();
}

function setFontSize(ptVal) {
    if (ptVal !== 10 && ptVal !== 11 && ptVal !== 12) return;
    currentFontSize = ptVal;
    applyFontStyles();
    updatePreview();
}

function applyFontStyles() {
    var fam = FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.bookman;
    document.documentElement.style.setProperty('--doc-font-family', fam.css);
    document.documentElement.style.setProperty('--doc-font-size', currentFontSize + 'pt');

    var sel = document.getElementById('selFontFamily');
    if (sel) sel.value = currentFontFamily;

    var fBtns = document.querySelectorAll('.font-btn:not(.spacing-btn)');
    for (var i = 0; i < fBtns.length; i++) {
        fBtns[i].classList.toggle('active', parseInt(fBtns[i].getAttribute('data-font'), 10) === currentFontSize);
    }
}

function setSKLineSpacing(val) {
    skState.lineSpacing = (val === '1.5') ? '1.5' : '1';
    applySKSpacingStyles(skState.lineSpacing);
    updatePreview();
}

function applySKSpacingStyles(val) {
    var is15 = (val === '1.5');
    document.documentElement.style.setProperty('--sk-line-height', is15 ? '1.55' : '1.15');
    document.documentElement.style.setProperty('--sk-row-pad-v', is15 ? '2.5px' : '1px');

    var sBtns = document.querySelectorAll('.spacing-btn');
    for (var i = 0; i < sBtns.length; i++) {
        sBtns[i].classList.toggle('active', sBtns[i].getAttribute('data-spacing') === (is15 ? '1.5' : '1'));
    }
    var r1 = document.getElementById('radSKSpace1');
    var r15 = document.getElementById('radSKSpace15');
    if (r1 && r15) {
        r1.checked = !is15;
        r15.checked = is15;
    }
}

function handleLogoUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        customLogoDataUrl = e.target.result;
        activePreviewFocusKey = 'identity-header';
        updatePreview();
    };
    reader.readAsDataURL(file);
}

function printDocument() {
    clearPreviewFocusRing();
    updatePreview();
    requestAnimationFrame(function () {
        window.print();
    });
}

// ==========================================================================
// PENGATURAN ORIENTASI PER BAGIAN (SK LAMPIRAN, BOOK BAB/SUB-BAB/LAMPIRAN)
// ==========================================================================

function setSKLampiranOrientation(idx, val) {
    if (!skState.lampirans[idx]) return;
    skState.lampirans[idx].orientation = normalizeOrientation(val, false);
    activePreviewFocusKey = 'sk-lamp-' + idx;
    renderSKLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function setBookChapterOrientation(chIdx, val) {
    var ch = getActiveBook().chapters[chIdx];
    if (!ch) return;
    ch.orientation = normalizeOrientation(val, false);
    activePreviewFocusKey = 'book-bab-' + chIdx;
    renderBookChaptersBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function setBookSubOrientation(chIdx, subIdx, val) {
    var ch = getActiveBook().chapters[chIdx];
    if (!ch || !ch.subs || !ch.subs[subIdx]) return;
    ch.subs[subIdx].orientation = normalizeOrientation(val, true);
    activePreviewFocusKey = 'book-sub-' + chIdx + '-' + subIdx;
    renderBookChaptersBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function setBookLampiranOrientation(lIdx, val) {
    var lp = getActiveBook().lampirans[lIdx];
    if (!lp) return;
    lp.orientation = normalizeOrientation(val, false);
    activePreviewFocusKey = 'book-lamp-' + lIdx;
    renderBookLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

// ==========================================================================
// SINKRONISASI FORM SIDEBAR SESUAI MODE AKTIF
// ==========================================================================

function syncUIForCurrentMode() {
    var panelSK = document.getElementById('panelSK');
    var panelBook = document.getElementById('panelBook');
    var spWrap = document.getElementById('navSpacingWrap');

    if (currentDocMode === 'sk') {
        panelSK.style.display = 'block';
        panelBook.style.display = 'none';
        if (spWrap) spWrap.style.display = 'flex';
        loadSKFormFromState();
    } else {
        panelSK.style.display = 'none';
        panelBook.style.display = 'block';
        if (spWrap) spWrap.style.display = 'none';
        loadBookFormFromState();
    }
}

function toggleSKMemperhatikanSection() {
    var wrap = document.getElementById('skMemperhatikanWrap');
    if (wrap) {
        wrap.style.display = skState.showMemperhatikan ? 'block' : 'none';
    }
}

function loadSKFormFromState() {
    document.getElementById('skJudul').value = skState.judul || '';
    document.getElementById('skKodeDepan').value = skState.kodeDepan || '';
    document.getElementById('skNoUrut').value = skState.noUrut || '';
    document.getElementById('skKodeUnit').value = skState.kodeUnit || '';
    document.getElementById('skTahun').value = skState.tahun || '';
    document.getElementById('skNomorLengkap').value = skState.nomorLengkap || assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
    document.getElementById('skTanggal').value = skState.tanggal || getTodayISO();
    document.getElementById('skShowKop').checked = !!skState.showKop;
    document.getElementById('skShowRahmat').checked = !!skState.showRahmat;

    var mempChk = document.getElementById('skShowMemperhatikan');
    if (mempChk) mempChk.checked = !!skState.showMemperhatikan;
    toggleSKMemperhatikanSection();

    document.getElementById('skNomorColon').checked = !!skState.nomorColon;
    applySKSpacingStyles(skState.lineSpacing || '1');

    renderSKAllLists();
    renderSKLampiransBuilder();
}

function syncNomorSKFromParts() {
    skState.kodeDepan = document.getElementById('skKodeDepan').value;
    skState.noUrut = document.getElementById('skNoUrut').value;
    skState.kodeUnit = document.getElementById('skKodeUnit').value;
    skState.tahun = document.getElementById('skTahun').value;
    skState.isManualNomor = false;
    skState.nomorLengkap = assembleNomor(skState.kodeDepan, skState.noUrut, skState.kodeUnit, skState.tahun);
    document.getElementById('skNomorLengkap').value = skState.nomorLengkap;
    updatePreview();
}

function onManualNomorSKInput() {
    skState.isManualNomor = true;
    skState.nomorLengkap = document.getElementById('skNomorLengkap').value;
    updatePreview();
}

function resetNomorSKAuto() {
    if (!skState.tahun.trim()) skState.tahun = getDefaultYear();
    document.getElementById('skTahun').value = skState.tahun;
    activePreviewFocusKey = 'sk-title';
    syncNomorSKFromParts();
}

function loadBookFormFromState() {
    var b = getActiveBook();
    var isPanduan = (currentDocMode === 'panduan');
    var kindLabel = isPanduan ? 'Panduan' : 'Pedoman';

    document.getElementById('panelBookHeader').innerHTML =
        '<i class="fa-solid ' + (isPanduan ? 'fa-book-open' : 'fa-book') + '"></i> Konten ' + kindLabel + ' Akreditasi';
    document.getElementById('lblBookJudul').textContent = 'Judul ' + kindLabel;
    document.getElementById('lblBookNomor').textContent = 'Pengaturan Nomor ' + kindLabel + ' (Default: 400.7/{no}/430.9.3.15/2026)';

    var presetHtml = '';
    if (!isPanduan) {
        presetHtml =
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyBookPreset(\'pedoman-pelayanan\')"><i class="fa-solid fa-wand-magic-sparkles"></i> Preset Pedoman Pelayanan (CSV 9 BAB)</button>' +
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyBookPreset(\'pedoman-organisasi\')"><i class="fa-solid fa-sitemap"></i> Preset Pedoman Pengorganisasian (CSV 11 BAB)</button>';
    } else {
        presetHtml =
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyBookPreset(\'panduan-standar\')"><i class="fa-solid fa-wand-magic-sparkles"></i> Muat Preset Panduan Standar (CSV 4 BAB)</button>';
    }
    document.getElementById('bookPresetBar').innerHTML = presetHtml;

    document.getElementById('bookJudul').value = b.judul || '';
    document.getElementById('bookSubjudul').value = b.subjudul || '';
    document.getElementById('bookKodeDepan').value = b.kodeDepan || '';
    document.getElementById('bookNoUrut').value = b.noUrut || '';
    document.getElementById('bookKodeUnit').value = b.kodeUnit || '';
    document.getElementById('bookTahun').value = b.tahun || '';
    document.getElementById('bookNomorLengkap').value = b.nomorLengkap || assembleNomor(b.kodeDepan, b.noUrut, b.kodeUnit, b.tahun);
    document.getElementById('bookPenyusun').value = b.penyusun || '';
    document.getElementById('bookTahunCover').value = b.tahunCover || getDefaultYear();
    document.getElementById('bookTanggal').value = b.tanggal || getTodayISO();
    var bookKopChk = document.getElementById('bookShowKop');
    if (bookKopChk) bookKopChk.checked = (b.showKop !== false);
    document.getElementById('bookShowPengesahan').checked = !!b.showPengesahan;
    document.getElementById('bookShowKataPengantar').checked = !!b.showKataPengantar;
    document.getElementById('bookShowDaftarIsi').checked = !!b.showDaftarIsi;
    document.getElementById('bookBabNewPage').checked = !!b.babNewPage;
    document.getElementById('bookShowFooter').checked = !!b.showFooter;

    document.getElementById('bookJabatanPenyusun').value = b.jabatanPenyusun || '';
    document.getElementById('bookNamaPenyusun').value = b.namaPenyusun || '';
    document.getElementById('bookNipPenyusun').value = b.nipPenyusun || '';
    document.getElementById('bookKataPengantar').value = b.kataPengantar || '';

    toggleBookExtraSections();
    renderBookChaptersBuilder();
    renderBookLampiransBuilder();
}

function toggleBookExtraSections() {
    var b = getActiveBook();
    document.getElementById('bookPengesahanWrap').style.display = b.showPengesahan ? 'block' : 'none';
    document.getElementById('bookKataPengantarWrap').style.display = b.showKataPengantar ? 'block' : 'none';
}

function syncNomorBookFromParts() {
    var b = getActiveBook();
    b.kodeDepan = document.getElementById('bookKodeDepan').value;
    b.noUrut = document.getElementById('bookNoUrut').value;
    b.kodeUnit = document.getElementById('bookKodeUnit').value;
    b.tahun = document.getElementById('bookTahun').value;
    b.isManualNomor = false;
    b.nomorLengkap = assembleNomor(b.kodeDepan, b.noUrut, b.kodeUnit, b.tahun);
    document.getElementById('bookNomorLengkap').value = b.nomorLengkap;
    updatePreview();
}

function onManualNomorBookInput() {
    var b = getActiveBook();
    b.isManualNomor = true;
    b.nomorLengkap = document.getElementById('bookNomorLengkap').value;
    updatePreview();
}

function resetNomorBookAuto() {
    var b = getActiveBook();
    if (!b.tahun.trim()) b.tahun = getDefaultYear();
    document.getElementById('bookTahun').value = b.tahun;
    activePreviewFocusKey = 'book-cover';
    syncNomorBookFromParts();
}

function applyBookPreset(presetName) {
    if (!confirm('Muat ulang seluruh isi dokumen (Judul, Kata Pengantar, BAB, Sub-BAB, Tabel, & Lampiran) dari preset CSV utama?')) return;

    if (presetName === 'pedoman-pelayanan') {
        pedomanState = buildBookStateFromPreset('PEDOMAN', PRESET_PEDOMAN_PELAYANAN);
    } else if (presetName === 'pedoman-organisasi') {
        pedomanState = buildBookStateFromPreset('PEDOMAN', PRESET_PEDOMAN_ORGANISASI);
    } else if (presetName === 'panduan-standar') {
        panduanState = buildBookStateFromPreset('PANDUAN', PRESET_PANDUAN_STANDAR);
    }

    loadBookFormFromState();
    clearPreviewFocusRing();
    updatePreview();
}

// ==========================================================================
// HELPER UNIVERSAL BUILDER TABEL (DENGAN FOCUS KEY OTOMATIS)
// ==========================================================================

function resolveTableArray(scope, a, b) {
    if (scope === 'sklamp') {
        var lamp = skState.lampirans[a];
        if (!lamp) return null;
        if (!lamp.tables) lamp.tables = [];
        return lamp.tables;
    }
    if (scope === 'booksub') {
        var ch = getActiveBook().chapters[a];
        if (!ch || !ch.subs || !ch.subs[b]) return null;
        if (!ch.subs[b].tables) ch.subs[b].tables = [];
        return ch.subs[b].tables;
    }
    if (scope === 'booklamp') {
        var bl = getActiveBook().lampirans[a];
        if (!bl) return null;
        if (!bl.tables) bl.tables = [];
        return bl.tables;
    }
    return null;
}

function buildTableFocusKey(scope, a, b, tIdx) {
    if (scope === 'sklamp') return 'sk-lamp-' + a + '-tbl-' + tIdx;
    if (scope === 'booksub') return 'book-sub-' + a + '-' + b + '-tbl-' + tIdx;
    if (scope === 'booklamp') return 'book-lamp-' + a + '-tbl-' + tIdx;
    return '';
}

function rerenderScopeBuilder(scope) {
    if (scope === 'sklamp') renderSKLampiransBuilder();
    else if (scope === 'booksub') renderBookChaptersBuilder();
    else if (scope === 'booklamp') renderBookLampiransBuilder();
}

function addDynamicTable(scope, a, b) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr) return;
    var defaultCols = (scope === 'sklamp')
        ? ['No', 'Nama dan NIP', 'Jabatan', 'Kedudukan Dalam Tim', 'Uraian Tugas']
        : ['No', 'Uraian', 'Keterangan'];
    var emptyRow = defaultCols.map(function (_, idx) { return idx === 0 ? '1' : ''; });
    arr.push({ judul: '', cols: defaultCols, rows: [emptyRow] });
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, arr.length - 1);
    rerenderScopeBuilder(scope);
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeDynamicTable(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr) return;
    arr.splice(tIdx, 1);
    rerenderScopeBuilder(scope);
    updatePreview();
}

function updateDynamicTableTitle(scope, a, b, tIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].judul = val;
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    updatePreview();
}

function addDynamicTableCol(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    tbl.cols.push('Kolom ' + (tbl.cols.length + 1));
    for (var r = 0; r < tbl.rows.length; r++) tbl.rows[r].push('');
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    rerenderScopeBuilder(scope);
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeDynamicTableCol(scope, a, b, tIdx, cIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    if (tbl.cols.length <= 1) {
        alert('Minimal harus ada 1 kolom dalam tabel.');
        return;
    }
    tbl.cols.splice(cIdx, 1);
    for (var r = 0; r < tbl.rows.length; r++) {
        tbl.rows[r].splice(cIdx, 1);
    }
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    rerenderScopeBuilder(scope);
    updatePreview();
}

function updateDynamicTableColName(scope, a, b, tIdx, cIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].cols[cIdx] = val;
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    updatePreview();
}

function addDynamicTableRow(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    var newRow = tbl.cols.map(function (_, idx) { return idx === 0 ? String(tbl.rows.length + 1) : ''; });
    tbl.rows.push(newRow);
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    rerenderScopeBuilder(scope);
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeDynamicTableRow(scope, a, b, tIdx, rIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].rows.splice(rIdx, 1);
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    rerenderScopeBuilder(scope);
    updatePreview();
}

function updateDynamicTableCell(scope, a, b, tIdx, rIdx, cIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx] || !arr[tIdx].rows[rIdx]) return;
    arr[tIdx].rows[rIdx][cIdx] = val;
    activePreviewFocusKey = buildTableFocusKey(scope, a, b, tIdx);
    updatePreview();
}

function renderDynamicTablesHtml(scope, a, b, tables) {
    if (!tables || tables.length === 0) return '';
    var html = '';
    for (var t = 0; t < tables.length; t++) {
        var tbl = tables[t];
        var cols = tbl.cols || [];
        var rows = tbl.rows || [];
        var fKey = buildTableFocusKey(scope, a, b, t);

        html += '<div class="tbl-builder-card">';
        html += '<div class="builder-item-header" style="margin-bottom:5px;">';
        html += '<span style="color:#0369a1;"><i class="fa-solid fa-table"></i> Tabel #' + (t + 1) + ' (' + cols.length + ' Kolom × ' + rows.length + ' Baris)</span>';
        html += '<div class="builder-actions">';
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addDynamicTableCol(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Tambah Kolom"><i class="fa-solid fa-plus"></i> Kolom</button>';
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addDynamicTableRow(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Tambah Baris"><i class="fa-solid fa-plus"></i> Baris</button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeDynamicTable(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Hapus Tabel"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<input type="text" data-focus-target="' + fKey + '" value="' + escapeHtml(tbl.judul || '') + '" placeholder="Judul / Keterangan Tabel (Opsional)..." oninput="updateDynamicTableTitle(\'' + scope + '\',' + a + ',' + b + ',' + t + ',this.value)">';

        html += '<div class="tbl-builder-scroll"><table class="tbl-editor-grid"><thead><tr>';
        for (var c = 0; c < cols.length; c++) {
            html += '<th><div class="tbl-col-head-wrap">' +
                '<input type="text" data-focus-target="' + fKey + '" value="' + escapeHtml(cols[c]) + '" placeholder="Kolom" oninput="updateDynamicTableColName(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + c + ',this.value)">' +
                '<button type="button" class="btn btn-xs btn-danger" title="Hapus Kolom" onclick="removeDynamicTableCol(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + c + ')"><i class="fa-solid fa-xmark"></i></button>' +
                '</div></th>';
        }
        html += '<th style="width:28px; text-align:center;">Aksi</th></tr></thead><tbody>';

        for (var r = 0; r < rows.length; r++) {
            html += '<tr>';
            for (var c2 = 0; c2 < cols.length; c2++) {
                var cellVal = (rows[r] && rows[r][c2] !== undefined) ? rows[r][c2] : '';
                html += '<td><textarea rows="2" data-focus-target="' + fKey + '" style="padding:3px 5px; font-size:0.73rem; border:1px solid #cbd5e1; border-radius:4px; min-width:85px; resize:vertical;" oninput="updateDynamicTableCell(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + r + ',' + c2 + ',this.value)">' + escapeHtml(cellVal) + '</textarea></td>';
            }
            html += '<td style="text-align:center;"><button type="button" class="btn btn-xs btn-danger" title="Hapus Baris" onclick="removeDynamicTableRow(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + r + ')"><i class="fa-solid fa-trash"></i></button></td>';
            html += '</tr>';
        }
        html += '</tbody></table></div></div>';
    }
    return html;
}

// ==========================================================================
// BUILDER DINAMIS SK (LISTS & MULTI-LAMPIRAN)
// ==========================================================================

function renderSKAllLists() {
    var menimbangHints = [' (Filosofis)', ' (Sosiologis)', ' (Yuridis)'];
    renderSKSimpleList('menimbang', 'skMenimbangContainer', function (i) {
        return 'Huruf ' + getAlphaLabel(i) + '.' + (menimbangHints[i] || '');
    }, 'bahwa ...;');
    renderSKSimpleList('mengingat', 'skMengingatContainer', function (i) { return 'Butir ' + (i + 1) + '.'; }, 'Undang-Undang / Peraturan ...;');
    renderSKSimpleList('memperhatikan', 'skMemperhatikanContainer', function (i) { return 'Butir ' + (i + 1) + '.'; }, 'Surat Edaran / Berita Acara ...;');
    renderSKSimpleList('diktum', 'skDiktumContainer', function (i) { return getDiktumLabel(i); }, 'Isi ketetapan diktum...');
    renderSKSimpleList('tembusan', 'skTembusanContainer', function (i) { return 'Tembusan ' + (i + 1); }, 'Nama instansi / pejabat tembusan...');
}

function renderSKSimpleList(field, containerId, labelFn, placeholder) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var arr = skState[field] || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Kosong (tidak ditampilkan pada dokumen).</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var fKey = 'sk-' + field + '-' + i;
        html += '<div class="builder-item">';
        html += '<div class="builder-item-header">';
        html += '<span>' + escapeHtml(labelFn(i)) + '</span>';
        html += '<div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveSKListItem(\'' + field + '\',' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveSKListItem(\'' + field + '\',' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeSKListItem(\'' + field + '\',' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';
        html += '<textarea rows="2" data-focus-target="' + fKey + '" placeholder="' + escapeHtml(placeholder) + '" oninput="skState[\'' + field + '\'][' + i + ']=this.value; updatePreview()">' + escapeHtml(arr[i]) + '</textarea>';
        html += '</div>';
    }
    el.innerHTML = html;
}

function addSKListItem(field) {
    skState[field].push(field === 'menimbang' ? 'bahwa ...;' : '');
    activePreviewFocusKey = 'sk-' + field + '-' + (skState[field].length - 1);
    renderSKAllLists();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeSKListItem(field, idx) {
    skState[field].splice(idx, 1);
    renderSKAllLists();
    updatePreview();
}

function moveSKListItem(field, idx, delta) {
    var target = idx + delta;
    var arr = skState[field];
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    activePreviewFocusKey = 'sk-' + field + '-' + target;
    renderSKAllLists();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function addSKLampiran() {
    skState.lampirans.push(createDefaultSKLampiran(skState.lampirans.length));
    activePreviewFocusKey = 'sk-lamp-' + (skState.lampirans.length - 1);
    renderSKLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeSKLampiran(idx) {
    if (!confirm('Hapus Lampiran ' + getRoman(idx) + '?')) return;
    skState.lampirans.splice(idx, 1);
    renderSKLampiransBuilder();
    updatePreview();
}

function moveSKLampiran(idx, delta) {
    var target = idx + delta;
    if (target < 0 || target >= skState.lampirans.length) return;
    var tmp = skState.lampirans[idx];
    skState.lampirans[idx] = skState.lampirans[target];
    skState.lampirans[target] = tmp;
    activePreviewFocusKey = 'sk-lamp-' + target;
    renderSKLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function renderSKLampiransBuilder() {
    var el = document.getElementById('skLampiransContainer');
    if (!el) return;
    var lamps = skState.lampirans || [];
    if (lamps.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada lampiran. Klik "+ Tambah Lampiran" untuk menambahkan.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < lamps.length; i++) {
        var lp = lamps[i];
        var orient = normalizeOrientation(lp.orientation, false);
        var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(i));
        var baseKey = 'sk-lamp-' + i;

        html += '<div class="builder-item">';
        html += '<div class="builder-item-header">';
        html += '<span>' + lbl + '</span>';
        html += '<div class="builder-actions">';
        html += '<select class="orient-select' + (orient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + baseKey + '" title="Orientasi Halaman Lampiran" onchange="setSKLampiranOrientation(' + i + ',this.value)">' +
            '<option value="portrait"' + (orient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (orient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
            '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveSKLampiran(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < lamps.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveSKLampiran(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeSKLampiran(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Judul ' + lbl + '</label>' +
            '<input type="text" data-focus-target="' + baseKey + '" value="' + escapeHtml(lp.judul || '') + '" oninput="skState.lampirans[' + i + '].judul=this.value; updatePreview()"></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Pengantar / Narasi Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + baseKey + '-intro" placeholder="Uraian teks sebelum tabel..." oninput="skState.lampirans[' + i + '].intro=this.value; updatePreview()">' + escapeHtml(lp.intro || '') + '</textarea></div>';

        html += renderDynamicTablesHtml('sklamp', i, 0, lp.tables || []);

        html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:6px;" onclick="addDynamicTable(\'sklamp\',' + i + ',0)">' +
            '<i class="fa-solid fa-table"></i> + Tambah Tabel pada ' + lbl + '</button>';

        html += '<div class="form-group" style="margin-top:6px; margin-bottom:0;"><label>Catatan / Uraian Penutup Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + baseKey + '-outro" placeholder="Catatan tambahan di bawah tabel..." oninput="skState.lampirans[' + i + '].outro=this.value; updatePreview()">' + escapeHtml(lp.outro || '') + '</textarea></div>';

        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BUILDER DINAMIS BAB, SUB-BAB, & LAMPIRAN BUKU (+ TOMBOL AI PER-BAB)
// ==========================================================================

function renderBookChaptersBuilder() {
    var el = document.getElementById('bookChaptersContainer');
    if (!el) return;
    var chapters = getActiveBook().chapters || [];
    var html = '';

    for (var i = 0; i < chapters.length; i++) {
        var ch = chapters[i];
        var chOrient = normalizeOrientation(ch.orientation, false);
        var babKey = 'book-bab-' + i;

        html += '<div class="builder-item">';
        html += '<div class="builder-item-header">';
        html += '<span>BAB ' + getRoman(i) + '</span>';
        html += '<div class="builder-actions">';
        html += '<button type="button" class="btn btn-xs btn-ai-bab" onclick="openAIBabModal(' + i + ')" title="Buka AI Penyusun khusus BAB ' + getRoman(i) + ' (input narasi, file acuan, &amp; baca BAB sebelumnya)"><i class="fa-solid fa-wand-magic-sparkles"></i> AI BAB</button>';
        html += '<select class="orient-select' + (chOrient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + babKey + '" title="Orientasi Halaman BAB" onchange="setBookChapterOrientation(' + i + ',this.value)">' +
            '<option value="portrait"' + (chOrient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (chOrient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
            '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveBookChapter(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < chapters.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveBookChapter(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeBookChapter(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Judul BAB</label>' +
            '<input type="text" data-focus-target="' + babKey + '" value="' + escapeHtml(ch.judul || '') + '" oninput="getActiveBook().chapters[' + i + '].judul=this.value; updatePreview()"></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Isi / Narasi BAB (Langsung di bawah judul BAB)</label>' +
            '<textarea rows="3" data-focus-target="' + babKey + '-intro" placeholder="Tulis paragraf atau daftar bernomor..." oninput="getActiveBook().chapters[' + i + '].intro=this.value; updatePreview()">' + escapeHtml(ch.intro || '') + '</textarea></div>';

        var subs = ch.subs || [];
        for (var s = 0; s < subs.length; s++) {
            var sub = subs[s];
            if (!sub.tables) sub.tables = [];
            var subOrient = normalizeOrientation(sub.orientation, true);
            var subLetter = String.fromCharCode(65 + (s % 26));
            var effOrient = (subOrient === 'inherit') ? chOrient : subOrient;
            var subKey = 'book-sub-' + i + '-' + s;

            html += '<div class="subchapter-box">';
            html += '<div class="builder-item-header" style="margin-bottom:5px;">';
            html += '<span style="color:#1d4ed8;">Sub-BAB ' + subLetter + '.</span>';
            html += '<div class="builder-actions">';
            html += '<select class="orient-select' + (effOrient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + subKey + '" title="Orientasi Halaman Sub-BAB" onchange="setBookSubOrientation(' + i + ',' + s + ',this.value)">' +
                '<option value="inherit"' + (subOrient === 'inherit' ? ' selected' : '') + '>Ikuti BAB (' + (chOrient === 'landscape' ? 'L' : 'P') + ')</option>' +
                '<option value="portrait"' + (subOrient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
                '<option value="landscape"' + (subOrient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
                '</select>';
            html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeBookSub(' + i + ',' + s + ')"><i class="fa-solid fa-xmark"></i></button>';
            html += '</div></div>';

            html += '<div class="form-group" style="margin-bottom:5px;"><label>Judul Sub-BAB</label>' +
                '<input type="text" data-focus-target="' + subKey + '" value="' + escapeHtml(sub.judul || '') + '" oninput="getActiveBook().chapters[' + i + '].subs[' + s + '].judul=this.value; updatePreview()"></div>';
            html += '<div class="form-group" style="margin-bottom:4px;"><label>Isi Sub-BAB</label>' +
                '<textarea rows="3" data-focus-target="' + subKey + '-isi" oninput="getActiveBook().chapters[' + i + '].subs[' + s + '].isi=this.value; updatePreview()">' + escapeHtml(sub.isi || '') + '</textarea></div>';

            html += renderDynamicTablesHtml('booksub', i, s, sub.tables);

            html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:5px;" onclick="addDynamicTable(\'booksub\',' + i + ',' + s + ')">' +
                '<i class="fa-solid fa-table"></i> + Tambah Tabel di Sub-BAB ' + subLetter + '</button>';
            html += '</div>';
        }

        html += '<button type="button" class="btn btn-xs btn-ghost" style="width:100%; margin-top:7px;" onclick="addBookSub(' + i + ')">' +
            '<i class="fa-solid fa-plus"></i> Tambah Sub-BAB pada BAB ' + getRoman(i) + '</button>';
        html += '</div>';
    }

    el.innerHTML = html;
}

function addBookChapter() {
    var bk = getActiveBook();
    bk.chapters.push({ judul: 'BAB BARU', intro: '', orientation: 'portrait', subs: [] });
    activePreviewFocusKey = 'book-bab-' + (bk.chapters.length - 1);
    renderBookChaptersBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeBookChapter(idx) {
    if (!confirm('Hapus BAB ' + getRoman(idx) + ' beserta seluruh sub-babnya?')) return;
    getActiveBook().chapters.splice(idx, 1);
    renderBookChaptersBuilder();
    updatePreview();
}

function moveBookChapter(idx, delta) {
    var arr = getActiveBook().chapters;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    activePreviewFocusKey = 'book-bab-' + target;
    renderBookChaptersBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function addBookSub(chIdx) {
    var ch = getActiveBook().chapters[chIdx];
    if (!ch.subs) ch.subs = [];
    ch.subs.push({ judul: 'Sub-BAB Baru', isi: '', orientation: 'inherit', tables: [] });
    activePreviewFocusKey = 'book-sub-' + chIdx + '-' + (ch.subs.length - 1);
    renderBookChaptersBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeBookSub(chIdx, subIdx) {
    getActiveBook().chapters[chIdx].subs.splice(subIdx, 1);
    renderBookChaptersBuilder();
    updatePreview();
}

function addBookLampiran() {
    var bk = getActiveBook();
    if (!bk.lampirans) bk.lampirans = [];
    bk.lampirans.push({
        judul: 'Formulir / Dokumen Lampiran ' + (bk.lampirans.length + 1),
        intro: '',
        orientation: 'portrait',
        tables: [],
        outro: ''
    });
    activePreviewFocusKey = 'book-lamp-' + (bk.lampirans.length - 1);
    renderBookLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function removeBookLampiran(idx) {
    if (!confirm('Hapus Lampiran ' + getRoman(idx) + '?')) return;
    getActiveBook().lampirans.splice(idx, 1);
    renderBookLampiransBuilder();
    updatePreview();
}

function moveBookLampiran(idx, delta) {
    var arr = getActiveBook().lampirans;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    activePreviewFocusKey = 'book-lamp-' + target;
    renderBookLampiransBuilder();
    updatePreview();
    applyPreviewFocusHighlight(true);
}

function renderBookLampiransBuilder() {
    var el = document.getElementById('bookLampiransContainer');
    if (!el) return;
    var lamps = getActiveBook().lampirans || [];
    if (lamps.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada lampiran. Klik "+ Tambah Lampiran" jika diperlukan.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < lamps.length; i++) {
        var lp = lamps[i];
        var orient = normalizeOrientation(lp.orientation, false);
        var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(i));
        var baseKey = 'book-lamp-' + i;

        html += '<div class="builder-item">';
        html += '<div class="builder-item-header">';
        html += '<span>' + lbl + '</span>';
        html += '<div class="builder-actions">';
        html += '<select class="orient-select' + (orient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + baseKey + '" title="Orientasi Halaman Lampiran" onchange="setBookLampiranOrientation(' + i + ',this.value)">' +
            '<option value="portrait"' + (orient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (orient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
            '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveBookLampiran(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < lamps.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveBookLampiran(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeBookLampiran(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Judul ' + lbl + ' (Rata Kiri)</label>' +
            '<input type="text" data-focus-target="' + baseKey + '" value="' + escapeHtml(lp.judul || '') + '" oninput="getActiveBook().lampirans[' + i + '].judul=this.value; updatePreview()"></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Isi / Narasi Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + baseKey + '-intro" placeholder="Teks pengantar atau isi lampiran..." oninput="getActiveBook().lampirans[' + i + '].intro=this.value; updatePreview()">' + escapeHtml(lp.intro || '') + '</textarea></div>';

        html += renderDynamicTablesHtml('booklamp', i, 0, lp.tables || []);

        html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:6px;" onclick="addDynamicTable(\'booklamp\',' + i + ',0)">' +
            '<i class="fa-solid fa-table"></i> + Tambah Tabel pada ' + lbl + '</button>';

        html += '<div class="form-group" style="margin-top:6px; margin-bottom:0;"><label>Catatan Penutup Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + baseKey + '-outro" placeholder="Catatan tambahan di bawah tabel..." oninput="getActiveBook().lampirans[' + i + '].outro=this.value; updatePreview()">' + escapeHtml(lp.outro || '') + '</textarea></div>';

        html += '</div>';
    }
    el.innerHTML = html;
}
