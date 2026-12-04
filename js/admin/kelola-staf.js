(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const endpoints = { list: '/admin/staff/index.php', create: '/admin/staff/create.php', reset: '/auth/forgot-password.php' };
  let user = null, csrf = '', timer, refreshing = false, busy = false, missing = false, stopped = false, resetTarget = null;
  const clock = () => { $('today-text').textContent = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); };
  async function request(path, body) {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', signal: controller.signal,
        ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(body) } : {}) });
      if (response.status === 401 || response.status === 403) {
        stopped = true; user = null; $('staff-dialog').close(); $('reset-dialog').close();
        $('admin-app').hidden = true; $('session-panel').hidden = false;
        $('session-message').textContent = 'Sesi berakhir atau akses Admin ditolak. Silakan login kembali.';
        if (response.status === 401) location.replace('../login.html');
        throw new Error('Akses ditolak.');
      }
      if (response.status === 404) { const error = new Error('Endpoint belum tersedia.'); error.status = 404; throw error; }
      let result;
      try { result = await response.json(); } catch { throw new Error('Respons backend bukan JSON yang valid.'); }
      if (!response.ok || result.status !== 'success') throw new Error(result.message || 'Permintaan belum berhasil.');
      return result;
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) throw new Error(body === undefined ? 'Koneksi terputus atau server belum merespons.' : 'Hasil permintaan belum dapat dipastikan. Periksa daftar atau email sebelum mencoba kembali.');
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function render(rows) {
    const fragment = document.createDocumentFragment();
    for (const staff of rows) {
      const tr = document.createElement('tr');
      const active = staff.is_active === true || staff.is_active === 1 || staff.is_active === '1';
      for (const value of [staff.staff_code || staff.id, staff.name, staff.role === 'admin' ? 'Admin' : 'Kasir', active ? 'Aktif' : 'Nonaktif']) {
        const td = document.createElement('td'); td.textContent = value ?? '—'; tr.append(td);
      }
      const td = document.createElement('td'), button = document.createElement('button');
      button.type = 'button'; button.className = 'staff-reset-link'; button.textContent = 'Reset sandi';
      button.disabled = !active || !staff.email; button.setAttribute('aria-label', `Reset sandi ${staff.name}`);
      button.addEventListener('click', () => {
        resetTarget = staff; $('reset-message').textContent = '';
        $('reset-description').textContent = `Minta tautan pemulihan untuk ${staff.name} melalui ${staff.email}? Kata sandi akan diubah oleh pemilik akun lewat tautan tersebut.`;
        $('reset-dialog').showModal(); $('cancel-reset').focus();
      });
      td.append(button); tr.append(td); fragment.append(tr);
    }
    if (!rows.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.textContent = 'Belum ada staf.'; tr.append(td); fragment.append(tr); }
    $('staff-rows').replaceChildren(fragment);
  }
  async function refresh() {
    clearTimeout(timer);
    if (refreshing || busy || stopped || document.hidden) return;
    refreshing = true;
    try {
      const session = (await request('/auth/check-session.php')).data;
      if (session?.user?.role !== 'admin' || [true, 1, '1'].includes(session.user.must_change_password)) {
        stopped = true; user = null; $('admin-app').hidden = true; $('session-panel').hidden = false;
        $('staff-dialog').close(); $('reset-dialog').close();
        throw new Error('Login sebagai Admin dengan kata sandi awal yang sudah diubah diperlukan.');
      }
      user = session.user; csrf = session.csrf_token || '';
      $('admin-name').textContent = user.name || user.username;
      $('session-panel').hidden = true; $('admin-app').hidden = false;
      if (!missing && !busy) {
        const result = await request(endpoints.list);
        if (!Array.isArray(result.data?.staff)) throw new Error('Format daftar staf belum sesuai kontrak API.');
        render(result.data.staff); $('staff-message').textContent = `Diperbarui ${new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.`;
      }
    } catch (error) {
      if (error.status === 404) missing = true;
      (user ? $('staff-message') : $('session-message')).textContent = error.message;
      if (user && $('staff-rows').textContent.includes('Memuat daftar')) $('staff-rows').firstElementChild.firstElementChild.textContent = 'Daftar staf belum tersedia.';
      $('retry-session').hidden = stopped;
    } finally { refreshing = false; if (!stopped && !document.hidden) timer = setTimeout(refresh, 5000); }
  }
  $('add-staff').addEventListener('click', () => { $('staff-form').reset(); $('staff-form-message').textContent = ''; $('staff-dialog').showModal(); });
  $('cancel-staff').addEventListener('click', () => $('staff-dialog').close());
  $('cancel-reset').addEventListener('click', () => $('reset-dialog').close());
  for (const id of ['staff-dialog', 'reset-dialog']) $(id).addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  $('staff-dialog').addEventListener('close', () => $('staff-form').reset());
  $('staff-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !user) return;
    const name = $('staff-name').value.trim(), username = $('staff-username').value.trim();
    if (!name || !username) { $('staff-form-message').textContent = 'Nama lengkap dan nama pengguna wajib diisi.'; return; }
    busy = true; $('staff-fields').disabled = true; $('staff-form-message').textContent = 'Menyimpan kasir…';
    try {
      await request(endpoints.create, { name, username, email: $('staff-email').value.trim(), password: $('staff-password').value, role: 'kasir' });
      $('staff-dialog').close(); missing = false; $('staff-message').textContent = 'Kasir berhasil disimpan. Memperbarui daftar…';
    } catch (error) { $('staff-form-message').textContent = error.message; }
    finally { busy = false; $('staff-fields').disabled = false; refresh(); }
  });
  $('confirm-reset').addEventListener('click', async () => {
    if (busy || !resetTarget || !user) return;
    busy = true; $('confirm-reset').disabled = true; $('cancel-reset').disabled = true;
    $('reset-message').textContent = 'Meminta tautan pemulihan…';
    try { await request(endpoints.reset, { email: resetTarget.email }); $('reset-message').textContent = 'Jika email terdaftar dan akun aktif, tautan pemulihan akan dikirim. Silakan periksa email dan folder spam.'; }
    catch (error) { $('reset-message').textContent = error.message; }
    finally { busy = false; $('cancel-reset').disabled = false; refresh(); }
  });
  $('reset-dialog').addEventListener('close', () => { resetTarget = null; $('confirm-reset').disabled = false; });
  $('refresh-staff').addEventListener('click', () => { missing = false; refresh(); });
  $('retry-session').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) { clock(); refresh(); } });
  window.addEventListener('online', refresh);
  $('logout').addEventListener('click', async () => {
    if (busy) return; busy = true; $('logout').disabled = true;
    try { await request('/auth/logout.php', {}); stopped = true; location.replace('../login.html'); }
    catch (error) { $('nav-message').textContent = error.message; }
    finally { busy = false; $('logout').disabled = false; }
  });
  clock(); setInterval(clock, 30000); refresh();
})();
