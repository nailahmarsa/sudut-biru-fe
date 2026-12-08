// Profil Saya: data akun sendiri, tanpa menyimpan kredensial di browser.
(async () => {
  'use strict';
  const { $, request, session, flag, fatal } = POS;
  const card = document.querySelector('.profil-card');
  let loading = false;

  async function loadProfile() {
    if (loading) return;
    loading = true;
    card.setAttribute('aria-busy', 'true');
    $('profile-status').textContent = 'Memuat akun…';
    $('profile-role').textContent = '—';
    for (const id of ['profile-name', 'profile-username', 'profile-email']) $(id).value = '';
    try {
      const loggedIn = await session('kasir');
      const result = await request('/auth/profile.php');
      const profile = result?.user;
      if (!profile || Number(profile.id) !== Number(loggedIn.id) || profile.role !== 'kasir' ||
          typeof profile.name !== 'string' || typeof profile.username !== 'string' || typeof profile.email !== 'string') {
        throw new Error('Data profil tidak sesuai dengan akun yang sedang login.');
      }
      if (flag(profile.must_change_password)) {
        location.replace('../ganti-sandi-awal.html');
        return;
      }
      if (!flag(profile.is_active)) throw new Error('Akun tidak aktif. Hubungi Admin.');
      $('profile-name').value = profile.name;
      $('profile-username').value = profile.username;
      $('profile-email').value = profile.email;
      $('profile-role').textContent = 'Kasir';
      $('nama-pengguna').textContent = profile.name || profile.username;
      $('profile-status').textContent = '●  Akun aktif';
    } catch (error) {
      fatal(error);
    } finally {
      loading = false;
      card.setAttribute('aria-busy', 'false');
    }
  }

  // Saat kembali ke tab ini, ambil ulang data jika Admin mengubah akun.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadProfile();
  });
  await loadProfile();
})();
