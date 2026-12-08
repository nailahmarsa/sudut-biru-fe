// js/kasir/riwayat-shift.js
// Halaman Riwayat shift: kartu ringkasan, tabel transaksi, dan pindah halaman.

document.addEventListener('DOMContentLoaded', function () {

  const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
  const PER_HALAMAN = 5;

  // Data contoh. Nanti diganti data asli dari backend (lewat api.js).
  const transaksi = [
    { id: 'BR-0191', waktu: '10.42', item: 3, total: 78000 },
    { id: 'BR-0190', waktu: '10.28', item: 2, total: 50000 },
    { id: 'BR-0189', waktu: '10.14', item: 1, total: 28000 },
    { id: 'BR-0188', waktu: '09.56', item: 4, total: 96000 },
    { id: 'BR-0187', waktu: '09.41', item: 2, total: 52000 },
    { id: 'BR-0186', waktu: '09.27', item: 1, total: 28000 },
    { id: 'BR-0185', waktu: '09.12', item: 2, total: 48000 },
    { id: 'BR-0184', waktu: '08.58', item: 1, total: 22000 },
    { id: 'BR-0183', waktu: '08.47', item: 1, total: 30000 },
    { id: 'BR-0182', waktu: '08.39', item: 2, total: 50000 },
    { id: 'BR-0181', waktu: '08.31', item: 1, total: 20000 },
    { id: 'BR-0180', waktu: '08.24', item: 1, total: 22000 },
    { id: 'BR-0179', waktu: '08.17', item: 1, total: 30000 },
    { id: 'BR-0178', waktu: '08.11', item: 1, total: 20000 },
    { id: 'BR-0177', waktu: '08.06', item: 1, total: 28000 },
    { id: 'BR-0176', waktu: '08.02', item: 1, total: 22000 }
  ];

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

  // "Cetak ulang" di tiap baris
  isiTabel.addEventListener('click', function (e) {
    const tombol = e.target.closest('.link-cetak');
    if (!tombol) return;
    // Sementara: popup "Cetak Ulang Struk" dibuat di langkah berikutnya
    alert('Popup Cetak Ulang Struk untuk ' + tombol.dataset.id + ' dibuat di langkah berikutnya.');
  });

  // "Cetak ringkasan": cetak halaman ini (gaya cetak ada di kasir.css)
  document.getElementById('btnCetakRingkasan').addEventListener('click', function () {
    window.print();
  });

  tampilkanTabel();
});
