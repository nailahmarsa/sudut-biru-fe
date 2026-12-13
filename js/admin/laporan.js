(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  // Laporan bulanan dari backend.
  const ENDPOINT = "/reports/monthly.php";
  const state = { month: "", followCurrent: true, today: "", user: null, csrf: "", data: null, last: null, timer: null, controller: null, version: 0, stopped: false, missing: false, printing: false, fresh: false };
  const formatter = options => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...options });
  const longDate = formatter({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), dayLabel = formatter({ day: "numeric", month: "short", year: "numeric" }), monthLabel = formatter({ month: "long", year: "numeric" }), time = formatter({ hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const money = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
  const num = value => new Intl.NumberFormat("id-ID").format(value);
  function todayWIB(now = new Date()) { const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now); return ["year","month","day"].map(k => parts.find(p => p.type === k).value).join("-"); }
  const parseDay = value => new Date(`${value}T12:00:00+07:00`);
  const labelMonth = value => monthLabel.format(parseDay(value + "-01"));
  const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= "2000-01" && value <= todayWIB().slice(0,7);
  function cutoff(month) { if (month === todayWIB().slice(0,7)) return todayWIB(); const [y,m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y,m,0)).getUTCDate()).padStart(2,"0")}`; }
  function clock() {
    if (state.printing) return;
    const now = new Date(), today = todayWIB(now); $("today-text").textContent = `${longDate.format(now)} · ${time.format(now)} WIB`; $("report-month").max = today.slice(0,7);
    if (state.today !== today) { state.today = today; if (state.followCurrent && state.month !== today.slice(0,7)) selectMonth(today.slice(0,7)); else if (state.month === today.slice(0,7) && state.user) refresh(); }
  }
  function clearReport() {
    state.data = null; state.last = null; state.fresh = false; $("export-report").disabled = true;
    ["report-revenue","report-orders","report-best","report-payment","report-best-note"].forEach(id => $(id).textContent = "—");
    $("report-period").textContent = labelMonth(state.month); $("report-total").textContent = `Total ${labelMonth(state.month)}: —`;
    $("report-rows").replaceChildren(); const cell = $("report-rows").insertRow().insertCell(); cell.colSpan = 5; cell.textContent = "Data laporan belum tersedia.";
    $("report-empty").hidden = true;
  }
  function selectMonth(value) { if (!validMonth(value)) { $("report-month").value = state.month; return; } state.month = value; state.followCurrent = value === todayWIB().slice(0,7); $("report-month").value = value; clearReport(); $("report-sync").textContent = "Memuat laporan bulan pilihan…"; if (state.user) refresh(); }
  function deny() { state.stopped = true; state.user = null; $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false; $("retry-session").hidden = true; $("session-message").textContent = "Sesi berakhir atau akses Admin ditolak. Silakan login kembali."; }
  async function request(path, options = {}) {
    const response = await fetch(API_BASE_URL + path, { credentials: "include", cache: "no-store", ...options });
    if (response.status === 401 || response.status === 403) { deny(); if (response.status === 401) location.replace("../login.html"); throw new Error("Akses Admin diperlukan."); }
    if (response.status === 404) { const error = new Error("Endpoint laporan tidak ditemukan (404): periksa URL backend."); error.status = 404; throw error; }
    let result; try { result = await response.json(); } catch { throw new Error("Respons server belum sesuai format JSON."); }
    if (!response.ok || result.status !== "success") throw new Error(`HTTP ${response.status}: ${result.message || "Permintaan laporan gagal."}`); return result.data;
  }
  function validate(data, month) {
    const count = n => Number.isSafeInteger(n) && n >= 0;
    if (!data || data.month !== month || data.timezone !== "Asia/Jakarta" || data.through_date !== cutoff(month) || data.complete !== true || !Array.isArray(data.days)) throw new Error("Periode atau kelengkapan laporan belum sesuai kontrak API.");
    const seen = new Set();
    for (const d of data.days) {
      if (!d || typeof d.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !d.date.startsWith(month+"-") || d.date > data.through_date || !Number.isFinite(parseDay(d.date).getTime()) || todayWIB(parseDay(d.date)) !== d.date || seen.has(d.date) || ![d.orders,d.revenue,d.qris,d.cash].every(count) || d.qris+d.cash !== d.revenue || (d.orders === 0 && d.revenue !== 0)) throw new Error("Rincian harian tidak valid atau tanggal berulang.");
      seen.add(d.date);
    }
    const b = data.best_seller, orders = data.days.reduce((s,d)=>s+d.orders,0);
    if (b !== null && (!b || typeof b.name !== "string" || !count(b.qty) || b.qty === 0 || !count(b.revenue))) throw new Error("Data menu terlaris belum sesuai kontrak API.");
    if ((orders === 0) !== (b === null)) throw new Error("Menu terlaris tidak konsisten dengan jumlah pesanan.");
    return data;
  }
  function render(data) {
    const totals = data.days.reduce((s,d)=>({orders:s.orders+d.orders,revenue:s.revenue+d.revenue,qris:s.qris+d.qris,cash:s.cash+d.cash}),{orders:0,revenue:0,qris:0,cash:0});
    $("report-revenue").textContent = money(totals.revenue); $("report-orders").textContent = `${num(totals.orders)} pesanan`; // total omzet dan pesanan
    $("report-period").textContent = `${labelMonth(data.month)} · s.d. ${dayLabel.format(parseDay(data.through_date))}`; // periode s.d dibawah total omzet
    $("report-payment").textContent = totals.orders === 0 ? "Belum ada pembayaran lunas" : totals.qris && totals.cash ? "Pembayaran QRIS & tunai" : totals.qris ? "Seluruh pembayaran QRIS" : totals.cash ? "Seluruh pembayaran tunai" : "Transaksi lunas tanpa omzet"; // qris dan tunai
    $("report-best").textContent = data.best_seller?.name || "Belum ada"; // best seller
    $("report-best-note").textContent = data.best_seller ? `${num(data.best_seller.qty)} ${data.best_seller.unit || "item"} · ${money(data.best_seller.revenue)}` : "Belum ada menu terjual"; // jml terjual utk menu best seller
    $("report-rows").replaceChildren(); //tabel rincian harian pada bulan terpilih
    const days = [...data.days].sort((a,b)=>a.date.localeCompare(b.date));
    if (!days.length) { const cell = $("report-rows").insertRow().insertCell(); cell.colSpan = 5; cell.textContent = "Belum ada transaksi lunas pada bulan ini."; }
    days.forEach(d => { const row = $("report-rows").insertRow(); [dayLabel.format(parseDay(d.date)),num(d.orders),money(d.revenue),money(d.orders ? d.revenue/d.orders : 0),d.date === todayWIB() ? "Berjalan" : "Selesai"].forEach(v=>row.insertCell().textContent=v); });
    $("report-empty").hidden = totals.orders !== 0;
    $("report-total").textContent = `Total ${labelMonth(data.month)}: ${money(totals.revenue)} · ${num(totals.orders)} pesanan`;
  }
  async function refresh(manual = false) {
    if (state.stopped || document.hidden || state.printing) return; if (manual) state.missing = false;
    if (!state.user) {
      $("session-message").textContent = "Memeriksa sesi Admin…";
      $("retry-session").hidden = true;
      $("session-login").hidden = true;
    }
    clearTimeout(state.timer); state.controller?.abort();
    const month = state.month, version = ++state.version, controller = new AbortController(); state.controller = controller;
    const timeout = setTimeout(()=>controller.abort(),12000); $("report-refresh").disabled = true; $("export-report").disabled = true; // tombol perbarui
    try {
      const session = await request("/auth/check-session.php",{signal:controller.signal}); if (version !== state.version) return;
      if (session?.user?.role !== "admin" || [true, 1, "1"].includes(session.user.must_change_password)) { deny(); throw new Error("Akses Admin dan perubahan sandi awal diperlukan."); }
      state.user = session.user; state.csrf = session.csrf_token; $("admin-name").textContent = session.user.name || session.user.username; $("session-panel").hidden = true; $("admin-app").hidden = false;
      
      let data; try { data = await request(`${ENDPOINT}?month=${encodeURIComponent(month)}`,{signal:controller.signal}); } catch(error) { if (error.status === 404) state.missing = true; throw error; }
      if (version !== state.version) return; validate(data,month); render(data); state.data=data;state.last=new Date();state.fresh=true;
      $("report-sync").textContent = `Diperbarui ${time.format(state.last)} WIB · otomatis setiap 5 detik`;
    } catch(error) {
      if (version !== state.version || (controller.signal.aborted && document.hidden)) return; state.fresh=false;
      const message=error.name === "AbortError" ? "Server belum merespons." : error.message;
      if (!state.user) { $("session-message").textContent=message;$("retry-session").hidden=state.stopped; $("session-login").hidden = false; }
      else $("report-sync").textContent=message+(state.last?` Menampilkan data terakhir ${time.format(state.last)} WIB. Ekspor menunggu pembaruan berhasil.`:" Data belum tersedia.")+(state.missing?" Klik Perbarui setelah API siap.":"");
    } finally { clearTimeout(timeout); if(version===state.version){ $("report-refresh").disabled=false;$("export-report").disabled=!state.fresh||!state.data||state.stopped;if(!state.stopped&&!document.hidden&&!state.printing)state.timer=setTimeout(()=>refresh(),5000); } }
  }
  $("report-month").addEventListener("change",e=>{ if(e.target.checkValidity()&&validMonth(e.target.value))selectMonth(e.target.value);else e.target.value=state.month; }); // periode bulan
  $("report-refresh").addEventListener("click",()=>refresh(true));$("retry-session").addEventListener("click",()=>refresh(true));
  function preparePrint() { state.printing=true;clearTimeout(state.timer);state.controller?.abort();++state.version;$("report-print-note").textContent=state.data?`Periode: ${labelMonth(state.data.month)} · Data diperbarui ${longDate.format(state.last)} ${time.format(state.last)} WIB. Hanya transaksi lunas; rata-rata = omzet ÷ pesanan.`:"Laporan belum tersedia."; }
  window.addEventListener("beforeprint",preparePrint);
  window.addEventListener("afterprint",()=>{ state.printing=false;clock();refresh(); });
  $("export-report").addEventListener("click", async () => {   //ekspor pdf
    if (!state.data || !state.fresh || state.stopped || state.printing) return;
    state.printing = true; clearTimeout(state.timer); $("export-report").disabled = true;
    const month = state.month, controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(`${API_BASE_URL}/reports/export-pdf.php?month=${encodeURIComponent(month)}`, { credentials: "include", cache: "no-store", signal: controller.signal });
      if (response.status === 401) { location.replace("../login.html"); throw new Error("Sesi berakhir."); }
      if (!response.ok || !response.headers.get("Content-Type")?.includes("application/pdf")) {
        let error; try { error = await response.json(); } catch {} throw new Error(error?.message || "PDF belum dapat dibuat. Pastikan composer install di BE berhasil.");
      }
      const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `laporan-${month}.pdf`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      $("export-hint").textContent = "PDF berhasil diunduh dari backend.";
    } catch (error) { $("export-hint").textContent = error.name === "AbortError" ? "Pembuatan PDF terlalu lama. Coba lagi." : error.message; }
    finally { clearTimeout(timeout); state.printing = false; refresh(); }
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden){clearTimeout(state.timer);state.controller?.abort();}else{clock();refresh();} });
  window.addEventListener("focus", () => { if (!document.hidden && !state.stopped) refresh(); });
  window.addEventListener("online",()=>refresh());window.addEventListener("pagehide",()=>{state.stopped=true;++state.version;clearTimeout(state.timer);state.controller?.abort();});window.addEventListener("pageshow",e=>{if(e.persisted){state.stopped=false;clock();refresh();}});
  $("logout").addEventListener("click",async()=>{state.stopped=true;++state.version;clearTimeout(state.timer);state.controller?.abort();$("logout").disabled=true;const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);try{await request("/auth/logout.php",{method:"POST",headers:{"X-CSRF-Token":state.csrf},signal:controller.signal});location.replace("../login.html");}catch{$("nav-message").textContent="Keluar belum berhasil. Coba lagi.";if(state.user){state.stopped=false;refresh();}}finally{clearTimeout(timeout);$("logout").disabled=false;}});
  state.month=todayWIB().slice(0,7);$("report-month").value=state.month;clearReport();clock();setInterval(clock,1000);refresh();
})();
