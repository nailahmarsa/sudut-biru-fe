(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const ENDPOINT = { list: "/inventory/index.php", history: "/inventory/history.php", restock: "/inventory/restock.php" };
  const state = { items: null, last: null, csrf: "", user: null, busy: false, stopped: false, missing: false, timer: null, controller: null, version: 0, pending: null, optionsKey: "" };
  const num = n => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(n);
  const date = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const time = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const historyDate = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", year: "numeric", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const unit = item => item.satuan === "g" ? "gram" : item.satuan;
  const status = item => item.stok <= 0 ? ["Habis", "stock-empty"] : item.stok <= item.minimum_stok ? ["Kritis", "stock-low"] : ["Tersedia", "stock-ok"];
  function clock() { const now = new Date(); $("today-text").textContent = `${date.format(now)} · ${time.format(now)} WIB`; }
  function deny(message) { state.stopped = true; state.user = null; $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false; $("session-message").textContent = message; $("retry-session").hidden = true; }
  async function request(path, options = {}) {
    const response = await fetch(API_BASE_URL + path, { credentials: "include", cache: "no-store", ...options });
    if (response.status === 401 || response.status === 403) { deny("Sesi berakhir atau akses Admin ditolak."); if (response.status === 401) location.replace("../login.html"); throw new Error("Silakan login kembali sebagai Admin."); }
    if (response.status === 404) { const error = new Error("API stok belum tersedia atau item tidak ditemukan."); error.status = 404; throw error; }
    let result; try { result = await response.json(); } catch { throw new Error("Respons server bukan JSON yang sesuai."); }
    if (!response.ok || result.status !== "success") throw new Error(result.message || "Permintaan gagal.");
    return result.data;
  }
  async function session(signal) {
    const data = await request("/auth/check-session.php", { signal });
    if (data?.user?.role !== "admin" || [true, 1, "1"].includes(data.user.must_change_password)) { deny("Akses Admin dan perubahan sandi awal diperlukan."); throw new Error("Akun belum dapat membuka halaman Admin."); }
    state.user = data.user; state.csrf = data.csrf_token;
    $("admin-name").textContent = data.user.name || data.user.username;
    $("session-panel").hidden = true; $("admin-app").hidden = false;
  }
  function validate(data) {
    if (!Array.isArray(data?.items) || !data.items.every(i => i && Number.isSafeInteger(i.id) && typeof i.nama_item === "string" && typeof i.satuan === "string" && typeof i.stok === "number" && Number.isFinite(i.stok) && typeof i.minimum_stok === "number" && Number.isFinite(i.minimum_stok))) throw new Error("Format persediaan belum sesuai kontrak API.");
    if (!data.summary || !["total_items", "tersedia", "menipis", "habis"].every(k => Number.isSafeInteger(data.summary[k]) && data.summary[k] >= 0)) throw new Error("Ringkasan stok belum sesuai kontrak API.");
    return data;
  }
  function emptyRow(id, message) { const body = $(id); body.replaceChildren(); const cell = body.insertRow().insertCell(); cell.colSpan = body.closest("table").tHead.rows[0].cells.length; cell.textContent = message; cell.className = "text-secondary"; }
  function findCriticalIngredient(items) {
    let lowest = null;
    for (const item of items) {
      if (item.tipe !== "bahan") continue;
      if (item.stok <= 0) return item;
      if (item.minimum_stok <= 0 || item.stok > item.minimum_stok) continue;
      if (!lowest || item.stok / item.minimum_stok < lowest.stok / lowest.minimum_stok) lowest = item;
    }
    return lowest;
  }

  // nampilin daftar stok, ringkasan, dan bahan kritis
  function render(data) {
    state.items = data.items;
    $("stock-total").textContent = `${data.summary.total_items} item`; // total persediaan
    $("stock-breakdown").textContent = `${data.summary.tersedia} tersedia · ${data.summary.menipis} menipis · ${data.summary.habis} habis`;
   
    const cup = data.items.find(item => /\bcup\b/i.test(item.nama_item)); //pantauan cup
    $("cup-qty").textContent = cup ? num(cup.stok) + " " + unit(cup) : "—";
    $("cup-qty").className = cup ? status(cup)[1] : "";
    $("cup-note").textContent = cup ? cup.nama_item + " · " + status(cup)[0] + " · Minimum " + num(cup.minimum_stok) + " " + unit(cup) : "Item belum ditemukan.";

    const critical = findCriticalIngredient(data.items); // bahan kritis
    $("critical-stock").textContent = critical ? critical.nama_item + " · " + num(critical.stok) + " " + unit(critical) : "Tidak ada bahan kritis";
    $("critical-stock").className = critical ? status(critical)[1] : "";
    $("critical-note").textContent = critical ? (critical.stok <= 0 ? "Habis" : "Menipis") + " · Batas minimum " + num(critical.minimum_stok) + " " + unit(critical) : "";
    const select = $("stock-item");
    const key = JSON.stringify(data.items.map(i => [i.id, i.nama_item]));

    if (state.optionsKey !== key) {
      const previous = select.value;
      select.replaceChildren(new Option("Pilih bahan / bakery", ""));
      for (const item of data.items) select.add(new Option(item.nama_item, String(item.id)));
      select.value = previous;
      state.optionsKey = key;
    }
    // tabel stok bahan dan bakery
    updateUnit();
    $("restock-fields").disabled = !data.items.length || state.busy;
    $("stock-rows").replaceChildren(); // tabel stok bahan dan bakery
    if (!data.items.length) emptyRow("stock-rows", "Belum ada persediaan yang terdaftar.");
    data.items.forEach(item => {
      const row = $("stock-rows").insertRow();
      [item.nama_item, item.tipe === "produk" ? "Produk / bakery" : "Bahan / kemasan", `${num(item.stok)} ${unit(item)}`, `${num(item.minimum_stok)} ${unit(item)}`].forEach(value => { row.insertCell().textContent = value; });
      const cell = row.insertCell(); [cell.textContent, cell.className] = status(item);
    });
  }

  // nampilin riwayat stok masuk dan pemakaian
  function renderHistory(data) {
    if (!Array.isArray(data?.movements) || !data.movements.every(h => h && typeof h.nama_item === "string" && typeof h.jumlah_perubahan === "number" && Number.isFinite(h.jumlah_perubahan) && typeof h.created_at === "string")) throw new Error("Format riwayat stok belum sesuai kontrak API.");
    $("history-rows").replaceChildren();
    if (!data.movements.length) emptyRow("history-rows", "Belum ada pemakaian stok dari penjualan.");
    data.movements.forEach(h => {
      const row = $("history-rows").insertRow(); // tabel riwayat pemakaian stok

      [h.created_at, h.nama_item, `${num(h.jumlah_perubahan)} ${h.satuan}`, h.no_pesanan || "—", h.nama_staf || "—"].forEach(value => { row.insertCell().textContent = value; });
    });
  }
  function selectedItem() {
    return state.items?.find(item => String(item.id) === $("stock-item").value);
  }
  function updateUnit() {
    const item = selectedItem();
    $("amount-unit").textContent = item ? "(" + unit(item) + ")" : ""; // satuan gram,ml,pcs
    $("stock-amount").step = item?.satuan === "pcs" ? "1" : "any";
  }
  function incomingHistory(data) {
    if (!Array.isArray(data?.movements)) throw new Error("Format riwayat masuk belum sesuai.");
    $("incoming").replaceChildren();
    for (const entry of data.movements) {
      const row = $("incoming").insertRow(); // tabel riwayat masuk stok
      for (const value of [entry.created_at, entry.nama_item, "+" + num(entry.jumlah_perubahan) + " " + entry.satuan, entry.supplier, entry.nama_staf, entry.keterangan?.trim() || "—"]) {
        row.insertCell().textContent = value ?? "—";
      }
    }
    if (!data.movements.length) emptyRow("incoming", "Belum ada stok masuk.");
  }

  // simpan restock baru
  $("stock-item").addEventListener("change", updateUnit);
  $("restock-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (state.busy || state.stopped) return;
    const item = selectedItem(), jumlah = $("stock-amount").valueAsNumber;
    const supplier = $("supplier").value.trim(); // nama supplier
    if (!item || !Number.isFinite(jumlah) || jumlah <= 0 || !supplier || !state.csrf) {
      $("restock-message").textContent = "Periksa bahan, jumlah positif, supplier, dan sesi Admin.";
      return;
    }
    const body = { inventory_item_id: item.id, jumlah, supplier, keterangan: $("note").value.trim() }; // catatan di stok masuk
    state.busy = true;
    clearTimeout(state.timer);
    ++state.version;
    state.controller?.abort();
    $("restock-fields").disabled = true;
    $("restock-message").textContent = "Menyimpan stok masuk…";
    try {
      await request(ENDPOINT.restock, { method: "POST", credentials: "include", signal: AbortSignal.timeout(15000), headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf }, body: JSON.stringify(body) });
      event.target.reset();
      updateUnit();
      $("restock-message").textContent = "Stok masuk tersimpan.";
    } catch (error) {
      $("restock-message").textContent = error.message + " Periksa riwayat sebelum mengirim ulang.";
    } finally {
      state.busy = false;
      $("restock-fields").disabled = !state.items?.length;
      refresh(true);
    }
  });
  async function refresh(manual = false) {
    if (state.busy || state.stopped || document.hidden) return;
    if (!state.user) {
      $("session-message").textContent = "Memeriksa sesi Admin…";
      $("retry-session").hidden = true;
      $("session-login").hidden = true;
    }
    if (manual) state.missing = false;
    clearTimeout(state.timer); state.controller?.abort(); const version = ++state.version, controller = new AbortController(); state.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 12000); $("stock-refresh").disabled = true;
    try {
      await session(controller.signal); if (version !== state.version) return;
      
      const results = await Promise.allSettled([request(ENDPOINT.list, { signal: controller.signal }), request(ENDPOINT.history + "?tipe_perubahan=penjualan", { signal: controller.signal }), request(ENDPOINT.history + "?tipe_perubahan=restock", { signal: controller.signal })]);
      if (version !== state.version || state.stopped) return;
      try {
        if (results[0].status === "rejected") throw results[0].reason;
        render(validate(results[0].value)); state.last = new Date();
        $("stock-sync").textContent = `Diperbarui ${time.format(state.last)} WIB · pembaruan otomatis setiap 5 detik`;
      } catch (error) { $("stock-sync").textContent = error.message + (state.last ? " Menampilkan data terakhir; belum diperbarui." : " Data belum tersedia."); }
      try {
        if (results[2].status === "rejected") throw results[2].reason;
        incomingHistory(results[2].value);
        $("incoming-sync").textContent = "";
      } catch (error) { $("incoming-sync").textContent = error.message + " Riwayat masuk belum diperbarui."; }
      try {
        if (results[1].status === "rejected") throw results[1].reason;
        renderHistory(results[1].value); $("history-sync").textContent = `Diperbarui ${time.format(new Date())} WIB`;
      } catch (error) { $("history-sync").textContent = error.message + " Riwayat belum diperbarui."; }
    } catch (error) {
      if (version !== state.version || (controller.signal.aborted && document.hidden)) return;
      const message = error.name === "AbortError" ? "Server belum merespons." : error.message;
      if (!state.user) { $("session-message").textContent = message; $("retry-session").hidden = state.stopped; $("session-login").hidden = false; }
      else $("stock-sync").textContent = message + (state.last ? ` Menampilkan data terakhir ${time.format(state.last)} WIB.` : " Data belum tersedia.") + (state.missing ? " Klik Perbarui setelah API siap." : "");
    } finally { clearTimeout(timeout); if (version === state.version) { $("stock-refresh").disabled = false; if (!state.stopped && !document.hidden) state.timer = setTimeout(() => refresh(), 5000); } }
  }
  $("stock-refresh").addEventListener("click", () => refresh(true)); $("retry-session").addEventListener("click", () => refresh(true)); // tombol perbarui manual
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(state.timer); state.controller?.abort(); } else { clock(); refresh(); } });
  window.addEventListener("online", () => refresh());
  window.addEventListener("pagehide", () => { state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); });
  window.addEventListener("pageshow", e => { if (e.persisted) { state.stopped = false; clock(); refresh(); } });
  $("logout").addEventListener("click", async () => {
    if (state.busy) return; state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); $("logout").disabled = true;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
    try { await request("/auth/logout.php", { method: "POST", headers: { "X-CSRF-Token": state.csrf }, signal: controller.signal }); location.replace("../login.html"); }
    catch { $("nav-message").textContent = "Keluar belum berhasil. Coba kembali."; if (state.user) { state.stopped = false; refresh(); } }
    finally { clearTimeout(timeout); $("logout").disabled = false; }
  });
  clock(); setInterval(clock, 1000); refresh();
})();
