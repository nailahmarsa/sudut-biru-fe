(() => {
"use strict";
const {$,request,session,flag,fatal}=POS;let loading=false;

async function loadProfile(){
  if(loading)return;loading=true;
  $("profile-card").setAttribute("aria-busy","true");$("profile-status").textContent="Memuat akun…";$("profile-role").textContent="—";
  for(const id of ["profile-name","profile-username","profile-email"])$(id).value="";
  try{
    const user=await session("admin"),result=await request("/auth/profile.php"),profile=result?.user;
    if(!profile||Number(profile.id)!==Number(user.id)||profile.role!=="admin"||!["name","username","email"].every(key=>typeof profile[key]==="string"))throw new Error("Data profil tidak sesuai dengan akun Admin.");
    if(flag(profile.must_change_password)){location.replace("../ganti-sandi-awal.html");return;}
    if(!flag(profile.is_active))throw new Error("Akun tidak aktif.");
    $("profile-name").value=profile.name;$("profile-username").value=profile.username;$("profile-email").value=profile.email;
    $("profile-role").textContent="Administrator";$("admin-name").textContent=profile.name||profile.username;$("profile-status").textContent="● Akun aktif";
  }catch(error){fatal(error);}
  finally{loading=false;$("profile-card").setAttribute("aria-busy","false");}
}

document.addEventListener("visibilitychange",()=>{if(!document.hidden)loadProfile();});
loadProfile();
})();