(() => {
"use strict";
const { $, request, session, node } = POS;
let busy=false, refreshing=false, stopped=false, timer, editing=null, resetTarget=null, statusTarget=null;
const isActive = value => [true,1,"1"].includes(value);
function validPassword(value) { const n=new TextEncoder().encode(value).length; return n>=8 && n<=72 && !value.includes("\0"); }

function openEdit(staff=null) {
  if(busy)return; editing=staff; $("staff-form").reset(); $("staff-form-message").textContent="";
  $("staff-title").textContent=staff?"Edit kasir":"Tambah kasir"; $("staff-description").textContent=staff?"Perbarui identitas kasir.":"Kasir baru wajib mengganti sandi awal saat login.";
  for(const [id,key] of [["staff-name","name"],["staff-username","username"],["staff-email","email"]])$(id).value=staff?.[key]||"";
  $("password-field").hidden=!!staff; $("staff-password").required=!staff; $("staff-dialog").showModal();
}

function openReset(staff) {
  resetTarget=staff; $("reset-password").value=""; $("reset-confirm").value=""; $("reset-message").textContent="";
  $("reset-description").textContent=`Tetapkan sandi sementara untuk ${staff.name}. Sesi lama dinonaktifkan; kasir wajib mengganti sandi saat login berikutnya. Ini tidak mengirim email.`;
  $("reset-dialog").showModal();
}

function openStatus(staff) {
  if(busy||refreshing)return; statusTarget={id:staff.id,active:isActive(staff.is_active)}; // aktif/nonaktifkan akun kasir
  const action=statusTarget.active?"Nonaktifkan":"Aktifkan";
  $("status-title").textContent=`${action} akun?`; $("status-description").textContent=`${action} akun ${staff.name}?`;
  $("status-impact").textContent=statusTarget.active?"Kasir tidak akan bisa masuk ke POS Kasir sampai akun diaktifkan kembali.":"Kasir dapat masuk kembali ke POS Kasir menggunakan akun ini.";
  $("status-confirm").textContent=action; $("status-confirm").classList.toggle("is-activate",!statusTarget.active); $("status-message").textContent="";
  $("status-dialog").showModal(); $("status-cancel").focus();
}

async function mutation(work,messageId) {
  if(busy||refreshing)return; busy=true; document.querySelectorAll("dialog button,dialog fieldset").forEach(el=>el.disabled=true); $(messageId).textContent="Memproses…";
  try { await session("admin"); await work(); }
  catch(error) { $(messageId).textContent=error.message; }
  finally { busy=false; document.querySelectorAll("dialog button,dialog fieldset").forEach(el=>el.disabled=false); refresh(); }
}

function render(rows) {
  $("staff-rows").replaceChildren(); // tabel daftar kasir
  if(!rows.length){const cell=$("staff-rows").insertRow().insertCell();cell.colSpan=5;cell.textContent="Belum ada akun kasir.";return;}
  for(const staff of rows) { //kasir satu baris
    const row=$("staff-rows").insertRow(); [staff.username,staff.name,"Kasir",staff.is_active?"Aktif":"Nonaktif"].forEach(value=>row.insertCell().textContent=value);
    const actions=row.insertCell();
    for(const [label,handler] of [["Edit",()=>openEdit(staff)],[staff.is_active?"Nonaktifkan":"Aktifkan",()=>openStatus(staff)]]) { // edit kasir
      const style=label==="Edit"?"staff-edit":label==="Nonaktifkan"?"staff-delete":"staff-activate";
      const button=node("button",label,`staff-action-btn ${style}`); button.type="button"; button.onclick=()=>{if(!busy)handler();}; actions.append(button);
    }
  }
}

async function refresh() {
  clearTimeout(timer); if(stopped||document.hidden)return;
  if(busy||refreshing||$("status-dialog").open){timer=setTimeout(refresh,1000);return;}
  refreshing=true;
  try {
    await session("admin"); const data=await request("/staff/index.php"); if(!Array.isArray(data.staff))throw new Error("Format daftar staf tidak sesuai."); // ngambil data dari backend
    render(data.staff.map(staff=>({...staff,is_active:isActive(staff.is_active)}))); $("staff-message").textContent="Daftar kasir diperbarui dari backend.";
  } catch(error) {
    if(!POS.user)POS.fatal(error);else $("staff-message").textContent=`${error.message} Data belum diperbarui.`;
  } finally { refreshing=false; if(!stopped&&!document.hidden)timer=setTimeout(refresh,5000); }
}

$("add-staff").onclick=()=>openEdit(); $("cancel-staff").onclick=()=>$("staff-dialog").close(); $("cancel-reset").onclick=()=>$("reset-dialog").close(); // tambah kasir
$("status-cancel").onclick=()=>{if(!busy)$("status-dialog").close();};
for(const id of ["staff-dialog","reset-dialog","status-dialog"])$(id).addEventListener("cancel",event=>{if(busy)event.preventDefault();});
$("staff-dialog").addEventListener("close",()=>$("staff-form").reset()); 
$("reset-dialog").addEventListener("close",()=>{$("reset-password").value="";$("reset-confirm").value="";resetTarget=null;});
$("status-dialog").addEventListener("close",()=>{statusTarget=null;});

$("staff-form").onsubmit=event=>{ // simpan form kasir
  event.preventDefault(); if(!$("staff-form").reportValidity())return;
  const body={name:$("staff-name").value.trim(),username:$("staff-username").value.trim(),email:$("staff-email").value.trim()};
  if(!body.name){$("staff-form-message").textContent="Nama wajib diisi.";return;}
  if(editing)body.id=editing.id;else{body.password=$("staff-password").value;if(!validPassword(body.password)){$("staff-form-message").textContent="Sandi sementara harus 8–72 byte.";return;}}
  const endpoint=editing?"/staff/update.php":"/staff/index.php";
  mutation(async()=>{await request(endpoint,body);$("staff-dialog").close();},"staff-form-message");
};

$("confirm-reset").onclick=()=>{
  if(!resetTarget)return;const password=$("reset-password").value,confirmation=$("reset-confirm").value;
  if(!validPassword(password)||password!==confirmation){$("reset-message").textContent="Sandi harus 8–72 byte dan sama dengan konfirmasi.";return;}
  const id=resetTarget.id;mutation(async()=>{await request("/staff/reset-password.php",{id,password,confirm_password:confirmation});$("reset-dialog").close();},"reset-message");
};

$("status-confirm").onclick=()=>{ // konfirmasi popup aktif/nonaktifkan akun kasir
  if(!statusTarget||busy||refreshing)return;const target={...statusTarget};
  mutation(async()=>{await request("/staff/status.php",{id:target.id,is_active:!target.active});$("status-dialog").close();$("staff-message").textContent="Status akun diperbarui.";},"status-message");
};

$("refresh-staff").onclick=refresh;
document.addEventListener("visibilitychange",()=>{clearTimeout(timer);if(!document.hidden)refresh();});
window.addEventListener("pagehide",()=>{stopped=true;clearTimeout(timer);});
refresh();
})();