(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src), $ = id => document.getElementById(id);
  let csrf = '', busy = false;
  async function request(path, options = {}) {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(API_BASE_URL + path, { credentials: 'include', cache: 'no-store', ...options, signal: controller.signal });
      if (response.status === 401) { location.replace(new URL('login.html', base)); throw new Error('Sesi berakhir. Login kembali.'); }
      let result; try { result = await response.json(); } catch { throw new Error('Respons server bukan JSON.'); }
      if (!response.ok || result.status !== 'success') throw new Error(result.message || 'Permintaan belum berhasil.');
      return result.data;
    } finally { clearTimeout(timeout); }
  }
  async function prepare() {
    if (busy) return; busy = true; $('change-fields').disabled = true; $('change-retry').hidden = true;
    try {
      const data = await request('/auth/check-session.php');
      if (!['admin', 'kasir'].includes(data?.user?.role)) throw new Error('Peran akun tidak dikenali.');
      if (![true, 1, '1'].includes(data.user.must_change_password)) { location.replace(new URL('loading.html', base)); return; }
      csrf = data.csrf_token; if (!csrf) throw new Error('Token sesi tidak tersedia. Login kembali.');
      $('change-fields').disabled = false; $('change-message').textContent = ''; $('current-password').focus();
    } catch (error) { $('change-message').textContent = error.name === 'AbortError' ? 'Server belum merespons.' : error.message; $('change-retry').hidden = false; }
    finally { busy = false; }
  }
  $('change-retry').addEventListener('click', prepare);
  $('change-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const old = $('current-password').value, password = $('new-password').value, confirmation = $('confirm-password').value;
    const bytes = new TextEncoder().encode(password).length;
    if (bytes < 8 || bytes > 72 || password === old || password !== confirmation) { $('change-message').textContent = 'Sandi baru harus 8–72 byte, berbeda dari sandi lama, dan sama dengan konfirmasi.'; return; }
    busy = true; $('change-fields').disabled = true; $('change-message').textContent = 'Menyimpan kata sandi…';
    try {
      const data = await request('/auth/change-password.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ current_password: old, new_password: password, confirm_password: confirmation }) });
      csrf = data?.csrf_token || ''; $('change-form').reset();
      // Verifikasi flag diperbarui server sebelum kembali ke alur loading.
      const session = await request('/auth/check-session.php');
      if ([true, 1, '1'].includes(session?.user?.must_change_password)) throw new Error('Sandi tersimpan, tetapi server masih mewajibkan perubahan sandi. Hubungi tim BE.');
      location.replace(new URL('loading.html', base));
    } catch (error) {
      $('change-message').textContent = error.name === 'AbortError' || error instanceof TypeError ? 'Hasil belum dapat dipastikan. Coba login menggunakan sandi baru sebelum mengulang perubahan.' : error.message;
    } finally { busy = false; $('change-fields').disabled = false; }
  });
  prepare();
})();
