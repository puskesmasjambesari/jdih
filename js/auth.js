/**
 * ============================================================================
 * FILE: js/auth.js
 * Autentikasi Sesi (sessionStorage), Idle Auto-Logout, RBAC Guard & Modal Login
 * ============================================================================
 */

(function (global) {
  'use strict';

  const JDIH = global.JDIH;
  const TOKEN_KEY = 'JDIH_SESSION_TOKEN';
  const USER_KEY = 'JDIH_SESSION_USER';

  let idleTimer = null;

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function getUser() {
    const raw = sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function isLoggedIn() {
    return Boolean(getToken() && getUser());
  }

  function isAdmin() {
    const u = getUser();
    return Boolean(u && (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN'));
  }

  function isSuperAdmin() {
    const u = getUser();
    return Boolean(u && u.role === 'SUPER_ADMIN');
  }

  function saveSession(token, user) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    startIdleWatcher();
  }

  function syncVerifiedUser(user) {
    if (!user) return;
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    startIdleWatcher();
  }
  
  function clearLocalSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    if (idleTimer) clearTimeout(idleTimer);
  }

  async function login(usernameNip, password) {
    const res = await JDIH.API.call('login', {
      username_nip: usernameNip,
      password: password
    });
    saveSession(res.token, res.user);
    return res.user;
  }

  async function logout(redirectTo) {
    try {
      if (getToken()) {
        await JDIH.API.call('logout', {}, { silentAuthError: true });
      }
    } catch (e) {
      // Tetap lanjutkan bersihkan sesi lokal
    } finally {
      clearLocalSession();
      window.location.href = redirectTo || './index.html';
    }
  }

  /**
   * Verifikasi ulang token ke backend saat halaman internal dibuka
   */
  async function verifySessionWithServer() {
    if (!getToken()) return null;
    try {
      const res = await JDIH.API.call('me', {}, { silentAuthError: true });
      if (res && res.user) {
        sessionStorage.setItem(USER_KEY, JSON.stringify(res.user));
        startIdleWatcher();
        return res.user;
      }
      clearLocalSession();
      return null;
    } catch (e) {
      clearLocalSession();
      return null;
    }
  }

  /**
   * Penjaga halaman khusus Karyawan / Admin / Super Admin
   */
  async function requirePageRole(allowedRoles) {
    const user = await verifySessionWithServer();
    if (!user) {
      JDIH.Utils.showToast('Silakan login terlebih dahulu.', 'warning');
      window.location.href = './index.html?needLogin=1';
      return null;
    }
    if (Array.isArray(allowedRoles) && allowedRoles.indexOf(user.role) === -1) {
      JDIH.Utils.showToast('Anda tidak memiliki izin mengakses halaman ini.', 'error');
      window.location.href = './portal.html';
      return null;
    }
    return user;
  }

  /**
   * Pengawas Idle Timeout (Proteksi Shared PC Puskesmas)
   */
  function startIdleWatcher() {
    if (!isLoggedIn()) return;
    const ms = (JDIH.CONFIG.IDLE_TIMEOUT_MINUTES || 45) * 60 * 1000;

    function resetTimer() {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        if (isLoggedIn()) {
          alert('Sesi Anda otomatis diakhiri karena tidak ada aktivitas selama ' +
            JDIH.CONFIG.IDLE_TIMEOUT_MINUTES + ' menit (keamanan komputer bersama).');
          logout('./index.html');
        }
      }, ms);
    }

    if (!window._jdihIdleBound) {
      window._jdihIdleBound = true;
      ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(function (ev) {
        document.addEventListener(ev, resetTimer, { passive: true });
      });
    }
    resetTimer();
  }

  /**
   * Modal Login Universal (dipanggil dari index.html)
   */
  function openLoginModal(onSuccessRedirect) {
    let modal = document.getElementById('jdihLoginModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'jdihLoginModal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = [
        '<div class="modal-box" style="max-width:420px;">',
        '  <div class="modal-header">',
        '    <h3>🔐 Login Portal Internal Puskesmas</h3>',
        '    <button type="button" class="modal-close" id="closeLoginModal">&times;</button>',
        '  </div>',
        '  <form id="jdihLoginForm">',
        '    <div class="modal-body">',
        '      <p class="form-hint" style="margin-top:0;margin-bottom:12px;">Masuk menggunakan NIP/Username karyawan, Admin Pengendali Dokumen, atau Super Admin.</p>',
        '      <div class="form-group">',
        '        <label class="form-label" for="loginUsername">Username / NIP</label>',
        '        <input type="text" id="loginUsername" class="input" placeholder="Masukkan NIP atau username" required autocomplete="username">',
        '      </div>',
        '      <div class="form-group">',
        '        <label class="form-label" for="loginPassword">Kata Sandi</label>',
        '        <input type="password" id="loginPassword" class="input" placeholder="Masukkan kata sandi" required autocomplete="current-password">',
        '      </div>',
        '      <div id="loginErrorBox" class="detect-status detect-dup hidden"></div>',
        '    </div>',
        '    <div class="modal-footer">',
        '      <button type="button" class="btn btn-outline" id="cancelLoginBtn">Batal</button>',
        '      <button type="submit" class="btn btn-primary" id="submitLoginBtn">Masuk</button>',
        '    </div>',
        '  </form>',
        '</div>'
      ].join('');
      document.body.appendChild(modal);

      const closeFn = function () { modal.classList.add('hidden'); };
      modal.querySelector('#closeLoginModal').addEventListener('click', closeFn);
      modal.querySelector('#cancelLoginBtn').addEventListener('click', closeFn);

      modal.querySelector('#jdihLoginForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const errBox = modal.querySelector('#loginErrorBox');
        const btn = modal.querySelector('#submitLoginBtn');
        const uname = modal.querySelector('#loginUsername').value.trim();
        const pwd = modal.querySelector('#loginPassword').value;

        errBox.classList.add('hidden');
        btn.disabled = true;
        btn.textContent = 'Memverifikasi...';

        try {
          const user = await login(uname, pwd);
          JDIH.Utils.showToast('Selamat datang, ' + user.nama_lengkap + '!', 'success');
          if (typeof onSuccessRedirect === 'function') {
            onSuccessRedirect(user);
          } else if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') {
            window.location.href = './admin.html';
          } else {
            window.location.href = './portal.html';
          }
        } catch (err) {
          errBox.textContent = err.message || 'Login gagal.';
          errBox.classList.remove('hidden');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Masuk';
        }
      });
    }

    modal.classList.remove('hidden');
    setTimeout(function () {
      const input = modal.querySelector('#loginUsername');
      if (input) input.focus();
    }, 50);
  }

  /**
   * Modal Ganti Kata Sandi Mandiri (Tersedia untuk semua user yang login)
   */
  function openChangePasswordModal() {
    let modal = document.getElementById('jdihChangePwdModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'jdihChangePwdModal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = [
        '<div class="modal-box" style="max-width:420px;">',
        '  <div class="modal-header">',
        '    <h3>🔑 Ubah Kata Sandi</h3>',
        '    <button type="button" class="modal-close" id="closePwdModal">&times;</button>',
        '  </div>',
        '  <form id="jdihChangePwdForm">',
        '    <div class="modal-body">',
        '      <div class="form-group">',
        '        <label class="form-label" for="oldPwd">Kata Sandi Lama</label>',
        '        <input type="password" id="oldPwd" class="input" required>',
        '      </div>',
        '      <div class="form-group">',
        '        <label class="form-label" for="newPwd">Kata Sandi Baru (minimal 8 karakter)</label>',
        '        <input type="password" id="newPwd" class="input" minlength="8" required>',
        '      </div>',
        '      <div class="form-group">',
        '        <label class="form-label" for="confirmPwd">Ulangi Kata Sandi Baru</label>',
        '        <input type="password" id="confirmPwd" class="input" minlength="8" required>',
        '      </div>',
        '    </div>',
        '    <div class="modal-footer">',
        '      <button type="button" class="btn btn-outline" id="cancelPwdBtn">Batal</button>',
        '      <button type="submit" class="btn btn-primary" id="savePwdBtn">Simpan Sandi</button>',
        '    </div>',
        '  </form>',
        '</div>'
      ].join('');
      document.body.appendChild(modal);

      const closeFn = function () { modal.classList.add('hidden'); };
      modal.querySelector('#closePwdModal').addEventListener('click', closeFn);
      modal.querySelector('#cancelPwdBtn').addEventListener('click', closeFn);

      modal.querySelector('#jdihChangePwdForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const oldP = modal.querySelector('#oldPwd').value;
        const newP = modal.querySelector('#newPwd').value;
        const confP = modal.querySelector('#confirmPwd').value;
        if (newP !== confP) {
          JDIH.Utils.showToast('Konfirmasi kata sandi baru tidak cocok.', 'error');
          return;
        }
        const btn = modal.querySelector('#savePwdBtn');
        btn.disabled = true;
        try {
          await JDIH.API.call('change_own_password', { old_password: oldP, new_password: newP });
          JDIH.Utils.showToast('Kata sandi berhasil diperbarui.', 'success');
          modal.querySelector('#jdihChangePwdForm').reset();
          closeFn();
        } catch (err) {
          JDIH.Utils.showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }
    modal.classList.remove('hidden');
  }

  JDIH.Auth = {
    getToken: getToken,
    getUser: getUser,
    isLoggedIn: isLoggedIn,
    isAdmin: isAdmin,
    isSuperAdmin: isSuperAdmin,
    login: login,
    logout: logout,
    clearLocalSession: clearLocalSession,
    verifySessionWithServer: verifySessionWithServer,
    requirePageRole: requirePageRole,
    openLoginModal: openLoginModal,
    openChangePasswordModal: openChangePasswordModal,
    syncVerifiedUser: syncVerifiedUser
  };
})(window);
