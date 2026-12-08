(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const state = { user: null, csrf: "", timer: null, controller: null, version: 0, stopped: false };
  const timeFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const money = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
  function updateClock() { const now = new Date(); $("today-text").textContent = `${dateFormat.format(now)} · ${timeFormat.format(now)} WIB`; }
  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, { credentials: "include", cache: "no-store", ...options });
    if (response.status === 401 || response.status === 403) {
      state.stopped = true; state.user = null;
      document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
      $("admin-app").hidden = true; $("session-panel").hidden = false;
      if (response.status === 401) location.replace("../login.html");
      throw new Error("Sesi berakhir atau akses Admin ditolak. Silakan login kembali.");
    }
    if (response.status === 404) throw new Error("API yang diminta belum tersedia atau menu tidak ditemukan.");
    let result;
    try { result = await response.json(); } catch { throw new Error("Respons server belum sesuai format JSON."); }
    if (!response.ok || result.status !== "success") throw new Error(result.message || "Permintaan gagal.");
    return result.data;
  }
  async function refresh() {
    clearTimeout(state.timer); state.controller?.abort();
    if (state.stopped || document.hidden || menuState.busy) return;
    const controller = new AbortController(), version = ++state.version; state.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    if ($("menu-refresh")) $("menu-refresh").disabled = true;
    try {
      const session = await request("/auth/check-session.php", { signal: controller.signal });
      if (version !== state.version) return;
      if (session?.user?.role !== "admin" || [true, 1, "1"].includes(session.user.must_change_password)) { state.user = null; state.stopped = true; $("admin-app").hidden = true; $("session-panel").hidden = false; throw new Error("Akses Admin dan perubahan sandi awal diperlukan."); }
      state.user = session.user; state.csrf = session.csrf_token;
      $("admin-name").textContent = session.user.name || session.user.username;
      $("session-panel").hidden = true; $("admin-app").hidden = false;
      if ($("menu-view")) await loadMenus(controller.signal, version);
    } catch (error) {
      if (version !== state.version || (controller.signal.aborted && document.hidden)) return;
      const message = error.name === "AbortError" ? "Server belum merespons. Coba kembali." : error.message;
      if (!state.user) { $("session-message").textContent = message; $("retry-session").hidden = state.stopped; }
      else if ($("menu-status")) $("menu-status").textContent = `${message}${menuState.last ? ` Menampilkan data terakhir ${timeFormat.format(menuState.last)} WIB.` : " Daftar belum tersedia."}`;
    } finally {
      clearTimeout(timeout);
      if (version === state.version) {
        if ($("menu-refresh")) $("menu-refresh").disabled = false;
        if (!state.stopped && !document.hidden) state.timer = setTimeout(refresh, 5000);
      }
    }
  }
  $("retry-session").addEventListener("click", refresh);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(state.timer); state.controller?.abort(); } else { updateClock(); refresh(); } });
  window.addEventListener("online", refresh);
  window.addEventListener("pagehide", () => { state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); });
  window.addEventListener("pageshow", event => { if (event.persisted) { state.stopped = false; updateClock(); refresh(); } });
  $("logout").addEventListener("click", async () => {
    state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); $("logout").disabled = true;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
    try { await request("/auth/logout.php", { method: "POST", headers: { "X-CSRF-Token": state.csrf }, signal: controller.signal }); location.replace("../login.html"); }
    catch { $("nav-message").textContent = "Keluar belum berhasil. Coba lagi."; if (state.user) { state.stopped = false; refresh(); } }
    finally { clearTimeout(timeout); $("logout").disabled = false; }
  });
  const menuState = { busy: false };
  updateClock(); setInterval(updateClock, 1000); refresh();
})();
