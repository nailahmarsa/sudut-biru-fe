(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const ZONE = "Asia/Jakarta", POLL = 5000;
  const DASHBOARD_ENDPOINT = "/dashboard/index.php";
  const dateFormat = options => new Intl.DateTimeFormat("id-ID", { timeZone: ZONE, ...options });
  const longDate = dateFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const shortDate = dateFormat({ day: "numeric", month: "short", year: "numeric" });
  const hourFormat = dateFormat({ hour: "numeric", hourCycle: "h23" });
  const timeFormat = dateFormat({ hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const money = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
  const number = value => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value);
  const state = { user: null, csrf: "", date: "", followToday: true, today: "", timer: null, controller: null, version: 0, chart: null, last: null, stopped: false };

  function todayWIB(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const part = type => parts.find(item => item.type === type).value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  }
  const parseDay = day => new Date(`${day}T12:00:00+07:00`);
  
  // yg di chart 7 hari
  function sevenDays(day) {
    return Array.from({ length: 7 }, (_, index) => todayWIB(new Date(parseDay(day).getTime() - (6 - index) * 86400000)));
  }
  function updateClock() {
    const now = new Date(), today = todayWIB(now);
    $("today-text").textContent = `${longDate.format(now)} · ${timeFormat.format(now)} WIB`;
    $("dashboard-date").max = today; // pilih tanggal 
    const hour = Number(hourFormat.format(now));
    const greeting = hour < 11 ? "pagi" : hour < 15 ? "siang" : hour < 18 ? "sore" : "malam";
    $("greeting").textContent = `Selamat ${greeting}, ${state.user?.name || "Admin"}. Begini performa cafe pada tanggal pilihan.`;
    if (state.today !== today) {
      state.today = today;
      if (state.followToday) selectDate(today, true);
    }
  }
  function emptyData(message = "Data belum tersedia.") {
    state.last = null;
    ["revenue", "orders", "best-menu", "revenue-change", "orders-change", "best-menu-qty"].forEach(id => { $(id).textContent = "—"; });
    $("active-cashiers").textContent = "— kasir aktif";
    $("popular-list").replaceChildren(Object.assign(document.createElement("li"), { className: "empty-state", textContent: message }));
    const row = $("cashier-rows"); row.replaceChildren();
    const cell = row.insertRow().insertCell(); cell.colSpan = 6; cell.className = "empty-state"; cell.textContent = message;
    state.chart?.destroy(); state.chart = null;
    $("chart-values").replaceChildren(); $("chart-message").textContent = message; $("chart-message").hidden = false;
  }

  // pilih tanggal
  function selectDate(day, followToday) {
    state.date = day; state.followToday = followToday; $("dashboard-date").value = day;
    $("summary-title").textContent = day === todayWIB() ? "Ringkasan hari ini" : `Ringkasan ${shortDate.format(parseDay(day))}`;
    $("revenue-label").textContent = day === todayWIB() ? "Omzet hari ini" : "Omzet tanggal pilihan";
    $("cashier-subtitle").textContent = `Ringkasan performa shift & metode pembayaran · ${shortDate.format(parseDay(day))}`;
    emptyData("Menunggu data tanggal pilihan…");
    if (state.user && !state.stopped) refresh();
  }

  // ambil data dari be nya
  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, { credentials: "include", cache: "no-store", ...options });
    if (response.status === 401) {
      state.stopped = true; $("admin-app").hidden = true; location.replace("../login.html");
      throw new Error("Sesi berakhir. Silakan login kembali.");
    }
    if (response.status === 403) {
      state.stopped = true; state.user = null; $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false;
      throw new Error("Akses Admin ditolak.");
    }
    if (response.status === 404) throw new Error("Endpoint dashboard tidak ditemukan (404): periksa URL backend.");
    let result;
    try { result = await response.json(); } catch { throw new Error("Respons backend belum sesuai format JSON."); }
    if (!response.ok || result.status !== "success") throw new Error(`HTTP ${response.status}: ${result.message || "Permintaan data gagal."}`);
    return result.data;
  }

  // validasi data dari be
  function validateData(data, day) {
    const nonnegative = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
    const count = value => nonnegative(value) && Number.isInteger(value);
    const expected = sevenDays(day), summary = data?.summary;
    if (!data || data.date !== day || data.timezone !== ZONE || !summary ||
      ![summary.revenue, summary.previous_revenue].every(nonnegative) ||
      ![summary.orders, summary.previous_orders, data.active_cashiers].every(count) ||
      !Array.isArray(data.trend) || data.trend.length !== 7 ||
      !data.trend.every((item, i) => item.date === expected[i] && nonnegative(item.revenue)) ||
      !Array.isArray(data.top_menus) || !data.top_menus.every(item => typeof item.name === "string" && count(item.qty) && nonnegative(item.revenue)) ||
      !Array.isArray(data.cashiers) || !data.cashiers.every(item => typeof item.name === "string" && typeof item.staff_code === "string" && typeof item.shift === "string" && count(item.orders) && [item.qris, item.cash, item.total].every(nonnegative))) {
      throw new Error("Format data dashboard belum sesuai kesepakatan API.");
    }
    return data;
  }
  // perubahan omzet hari ini dan sebelumnya
  function showChange(id, value, text) {
    $(id).className = value > 0 ? "positive" : value < 0 ? "negative" : "";
    $(id).textContent = text;
  }

  // nampilin data ke dashboard
  function renderData(data) {
    const summary = data.summary;
    $("revenue").textContent = money(summary.revenue); $("orders").textContent = `${number(summary.orders)} pesanan`; // omzet dlm rupiah dan jumlah pesanan
    const delta = summary.revenue - summary.previous_revenue;
    const percent = summary.previous_revenue > 0 ? `${number(Math.abs(delta / summary.previous_revenue * 100))}%` : null;
    showChange("revenue-change", delta, percent ? `${delta > 0 ? "Naik" : delta < 0 ? "Turun" : "Tetap"} ${percent} dari hari sebelumnya` : "Hari sebelumnya belum ada omzet pembanding");
    const ordersDelta = summary.orders - summary.previous_orders;
    showChange("orders-change", ordersDelta, `${ordersDelta > 0 ? "+" : ""}${number(ordersDelta)} pesanan dari hari sebelumnya`);
    const menus = [...data.top_menus].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue || a.name.localeCompare(b.name)).slice(0, 3); // daftar menu paling disukai
    $("best-menu").textContent = menus[0]?.name || "Belum ada"; // menu terlaris
    $("best-menu-qty").textContent = menus.length ? `${number(menus[0].qty)} item terjual` : "Belum ada penjualan lunas"; // jml terjual menu terlaris
    $("popular-list").replaceChildren();
    if (!menus.length) $("popular-list").append(Object.assign(document.createElement("li"), { className: "empty-state", textContent: "Belum ada menu terjual pada tanggal ini." }));
    menus.forEach((menu, i) => {
      const li = document.createElement("li"), rank = document.createElement("span"), info = document.createElement("div");
      li.className = "popular-item"; rank.className = "rank"; rank.textContent = i + 1;
      const title = document.createElement("strong"), note = document.createElement("p");
      title.textContent = menu.name; note.textContent = `${number(menu.qty)} item · ${money(menu.revenue)}`;
      info.append(title, note); li.append(rank, info); $("popular-list").append(li);
    });

    // nampilin data kasir
    $("active-cashiers").textContent = `${number(data.active_cashiers)} kasir aktif`;
    $("cashier-rows").replaceChildren();
    if (!data.cashiers.length) { const cell = $("cashier-rows").insertRow().insertCell(); cell.colSpan = 6; cell.textContent = "Belum ada transaksi lunas pada tanggal ini."; cell.className = "empty-state"; }
    data.cashiers.forEach(cashier => {
      const row = $("cashier-rows").insertRow(), first = row.insertCell(), code = document.createElement("span");
      code.className = "staff-code"; code.textContent = cashier.staff_code; first.append(code, document.createTextNode(cashier.name));
      [cashier.shift, `${number(cashier.orders)} pesanan`, money(cashier.qris), money(cashier.cash), money(cashier.total)].forEach(value => { row.insertCell().textContent = value; });
    });

    // nampilin data chart
    $("chart-values").replaceChildren();
    const labels = data.trend.map(item => dateFormat({ day: "numeric", month: "short" }).format(parseDay(item.date))); // tanggal bawah chart
    data.trend.forEach((item, i) => $("chart-values").append(Object.assign(document.createElement("li"), { textContent: `${labels[i]}: ${money(item.revenue)}` })));
    if (typeof Chart === "undefined") { $("chart-message").hidden = false; $("chart-message").textContent = "Grafik belum dapat dimuat. Angka tersedia di bawah."; return; }
    $("chart-values").classList.toggle("visually-hidden", typeof Chart !== "undefined");
    $("chart-message").hidden = true;
    const values = data.trend.map(item => item.revenue); // label tinggi chart untuk omzet
    if (state.chart) { state.chart.data.labels = labels; state.chart.data.datasets[0].data = values; state.chart.update("none"); return; }
    state.chart = new Chart($("revenue-chart"), { // grafik omzet 7 hari
      type: "bar", data: { labels, datasets: [{ label: "Omzet", data: values, backgroundColor: values.map((_, i) => i === 6 ? "#2563eb" : "#bfdbfe"), borderRadius: 5, maxBarThickness: 32 }] },
      options: { responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => money(context.parsed.y) } } }, // saat chart dipencet
        scales: { x: { grid: { display: false }, ticks: { color: "#64748b" } }, y: { beginAtZero: true, grid: { color: "#e2e8f0" }, ticks: { color: "#64748b", callback: value => value >= 1e6 ? `${number(value / 1e6)} jt` : value >= 1000 ? `${number(value / 1000)} rb` : number(value) } } }
      }
    });
  }

  async function refresh() {
    clearTimeout(state.timer); state.controller?.abort();
    if (state.stopped || document.hidden) return;
    if (!state.user) {
      $("session-message").textContent = "Memeriksa sesi Admin…";
      $("retry-session").hidden = true;
      $("session-login").hidden = true;
    }
    const version = ++state.version, day = state.date, controller = new AbortController(); state.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    $("refresh").disabled = true;
    try {
      const session = await request("/auth/check-session.php", { signal: controller.signal });
      if (version !== state.version) return;
      if (session?.user?.role !== "admin" || [true, 1, "1"].includes(session.user.must_change_password)) {
        state.user = null; state.stopped = true; $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false;
        throw new Error("Akun harus memiliki akses Admin dan menyelesaikan perubahan sandi awal.");
      }
      state.user = session.user; state.csrf = session.csrf_token;
      $("admin-name").textContent = state.user.name || state.user.username;
      $("session-panel").hidden = true; $("admin-app").hidden = false; updateClock();
      if (version !== state.version) return;
      const data = await request(`${DASHBOARD_ENDPOINT}?date=${encodeURIComponent(day)}`, { signal: controller.signal });
      if (version !== state.version) return;
      validateData(data, day); renderData(data); state.last = new Date();
      $("sync-status").textContent = `Diperbarui ${timeFormat.format(state.last)} WIB · pembaruan otomatis setiap 5 detik`;
    } catch (error) {
      if (version !== state.version || (controller.signal.aborted && document.hidden)) return;
      const message = error.name === "AbortError" ? "Server belum merespons. Akan dicoba kembali." : error.message;
      if (!state.user) { $("session-message").textContent = message; $("retry-session").hidden = state.stopped; $("session-login").hidden = false; }
      else $("sync-status").textContent = `${message}${state.last ? ` Menampilkan data terakhir ${timeFormat.format(state.last)} WIB.` : " Angka belum tersedia."}`;
    } finally {
      clearTimeout(timeout);
      if (version === state.version) {
        $("refresh").disabled = false;
        if (!state.stopped && !document.hidden) state.timer = setTimeout(refresh, POLL);
      }
    }
  }
  $("dashboard-date").addEventListener("change", event => {
    const input = event.target;
    if (!input.value || !input.checkValidity() || input.value > todayWIB()) { input.value = state.date; return; }
    selectDate(input.value, input.value === todayWIB());
  });

  // tombol hari ini
  $("today-button").addEventListener("click", () => selectDate(todayWIB(), true));
  $("refresh").addEventListener("click", refresh); $("retry-session").addEventListener("click", refresh);
  document.querySelectorAll("[data-pending]").forEach(button => button.addEventListener("click", () => { $("nav-message").textContent = `Halaman ${button.dataset.pending} belum tersedia.`; }));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(state.timer); state.controller?.abort(); }
    else { updateClock(); refresh(); }
  });

  // tombol logout
  window.addEventListener("focus", () => { if (!document.hidden && !state.stopped) refresh(); });
  window.addEventListener("online", () => { updateClock(); refresh(); });
  window.addEventListener("pagehide", () => { state.stopped = true; clearTimeout(state.timer); state.controller?.abort(); });
  window.addEventListener("pageshow", event => { if (event.persisted) { state.stopped = false; updateClock(); refresh(); } });
  $("logout").addEventListener("click", async () => {
    state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); $("logout").disabled = true;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
    try {
      await request("/auth/logout.php", { method: "POST", headers: { "X-CSRF-Token": state.csrf }, signal: controller.signal });
      location.replace("../login.html");
    } catch (error) {
      $("nav-message").textContent = "Keluar belum berhasil. Periksa koneksi lalu coba lagi.";
      state.stopped = false; refresh();
    } finally { clearTimeout(timeout); $("logout").disabled = false; }
  });
  updateClock(); setInterval(updateClock, 1000); refresh();
})();
