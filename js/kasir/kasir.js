(async () => {
  'use strict';
  const {$,request,session,money,node,flag}=POS; //request API utk akses elemen html n validasi
    // penanda apakah data shift, menu, n pending udah berhasil dimuat dari server
  let shiftFresh=false, menusFresh=false, pendingFresh=false;
    // data utama kasir: daftar menu, isi keranjang, total, shift, transaksi pending, dll
  let menus=[],cart=[],total=0,shift=null,pending=[],busy=false,refreshing=false,timer,category='semua',mode='',current=null,uncertainCheckout=false,stopped=false;
  const dialog=$('pos-dialog'),content=$('dialog-content');
  function message(text){$('pos-message').textContent=text;} //nampilin informasi di halaman kasir
  function locked(){return busy||refreshing||!shiftFresh||!menusFresh||!pendingFresh||!shift?.can_transact||pending.length>0||uncertainCheckout;} //utk nandain data shift, menu, dan transaksi pending
    // ngatur tombol mana yg bisa dipencet sesuai kondisi kasir

  function buttons(){
    $('start-shift').disabled=busy||refreshing||!shiftFresh||!shift?.can_start_shift;
    $('end-shift').disabled=busy||refreshing||!shiftFresh||!pendingFresh||!shift?.has_active_shift||pending.length>0||cart.length>0||uncertainCheckout; 
    $('dialog-submit').disabled=busy;$('dialog-close').disabled=busy;
    dialog.querySelectorAll('.sb-modifier-option,.sb-modifier-x').forEach(b=>b.disabled=busy);
    dialog.querySelectorAll('.sb-pay-control,.sb-pay-x').forEach(b=>b.disabled=busy||b.dataset.fixed==='true');
    document.querySelector('.order-reset').disabled=locked()||!cart.length;
    document.querySelectorAll('.btn-add,.order-ctrl button').forEach(b=>b.disabled=locked()||b.dataset.unavailable==='true');
  }

    // template popup, dipake utk custom menu, pembayaran, struk, dll
  function showDialog(title,submit,onSubmit,closeText='Tutup'){
    dialog.classList.remove('receipt-dialog','modifier-dialog','payment-dialog');$('dialog-close').onclick=()=>{if(!busy)dialog.close();};$('dialog-title').textContent=title;content.replaceChildren();$('dialog-message').textContent='';
    $('dialog-submit').hidden=!submit;$('dialog-submit').textContent=submit||'';$('dialog-submit').onclick=onSubmit;
    $('dialog-close').textContent=closeText;if(!dialog.open)dialog.showModal();buttons();
  }
  
    // bikin label + input di dalam popup
  function field(label,type,id,value='') {const input=node(type==='select'?'select':'input');input.id=id;input.className='form-control';if(type!=='select')input.type=type;input.value=value;const l=node('label',label);l.htmlFor=id;content.append(l,input);return input;}
  $('dialog-close').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    // ngejalanin proses satu2 biar ga dobel klik, errornya ditampilin
  async function action(work){if(busy||refreshing)return;busy=true;buttons();try{await work();}catch(error){(dialog.open?$('dialog-message'):$('pos-message')).textContent=error.message;}finally{busy=false;buttons();}}
    // data pesanan yg dikirim ke be
  function payload(items){return items.map(i=>({menu_id:i.menu_id,qty:i.qty,sugar_level:i.sugar_level,ice_level:i.ice_level,catatan_barista:i.catatan_barista||''}));}
    // cek keranjang ke server, harga n total ngikut jawaban server
  async function validate(candidate){
    const data=await request('/transactions/validate-cart.php',{items:payload(candidate)});
    if(data?.valid!==true||!Array.isArray(data.items)||!Number.isFinite(data.total_harga))throw new Error('Respons validasi keranjang tidak sesuai.');
    cart=data.items;total=data.total_harga;renderCart();
  }
  // nampilin isi keranjang + tombol tambah, kurang, edit
  function renderCart(){const el=document.querySelector('.order-items');el.replaceChildren();
    if(!cart.length)el.append(node('p','Belum ada pesanan. Ketuk menu untuk menambahkan.','order-empty'));
    cart.forEach((item,index)=>{const row=node('div',undefined,'order-item');row.append(node('div',item.nama_menu,'order-item-name'));
      row.append(node('small',[item.sugar_level&&`Gula ${item.sugar_level}`,item.ice_level&&`Es ${item.ice_level}`,item.catatan_barista].filter(Boolean).join(' · ')));
      const bottom=node('div',undefined,'order-item-row'),ctrl=node('div',undefined,'order-ctrl');bottom.append(node('span',money(item.subtotal),'order-item-price'));
      for(const [label,handler] of [['−',()=>changeQty(index,-1)],[String(item.qty),null],['+',()=>changeQty(index,1)],['Edit',()=>editItem(index)]]){const b=node(handler?'button':'span',label,handler?(label==='Edit'?'edit-btn':`qty-btn ${label==='+'?'plus':'minus'}`):'qty');if(handler){b.type='button';b.onclick=handler;}ctrl.append(b);}
      bottom.append(ctrl);row.append(bottom);el.append(row);
    });$('subtotal').textContent=money(total);$('total').textContent=money(total);buttons();
  }
  // nampilin daftar menu (favorit di atas, bisa difilter n dicari)
  function renderMenus(){const grid=$('menu-grid');grid.replaceChildren();const query=$('cariMenu').value.trim().toLowerCase();
    const list=menus.slice().sort((a,b)=>Number(flag(b.is_favorit))-Number(flag(a.is_favorit))||String(a.kode_menu).localeCompare(String(b.kode_menu),undefined,{numeric:true})).filter(m=>(category==='semua'||m.kategori.toLowerCase()===category)&&(`${m.nama_menu} ${m.kode_menu}`).toLowerCase().includes(query));document.querySelector('.list-head-count').textContent=`${list.length} menu`;
    if(!list.length)grid.append(node('p','Tidak ada menu yang cocok.','catalog-empty'));
    // bikin kartu tiap menu: foto, nama, stok, harga, tombol +
    list.forEach(m=>{const col=node('div',undefined,'col'),article=node('article',undefined,'menu-card');const available=flag(m.available)&&flag(m.is_active);
      article.classList.toggle('stock-unavailable',menusFresh&&!available);
      const photoURL = POS.imageURL(m.foto);
      const placeholder = () => node('div', 'Tanpa foto', 'menu-placeholder');
      if (photoURL) {
        const img = node('img');
        img.alt = m.nama_menu;
        img.loading = 'lazy';
        img.addEventListener('error', () => img.replaceWith(placeholder()), { once: true });
        img.src = photoURL;
        article.append(img);
      } else {
        article.append(placeholder());
      }

      const body = node('div', undefined, 'menu-card-body');
      let detail = m.kategori;
      if (menusFresh && available) {
        if (m.kategori === 'Bakery') detail += ' · Stok ' + m.max_qty + ' pcs';
        else if (m.status_bahan === 'modifier_required') detail += ' · Atur gula/es';
      }
      body.append(node('h3', m.nama_menu, 'menu-name'), node('p', detail, 'menu-meta'));
      const foot=node('div',undefined,'menu-foot'),add=node('button','+','btn-add');add.type='button';add.setAttribute('aria-label','Tambah '+m.nama_menu);add.dataset.unavailable=String(!available);add.onclick=()=>addMenu(m);
      foot.append(node('span',money(m.harga),'menu-price'),add);body.append(foot);article.append(body);col.append(article);grid.append(col);
    });buttons();
  }
  // cek apakah menu ini minuman yg bisa atur gula n es
  function drinkOptions(menu) {
    return ['coffee','non-coffee'].includes(String(menu?.kategori || '').trim().toLowerCase())
      && flag(menu.allow_sugar_modifier ?? true) && flag(menu.allow_ice_modifier ?? true);
  }
    // tambah menu ke keranjang, kalo minuman pilih gula/es dulu
  function addMenu(menu){if(locked())return;const item={menu_id:menu.id,qty:1,sugar_level:drinkOptions(menu)?'normal':null,ice_level:drinkOptions(menu)?'normal':null,catatan_barista:''};
    if(drinkOptions(menu)){editItem(null,item,menu.nama_menu);return;}
    // menu yg sama digabung, jmlnya aja yg nambah
    action(async()=>{const candidate=structuredClone(cart),same=candidate.find(i=>i.menu_id===item.menu_id&&i.sugar_level===item.sugar_level&&i.ice_level===item.ice_level&&!i.catatan_barista);if(same)same.qty++;else candidate.push(item);await validate(candidate);message('Keranjang diperiksa oleh server.');});
  }
    // ubah jml item, kalo jadi 0 otomatis kehapus
  function changeQty(index,delta){if(locked())return;action(async()=>{const c=structuredClone(cart);c[index].qty+=delta;await validate(c.filter(i=>i.qty>0));});}
    // popup custom pesanan (index null = item baru)
  function editItem(index,draft=null,name='') {
    if(locked())return;
    const item=draft||cart[index];
    if(!item)return;
    mode='modifier';
    // menu tanpa pilihan gula/es (misal bakery) cuma atur jml n catatan
    if(!drinkOptions(menus.find(menu => String(menu.id) === String(item.menu_id)))){
      showDialog('Custom '+(name||item.nama_menu),'Simpan',()=>action(async()=>{
        const next={...item,sugar_level:null,ice_level:null,qty:Number($('item-qty').value),catatan_barista:$('item-note').value.trim()};
        if(!Number.isInteger(next.qty)||next.qty<1||next.qty>999)throw new Error('Jumlah harus 1–999.');
        const c=structuredClone(cart);if(index===null)c.push(next);else c[index]=next;await validate(c);dialog.close();
      }));
      const qty=field('Jumlah','number','item-qty',item.qty);qty.min=1;qty.max=999;
      const note=field('Catatan pesanan (opsional)','text','item-note',item.catatan_barista||'');note.maxLength=64;
      return;
    }
    // sesuai desain Figma: pilihan gula n es aja, jml n catatan lama ga diubah
    const values=['no','less','normal'];
    const selected={sugar_level:values.includes(item.sugar_level)?item.sugar_level:'normal',ice_level:values.includes(item.ice_level)?item.ice_level:'normal'};
    showDialog('Catatan Khusus Untuk Barista','Simpan & kembali',()=>action(async()=>{
      const next={...item,...selected};
      const c=structuredClone(cart);if(index===null)c.push(next);else c[index]=next;
      await validate(c);dialog.close();
    }),'Batal');
    dialog.classList.add('modifier-dialog');
    const close=node('button','×','sb-modifier-x');close.type='button';close.setAttribute('aria-label','Tutup catatan menu');
    close.onclick=()=>{if(!busy)dialog.close();};content.append(close);
    const options=node('div',undefined,'sb-modifier-options');
    for(const [key,groupName,suffix] of [['sugar_level','Pilihan gula','Sugar'],['ice_level','Pilihan es','Ice']]){
      const row=node('div',undefined,'sb-modifier-row');row.setAttribute('role','group');row.setAttribute('aria-label',groupName);
      for(const [value,label] of [['no','No'],['less','Less'],['normal','Normal']]){
        const btn=node('button',label+' '+suffix,'sb-modifier-option');btn.type='button';
        btn.dataset.value=value;btn.setAttribute('aria-pressed',String(selected[key]===value));
        btn.onclick=()=>{if(busy)return;selected[key]=value;row.querySelectorAll('.sb-modifier-option').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===value)));};
        row.append(btn);
      }
      options.append(row);
    }
    content.append(options);buttons();
    options.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
    // nampilin status shift + tombol lanjutin transaksi pending
  function renderShift(){const el=document.querySelector('.shift-pill');el.textContent=!shiftFresh?'Status shift belum terverifikasi':shift?.has_active_shift?`Shift aktif · ${shift.shift.tanggal} ${shift.shift.jam_mulai}`:shift?.outlet_has_active_shift?`Bertugas: ${shift.active_cashier?.name||'kasir lain'}`:'Belum memulai shift';
    const list=$('pending-list');list.replaceChildren();pending.filter(t=>shift?.can_transact && Number(t.shift_id)===Number(shift.shift?.id)).forEach(t=>{const b=node('button',`Lanjutkan ${t.no_pesanan} · ${money(t.total_harga)}`,'btn btn-outline-primary btn-sm');b.onclick=()=>openPending(t.id);b.disabled=busy;list.append(b);});buttons();
  }
    // ambil semua transaksi yg belum dibayar (per halaman sampe habis)
  async function pendingTransactions(){let rows=[],page=1,pages=1;do {const d=await request(`/transactions/index.php?status=menunggu_pembayaran&per_page=100&page=${page}`);if(!Array.isArray(d.transactions)||!d.pagination)throw new Error('Daftar transaksi tidak sesuai.');rows.push(...d.transactions);pages=d.pagination.total_pages;page++;}while(page<=pages);return rows;}
    // muat data shift, menu, n pending barengan, lalu tampilin
  async function refreshData(){
    await session('kasir');
    // allSettled: kalo satu gagal, yg lain tetep diproses
    const [sr,mr,pr]=await Promise.allSettled([request('/shifts/current.php'),request('/menus/index.php'),pendingTransactions()]);
    const errors=[];
    shiftFresh=sr.status==='fulfilled' && typeof sr.value?.can_transact==='boolean';
    if(shiftFresh) shift=sr.value; else errors.push('Status shift gagal dimuat: '+(sr.reason?.message||'format tidak sesuai'));
    menusFresh=mr.status==='fulfilled' && Array.isArray(mr.value?.menus);
    if(menusFresh) menus=mr.value.menus; else errors.push('Menu gagal dimuat: '+(mr.reason?.message||'format tidak sesuai'));
    pendingFresh=pr.status==='fulfilled';
    if(pendingFresh) pending=pr.value.filter(t=>Number(t.shift_id)===Number(shift?.shift?.id)); else errors.push('Transaksi pending gagal dimuat: '+pr.reason?.message);
    renderShift();renderMenus();
    // pesan status utk kasir
    if(errors.length) message(errors.join(' | ')+' — Klik Perbarui.');
    else if(uncertainCheckout) message(pending.length?'Periksa transaksi pending sebelum melanjutkan.':'Hasil checkout belum pasti. Periksa riwayat sebelum memuat ulang.');
    else if(pending.length) message('Shift aktif. Selesaikan atau batalkan transaksi pending terlebih dahulu.');
    else if(shift.can_transact){const count=menus.filter(m=>flag(m.available)&&flag(m.is_active)).length;message(`Shift aktif · ${count}/${menus.length} menu tersedia. Ketersediaan mengikuti stok dan SOP.`);}
    else message(shift.can_start_shift?'Klik Mulai shift untuk menerima pesanan.':'Kasir lain masih memiliki shift aktif.');
  }
  // auto refresh tiap 5 detik, ditunda kalo lagi sibuk atau popup kebuka
  async function refresh(){clearTimeout(timer);if(document.hidden||stopped)return;if(refreshing||busy||dialog.open){timer=setTimeout(refresh,1000);return;}refreshing=true;buttons();
    try{await refreshData();}catch(error){shiftFresh=menusFresh=pendingFresh=false;renderShift();renderMenus();if(!POS.user)POS.fatal(error);else message(error.message+' Data belum terverifikasi.');}
    finally{refreshing=false;buttons();if(!stopped&&!document.hidden)timer=setTimeout(refresh,5000);}
  }
  // tombol mulai shift
  $('start-shift').onclick=()=>action(async()=>{try{shift=await request('/shifts/current.php',{});shiftFresh=true;renderShift();await refreshData();}catch(error){shiftFresh=false;renderShift();setTimeout(refresh,0);throw error;}});
  $('end-shift').onclick=()=>{showDialog('Akhiri shift?','Akhiri shift',()=>action(async()=>{try{const d=await request('/shifts/end.php',{});shift={...d,can_start_shift:true,outlet_has_active_shift:false};shiftFresh=true;renderShift();dialog.close();await refreshData();message('Shift selesai. Omzet '+money(d.summary.total_sales));}catch(error){shiftFresh=false;renderShift();throw error;}finally{setTimeout(refresh,0);}}));content.append(node('p','Pastikan semua transaksi sudah dibayar atau dibatalkan. Logout sendiri tidak mengakhiri shift.'));};
  // tombol kosongin keranjang
  document.querySelector('.order-reset').onclick=()=>{if(locked())return;action(async()=>validate([]));};
  // tombol bayar: pilih metode dulu sebelum transaksi dibuat
  $('btnBayar').onclick=()=>{if(locked()||!cart.length)return;showPayment(null);};
  // buka lagi transaksi pending
  async function openPending(id){if(busy)return;await action(async()=>{const d=await request('/transactions/detail.php?transaction_id='+encodeURIComponent(id));current=d.transaction;if(current.status==='lunas')showReceipt(current);else if(current.status==='menunggu_pembayaran')showPayment(current);else {message('Transaksi sudah dibatalkan.');setTimeout(refresh,0);}});}
  // popup pembayaran QRIS / tunai (t null = pesanan baru)
  function showPayment(t,initialCash=''){
    if(t){current=t;cart=[];total=0;renderCart();}
    mode=t?'payment':'checkout';
    const bill=Number(t?t.total_harga:total);let method=t?t.metode_bayar:'QRIS',cash=String(initialCash);
    // proses bayar: bikin transaksi (checkout) kalo belum ada, lalu konfirmasi
    const submit=()=>action(async()=>{
      const received=Number(cash);
      if(method==='Tunai'&&(!cash||!Number.isSafeInteger(received)||received<bill))throw new Error('Uang diterima harus cukup dan berupa rupiah bulat.');
      let transaction=t;
      if(!transaction){
        try {
          const data=await request('/transactions/checkout.php',{metode_bayar:method,items:payload(cart)});
          if(!data?.transaction?.id){const e=new Error('Nomor transaksi belum diterima. Periksa transaksi pending.');e.uncertain=true;throw e;}
          transaction=data.transaction;current=transaction;cart=[];total=0;pending.push(transaction);renderCart();renderShift();
        // kalo hasil checkout ga jelas, kunci kasir biar ga kebikin dobel
        }catch(error){if(error.uncertain){uncertainCheckout=true;dialog.close();message(error.message+' Gunakan Perbarui untuk mencari transaksi pending; jangan checkout ulang.');setTimeout(refresh,0);}throw error;}
        // metode bayar dikunci setelah pesanan dibuat di server
        showPayment(transaction,cash);
        if(Number(transaction.total_harga)!==bill)throw new Error('Total berubah. Periksa tagihan sebelum mengonfirmasi pembayaran.');
      }
      await confirmPayment(transaction,received);
    });
    showDialog('Pilih Pembayaran','Lanjutkan',submit,'Batal');dialog.classList.add('payment-dialog');
    const x=node('button','×','sb-pay-x');x.type='button';x.setAttribute('aria-label','Tutup pembayaran');x.onclick=()=>{if(!busy)dialog.close();};
    content.append(x,node('p',t?`Pesanan #${t.no_pesanan} · Metode tersimpan`:'Pesanan baru · Pilih QRIS atau Tunai','sb-pay-sub'));
    const totalBox=node('div',undefined,'pay-total');totalBox.append(node('p','Total pembayaran','pay-total-label'),node('p',money(bill),'pay-total-amount'));content.append(totalBox);
    const tabs=node('div',undefined,'pay-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Metode pembayaran');
    const pane=node('div',undefined,'pay-pane');
    const tabButtons=[];
    for(const [value,label] of [['QRIS','QRIS'],['Tunai','Tunai (Cash)']]){const b=node('button',label,'pay-tab sb-pay-control');b.type='button';b.dataset.fixed=String(!!t&&value!==method);b.onclick=()=>{if(busy||t)return;method=value;renderPane();};tabs.append(b);tabButtons.push([value,b]);}
    content.append(tabs,pane);
      // ganti isi popup sesuai metode yg dipilih
    function renderPane(){
      $('dialog-message').textContent='';pane.replaceChildren();
      tabButtons.forEach(([value,b])=>{b.classList.toggle('active',value===method);b.setAttribute('aria-pressed',String(value===method));});
      $('dialog-submit').textContent=method==='QRIS'?'Simulasikan pembayaran berhasil':'Selesaikan Pembayaran Tunai';
      if(method==='QRIS'){
        const box=node('div',undefined,'qr-box'),img=node('img');img.src='../assets/img/qris-demo.svg';img.alt='QR demo Sudut Biru, bukan untuk pembayaran nyata';box.append(img);
        pane.append(box,node('p','SUDUT BIRU','qr-name'),node('p','Menunggu pembayaran','qr-status'),node('p','Pindai dengan aplikasi pembayaran pilihanmu.','qr-hint'),node('p','QR DEMO · BUKAN UNTUK PEMBAYARAN SUNGGUHAN','qr-demo'));
      }else{
        const label=node('label','Uang Diterima Pelanggan','cash-label');label.htmlFor='cash-received';
        const wrap=node('div',undefined,'cash-input'),input=node('input');input.id='cash-received';input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder='0';input.className='sb-pay-control';wrap.append(node('span','Rp'),input);
        // tombol nominal cepat: uang pas n pecahan bulat
        const quick=node('div',undefined,'cash-quick');const rounded=Math.ceil(bill/10000)*10000;const second=rounded>bill?rounded:bill+10000;const third=Math.ceil((second+1)/50000)*50000;
        const choices=[];for(const amount of [bill,second,third]){const b=node('button',amount===bill?'Uang Pas ('+money(bill)+')':money(amount),'sb-pay-control');b.type='button';b.onclick=()=>{cash=String(amount);update();};quick.append(b);choices.push([amount,b]);}
        const change=node('div',undefined,'change-box'),changeLabel=node('p','Kembalian Pelanggan','change-label'),changeAmount=node('p','Rp 0','change-amount');change.append(changeLabel,changeAmount);
        const summary=node('div',undefined,'pay-summary');function pair(label,value,cls=''){const row=node('div'),v=node('b',value,cls);row.append(node('span',label),v);summary.append(row);return v;}
        pair('Total Tagihan',money(bill));const receivedValue=pair('Tunai Diterima','Rp 0','biru'),changeValue=pair('Kembalian','Rp 0','hijau');pair('Metode & Kasir','Tunai · '+(t?.cashier?.name||POS.user?.name||'Kasir'),'abu');
        // hitung kembalian / uang kurang tiap nominal berubah
        function update(){const amount=Number(cash),valid=Number.isSafeInteger(amount)&&amount>=0,ok=valid&&amount>=bill;input.value=cash&&valid?amount.toLocaleString('id-ID'):'';change.classList.toggle('kurang',!!cash&&!ok);changeLabel.textContent=cash&&!ok?'Uang kurang':'Kembalian Pelanggan';changeAmount.textContent=money(valid?Math.abs(amount-bill)*(cash?1:0):0);receivedValue.textContent=money(valid?amount:0);changeValue.textContent=money(ok?amount-bill:0);choices.forEach(([v,b])=>{b.classList.toggle('selected',!!cash&&amount===v);b.setAttribute('aria-pressed',String(!!cash&&amount===v));});$('dialog-message').textContent='';}
        input.oninput=()=>{cash=input.value.replace(/[^0-9]/g,'');if(cash&&!Number.isSafeInteger(Number(cash)))cash='';update();};pane.append(label,wrap,quick,change,summary);update();
      }
      buttons();
    }
    // transaksi pending ga bisa ganti metode, harus dibatalin dulu
    $('dialog-close').onclick=()=>{if(busy)return;if(!t){dialog.close();return;}showDialog('Batalkan '+t.no_pesanan+'?','Ya, batalkan',()=>action(async()=>{await request('/transactions/cancel.php',{transaction_id:t.id});pending=pending.filter(p=>p.id!==t.id);uncertainCheckout=false;dialog.close();message('Transaksi dibatalkan.');setTimeout(refresh,0);}), 'Kembali');$('dialog-close').onclick=()=>{if(!busy)showPayment(t,cash);};content.append(node('p','Transaksi belum dibayar. Pembatalan tidak mengurangi stok.'));};
    renderPane();
  }
  // konfirmasi pembayaran ke server lalu tampilin struk
  async function confirmPayment(t,received){
    const body={transaction_id:t.id};if(t.metode_bayar==='Tunai'){body.uang_diterima=received;if(!Number.isSafeInteger(received)||received<t.total_harga)throw new Error('Uang diterima harus cukup dan berupa rupiah bulat.');}
    try {const result=await request('/transactions/confirm-payment.php',body);if(result?.transaction?.status!=='lunas')throw new Error('Status pembayaran belum lunas.');pending=pending.filter(p=>p.id!==t.id);uncertainCheckout=false;
      try {const detail=await request('/transactions/detail.php?transaction_id='+t.id);showReceipt(detail.transaction);}catch(error){showPaidWithoutReceipt(t.id,error);}
      setTimeout(refresh,0);
    // kalo hasilnya ga jelas, cek ulang statusnya biar ga bayar dobel
    }catch(error){if(error.uncertain){try{const d=await request('/transactions/detail.php?transaction_id='+t.id);if(d.transaction.status==='lunas'){pending=pending.filter(p=>p.id!==t.id);uncertainCheckout=false;showReceipt(d.transaction);setTimeout(refresh,0);return;}}catch{}}
      throw error;}
  }
    // udah lunas tapi struk gagal dimuat
  function showPaidWithoutReceipt(id,error){showDialog('Pembayaran sudah lunas','Muat struk',()=>action(async()=>{const d=await request('/transactions/detail.php?transaction_id='+id);showReceipt(d.transaction);}));content.append(node('p','Jangan bayar ulang. Struk belum termuat: '+error.message));}
  function renderReceipt(t,target){
    const card=node('div',undefined,'sb-receipt');
    const logo=node('img',undefined,'sb-receipt-logo');logo.src='../assets/img/Logo%20plate.svg';logo.alt='Sudut Biru';
    card.append(logo,node('p',t.outlet||'Pondok Labu','sb-receipt-address'));
    const meta=node('div',undefined,'sb-receipt-meta');
    function pair(parent,label,value){const row=node('div',undefined,'sb-receipt-pair');row.append(node('span',label),node('strong',value));parent.append(row);}
    pair(meta,'Transaksi',t.no_pesanan||'—');pair(meta,'Tanggal',t.paid_at||t.created_at||'—');pair(meta,'Kasir',t.cashier?.name||'—');card.append(meta);
    const table=node('table',undefined,'sb-receipt-table');const head=table.createTHead().insertRow();for(const label of ['ITEM','QTY','HARGA SATUAN'])head.append(node('th',label));
    const body=table.createTBody();for(const item of t.items||[]){const row=body.insertRow();const name=row.insertCell();name.textContent=item.nama_menu;const labels={normal:'100%',less:'60%',no:'0%'};const extras=[item.sugar_level&&'Gula '+labels[item.sugar_level],item.ice_level&&'Es '+labels[item.ice_level],item.catatan_barista].filter(Boolean);if(extras.length)name.append(node('small',extras.join(' · ')));row.insertCell().textContent=item.qty;row.insertCell().textContent=money(item.harga_satuan);}
    card.append(table);const totals=node('div',undefined,'sb-receipt-totals');pair(totals,'TOTAL',money(t.total_harga));card.append(totals);
    if(t.metode_bayar==='Tunai'){const cash=node('div',undefined,'sb-receipt-meta');pair(cash,'Uang diterima',money(t.uang_diterima));pair(cash,'Kembalian',money(t.kembalian));card.append(cash);}
    card.append(node('p',`${t.metode_bayar} · LUNAS | Pajak sudah termasuk harga`,'sb-receipt-status'),node('p','Terima kasih telah singgah.','sb-receipt-thanks'),node('p','Temukan Sudut Tenangmu','sb-receipt-address'));target.replaceChildren(card);return logo;
  }
    // cetak struk (cuma yg lunas)
  async function printStyledReceipt(t){if(t.status!=='lunas'||!flag(t.can_print_receipt))return;const area=$('print-receipt');const logo=renderReceipt(t,area);try{await logo.decode();}catch{}document.body.classList.add('printing-receipt');area.hidden=false;try{window.print();}finally{area.hidden=true;document.body.classList.remove('printing-receipt');}}
  function showReceipt(t){if(t.status!=='lunas')throw new Error('Struk hanya tersedia untuk transaksi lunas.');if(uncertainCheckout){cart=[];total=0;renderCart();uncertainCheckout=false;}mode='receipt';showDialog(`Pembayaran ${t.metode_bayar==='QRIS'?'QRIS':'tunai'} berhasil`,flag(t.can_print_receipt)?'Cetak struk':null,()=>printStyledReceipt(t),'+ Pesanan baru');dialog.classList.add('receipt-dialog');
  const tutupStruk = document.createElement('button');tutupStruk.type='button';tutupStruk.className='sb-receipt-close';tutupStruk.textContent='×';tutupStruk.setAttribute('aria-label','Tutup struk');tutupStruk.onclick=()=>{if(!busy)dialog.close();};content.append(tutupStruk);
  content.append(node('p','Transaksi tersimpan. Struk siap dicetak.','sb-receipt-sub'));const wrap=node('div');content.append(wrap);renderReceipt(t,wrap);}
    // pencarian n filter kategori menu
  $('cariMenu').oninput=renderMenus;document.querySelector('.search-clear').onclick=()=>{$('cariMenu').value='';renderMenus();};
  document.querySelectorAll('.filter-btn').forEach(b=>b.onclick=()=>{category=b.dataset.kategori;document.querySelectorAll('.filter-btn').forEach(x=>x.classList.toggle('active',x===b));renderMenus();});
  $('refresh-pos').onclick=refresh;$('btn-halo').onclick = () => message('Halo dosen!');document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)refresh();});
    // stop auto refresh kalo halaman ditutup
  window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);});
  renderCart();await refresh();
})();
