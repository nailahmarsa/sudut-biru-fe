// Shared transport for cashier and staff. Passwords and session tokens are never persisted.
window.POS = (() => {
  const base = new URL('../', document.currentScript.src);
  const $ = id => document.getElementById(id);
  let csrf = '', user = null, logoutBusy = false;
  const money = value => new Intl.NumberFormat('id-ID', { style:'currency', currency:'IDR', maximumFractionDigits:0 }).format(value);
  const go = path => location.replace(new URL(path, base));
  const flag = value => [true, 1, '1'].includes(value);
  function conceal() { if ($('workspace')) $('workspace').hidden=true; if ($('admin-app')) $('admin-app').hidden=true; if ($('session-panel')) $('session-panel').hidden=false; }
  async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(API_BASE_URL + path, {method, credentials:'include', cache:'no-store', signal:controller.signal,
        headers:body === undefined ? {} : {'Content-Type':'application/json','X-CSRF-Token':csrf}, ...(body === undefined ? {} : {body:JSON.stringify(body)})});
      let result; try { result=await response.json(); } catch { const error=new Error(method==='GET'?'Respons server bukan JSON. Periksa backend dan URL API.':'Respons server tidak terbaca. Hasil penyimpanan belum pasti; periksa data sebelum mengulang.'); error.uncertain=method!=='GET'; throw error; }
      if(response.status===401) { conceal(); go('login.html'); }
      if(!response.ok || result.status!=='success') { const error=new Error(result.message||'Permintaan gagal.'); error.status=response.status; error.data=result.data; error.uncertain=method!=='GET'&&response.status>=500; throw error; }
      return result.data;
    } catch(error) {
      if(error.name==='AbortError'||error instanceof TypeError) { const e=new Error(method==='GET'?'Koneksi terputus. Coba Perbarui.':'Hasil permintaan belum dapat dipastikan. Periksa data sebelum mengulang.'); e.uncertain=method!=='GET'; throw e; }
      throw error;
    } finally {clearTimeout(timeout);}
  }
  async function session(role) {
    const data=await request('/auth/check-session.php');
    if(!data?.user || data.user.role!==role) {conceal();throw new Error(`Halaman ini hanya untuk ${role}. Login menggunakan akun yang sesuai.`);}
    if(flag(data.user.must_change_password)) {conceal();go('ganti-sandi-awal.html');throw new Error('Ganti kata sandi awal terlebih dahulu.');}
    user=data.user;csrf=data.csrf_token;
    if(!csrf) throw new Error('Token sesi tidak tersedia. Login kembali.');
    const name=$('nama-pengguna')||$('admin-name'); if(name)name.textContent=user.name||user.username;
    if($('session-panel'))$('session-panel').hidden=true;
    if($('workspace'))$('workspace').hidden=false;if($('admin-app'))$('admin-app').hidden=false;
    return user;
  }
  function fatal(error) {conceal();const el=$('session-status')||$('session-message');if(el)el.textContent=error.message;const retry=$('retry-session');if(retry)retry.hidden=false;}
  function clock() { const value=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());document.querySelectorAll('.topbar-date,#today-text').forEach(el=>el.textContent=value); }
  function imageURL(path) {if(!path)return '';try{const u=new URL(path,API_BASE_URL.replace(/\/api\/?$/,'')+'/');return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}}
  function node(tag,text,className='') {const el=document.createElement(tag);if(text!==undefined)el.textContent=text;el.className=className;return el;}
  function receipt(t,container) {
    container.replaceChildren(node('h3','Sudut Biru / '+(t.outlet||'Pondok Labu')),node('p',t.no_pesanan),node('p',`${t.paid_at||t.created_at||''} · ${t.cashier?.name||'—'}`));
    for(const item of t.items||[]) {container.append(node('p',`${item.nama_menu} × ${item.qty} — ${money(item.subtotal)}`));if(item.sugar_level||item.ice_level)container.append(node('small',`Gula: ${item.sugar_level||'—'} · Es: ${item.ice_level||'—'}`));if(item.catatan_barista)container.append(node('p',item.catatan_barista));}
    container.append(node('hr'),node('strong','Total '+money(t.total_harga)),node('p',`${t.metode_bayar} · ${t.status}`));
    if(t.metode_bayar==='Tunai')container.append(node('p',`Diterima ${money(t.uang_diterima)} · Kembalian ${money(t.kembalian)}`));
  }
  function printReceipt(t) {if(!t.can_print_receipt||t.status!=='lunas')throw new Error('Struk hanya untuk transaksi lunas.');const area=$('print-receipt');receipt(t,area);document.body.classList.add('printing-receipt');area.hidden=false;window.print();document.body.classList.remove('printing-receipt');area.hidden=true;}
  $('logout')?.addEventListener('click',async event=>{event.preventDefault();if(logoutBusy)return;logoutBusy=true;try{const d=await request('/auth/check-session.php');csrf=d.csrf_token;await request('/auth/logout.php',{});conceal();go('login.html');}catch(error){alert('Keluar belum berhasil: '+error.message);}finally{logoutBusy=false;}});
  $('retry-session')?.addEventListener('click',()=>location.reload());
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  clock();setInterval(clock,30000);
  return {$,request,session,fatal,flag,money,node,imageURL,receipt,printReceipt,get user(){return user;}};
})();
