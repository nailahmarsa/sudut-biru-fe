(async () => {
  'use strict';
  const {$, request, session, money, node, flag} = POS;
  const perPage = 5;
  let page=1, pages=0, busy=false, timer, stopped=false, shifts=[], selected='', receiptData=null, fresh=false;
  const qtyCache = new Map();
  const dialog=$('pos-dialog');
  const dateFormatter = new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric'});
  const todayFormatter = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
  const clock = v => /^\d{2}:\d{2}/.test(v||'') ? v.slice(0,5).replace(':','.') : '—';
  function dateLabel(v) { const d=new Date(String(v||'').slice(0,10)+'T00:00:00+07:00'); return Number.isNaN(d.getTime())?'—':dateFormatter.format(d); }
  function shiftLabel(s) { return s.status==='aktif'?`Shift aktif · ${clock(s.jam_mulai)}`:`Shift selesai · ${clock(s.jam_mulai)}–${clock(s.jam_selesai)}`; }
  function summary() {
    const s=shifts.find(x=>String(x.shift_id)===selected), a=s?.summary;
    $('omzet').textContent=a?money(a.total_sales):'—';
    $('jumlahTransaksi').textContent=a?`${a.total_transactions} transaksi`:'—';
    $('rataRata').textContent=a?money(a.total_transactions?a.total_sales/a.total_transactions:0):'—';
    const notes=document.querySelectorAll('.riw-card-note');
    notes[0].textContent=s?shiftLabel(s):'Belum ada shift';
    if(s)notes[0].title=dateLabel(s.tanggal);else notes[0].removeAttribute('title');
    notes[1].textContent=!a?'—':!a.total_transactions?'Belum ada pembayaran':Number(a.total_qris)===Number(a.total_sales)&&Number(a.total_sales)>0?'Seluruh pembayaran QRIS':Number(a.total_tunai)===Number(a.total_sales)&&Number(a.total_sales)>0?'Seluruh pembayaran Tunai':`Tunai ${money(a.total_tunai)} · QRIS ${money(a.total_qris)}`;
    notes[2].textContent='Kasir: '+(s?.staff?.name||POS.user?.name||'—');
    $('btnCetakRingkasan').disabled=!s||!fresh||busy;
  }
  function setControls(){
    $('history-refresh').disabled=busy;
    $('shift-filter').disabled=busy||!shifts.length;
    $('btnSebelumnya').disabled=busy||!fresh||page<=1;
    $('btnBerikutnya').disabled=busy||!fresh||page>=pages;
    $('btnCetakRingkasan').disabled=busy||!fresh||!selected;
  }
  // The list endpoint has no total_qty field. Read quantities from authorized transaction detail.
  async function quantity(tx){
    if(Number.isSafeInteger(tx.total_qty)&&tx.total_qty>=0)return tx.total_qty;
    if(qtyCache.has(tx.id))return qtyCache.get(tx.id);
    const d=await request('/transactions/detail.php?transaction_id='+encodeURIComponent(tx.id));
    const n=d?.transaction?.total_qty;
    if(!Number.isSafeInteger(n)||n<0)throw new Error('Jumlah item belum tersedia.');
    // Transaction items are fixed after checkout. Bound memory for long sessions.
    if(qtyCache.size>=250)qtyCache.delete(qtyCache.keys().next().value);
    qtyCache.set(tx.id,n);return n;
  }
  function cell(text,cls=''){const e=node('span',text,cls);e.setAttribute('role','cell');return e;}
  function renderRows(rows,quantities){
    const el=$('isiTabel');el.replaceChildren();
    if(!rows.length)el.append(node('p','Belum ada transaksi.','riw-empty'));
    for(const [i,tx] of rows.entries()){
      const row=node('div',undefined,'riw-row');row.setAttribute('role','row');
      const stamp=String(tx.paid_at||tx.tanggal||'');
      const time=cell(clock(stamp.slice(11)));time.title=stamp;
      if(stamp.slice(0,10)&&stamp.slice(0,10)!==todayFormatter.format(new Date()))time.append(node('small',dateLabel(stamp),'riw-date'));
      const status=({lunas:['Lunas','riw-lunas'],batal:['Batal','riw-batal'],menunggu_pembayaran:['Menunggu pembayaran','riw-pending']})[tx.status]||[tx.status,''];
      row.append(cell(tx.no_pesanan),time,cell(quantities[i]===null?'—':`${quantities[i]} item`),cell(money(tx.total_harga)),cell(status[0],status[1]));
      const action=cell(undefined);const b=node('button',tx.status==='lunas'?'Cetak ulang':'Detail','link-cetak');b.type='button';b.onclick=()=>detail(tx.id);action.append(b);row.append(action);el.append(row);
    }
  }
  // Use the existing V5 receipt presentation for paid transactions on this page only.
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
  async function printStyledReceipt(t){if(t.status!=='lunas'||!flag(t.can_print_receipt))return;const area=$('print-receipt');const logo=renderReceipt(t,area);try{await logo.decode();}catch{}document.body.classList.add('printing-receipt');area.hidden=false;try{window.print();}finally{area.hidden=true;document.body.classList.remove('printing-receipt');}}
  async function detail(id){
    if(busy||dialog.open)return;busy=true;setControls();
    try{
      const d=await request('/transactions/detail.php?transaction_id='+encodeURIComponent(id));
      receiptData=d.transaction;
      const printable=receiptData.status==='lunas'&&flag(receiptData.can_print_receipt);
      dialog.classList.toggle('receipt-dialog',printable);
      $('dialog-title').textContent=printable?'Cetak ulang struk':'Detail '+receiptData.no_pesanan;
      $('dialog-message').textContent='';
      if(printable){renderReceipt(receiptData,$('dialog-content'));}
      else POS.receipt(receiptData,$('dialog-content'));
      $('dialog-submit').textContent='Cetak struk';$('dialog-submit').hidden=!printable;
      $('dialog-submit').onclick=()=>printStyledReceipt(receiptData);
      $('dialog-close').textContent='Tutup';dialog.showModal();
    }catch(e){$('history-message').textContent=e.message;}
    finally{busy=false;setControls();}
  }
  $('dialog-close').onclick=()=>dialog.close();
  async function refresh(){
    clearTimeout(timer);if(document.hidden||stopped)return;
    if(busy||dialog.open){timer=setTimeout(refresh,1000);return;}
    busy=true;setControls();
    try{
      await session('kasir');
      const [h,t,current]=await Promise.all([request('/shifts/history.php'),request(`/transactions/index.php?page=${page}&per_page=${perPage}`),request('/shifts/current.php')]);
      if(!Array.isArray(h?.shifts)||!Array.isArray(t?.transactions)||!t.pagination)throw new Error('Format riwayat belum sesuai.');
      shifts=h.shifts;const options=$('shift-filter');
      if(!shifts.some(s=>String(s.shift_id)===selected))selected=String(current?.shift?.id||shifts[0]?.shift_id||'');
      if(!shifts.some(s=>String(s.shift_id)===selected))selected=String(shifts[0]?.shift_id||'');
      options.replaceChildren();
      for(const s of shifts)options.add(new Option(`${s.tanggal} · ${clock(s.jam_mulai)} · ${s.status}`,s.shift_id));
      if(!shifts.length)options.add(new Option('Belum ada shift',''));
      options.value=selected;
      document.querySelector('.shift-pill').textContent=current.has_active_shift?`● Shift aktif · ${clock(current.shift.jam_mulai)}`:current.outlet_has_active_shift?`Kasir bertugas: ${current.active_cashier?.name||'kasir lain'}`:'Belum ada shift aktif';
      pages=Number(t.pagination.total_pages)||0;
      if(page>Math.max(1,pages)){page=Math.max(1,pages);fresh=false;setTimeout(refresh,0);return;}
      // Fetch at most five uncached detail requests, never invent item counts.
      const result=await Promise.allSettled(t.transactions.map(quantity));
      const quantities=result.map(r=>r.status==='fulfilled'?r.value:null);
      fresh=true;summary();renderRows(t.transactions,quantities);
      const count=Number(t.pagination.total)||0;
      $('infoHalaman').textContent=count?`Menampilkan ${(page-1)*perPage+1}–${(page-1)*perPage+t.transactions.length} dari ${count} transaksi`:'Menampilkan 0 dari 0 transaksi';
      $('history-message').textContent=quantities.includes(null)?'Sebagian jumlah item belum berhasil dimuat. Klik Perbarui untuk mencoba kembali.':'';
    }catch(error){fresh=false;if(!POS.user)POS.fatal(error);else $('history-message').textContent=error.message+' Data belum diperbarui.';}
    finally{busy=false;setControls();if(!stopped&&!document.hidden)timer=setTimeout(refresh,5000);}
  }
  $('shift-filter').onchange=e=>{selected=e.target.value;summary();};$('history-refresh').onclick=refresh;
  $('btnSebelumnya').onclick=()=>{if(!busy&&fresh&&page>1){page--;refresh();}}; //pagination
  $('btnBerikutnya').onclick=()=>{if(!busy&&fresh&&page<pages){page++;refresh();}};
  $('btnCetakRingkasan').onclick=()=>{
    const s=shifts.find(x=>String(x.shift_id)===selected);if(!s||!fresh||busy)return;
    const area=$('print-receipt');area.replaceChildren(node('h2','Ringkasan shift'),node('p',`${s.staff.name} (${s.staff.username})`),node('p',`${dateLabel(s.tanggal)} · ${shiftLabel(s)}`),node('p','Omzet '+money(s.summary.total_sales)),node('p',s.summary.total_transactions+' transaksi lunas'),node('p','Tunai '+money(s.summary.total_tunai)),node('p','QRIS '+money(s.summary.total_qris)));
    document.body.classList.add('printing-receipt','printing-summary');area.hidden=false;
    try{window.print();}finally{document.body.classList.remove('printing-receipt','printing-summary');area.hidden=true;}
  };
  document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)refresh();});
  window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);});
  await refresh();
})();
