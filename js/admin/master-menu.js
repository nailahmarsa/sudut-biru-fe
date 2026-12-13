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
      $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false;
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
    if (!state.user) {
      $("session-message").textContent = "Memeriksa sesi Admin…";
      $("retry-session").hidden = true;
      $("session-login").hidden = true;
    }
    const controller = new AbortController(), version = ++state.version; state.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    if ($("menu-refresh")) $("menu-refresh").disabled = true;
    try {
      const session = await request("/auth/check-session.php", { signal: controller.signal });
      if (version !== state.version) return;
      if (session?.user?.role !== "admin" || [true, 1, "1"].includes(session.user.must_change_password)) { state.user = null; state.stopped = true; $("admin-app").hidden = true; $("session-panel").hidden = false; $("session-login").hidden = false; throw new Error("Akses Admin dan perubahan sandi awal diperlukan."); }
      state.user = session.user; state.csrf = session.csrf_token;
      $("admin-name").textContent = session.user.name || session.user.username;
      $("session-panel").hidden = true; $("admin-app").hidden = false;
      if ($("menu-view")) await loadMenus(controller.signal, version);
    } catch (error) {
      if (version !== state.version || (controller.signal.aborted && document.hidden)) return;
      const message = error.name === "AbortError" ? "Server belum merespons. Coba kembali." : error.message;
      if (!state.user) { $("session-message").textContent = message; $("retry-session").hidden = state.stopped; $("session-login").hidden = false; }
      else if ($("menu-status")) $("menu-status").textContent = `${message}${menuState.last ? ` Menampilkan data terakhir ${timeFormat.format(menuState.last)} WIB.` : " Daftar belum tersedia."}`;
    } finally {
      clearTimeout(timeout);
      if (version === state.version) {
        if ($("menu-refresh")) $("menu-refresh").disabled = false;
        if (!state.stopped && !document.hidden) state.timer = setTimeout(refresh, 5000);
      }
    }
  }
  // tombol refresh dan retry session
  $("retry-session").addEventListener("click", refresh);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(state.timer); state.controller?.abort(); } else { updateClock(); refresh(); } });
  window.addEventListener("online", refresh);
  window.addEventListener("pagehide", () => { state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); });
  window.addEventListener("pageshow", event => { if (event.persisted) { state.stopped = false; updateClock(); refresh(); } });

  // tombol keluar
  $("logout").addEventListener("click", async () => {
    state.stopped = true; ++state.version; clearTimeout(state.timer); state.controller?.abort(); $("logout").disabled = true;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
    try { await request("/auth/logout.php", { method: "POST", headers: { "X-CSRF-Token": state.csrf }, signal: controller.signal }); location.replace("../login.html"); }
    catch { $("nav-message").textContent = "Keluar belum berhasil. Coba lagi."; if (state.user) { state.stopped = false; refresh(); } }
    finally { clearTimeout(timeout); $("logout").disabled = false; }
  });

  // daftar menu dan resep
  const MENU_API = { list: "/menus/index.php", create: "/menus/index.php", update: "/menus/update.php", remove: "/menus/delete.php" };
  const menuState = { items: null, last: null, editing: null, deleting: null, busy: false, file: null, previewURL: "", photoVersion: 0, photoPending: false };
  const categories = ["Coffee", "Non-Coffee", "Bakery"];
  function validateMenus(data) {
    if (!Array.isArray(data?.menus) || !data.menus.every(m => m && Number.isSafeInteger(m.id) && m.id > 0 && typeof m.nama_menu === "string" && typeof m.kode_menu === "string" && categories.includes(m.kategori) && typeof m.harga === "number" && Number.isFinite(m.harga) && m.harga >= 0 && typeof m.is_active === "boolean" && (m.foto === null || typeof m.foto === "string")) || new Set(data.menus.map(m => m.id)).size !== data.menus.length) throw new Error("Format daftar menu belum sesuai kesepakatan API.");
    return data.menus;
  }
  function photoURL(value) {
    if (!value) return "";
    try { const url = new URL(value, API_BASE_URL.replace(/\/api\/?$/, "") + "/"); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; } catch { return ""; }
  }
  function matchingMenus(items, query, category) {
    const search = query.trim().toLocaleLowerCase("id-ID");
    return items.filter(m => (!category || m.kategori === category) && `${m.nama_menu} ${m.kode_menu}`.toLocaleLowerCase("id-ID").includes(search));
  }
  function renderMenus() {
    const rows = $("menu-rows"); rows.replaceChildren();
    if (menuState.items === null) {
      $("menu-count").textContent = "— menu";
      const cell = rows.insertRow().insertCell(); cell.colSpan = 4; cell.className = "empty-state"; cell.textContent = "Data menu belum tersedia."; return;
    }
    const items = matchingMenus(menuState.items, $("menu-search").value, $("menu-category").value); // search bar
    $("menu-count").textContent = items.length === menuState.items.length ? `${items.length} menu` : `${items.length} dari ${menuState.items.length} menu`;
    if (!items.length) { const cell = rows.insertRow().insertCell(); cell.colSpan = 4; cell.className = "empty-state"; cell.textContent = menuState.items.length ? "Tidak ada menu yang cocok. Coba pencarian atau kategori lain." : "Belum ada menu. Tambahkan menu pertama."; }
    items.forEach(menu => { // foto, nama, kode di baris menu
      const row = rows.insertRow(), first = row.insertCell(), item = document.createElement("div"), photo = document.createElement("span"), info = document.createElement("div");
      item.className = "menu-item"; photo.className = "menu-photo"; photo.textContent = "Tanpa foto";
      const url = photoURL(menu.foto);
      if (url) { const img = document.createElement("img"); img.src = url; img.alt = ""; img.loading = "lazy"; img.width = 48; img.height = 48; img.addEventListener("error", () => { photo.textContent = "Tanpa foto"; }, { once: true }); photo.replaceChildren(img); }
      const name = document.createElement("strong"), code = document.createElement("small"); name.textContent = menu.nama_menu; code.textContent = `${menu.kode_menu} · ${!menu.is_active ? "Nonaktif" : ({ tersedia: "Tersedia", habis: "Bahan habis / SOP belum siap", modifier_required: "Perlu penyesuaian gula/es" }[menu.status_bahan] || "Status belum tersedia")}`;
      info.append(name, code); item.append(photo, info); first.append(item);
      row.insertCell().textContent = menu.kategori; row.insertCell().textContent = money(menu.harga); // kategori dan harga
      const actions = document.createElement("div"); actions.className = "menu-actions";
      // edit menu
      [ ["Edit", "menu-edit", () => openMenu(menu)], [menu.is_active ? "Nonaktifkan" : "Aktifkan", menu.is_active ? "menu-delete" : "menu-activate", () => openDelete(menu)], ["Hapus", "menu-delete", () => openDelete(menu, true)] ].forEach(([label, className, handler]) => { // hapus menu
        const button = document.createElement("button"); button.type = "button"; button.className = className; button.textContent = label; button.setAttribute("aria-label", `${label} ${menu.nama_menu}`); button.addEventListener("click", handler); actions.append(button);
      }); row.insertCell().append(actions);
    });
  }
  async function loadMenus(signal, version) {
    const data = await request(MENU_API.list, { signal });
    if (version !== state.version) return;
    menuState.items = validateMenus(data); menuState.last = new Date(); renderMenus();
    $("menu-status").textContent = `Diperbarui ${timeFormat.format(menuState.last)} WIB · otomatis setiap 5 detik`;
  }
  function releasePreview() {
    if (menuState.previewURL) URL.revokeObjectURL(menuState.previewURL);
    menuState.previewURL = "";
  }
  function showPreview(url) {
    const img = $("menu-photo-preview"); img.hidden = !url; $("menu-photo-empty").hidden = !!url;
    if (url) img.src = url; else img.removeAttribute("src");
  }
  function parsePrice(raw) {
    const value = raw.trim();
    if (!/^(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(value)) return NaN;
    return Number(value.replaceAll(".", ""));
  }
  // Endpoint create simpan menu dan resep
  const recipeApi = { inventory: "/inventory/index.php", register: "/inventory/create.php", createMenu: MENU_API.create };
  const registeredIds = new Set();
  let ingredients = [];
  let inventoryVersion = 0;
  let registering = false;

  function ingredientOptions(select, selected) { // dropdown pilih bahan
    select.replaceChildren(new Option("Pilih bahan…", ""));
    for (const item of ingredients) {
      const id = String(item.id);
      const isNew = registeredIds.has(id);
      const label = isNew ? `${item.nama_item} · Baru` : item.nama_item;
      const option = new Option(label, id);
      if (isNew) option.classList.add("new-ingredient-option");
      select.add(option);
    }
    select.value = selected;
  }

  // tambahin baris bahan baru ke tabel resep
  function addIngredient(selected = "") {
    const row = $("recipe-rows").insertRow();
    const select = document.createElement("select");
    select.className = "form-select";
    select.setAttribute("aria-label", "Bahan resep");
    select.required = true;
    ingredientOptions(select, selected);
    const ingredientCell = row.insertCell();
    ingredientCell.append(select);
    const qty = document.createElement("input");
    qty.type = "number";
    qty.className = "form-control";
    qty.setAttribute("aria-label", "Takaran per porsi");
    qty.min = "0";
    qty.step = "any";
    qty.required = true;
    qty.placeholder = "0";
    row.insertCell().append(qty);
    const unit = row.insertCell();
    function syncUnit() { // takaran per porsi
      unit.textContent = ingredients.find(item => String(item.id) === select.value)?.satuan || "—";
      qty.step = unit.textContent === "pcs" ? "1" : "any";
    }
    syncUnit();
    select.addEventListener("change", syncUnit);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-sm btn-outline-danger";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Hapus baris bahan");
    remove.onclick = () => row.remove();
    row.insertCell().append(remove);
    return row;
  }

  // memuat daftar bahan dari API
  async function loadIngredients() {
    const version = ++inventoryVersion;
    $("ingredient-status").textContent = "Memuat persediaan…";
    $("add-row").disabled = true;
    $("register-open").disabled = true;
    $("reload-ingredients").hidden = true;
    try {
      const data = await request(recipeApi.inventory);
      if (version !== inventoryVersion) return;
      if (!Array.isArray(data?.items) || !data.items.every(validIngredient)) throw new Error("Format daftar bahan belum sesuai API.");
      ingredients = data.items;
      $("add-row").disabled = !ingredients.length;
      $("register-open").disabled = false;
      $("ingredient-status").textContent = ingredients.length ? "Satuan mengikuti bahan yang dipilih." : "Belum ada bahan. Daftarkan bahan pertama.";
      if (ingredients.length) addIngredient();
    } catch (error) {
      if (version !== inventoryVersion) return;
      $("ingredient-status").textContent = error.message;
      $("reload-ingredients").hidden = false;
    }
  }
  function validIngredient(item) {
    return item && Number.isSafeInteger(item.id) && item.id > 0 && typeof item.nama_item === "string" && typeof item.satuan === "string";
  }

  //buat buka tutup form regis bahan baru
  function toggleRegistration(open) {
    $("ingredient-box").hidden = !open;
    $("register-open").setAttribute("aria-expanded", String(open));
    $("ingredient-min").disabled = !open;
    if (open) $("ingredient-name").focus();
  }
  function selectedUnit() { // radio button satuan dasar
    return $("menu-form").elements.namedItem("ingredient-unit").value;
  }
  function updateMinimumUnit() {
    const unit = selectedUnit();
    $("min-unit").textContent = unit;
    $("ingredient-min").step = unit === "pcs" ? "1" : "any";
  }

  //satuan dasar
  document.querySelectorAll('input[name="ingredient-unit"]').forEach(radio => {
    radio.addEventListener("change", updateMinimumUnit);
  });

  // tombol pilih kategori menu
  $("register-open").onclick = () => toggleRegistration(true); // tombol registrasi bahan baru
  $("register-close").onclick = () => toggleRegistration(false);
  $("reload-ingredients").onclick = loadIngredients;
  $("add-row").onclick = () => addIngredient().querySelector("select").focus(); // tambah baris bahan baru
  $("register-save").onclick = async () => { // simpan bahan dan masukkan ke resep
    if (registering || menuState.busy) return;
    const name = $("ingredient-name").value.trim();
    const minimum = $("ingredient-min").valueAsNumber;
    if (!name || !Number.isFinite(minimum) || !$("ingredient-min").reportValidity()) {
      $("ingredient-status").textContent = "Isi nama bahan dan stok minimum yang valid.";
      return;
    }
    //simpan menu & resep
    registering = true;
    $("menu-fields").disabled = true;
    $("close-menu").disabled = true;
    try {
      const data = await request(recipeApi.register, { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf }, body: JSON.stringify({ nama_item: name, satuan: selectedUnit(), minimum_stok: minimum }) });
      if (!validIngredient(data?.item)) throw new Error("Periksa hasil registrasi pada halaman stok. Respons bahan belum sesuai API.");
      registeredIds.add(String(data.item.id)); // label baru dropdown pilih bahan
      const selects = Array.from($("recipe-rows").querySelectorAll("select"));
      for (const select of selects) ingredientOptions(select, select.value);
      const blank = selects.find(select => !select.value && !select.closest("tr").querySelector("input").value);
      if (blank) blank.closest("tr").remove();
      const row = addIngredient(String(data.item.id));
      toggleRegistration(false);
      $("ingredient-name").value = "";
      $("ingredient-min").value = "";
      $("add-row").disabled = false;
      $("ingredient-status").textContent = `✓ ${data.item.nama_item} terdaftar dan sudah masuk ke resep ini. Isi takaran per porsi.`;
      requestAnimationFrame(() => row.querySelector("input").focus());
    } catch (error) { $("ingredient-status").textContent = error.message; }
    finally { registering = false; $("menu-fields").disabled = false; $("close-menu").disabled = false; }
  };

  // buka dialog tambah/edit menu
  function openMenu(menu = null) {
    if (menuState.busy) return;
    ++menuState.photoVersion; releasePreview(); menuState.file = null; menuState.photoPending = false;
    menuState.editing = menu?.id ?? null; $("menu-form").reset();
    ++inventoryVersion;
    registeredIds.clear();
    ingredients = [];
    $("recipe-rows").replaceChildren();
    $("recipe-panel").hidden = !!menu; // panel resep saat tambah menu baru
    toggleRegistration(false);
    updateMinimumUnit();
    $("save-menu").textContent = menu ? "Simpan menu" : "Simpan menu & resep";
    $("menu-dialog-subtitle").textContent = menu ? "Perbarui informasi menu." : "Lengkapi informasi menu dan bahan untuk satu porsi.";
    if (!menu) loadIngredients();
    $("menu-dialog-title").textContent = menu ? "Edit menu" : "Tambah menu";
    $("menu-code").value = menu?.kode_menu ?? ""; $("menu-code").readOnly = !!menu;
    $("menu-favorite").checked = menu?.is_favorit ?? false; // menu favorit
    $("menu-name").value = menu?.nama_menu ?? ""; $("menu-type").value = menu?.kategori ?? "Coffee";
    $("menu-price").value = menu ? new Intl.NumberFormat("id-ID").format(menu.harga) : "";
    showPreview(photoURL(menu?.foto)); $("menu-photo-error").textContent = "";
    $("menu-photo-note").textContent = "JPG, PNG, atau WebP · Maks. 2 MB.";
    $("menu-form-message").textContent = ""; $("menu-dialog").showModal(); $("menu-name").focus();
  }
  $("choose-menu-photo").addEventListener("click", () => $("menu-photo").click());
  $("menu-photo-preview").addEventListener("error", () => { showPreview(""); });
  $("menu-photo").addEventListener("change", async event => {
    const file = event.target.files[0]; event.target.value = "";
    if (!file) return;
    const version = ++menuState.photoVersion; menuState.photoPending = false;
    $("menu-photo-error").textContent = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024 || file.size === 0) {
      $("menu-photo-error").textContent = "Pilih JPG, PNG, atau WebP maksimal 2 MB."; return;
    }
    const url = URL.createObjectURL(file), probe = new Image(); menuState.photoPending = true; probe.src = url;
    try {
      await probe.decode();
      if (version !== menuState.photoVersion || !$("menu-dialog").open) { URL.revokeObjectURL(url); return; }
      releasePreview(); menuState.file = file; menuState.previewURL = url; showPreview(url);
      $("menu-photo-note").textContent = file.name;
    } catch {
      URL.revokeObjectURL(url);
      if (version === menuState.photoVersion) $("menu-photo-error").textContent = "Foto tidak dapat dibaca. Pilih gambar lain.";
    } finally { if (version === menuState.photoVersion) menuState.photoPending = false; }
  });

  $("close-menu").addEventListener("click", () => { if (!menuState.busy) $("menu-dialog").close(); });
  $("menu-dialog").addEventListener("close", () => { ++menuState.photoVersion; menuState.photoPending = false; releasePreview(); menuState.file = null; showPreview(""); $("add-menu").focus(); }); 
  $("menu-price").addEventListener("blur", () => { const value = parsePrice($("menu-price").value); if (Number.isSafeInteger(value) && value > 0 && value <= 999999999) $("menu-price").value = new Intl.NumberFormat("id-ID").format(value); });
  function openDelete(menu, permanent = false) { // popup konfirmasi hapus menu
    if (menuState.busy) return;
    menuState.deleting = menu.id;
    menuState.permanent = permanent;
    menuState.nextActive = !menu.is_active;
    const action = menu.is_active ? "Nonaktifkan" : "Aktifkan";
    const activate = !permanent && menuState.nextActive;
    $("confirm-delete").classList.toggle("btn-success", activate);
    $("confirm-delete").classList.toggle("btn-danger", !activate);
    $("delete-title").textContent = permanent ? "Hapus menu permanen?" : action + " menu?";
    $("confirm-delete").textContent = permanent ? "Hapus permanen" : action;
    $("delete-note").textContent = permanent ? "Menu dan resep akan dihapus. Menu yang pernah dipesan hanya bisa dinonaktifkan." : "Status menu bisa diubah kembali di Master menu.";
    $("delete-description").textContent = permanent ? `Hapus “${menu.nama_menu}”?` : activate ? `Aktifkan “${menu.nama_menu}” agar kembali muncul di POS Kasir?` : `Nonaktifkan “${menu.nama_menu}”? Menu tidak akan muncul di POS Kasir; riwayat transaksi tetap tersimpan.`;
    $("delete-message").textContent = ""; $("delete-dialog").showModal(); $("cancel-delete").focus();
  }
  // tombol konfirmasi hapus menu
  async function mutateMenu(path, body, dialog, message, method = "POST") {
    if (menuState.busy) return;
    menuState.busy = true; ++state.version; clearTimeout(state.timer); state.controller?.abort();
    $("close-menu").disabled = true; $("menu-fields").disabled = true; $("confirm-delete").disabled = true; $("cancel-delete").disabled = true; $("logout").disabled = true;
    $(message).textContent = "Menyimpan…";
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const session = await request("/auth/check-session.php", { signal: controller.signal });
      if (session?.user?.role !== "admin" || [true, 1, "1"].includes(session.user.must_change_password)) throw new Error("Akses Admin diperlukan. Silakan login kembali.");
      state.csrf = session.csrf_token;
      if (!state.csrf) throw new Error("Token sesi tidak tersedia. Silakan login kembali.");
      await request(path, { method, headers: body instanceof FormData ? { "X-CSRF-Token": state.csrf } : { "Content-Type": "application/json", "X-CSRF-Token": state.csrf }, body: body instanceof FormData ? body : JSON.stringify(body), signal: controller.signal });
      $(dialog).close();
      // refresh menu
      menuState.items = null; menuState.last = null; renderMenus();
      $("menu-status").textContent = "Perubahan tersimpan. Memuat ulang daftar…";
    } catch (error) {
      $(message).textContent = error.name === "AbortError" || error instanceof TypeError ? "Koneksi terputus. Status penyimpanan belum dapat dipastikan. Tutup form dan perbarui daftar sebelum mencoba lagi." : error.message;
    } finally {
      clearTimeout(timeout); menuState.busy = false; $("close-menu").disabled = false; $("menu-fields").disabled = false; $("confirm-delete").disabled = false; $("cancel-delete").disabled = false; $("logout").disabled = false; refresh();
    }
  }
  $("menu-form").addEventListener("submit", event => {
    event.preventDefault(); // tombol simpan menu
    if (menuState.busy) return;
    if (menuState.photoPending) { $("menu-form-message").textContent = "Tunggu sampai pratinjau foto selesai dimuat."; return; }
    const nama_menu = $("menu-name").value.trim(), harga = parsePrice($("menu-price").value);
    if (!$("menu-form").reportValidity()) return;
    if (!nama_menu || !Number.isSafeInteger(harga) || harga <= 0 || harga > 999999999) { $("menu-form-message").textContent = "Isi nama dan harga rupiah bulat antara 1–999.999.999."; return; }
    const kode_menu = $("menu-code").value.trim();
    if (menuState.editing === null && !/^[A-Za-z0-9-]{1,20}$/.test(kode_menu)) { $("menu-form-message").textContent = "Kode menu wajib diisi, maksimal 20 huruf, angka, atau tanda hubung."; return; }
    const body = new FormData();
    if (menuState.editing === null) body.append("kode_menu", kode_menu);
    body.append("is_favorit", $("menu-favorite").checked ? "1" : "0");
    body.append("nama_menu", nama_menu); body.append("kategori", $("menu-type").value); body.append("harga", String(harga));
    if (menuState.editing !== null) body.append("id", String(menuState.editing));
    if (menuState.file) body.append("foto", menuState.file);
    if (menuState.editing === null) {
      if (!$("ingredient-box").hidden) {
        $("ingredient-status").textContent = "Simpan atau tutup registrasi bahan sebelum menyimpan menu.";
        return;
      }
      const resep = Array.from($("recipe-rows").rows, row => ({
        inventory_item_id: Number(row.querySelector("select").value),
        jumlah_bahan: row.querySelector("input").valueAsNumber
      }));
      // validasi resep
      if (!resep.length || resep.some(line => !line.inventory_item_id || !Number.isFinite(line.jumlah_bahan) || line.jumlah_bahan <= 0) || new Set(resep.map(line => line.inventory_item_id)).size !== resep.length) {
        $("menu-form-message").textContent = "Pilih minimal satu bahan, isi takaran positif, dan gunakan satu baris per bahan.";
        return;
      }
      body.append("recipes", JSON.stringify(resep));
      mutateMenu(recipeApi.createMenu, body, "menu-dialog", "menu-form-message");
      return;
    }
    mutateMenu(MENU_API.update, menuState.file ? body : Object.fromEntries([...body].map(([key, value]) => [key, ["id", "harga", "is_active", "is_favorit"].includes(key) ? Number(value) : value])), "menu-dialog", "menu-form-message");
  });
  // konfirmasi hapus menu
  $("confirm-delete").addEventListener("click", () => { if (menuState.deleting === null) return;
    if (menuState.permanent) {
      mutateMenu(MENU_API.remove, { id: menuState.deleting }, "delete-dialog", "delete-message", "DELETE");
    } else {
      mutateMenu(MENU_API.update, { id: menuState.deleting, is_active: Number(menuState.nextActive) }, "delete-dialog", "delete-message", "POST");
    } });
  $("cancel-menu").addEventListener("click", () => $("menu-dialog").close());
  $("cancel-delete").addEventListener("click", () => $("delete-dialog").close());
  ["menu-dialog", "delete-dialog"].forEach(id => $(id).addEventListener("cancel", event => { if (menuState.busy || registering) event.preventDefault(); }));
  $("add-menu").addEventListener("click", () => openMenu()); // tambah menu
  $("menu-search").addEventListener("input", renderMenus); $("menu-category").addEventListener("change", renderMenus); // filter kategori
  $("clear-search").addEventListener("click", () => { $("menu-search").value = ""; renderMenus(); $("menu-search").focus(); });
  $("menu-refresh").addEventListener("click", refresh); // perbarui


  updateClock(); setInterval(updateClock, 1000); refresh();
})();
