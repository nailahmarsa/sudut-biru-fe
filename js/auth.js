(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src), $ = id => document.getElementById(id);
  const page = document.body.dataset.page, role = document.body.dataset.role;
  const destinations = { admin: 'admin/dashboard-admin.html', kasir: 'kasir/kasir.html' };
  let csrf = '', busy = false, loggingOut = false, redirectTimer;
  const go = path => location.replace(new URL(path, base).href);
  const hide = () => { if ($('workspace')) $('workspace').hidden = true; if ($('session-panel')) $('session-panel').hidden = false; };
  async function request(path, options = {}) {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(API_BASE_URL + path, { credentials: 'include', cache: 'no-store', ...options, signal: controller.signal });
      if (response.status === 401) { go('login.html'); throw new Error('Sesi berakhir. Silakan login kembali.'); }
      let result;
      try { result = await response.json(); } catch { throw new Error('Respons backend bukan JSON. Periksa alamat API dan kondisi backend.'); }
      if (!response.ok || result.status !== 'success') throw new Error(result.message || 'Permintaan belum berhasil.');
      return result.data;
    } finally { clearTimeout(timeout); }
  }
  function showError(error) {
    const message = error.name === 'AbortError' ? 'Server belum merespons. Coba lagi.' : error.message || 'Tidak dapat menghubungi backend.';
    if (page === 'loading') {
      $('loading-track').hidden = true; $('loading-status').textContent = '';
      $('loading-error-message').textContent = message; $('loading-error').hidden = false;
    } else {
      hide(); if ($('session-status')) $('session-status').textContent = message;
      if ($('session-actions')) $('session-actions').hidden = false;
    }
  }
  async function check() {
    if (busy || loggingOut) return;
    busy = true; clearTimeout(redirectTimer); hide();
    try {
      const data = await request('/auth/check-session.php'), user = data?.user;
      if (!user || !Object.hasOwn(destinations, user.role)) throw new Error('Peran akun tidak dikenali.');
      if ([true, 1, '1'].includes(user.must_change_password)) { go('ganti-sandi-awal.html'); return; }
      csrf = data.csrf_token || '';
      if (page === 'loading') {
        $('loading-error').hidden = true; $('loading-track').hidden = false;
        $('loading-status').textContent = user.role === 'admin' ? 'Admin' : 'Kasir';
        redirectTimer = setTimeout(() => go(destinations[user.role]), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200);
        return;
      }
      if (role && user.role !== role) throw new Error('Akun ini tidak memiliki akses ke halaman kasir. Gunakan akun kasir.');
      if ($('nama-pengguna')) $('nama-pengguna').textContent = user.name || user.username;
      if ($('session-panel')) $('session-panel').hidden = true;
      else if ($('session-status')) $('session-status').hidden = true;
      if ($('workspace')) $('workspace').hidden = false;
    } catch (error) { showError(error); }
    finally { busy = false; }
  }
  $('retry-session')?.addEventListener('click', check);
  $('logout')?.addEventListener('click', async event => {
    event.preventDefault(); if (loggingOut || busy) return;
    loggingOut = true; $('logout').setAttribute('aria-disabled', 'true');
    try {
      const session = await request('/auth/check-session.php'); csrf = session.csrf_token;
      if (!csrf) throw new Error('Token sesi tidak tersedia. Muat ulang halaman.');
      await request('/auth/logout.php', { method: 'POST', headers: { 'X-CSRF-Token': csrf } });
      hide(); go('login.html');
    } catch (error) { if ($('logout-message')) $('logout-message').textContent = error.message || 'Logout gagal. Coba lagi.'; }
    finally { loggingOut = false; $('logout').removeAttribute('aria-disabled'); }
  });
  window.addEventListener('pagehide', () => { clearTimeout(redirectTimer); hide(); });
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  if (page === 'loading' || role) check();
})();
