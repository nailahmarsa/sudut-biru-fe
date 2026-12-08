// js/kasir/riwayat-shift.js
// Halaman Riwayat shift: kartu ringkasan, tabel transaksi, pindah halaman, dan popup Cetak Ulang Struk.

document.addEventListener('DOMContentLoaded', function () {

  const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
  const PER_HALAMAN = 5;

  // Harga menu (sama dengan halaman kasir)
  const HARGA = {
    'Cappuccino': 28000,
    'Americano': 22000,
    'Cafe latte': 30000,
    'Matcha latte': 32000,
    'Butter croissant': 20000
  };

  // Data contoh: [id, waktu, [[menu, jumlah], ...]]. Nanti diganti data asli dari backend (lewat api.js).
  const daftar = [
    ['BR-0191', '10.42', [['Cappuccino', 1], ['Cafe latte', 1], ['Butter croissant', 1]]],
    ['BR-0190', '10.28', [['Americano', 1], ['Cappuccino', 1]]],
    ['BR-0189', '10.14', [['Cappuccino', 1]]],
    ['BR-0188', '09.56', [['Americano', 3], ['Cafe latte', 1]]],
    ['BR-0187', '09.41', [['Americano', 1], ['Cafe latte', 1]]],
    ['BR-0186', '09.27', [['Cappuccino', 1]]],
    ['BR-0185', '09.12', [['Cappuccino', 1], ['Butter croissant', 1]]],
    ['BR-0184', '08.58', [['Americano', 1]]],
    ['BR-0183', '08.47', [['Cafe latte', 1]]],
    ['BR-0182', '08.39', [['Americano', 1], ['Cappuccino', 1]]],
    ['BR-0181', '08.31', [['Butter croissant', 1]]],
    ['BR-0180', '08.24', [['Americano', 1]]],
    ['BR-0179', '08.17', [['Cafe latte', 1]]],
    ['BR-0178', '08.11', [['Butter croissant', 1]]],
    ['BR-0177', '08.06', [['Cappuccino', 1]]],
    ['BR-0176', '08.02', [['Americano', 1]]]
  ];

  // Jumlah item dan total dihitung otomatis dari isi pesanan
  const transaksi = daftar.map(function (d) {
    const items = d[2].map((p) => ({ nama: p[0], jumlah: p[1], harga: HARGA[p[0]] }));
    return {
      id: d[0],
      waktu: d[1],
      items: items,
      item: items.reduce((jml, i) => jml + i.jumlah, 0),
      total: items.reduce((jml, i) => jml + i.jumlah * i.harga, 0)
    };
  });

  // ---------- Elemen halaman ----------
  const isiTabel = document.getElementById('isiTabel');
  const infoHalaman = document.getElementById('infoHalaman');
  const tombolSebelumnya = document.getElementById('btnSebelumnya');
  const tombolBerikutnya = document.getElementById('btnBerikutnya');
  let halaman = 1;
  const jumlahHalaman = Math.ceil(transaksi.length / PER_HALAMAN);

  // Tanggal di top bar mengikuti hari ini
  document.querySelector('.topbar-date').textContent =
    new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // ---------- Kartu ringkasan (dihitung dari data) ----------
  const omzet = transaksi.reduce((jml, t) => jml + t.total, 0);
  document.getElementById('omzet').textContent = rupiah(omzet);
  document.getElementById('jumlahTransaksi').textContent = transaksi.length + ' transaksi';
  document.getElementById('rataRata').textContent = rupiah(Math.round(omzet / transaksi.length));

  // ---------- Tabel ----------
  function tampilkanTabel() {
    const awal = (halaman - 1) * PER_HALAMAN;
    const akhir = Math.min(awal + PER_HALAMAN, transaksi.length);

    isiTabel.innerHTML = transaksi.slice(awal, akhir).map((t) => `
      <div class="riw-row">
        <span>${t.id}</span>
        <span>${t.waktu}</span>
        <span>${t.item} item</span>
        <span>${rupiah(t.total)}</span>
        <span class="riw-lunas">Lunas</span>
        <button type="button" class="link-cetak" data-id="${t.id}">Cetak ulang</button>
      </div>`).join('');

    infoHalaman.textContent = 'Menampilkan ' + (awal + 1) + '–' + akhir + ' dari ' + transaksi.length + ' transaksi';
    tombolSebelumnya.disabled = halaman === 1;
    tombolBerikutnya.disabled = halaman === jumlahHalaman;
  }

  tombolSebelumnya.addEventListener('click', function () {
    if (halaman > 1) { halaman--; tampilkanTabel(); }
  });
  tombolBerikutnya.addEventListener('click', function () {
    if (halaman < jumlahHalaman) { halaman++; tampilkanTabel(); }
  });

  // "Cetak ringkasan": cetak halaman ini (gaya cetak ada di kasir.css)
  document.getElementById('btnCetakRingkasan').addEventListener('click', function () {
    window.print();
  });

  // ---------- Popup Cetak Ulang Struk ----------
  const modalStrukEl = document.getElementById('modalStruk');
  const modalStruk = typeof bootstrap !== 'undefined' ? new bootstrap.Modal(modalStrukEl) : null;

  function bukaStruk(id) {
    if (!modalStruk) {
      alert('Popup belum termuat. Cek koneksi internet, lalu refresh halaman.');
      return;
    }
    const t = transaksi.find((x) => x.id === id);
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

    document.getElementById('strukKode').textContent = '#' + t.id;
    document.getElementById('strukWaktu').textContent = tanggal + ' · ' + t.waktu;
    document.getElementById('strukKasir').textContent = document.querySelector('.profile-name').textContent.trim();
    document.getElementById('strukItems').innerHTML = t.items.map((item) => `
      <div class="struk-baris">
        <span class="si-nama">${item.nama}</span>
        <span class="si-qty">${item.jumlah}</span>
        <span class="si-harga">${rupiah(item.harga)}</span>
      </div>`).join('');
    document.getElementById('strukTotal').textContent = t.total.toLocaleString('id-ID');
    document.getElementById('strukStatus').innerHTML = 'QRIS · LUNAS &nbsp;|&nbsp; Pajak sudah termasuk harga';
    modalStruk.show();
  }

  // Klik "Cetak ulang" di salah satu baris tabel
  isiTabel.addEventListener('click', function (e) {
    const tombol = e.target.closest('.link-cetak');
    if (tombol) bukaStruk(tombol.dataset.id);
  });

  // "+ Cetak Ulang": buka dialog cetak (yang tercetak hanya struknya)
  document.getElementById('btnCetakUlang').addEventListener('click', function () {
    window.print();
  });

  tampilkanTabel();
});
