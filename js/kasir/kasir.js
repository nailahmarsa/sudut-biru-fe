// js/kasir/kasir.js
// Logika halaman kasir: tambah menu ke keranjang, ubah jumlah, filter kategori, dan cari menu.

document.addEventListener('DOMContentLoaded', function () {

  // ---------- Alat bantu ----------
  const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
  const ambilAngka = (teks) => Number(teks.replace(/\D/g, '')); // "Rp 28.000" -> 28000

  // ---------- Elemen halaman ----------
  const katalog = document.querySelector('.catalog-scroll');
  const kolomMenu = katalog.querySelectorAll('.col');
  const kolomCari = document.getElementById('cariMenu');
  const tombolHapusCari = document.querySelector('.search-clear');
  const tombolFilter = document.querySelectorAll('.filter-btn');
  const jumlahMenu = document.querySelector('.list-head-count');
  const daftarPesanan = document.querySelector('.order-items');
  const subtotalEl = document.getElementById('subtotal');
  const totalEl = document.getElementById('total');
  const tombolBayar = document.getElementById('btnBayar');
  const tombolReset = document.querySelector('.order-reset');

  // ---------- Data ----------
  let keranjang = [];          // isinya: { nama, harga, jumlah }
  let kategoriAktif = 'semua'; // semua | coffee | non-coffee | bakery

  // Tanggal di top bar mengikuti hari ini
  document.querySelector('.topbar-date').textContent =
    new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // Pesan kalau hasil pencarian kosong
  const pesanKosong = document.createElement('p');
  pesanKosong.className = 'catalog-empty';
  pesanKosong.textContent = 'Menu tidak ditemukan. Coba kata kunci lain.';
  pesanKosong.hidden = true;
  katalog.appendChild(pesanKosong);

  // ---------- Keranjang ----------
  function tambahKeKeranjang(nama, harga) {
    const ada = keranjang.find((item) => item.nama === nama);
    if (ada) {
      ada.jumlah += 1;
    } else {
      keranjang.push({
        nama: nama,
        harga: harga,
        jumlah: 1,
        catatan: { gula: 'Normal Sugar', es: 'Normal Ice' }
      });
    }
    tampilkanKeranjang();
  }

  function ubahJumlah(index, perubahan) {
    keranjang[index].jumlah += perubahan;
    if (keranjang[index].jumlah <= 0) {
      keranjang.splice(index, 1); // jumlah 0 = hapus dari keranjang
    }
    tampilkanKeranjang();
  }

  function tampilkanKeranjang() {
    if (keranjang.length === 0) {
      daftarPesanan.innerHTML =
        '<p class="order-empty">Belum ada pesanan. Ketuk menu untuk menambahkan.</p>';
    } else {
      daftarPesanan.innerHTML = keranjang.map((item, i) => `
        <div class="order-item" data-index="${i}">
          <div class="order-item-name">${item.nama}</div>
          <div class="order-item-row">
            <span class="order-item-price">${rupiah(item.harga)}</span>
            <div class="order-ctrl">
              <button type="button" class="qty-btn minus" aria-label="Kurangi">−</button>
              <span class="qty">${item.jumlah}</span>
              <button type="button" class="qty-btn plus" aria-label="Tambah">+</button>
              <button type="button" class="edit-btn" aria-label="Ubah pesanan"><i class="bi bi-pencil"></i></button>
            </div>
          </div>
        </div>`).join('');
    }

    // Harga sudah termasuk pajak, jadi subtotal = total
    const total = keranjang.reduce((jml, item) => jml + item.harga * item.jumlah, 0);
    subtotalEl.textContent = rupiah(total);
    totalEl.textContent = rupiah(total);
    tombolBayar.disabled = keranjang.length === 0;
  }

  // ---------- Filter dan pencarian ----------
  function terapkanFilter() {
    const kata = kolomCari.value.trim().toLowerCase();
    let terlihat = 0;

    kolomMenu.forEach(function (kolom) {
      const cocokKategori = kategoriAktif === 'semua' || kolom.dataset.kategori === kategoriAktif;
      const cocokKata = kolom.textContent.toLowerCase().includes(kata);
      const tampil = cocokKategori && cocokKata;
      kolom.classList.toggle('d-none', !tampil);
      if (tampil) terlihat++;
    });

    jumlahMenu.textContent = terlihat + ' menu';
    pesanKosong.hidden = terlihat > 0;
  }

  // ---------- Klik-klik ----------
  // Klik kartu menu (atau tombol +) untuk menambah ke keranjang
  katalog.addEventListener('click', function (e) {
    const kartu = e.target.closest('.menu-card');
    if (!kartu || kartu.classList.contains('habis')) return;
    const nama = kartu.querySelector('.menu-name').textContent.trim();
    const harga = ambilAngka(kartu.querySelector('.menu-price').textContent);
    tambahKeKeranjang(nama, harga);
  });

  // Tombol + dan − di daftar pesanan
  daftarPesanan.addEventListener('click', function (e) {
    const baris = e.target.closest('.order-item');
    if (!baris) return;
    const index = Number(baris.dataset.index);
    if (e.target.closest('.plus')) ubahJumlah(index, 1);
    if (e.target.closest('.minus')) ubahJumlah(index, -1);
    if (e.target.closest('.edit-btn')) bukaCatatan(index); // tombol pensil
  });

  tombolReset.addEventListener('click', function () {
    keranjang = [];
    tampilkanKeranjang();
  });

  tombolBayar.addEventListener('click', function () {
    // Sementara: popup pembayaran QRIS (frame 04A) dibuat di langkah berikutnya
    alert('Popup pembayaran QRIS dibuat di langkah berikutnya.');
  });

  // Filter kategori
  tombolFilter.forEach(function (tombol) {
    tombol.addEventListener('click', function () {
      tombolFilter.forEach((t) => t.classList.remove('active'));
      tombol.classList.add('active');
      kategoriAktif = tombol.dataset.kategori;
      terapkanFilter();
    });
  });

  // Cari menu
  kolomCari.addEventListener('input', terapkanFilter);
  tombolHapusCari.addEventListener('click', function () {
    kolomCari.value = '';
    terapkanFilter();
    kolomCari.focus();
  });

  // ---------- Popup catatan khusus (custom menu) ----------
  const modalCatatanEl = document.getElementById('modalCatatan');
  const modalCatatan = typeof bootstrap !== 'undefined' ? new bootstrap.Modal(modalCatatanEl) : null;
  let indexDiedit = null;                  // item keranjang yang sedang diubah catatannya
  let pilihan = { gula: '', es: '' };      // pilihan sementara di dalam popup

  function tandaiPilihan() {
    modalCatatanEl.querySelectorAll('.opsi-btn').forEach(function (tombol) {
      const grup = tombol.closest('.opsi-grup').dataset.grup;
      const dipilih = pilihan[grup] === tombol.dataset.nilai;
      tombol.classList.toggle('selected', dipilih);
      tombol.setAttribute('aria-pressed', dipilih);
    });
  }

  function bukaCatatan(index) {
    if (!modalCatatan) return; // JavaScript Bootstrap belum termuat (cek koneksi internet)
    indexDiedit = index;
    pilihan = Object.assign({}, keranjang[index].catatan);
    tandaiPilihan();
    modalCatatan.show();
  }

  // Klik salah satu pilihan (satu pilihan per baris)
  modalCatatanEl.addEventListener('click', function (e) {
    const tombol = e.target.closest('.opsi-btn');
    if (!tombol) return;
    pilihan[tombol.closest('.opsi-grup').dataset.grup] = tombol.dataset.nilai;
    tandaiPilihan();
  });

  document.getElementById('btnSimpanCatatan').addEventListener('click', function () {
    if (indexDiedit !== null && keranjang[indexDiedit]) {
      keranjang[indexDiedit].catatan = Object.assign({}, pilihan);
    }
    modalCatatan.hide();
  });

  // ---------- Tampilan awal ----------
  terapkanFilter();
  tampilkanKeranjang();
});
