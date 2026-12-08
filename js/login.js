// LOGIN
const LOGIN_BASE = new URL("../", document.currentScript.src);
const formLogin = document.getElementById("form-login");

if (formLogin) {
  const username = document.getElementById("username");
  const password = document.getElementById("password");
  const tombolMasuk = document.getElementById("login-button");
  const pesan = document.getElementById("login-message");
  const tombolMata = document.getElementById("toggle-password");
  const ikonMata = document.getElementById("password-icon");

  function perbaruiPeran() {
    const peran = formLogin.querySelector('input[name="role"]:checked').value;
    tombolMasuk.textContent = `Masuk sebagai ${peran}`;
  }

  formLogin.querySelectorAll('input[name="role"]').forEach(input => {
    input.addEventListener("change", () => {
      perbaruiPeran();
      pesan.textContent = "";
    });
  });
  perbaruiPeran();

  tombolMata.addEventListener("click", () => {
    const tampilkan = password.type === "password";
    password.type = tampilkan ? "text" : "password";
    ikonMata.classList.toggle("fa-eye", tampilkan);
    ikonMata.classList.toggle("fa-eye-slash", !tampilkan);
    tombolMata.setAttribute("aria-pressed", String(tampilkan));
    tombolMata.setAttribute("aria-label", tampilkan ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
  });

  formLogin.addEventListener("input", () => {
    username.setCustomValidity("");
    pesan.textContent = "";
  });

  formLogin.addEventListener("submit", async event => {
  event.preventDefault();
  if (tombolMasuk.disabled) return;

  if (!username.value.trim()) {
    username.setCustomValidity("Isi nama pengguna terlebih dahulu.");
    username.reportValidity();
    return;
  }

  const peran = formLogin.querySelector('input[name="role"]:checked').value;
  tombolMasuk.disabled = true;
  tombolMasuk.textContent = "Memproses...";
  pesan.textContent = "";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${API_BASE_URL}/auth/login.php`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        username: username.value.trim(),
        password: password.value,
        role: peran
      })
    });

    const hasil = await response.json();

    if (!response.ok || hasil.status !== "success") {
      pesan.textContent = hasil.message || "Login gagal. Silakan coba lagi.";
      return;
    }

    const akun = hasil.data?.user;

    if (!akun || !["admin", "kasir"].includes(akun.role)) {
      pesan.textContent = "Respons akun dari server tidak sesuai.";
      return;
    }

    const wajibGanti = [true, 1, "1"].includes(akun.must_change_password);
    password.value = "";
    window.location.replace(new URL(wajibGanti ? "ganti-sandi-awal.html" : "loading.html", LOGIN_BASE).href);
  } catch (error) {
    pesan.textContent = error.name === "AbortError" ? "Server belum merespons. Coba lagi." : "Tidak dapat memproses respons server. Pastikan backend aktif dan coba lagi.";
  } finally {
    clearTimeout(timeout);
    tombolMasuk.disabled = false;
    perbaruiPeran();
  }
});

}

// Pemulihan dan reset memakai endpoint backend, bukan simulasi.
async function authRequest(path, body) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch(API_BASE_URL+path,{method:body===undefined?'GET':'POST',credentials:'include',cache:'no-store',signal:controller.signal,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    let result;try{result=await response.json();}catch{throw new Error('Respons server bukan JSON.');}
    if(!response.ok||result.status!=='success')throw new Error(result.message||'Permintaan belum berhasil.');return result;
  }catch(error){if(error.name==='AbortError'||error instanceof TypeError)throw new Error('Koneksi terputus. Periksa hasil sebelum mencoba kembali.');throw error;}finally{clearTimeout(timer);}
}
const recovery=document.getElementById('form-pemulihan');
if(recovery){let busy=false;recovery.addEventListener('submit',async event=>{event.preventDefault();if(busy||!recovery.reportValidity())return;busy=true;const button=recovery.querySelector('[type=submit]'),message=document.getElementById('pesan-pemulihan');button.disabled=true;message.textContent='Meminta tautan pemulihan…';try{await authRequest('/auth/forgot-password.php',{email:document.getElementById('email-pemulihan').value.trim()});message.textContent='Jika email terdaftar dan akun aktif, tautan pemulihan akan dikirim. Periksa email dan folder spam.';}catch(error){message.textContent=error.message;}finally{busy=false;button.disabled=false;}});}
const reset=document.getElementById('form-reset');
if(reset){
  const token=new URLSearchParams(location.search).get('token'),message=document.getElementById('pesan-reset'),button=reset.querySelector('[type=submit]');let busy=false,valid=false;button.disabled=true;
  // Token tetap di memori halaman; keluarkan dari address bar agar tidak ikut disalin.
  if(token)history.replaceState(null,'',location.pathname);
  (async()=>{try{if(!token)throw new Error('Tautan reset tidak lengkap. Buka tautan dari email atau minta tautan baru.');await authRequest('/auth/reset-password.php?token='+encodeURIComponent(token));valid=true;button.disabled=false;message.textContent='Masukkan kata sandi baru.';}catch(error){message.textContent=error.message;}})();
  reset.addEventListener('submit',async event=>{event.preventDefault();if(busy||!valid||!reset.reportValidity())return;const password=document.getElementById('sandi-baru').value,confirm_password=document.getElementById('konfirmasi-sandi').value,n=new TextEncoder().encode(password).length;if(n<8||n>72||password!==confirm_password){message.textContent='Sandi harus 8–72 byte dan sama dengan konfirmasi.';return;}busy=true;button.disabled=true;try{await authRequest('/auth/reset-password.php',{token,password,confirm_password});reset.reset();valid=false;message.textContent='Kata sandi berhasil diubah. Silakan kembali ke Login.';const link=document.createElement('a');link.href='login.html';link.textContent='Masuk sekarang';link.className='btn btn-primary mt-3';message.after(link);}catch(error){message.textContent=error.message;}finally{busy=false;button.disabled=!valid;}});
}
