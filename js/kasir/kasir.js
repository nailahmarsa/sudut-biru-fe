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

  tombolBayar.addEventListener('click', bukaPembayaran);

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

  // ---------- Popup pembayaran (QRIS / Tunai) ----------
  const modalBayarEl = document.getElementById('modalBayar');
  const modalBayar = typeof bootstrap !== 'undefined' ? new bootstrap.Modal(modalBayarEl) : null;
  const tabBayar = modalBayarEl.querySelectorAll('.pay-tab');
  const paneQris = document.getElementById('paneQris');
  const paneTunai = document.getElementById('paneTunai');
  const kolomUang = document.getElementById('uangDiterima');
  const wadahOpsiUang = document.getElementById('opsiUang');
  const kotakKembalian = document.getElementById('kotakKembalian');
  const tombolProses = document.getElementById('btnProsesBayar');
  let metode = 'qris';   // qris | tunai
  let totalBayar = 0;

  const hitungTotal = () => keranjang.reduce((jml, item) => jml + item.harga * item.jumlah, 0);
  const uangDiterima = () => Number(kolomUang.value.replace(/\D/g, ''));

  // Dua tombol uang cepat selain uang pas, dibulatkan ke atas (contoh total 78.000 -> 80.000 dan 100.000)
  function buatOpsiUang(total) {
    const hasil = [];
    [10000, 50000, 100000].forEach(function (k) {
      const n = Math.ceil(total / k) * k;
      if (n > total && !hasil.includes(n)) hasil.push(n);
    });
    let n = total;
    while (hasil.length < 2) {
      n += 50000;
      if (!hasil.includes(n)) hasil.push(n);
    }
    return hasil.slice(0, 2);
  }

  function isiOpsiUang() {
    const daftar = [totalBayar].concat(buatOpsiUang(totalBayar));
    wadahOpsiUang.innerHTML = daftar.map(function (nilai, i) {
      const teks = i === 0 ? 'Uang Pas (' + rupiah(nilai) + ')' : rupiah(nilai);
      return '<button type="button" data-nilai="' + nilai + '">' + teks + '</button>';
    }).join('');
  }

  function perbaruiTunai() {
    const diterima = uangDiterima();
    const selisih = diterima - totalBayar;
    const cukup = selisih >= 0;

    kotakKembalian.classList.toggle('kurang', !cukup);
    document.getElementById('labelKembalian').textContent = cukup ? 'Kembalian Pelanggan' : 'Uang belum cukup, kurang';
    document.getElementById('nilaiKembalian').textContent = rupiah(Math.abs(selisih));
    document.getElementById('sumTagihan').textContent = rupiah(totalBayar);
    document.getElementById('sumDiterima').textContent = rupiah(diterima);
    document.getElementById('sumKembalian').textContent = rupiah(cukup ? selisih : 0);

    wadahOpsiUang.querySelectorAll('button').forEach(function (tombol) {
      tombol.classList.toggle('selected', Number(tombol.dataset.nilai) === diterima);
    });
    if (metode === 'tunai') tombolProses.disabled = !cukup;
  }

  function pilihMetode(nama) {
    metode = nama;
    tabBayar.forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === nama));
    paneQris.hidden = nama !== 'qris';
    paneTunai.hidden = nama !== 'tunai';
    if (nama === 'qris') {
      tombolProses.textContent = 'Simulasikan pembayaran berhasil';
      tombolProses.disabled = false;
    } else {
      tombolProses.textContent = 'Selesaikan Pembayaran Tunai';
      perbaruiTunai();
    }
  }

  function bukaPembayaran() {
    if (keranjang.length === 0) return;
    if (!modalBayar) {
      alert('Popup belum termuat. Cek koneksi internet, lalu refresh halaman.');
      return;
    }
    totalBayar = hitungTotal();
    document.getElementById('payTotal').textContent = totalBayar.toLocaleString('id-ID');
    isiOpsiUang();
    kolomUang.value = totalBayar.toLocaleString('id-ID'); // awal: uang pas
    pilihMetode('qris');
    modalBayar.show();
  }

  tabBayar.forEach(function (tab) {
    tab.addEventListener('click', function () { pilihMetode(tab.dataset.tab); });
  });

  // Ketik uang diterima: otomatis diberi titik ribuan
  kolomUang.addEventListener('input', function () {
    const angka = uangDiterima();
    kolomUang.value = angka ? angka.toLocaleString('id-ID') : '';
    perbaruiTunai();
  });

  wadahOpsiUang.addEventListener('click', function (e) {
    const tombol = e.target.closest('button');
    if (!tombol) return;
    kolomUang.value = Number(tombol.dataset.nilai).toLocaleString('id-ID');
    perbaruiTunai();
  });

  tombolProses.addEventListener('click', function () {
    const diterima = metode === 'tunai' ? uangDiterima() : totalBayar;
    if (diterima < totalBayar) return;

    // Simpan data transaksi untuk struk, lalu kosongkan keranjang
    const transaksi = {
      kode: kodePesanan(),
      metode: metode,
      items: keranjang.slice(),
      total: totalBayar,
      diterima: diterima,
      kembali: diterima - totalBayar
    };
    keranjang = [];
    tampilkanKeranjang();

    // Tutup popup pembayaran dulu, baru tampilkan struk
    modalBayarEl.addEventListener('hidden.bs.modal', function () {
      tampilkanStruk(transaksi);
    }, { once: true });
    modalBayar.hide();
  });

  // ---------- Popup struk ----------
  const modalStrukEl = document.getElementById('modalStruk');
  const modalStruk = typeof bootstrap !== 'undefined' ? new bootstrap.Modal(modalStrukEl) : null;
  let nomorPesanan = 192; // nomor pesanan aktif: #BR-0192
  const kodePesanan = () => '#BR-' + String(nomorPesanan).padStart(4, '0');

  function tampilkanStruk(t) {
    const sekarang = new Date();
    const tanggal = sekarang.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    const jam = sekarang.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const tunai = t.metode === 'tunai';

    document.getElementById('judulStruk').textContent = tunai ? 'Pembayaran Tunai berhasil' : 'Pembayaran QRIS berhasil';
    document.getElementById('strukKode').textContent = t.kode;
    document.getElementById('strukWaktu').textContent = tanggal + ' · ' + jam;
    document.getElementById('strukKasir').textContent = document.querySelector('.profile-name').textContent.trim();
    document.getElementById('strukItems').innerHTML = t.items.map((item) => `
      <div class="struk-baris">
        <span class="si-nama">${item.nama}</span>
        <span class="si-qty">${item.jumlah}</span>
        <span class="si-harga">${rupiah(item.harga)}</span>
      </div>`).join('');
    document.getElementById('strukTotal').textContent = t.total.toLocaleString('id-ID');
    document.getElementById('strukTunai').hidden = !tunai;
    document.getElementById('strukDiterima').textContent = rupiah(t.diterima);
    document.getElementById('strukKembalian').textContent = rupiah(t.kembali);
    document.getElementById('strukStatus').innerHTML =
      (tunai ? 'TUNAI' : 'QRIS') + ' · LUNAS &nbsp;|&nbsp; Pajak sudah termasuk harga';
    if (modalStruk) modalStruk.show();
  }

  document.getElementById('btnCetak').addEventListener('click', function () {
    window.print(); // gaya cetak di kasir.css hanya mencetak bagian struk
  });

  // "+ Pesanan baru": nomor pesanan naik satu, keranjang sudah kosong
  document.getElementById('btnPesananBaru').addEventListener('click', function () {
    nomorPesanan += 1;
    document.querySelector('.order-id').textContent = kodePesanan() + ' · Pesanan aktif';
    document.getElementById('subBayar').textContent = 'Pesanan ' + kodePesanan() + ' · Pilih QRIS atau Tunai';
    modalStruk.hide();
  });

  // ---------- Tampilan awal ----------
  terapkanFilter();
  tampilkanKeranjang();
});
