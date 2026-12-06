/* Agregar, editar, copiar, dividir y borrar movimientos (pasan por PanelApi.gs). */
/* ---------- Agregar / editar / copiar / borrar movimientos (solo en la app: pasan por PanelApi.gs con el candado del bot) ---------- */
var PIE_MOV=null, VOLVER_ED='← Volver a editar';  /* confirmarCambio usa el pie común (PIE_DESHACER) */
function catalogo(tipo){
  var c={}, desde=sumarMeses(KHOY,-24);
  ALL.forEach(function(o){ if(o.m.tipoRaw!==tipo || !o.m.cat || o.k<desde) return;
    var x=c[o.m.cat]=c[o.m.cat]||{n:0,subs:{}}; x.n++; if(o.m.sub) x.subs[o.m.sub]=(x.subs[o.m.sub]||0)+1; });
  return c;
}
function ordenar(obj,f){ return Object.keys(obj).sort(function(a,b){ return f(obj[b])-f(obj[a]) || a.localeCompare(b); }); }
function cuentasMov(){
  var c={}, desde=sumarMeses(KHOY,-12);
  SAL.forEach(function(a){ c[a.n]=c[a.n]||0; });
  ALL.forEach(function(o){ if(o.k<desde||o.k>KHOY) return; if(o.m.cuenta) c[o.m.cuenta]=(c[o.m.cuenta]||0)+1; if(o.m.tipoRaw==='T'&&o.m.cat) c[o.m.cat]=(c[o.m.cat]||0)+1; });
  SALARCH.forEach(function(a){ delete c[a.n]; });       /* las archivadas no se eligen (su historial sigue) */
  return ordenar(c,function(n){return n;});
}
function ultimoConNota(n){ var t=sinT(n).trim(); if(!t) return null; for(var i=0;i<ALL.length;i++){ var o=ALL[i]; if(o.fecha<=FHOY && sinT(o.m.nota).trim()===t) return o; } return null; }
/* sinOtra: cuentas. Una cuenta nueva se crea en Cuentas › ⚙️ (con grupo y moneda), no escribiendo un nombre suelto. */
function selConOtra(sel,lst,valor,vacio,sinOtra){
  sel.innerHTML=''; if(vacio) opciones(sel,[['',vacio]]);
  opciones(sel,lst.map(function(k){return [k,k];}));
  if(valor && lst.indexOf(valor)<0) opciones(sel,[[valor,valor]]);
  if(!sinOtra) opciones(sel,[['__otra','✏️ Otra…']]);
  sel.value=valor||''; return sel;
}
/* Campo al que apuntar un error: el texto «Otra…» si está abierto, si no el select */
function campoDe(sel){ var i=sel.parentNode.querySelector('input.otra'); return (sel.value==='__otra' && i && !i.hidden)?i:sel; }
function filaMov(v){ var r=[]; for(var i=0;i<17;i++) r.push(v[i]==null?'':String(v[i])); return r; }
function guardarMov(accion,datos,desc){
  return llamar('panel',{accion:accion,datos:datos}).then(function(r){
    ULT={mov:true, c:r&&r.cambio, desc:desc}; actualizar();
    if(TG_ABIERTO && window.Telegram && Telegram.WebApp){ setTimeout(function(){ try{ Telegram.WebApp.close(); }catch(e){} },1500); }
    return r;
  });
}
/* Enlace «#mov=ID» (botón «Abrir en la app» del bot de Telegram): abre el formulario de ese movimiento */
function abrirDesdeEnlace(){
  var mm=/mov=([^&]+)/.exec(ENLACE); ENLACE=''; if(!mm) return;
  var id=decodeURIComponent(mm[1]); TG_ABIERTO=!!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
  var o=ALL.filter(function(x){ return x.m.id===id; })[0];
  if(!o){ aviso('No encuentro ese movimiento en la planilla (puede que ya lo hayas borrado).'); return; }
  abrirMov(o,'editar');
}
/* Compra en USD que el bot pasa a pesos a diario hasta que se paga la tarjeta (bot/src/Code.js abiertaUSD): no se toca su CLP a mano
   (congelarPagoUSD necesita encontrarla «abierta», con Tipo de cambio vacío). */
function botConvierte(m){ return m.moneda==='USD' && /d[oó]lares/i.test(m.cuenta) && /^(Correo|Aviso)/.test(m.fuente) && !m.tc && (m.tipoRaw==='G'||m.tipoRaw==='I'); }
function fechaISO(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
/* Resumen de cambios en palabras: «Monto: $24.000 → $25.000» (sin Importe/Moneda/Tipo de cambio, que siguen al monto) */
function difMov(antes,despues,T){
  var NOM=['Fecha',T==='T'?'Desde':'Cuenta',T==='T'?'Hacia':'Categoría','Subcategoría','Nota','Monto','Tipo','Descripción'];
  function norm(i,x){ x=String(x==null?'':x).trim(); if(i===0) return fecha(x)||x; if(i===5){ var n=num(x); return n==null?'':String(n); } if(i===6) return /^gasto/i.test(x)?'Gasto':/^ingreso/i.test(x)?'Ingreso':x?'Traspaso':''; return x; }
  function ver(i,x){ x=norm(i,x); if(x==='') return '—'; if(i===0) return fechaCorta(x); if(i===5) return pesos(+x); return ocTxt(x); }
  var r=[]; for(var i=0;i<NOM.length;i++){ if(norm(i,antes[i])!==norm(i,despues[i])) r.push(NOM[i]+': '+ver(i,antes[i])+' → '+ver(i,despues[i])); }
  return r;
}
/* modo: 'nuevo' | 'editar' | 'copiar'. Nuevo y Copiar guardan directo (con Deshacer); Editar y Cuotas muestran la revisión. */
function abrirMov(o,modo){
  modo=modo||'nuevo'; var m=o?o.m:null, ed=modo==='editar';
  var box=hojaBase(ed?'Editar movimiento':modo==='copiar'?'Copiar movimiento':(o&&o.titulo)||'Nuevo movimiento', (o&&o.ayuda)?o.ayuda:ed?'Los cambios quedan respaldados y puedes deshacerlos.':'Se agrega a tus movimientos como confirmado.');
  var T=m?m.tipoRaw:'G', porOtros=false, dstDef=o&&o.dstDef, ctaUser=false;  /* dstDef: «+» dentro de una cuenta (si es traspaso, esa cuenta es el destino) */
  var seg=el('div','seg mseg'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Tipo');
  [['G','Gasto'],['I','Ingreso'],['T','Traspaso']].forEach(function(x){ var b=el('button',null,x[1]); b.dataset.t=x[0]; b.type='button'; seg.appendChild(b); });
  box.appendChild(seg);
  /* Moneda extranjera: si ya tiene pesos (o el bot se los pone), el monto queda fijo; si no, se puede escribir «Monto en pesos» */
  var extranjera=!!(m && m.moneda && m.moneda!=='CLP'), aPesos=extranjera && m.clp==null && !!m.importe && !botConvierte(m), fijo=extranjera && !aPesos;
  var nota=campo(box,'Nota (qué compraste o para qué)','text',m?m.nota:'','Escribe y te sugiero según tu historial');
  nota.autocomplete='off'; nota.setAttribute('role','combobox'); nota.setAttribute('aria-autocomplete','list');
  var sug=el('div','sug'); sug.setAttribute('role','listbox'); sug.hidden=true; box.appendChild(sug);
  var orig=extranjera?enMon(m.importe||0,m.moneda):'';
  var mw=el('label','creal big'); mw.appendChild(el('span',null,!extranjera?'Monto':aPesos?('Monto en pesos (el original es '+orig+')'):('Monto en pesos (el original es '+orig+'; no se cambia'+(m.clp==null||botConvierte(m)?': el bot lo pasa a pesos a diario hasta que pagas la tarjeta':'')+')')));
  var mon=document.createElement('input'); mon.type='text'; mon.inputMode='numeric'; mon.placeholder='$0'; mon.autocomplete='off';
  if(m && m.clp!=null) mon.value=fmt.format(Math.abs(Math.round(m.clp)));
  mw.appendChild(mon); box.appendChild(mw);
  mon.addEventListener('input',function(){ var d=mon.value.replace(/[^\d]/g,''); mon.value=d?fmt.format(+d):''; });
  var cat=campo(box,'Categoría','select'), sub=campo(box,'Subcategoría','select');
  var dst=campo(box,'Hacia la cuenta','select');
  /* «Me deben» se lleva por cobro: en vez de escribir la persona, se va al flujo de cobros */
  var mdeb=el('div','note mdeb'); mdeb.hidden=true; box.appendChild(mdeb);
  var dos=el('div','dos'); box.appendChild(dos);
  var fec=campo(dos,'Fecha','date',(modo!=='editar'||!m)?FHOY:m.fecha);
  var hy=el('div','hoyayer'); [['Hoy',0],['Ayer',-1]].forEach(function(x){ var b=el('button','btn',x[0]); b.type='button';
    b.addEventListener('click',function(e){ e.preventDefault(); var d=new Date(); d.setDate(d.getDate()+x[1]); fec.value=fechaISO(d); limpiarErrorCampo(fec); }); hy.appendChild(b); });
  fec.parentNode.appendChild(hy);
  var cta=campo(dos,'Cuenta','select'); var ctaW=cta.parentNode;
  var cuentas=cuentasMov();
  selConOtra(cta,cuentas,m?m.cuenta:(cuentas[0]||''),null,true);
  /* Más opciones (plegado): reembolso / monto negativo y cuotas */
  var mas=el('details','masop'); mas.appendChild(el('summary',null,'Más opciones')); box.appendChild(mas);
  var rw=el('label','creal chk'), reemb=document.createElement('input'), rwt=el('span'); reemb.type='checkbox'; rw.appendChild(reemb); rw.appendChild(rwt); mas.appendChild(rw);
  if((m && m.clp<0 && m.tipoRaw!=='T') || (o && o.reemb)) reemb.checked=true;
  var signoT=(m && m.tipoRaw==='T' && m.clp<0)?-1:1;   /* un traspaso negativo conserva su signo */
  var cuo=null;
  if(!ed){ cuo=opciones(campo(mas,'¿En cuotas?','select'),[['1','No, un solo pago']].concat([2,3,4,5,6,7,8,9,10,11,12,15,18,24,36,48].map(function(n){ return [String(n),n+' cuotas']; })),'1');
    cuo.parentNode.appendChild(el('span','ayudac','Se crea una fila por cuota: la primera en la fecha elegida y las demás un mes después cada una.')); }
  mas.open=reemb.checked;
  var tocado={cat:!!m, cta:!!m};
  var CAT={};
  function pintarSubs(v){ var x=CAT[cat.value], l=x?ordenar(x.subs,function(n){return n;}):[]; selConOtra(sub,l,v,'(sin subcategoría)'); }
  function pintarTipo(keep){
    Array.prototype.forEach.call(seg.children,function(b){ b.setAttribute('aria-pressed',b.dataset.t===T); });
    var tr=T==='T';
    rw.hidden=tr; if(tr) reemb.checked=false;
    rwt.textContent=T==='I'?'Monto negativo (resta a los ingresos)':'Es un reembolso o me devolvieron plata (resta al gasto)';
    if(cuo){ cuo.parentNode.hidden=T!=='G'; if(T!=='G') cuo.value='1'; }
    mas.hidden=tr;
    ctaW.firstChild.textContent=tr?'Desde la cuenta':'Cuenta';
    dst.parentNode.hidden=!tr; cat.parentNode.hidden=tr; sub.parentNode.hidden=tr;
    if(tr){ selConOtra(dst,cuentas,keep&&m&&m.tipoRaw==='T'?m.cat:(dstDef||''),'(elige la cuenta)',true);
      if(dstDef && !ctaUser && cta.value===dstDef) selConOtra(cta,cuentas,cuentas.filter(function(n){ return n!==dstDef; })[0]||'',null,true); }
    else { CAT=catalogo(T); var cv=keep&&m&&m.tipoRaw===T?m.cat:''; selConOtra(cat,ordenar(CAT,function(x){return x.n;}),cv,'(elige la categoría)'); pintarSubs(keep&&m&&m.tipoRaw===T?m.sub:'');
      if(dstDef){ dst.value=''; if(!ctaUser && cta.value!==dstDef) selConOtra(cta,cuentas,dstDef,null,true); } }
    verDeb();
  }
  function esDeb(){ return T==='T' && (val(cta)===CTA_DEB || val(dst)===CTA_DEB); }
  function verDeb(){
    mdeb.innerHTML='';
    if(porOtros && T==='G'){ mdeb.hidden=false; mdeb.appendChild(el('div',null,'Guárdalo como gasto en su categoría (por ejemplo, Restaurant). Al guardar te pregunto entre quiénes se divide.')); return; }
    mdeb.hidden=!esDeb(); if(mdeb.hidden) return;
    if(ed && m.tipoRaw==='T' && m.sub){ mdeb.appendChild(el('div',null,'Queda asociado a «'+m.sub+'», como está.')); return; }
    mdeb.appendChild(el('div',null,'Lo que te deben se lleva por cobro (quién te debe cuánto).'+(ed?' Para eso, regístralo desde Pendientes › Me deben.':'')));
    if(ed) return;
    var bx=el('div','mdeb-acc');
    var b1=el('button','btn','Pagué por otros → Nuevo cobro'); b1.type='button';
    b1.addEventListener('click',function(){ porOtros=true; T='G'; pintarTipo(false); cat.focus(); });
    var b2=el('button','btn','Es pago de un cobro'); b2.type='button';
    b2.addEventListener('click',function(){ cerrarCapas(); navSaltar('pen',function(){ CB.tab='deb'; CB.v='lista'; }); aviso('Elige el cobro y toca «Pagó».'); });
    bx.appendChild(b1); bx.appendChild(b2); mdeb.appendChild(bx);
  }
  function otra(sel,etq){
    var w=sel.parentNode, i=w.querySelector('input.otra');
    if(sel.value!=='__otra'){ if(i) i.hidden=true; return false; }
    if(!i){ i=document.createElement('input'); i.type='text'; i.className='otra'; w.appendChild(i); }
    i.placeholder=etq; i.hidden=false; i.value=''; i.focus(); return true;
  }
  function val(sel){ if(sel.value!=='__otra') return sel.value; var i=sel.parentNode.querySelector('input.otra'); return i?i.value.trim():''; }
  seg.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b) return; T=b.dataset.t; porOtros=false; pintarTipo(false); });
  cat.addEventListener('change',function(){ tocado.cat=true; otra(cat,'Nombre de la categoría nueva'); pintarSubs(''); otra(sub,''); });
  sub.addEventListener('change',function(){ otra(sub,'Nombre de la subcategoría nueva'); });
  cta.addEventListener('change',function(){ tocado.cta=true; ctaUser=true; verDeb(); });
  dst.addEventListener('change',function(){ verDeb(); });
  /* Autocompletar por nota: lo de la última vez con esa nota (sin pisar lo que ya elegiste) */
  function aplicar(p,avisar){
    if(ed || porOtros) return;
    var c0=T==='T'?dst.value:cat.value, k0=cta.value;
    if(p.m.tipoRaw!==T){ T=p.m.tipoRaw; pintarTipo(false); }
    if(T==='T'){ if(!dst.value) selConOtra(dst,cuentas,p.m.cat,'(elige la cuenta)',true); }
    else if(!tocado.cat || !cat.value){ selConOtra(cat,ordenar(CAT,function(x){return x.n;}),p.m.cat,'(elige la categoría)'); pintarSubs(p.m.sub); }
    if(!tocado.cta) selConOtra(cta,cuentas,p.m.cuenta,null,true);
    verDeb();
    var cc=(T==='T'?dst.value:cat.value)!==c0, kc=cta.value!==k0, q=T==='T'?'la cuenta de destino':'la categoría';
    if(avisar && (cc||kc)) aviso('Completé '+(cc&&kc?(T==='T'?'las cuentas':'categoría y cuenta'):cc?q:'la cuenta')+' como la última vez.');
  }
  var tSug=null, SUG=[];
  function sugerir(){
    var q=sinT(nota.value).trim(), pal=q.split(/\s+/).filter(function(w){ return w.length>=2; });
    sug.innerHTML=''; SUG=[];
    if(!pal.length){ sug.hidden=true; return; }
    var vistos={};
    var otros=[];
    for(var i=0;i<ALL.length && SUG.length<6;i++){
      var x=ALL[i]; if(x.fecha>FHOY || !x.m.nota) continue;
      var k=sinT(x.m.nota).trim(); if(vistos[k]) continue;
      var t1=k+' '+sinT(x.m.desc), t2=t1+' '+sinT(x.m.cat)+' '+sinT(x.m.sub);
      if(pal.every(function(w){ return t1.indexOf(w)>=0; })){ vistos[k]=1; SUG.push(x); }
      else if(otros.length<6 && pal.every(function(w){ return t2.indexOf(w)>=0; })){ vistos[k]=1; otros.push(x); }
    }
    SUG=SUG.concat(otros).slice(0,6);
    SUG.forEach(function(x){
      var b=el('button','sopt'); b.type='button'; b.setAttribute('role','option');
      b.appendChild(el('b',null,x.m.nota));
      b.appendChild(el('span',null,(x.m.tipoRaw==='T'?'→ '+x.m.cat:x.m.cat+(x.m.sub?' · '+x.m.sub:''))+' · '+x.m.cuenta+' · '+pesos(Math.abs(x.m.clp||0))));
      b.addEventListener('mousedown',function(e){ e.preventDefault(); });
      b.addEventListener('click',function(){ nota.value=x.m.nota; sug.hidden=true; aplicar(x,false); mon.focus(); });
      sug.appendChild(b);
    });
    sug.hidden=!SUG.length;
  }
  nota.addEventListener('input',function(){ clearTimeout(tSug); tSug=setTimeout(sugerir,120); });
  nota.addEventListener('blur',function(){ setTimeout(function(){ sug.hidden=true; },150); var p=ultimoConNota(nota.value); if(p) aplicar(p,true); });
  pintarTipo(true);
  if(fijo) mon.disabled=true;
  if(extranjera) seg.querySelectorAll('button').forEach(function(b){ b.disabled=true; });
  var acc=botones(box,[['Cancelar',atras],[ed?'Revisar cambios':'Guardar',function(){
    var monto=+(mon.value.replace(/[^\d]/g,'')||0);
    if(!fijo && !monto){ errorCampo(mon,'Falta el monto.'); return; }
    if(!fec.value){ errorCampo(fec,'Falta la fecha.'); return; }
    var vCta=val(cta), vDst=val(dst), vCat=val(cat), vSub=val(sub);
    if(!vCta){ errorCampo(campoDe(cta),'Elige la cuenta.'); return; }
    if(T==='T' && (!vDst || vDst===vCta)){ errorCampo(campoDe(dst),'Elige la cuenta de destino (distinta a la de origen).'); return; }
    if(T!=='T' && !vCat){ errorCampo(campoDe(cat),'Elige la categoría.'); return; }
    var v=ed?filaMov(m.raw):filaMov([]);
    var sg=T==='T'?signoT:(reemb.checked?-1:1);
    var clp=fijo?(m.clp==null?'':String(m.clp)):String(sg*monto);
    v[0]=fec.value; v[1]=vCta; v[2]=T==='T'?vDst:vCat;
    /* Subcategorías: en traspasos de «Me deben» ya existentes se conserva (persona del modelo antiguo o nombre del cobro) */
    v[3]=T==='T'?((esDeb() && ed && m.tipoRaw==='T')?m.raw[3]:''):vSub;
    v[4]=nota.value.trim();
    v[5]=clp; v[6]=T==='G'?'Gasto':T==='I'?'Ingreso':'Dinero gastado';
    if(!extranjera && (!ed || num(m.raw[5])!==+clp)){ v[8]=clp; v[9]='CLP'; v[15]=''; }
    var tc=null; if(aPesos && ed){ tc=Math.round(monto/Math.abs(m.importe)*100)/100; v[15]=String(tc).replace('.',','); }
    if(!ed){ v[7]=(modo==='copiar'&&m.desc)?m.desc:''; v[10]=''; v[11]=''; v[13]=''; v[14]=''; }
    v[12]=''; v[16]='Confirmado'; if(ed) v[11]='';
    var nomb=v[4]||(T==='T'?'Traspaso '+v[1]+' → '+v[2]:v[2]+(v[3]?' · '+v[3]:'')), desc=nomb+' '+pesos(+clp||0);
    if(ed){
      var dif=difMov(m.raw,v,T); if(tc!=null) dif.push('Tipo de cambio: '+cifra(tc)+' por '+m.moneda+' (queda fijado)');
      if(!dif.length && !o.pendEst && !o.rev){ aviso('No cambiaste nada.'); return; }
      var lin=dif.length?dif:['Sin cambios en los datos.']; if(o.pendEst||o.rev) lin.push('Queda confirmado (sale de Pendientes).');
      confirmarCambio('Guardar cambios',lin,function(){ return guardarMov('editar',{id:m.id,antes:m.raw,despues:v},'edición de '+desc); },PIE_MOV,{volver:VOLVER_ED});
      return;
    }
    var nc=cuo?+cuo.value:1;
    if(nc>1){
      if(reemb.checked){ errorCampo(cuo,'Un reembolso no va en cuotas.'); return; }
      var filas=[], base=Math.floor(monto/nc), y=+v[0].slice(0,4), mo=+v[0].slice(5,7), dd=+v[0].slice(8,10), nb=v[4]||v[2];
      for(var k=0;k<nc;k++){ var yy=y+Math.floor((mo-1+k)/12), mm=(mo-1+k)%12+1, dia=Math.min(dd,dim(yy,mm));
        var mk=k===nc-1?monto-base*(nc-1):base, f=v.slice();
        f[0]=yy+'-'+('0'+mm).slice(-2)+'-'+('0'+dia).slice(-2); f[4]=nb+' (cuota '+(k+1)+'/'+nc+')'; f[5]=f[8]=String(mk); f[10]='Cuota programada'; filas.push(f); }
      var lc=['Compra de '+pesos(monto)+' en '+nc+' cuotas de '+pesos(base)+(monto-base*nc?(' (la última de '+pesos(monto-base*(nc-1))+')'):''), 'Desde '+fechaCorta(filas[0][0])+' hasta '+fechaCorta(filas[nc-1][0])+' · '+v[1], 'Categoría: '+v[2]+(v[3]?' · '+v[3]:''), 'Nota de cada cuota: «'+filas[0][4]+'»…'];
      confirmarCambio('Agregar compra en cuotas',lc,function(){ return guardarMov('agregar',{filas:filas},nc+' cuotas de '+nb+' agregadas'); },PIE_MOV,{volver:VOLVER_ED});
      return;
    }
    /* Nuevo y Copiar: directo, con «Guardado: …» y Deshacer */
    var bg=acc.lastChild, bc=acc.firstChild, eraPor=porOtros && T==='G';
    bg.disabled=bc.disabled=true; bg.textContent='Guardando…';
    guardarMov('agregar',{filas:[v]},desc+' agregado').then(function(r){
      var id=r && r.ids && r.ids[0];
      /* «Pagué por otros»: la hoja del cobro se abre sola al recargar; se queda con la entrada de historial de este formulario para que atrás la cierre */
      if(eraPor && id){ capasReservar(); TRAS_CARGA=function(){ var x=ALL.filter(function(y){ return y.m.id===id; })[0]; if(x && cbPuedeCobro(x)) nuevoCobro(x); else { reservaSoltar(); aviso('Ábrelo en Movimientos y toca «🤝 Pagué por otros».'); } }; }
      else cerrarCapas();
      aviso('Guardado: '+desc,true);
    },function(e){ bg.disabled=bc.disabled=false; bg.textContent='Guardar'; aviso('No se pudo guardar: '+(e.message||e),'error'); });
  }]]);
  fijarPie(acc); acc.lastChild.classList.add('pri');
  if(cuo) cuo.addEventListener('change',function(){ acc.lastChild.textContent=+cuo.value>1?'Revisar cuotas':'Guardar'; });
  borradorForm(box,function(){ abrirMov(o,modo); });   /* atrás con cambios: «Borrador guardado · Recuperar» */
  if(!m) setTimeout(function(){ nota.focus(); },50);
}
/* Dividir: la suma de las partes debe dar el cobro del banco (PanelApi → lógica del bot) */
function abrirDividir(o){
  var m=o.m, total=Math.round(m.clp), signo=total<0?-1:1, T=m.tipoRaw, CAT=catalogo(T), cats=ordenar(CAT,function(x){return x.n;});
  var box=hojaBase('Dividir · '+pesos(Math.abs(total)), (m.nota||titulo(o))+' · '+fechaCorta(o.fecha)+' · '+m.cuenta);
  var lista=el('div','partes'); box.appendChild(lista);
  var falta=el('div','falta'); box.appendChild(falta);
  var dacc=el('div','dacc'), add=el('button','btn','+ Agregar parte'), igual=el('button','btn','Repartir en partes iguales'); add.type=igual.type='button';
  dacc.appendChild(add); dacc.appendChild(igual); box.appendChild(dacc);
  var P=[];
  function sumaOtras(x){ return P.reduce(function(a,q){ return q===x?a:a+(+(q.mon.value.replace(/[^\d]/g,''))||0); },0); }
  function actualizar(){
    var s=P.reduce(function(a,q){ return a+(+(q.mon.value.replace(/[^\d]/g,''))||0); },0), d=Math.abs(total)-s;
    falta.textContent=d===0?'✓ Las partes suman '+pesos(Math.abs(total))+'.':(d>0?'Falta asignar '+pesos(d)+'.':'Te pasaste por '+pesos(-d)+'.');
    falta.className='falta'+(d===0?' ok':'');
    P.forEach(function(q,i){ q.h.textContent='Parte '+(i+1); q.x.hidden=P.length<=2; });
    return d;
  }
  function parte(cat0,sub0,nota0,monto0){
    var w=el('div','parte'), hd=el('div','phd'), h=el('b',null,''), x=el('button','btn','Quitar'); x.type='button';
    hd.appendChild(h); hd.appendChild(x); w.appendChild(hd);
    var mon=campo(w,'Monto','text',monto0?fmt.format(monto0):''); mon.inputMode='numeric'; mon.parentNode.classList.add('big');
    var cat=campo(w,'Categoría','select'), sub=campo(w,'Subcategoría','select'), nota=campo(w,'Nota','text',nota0||'','Qué es esta parte');
    selConOtra(cat,cats,cat0||'','(elige la categoría)');
    function subs(v){ var c=CAT[cat.value]; selConOtra(sub,c?ordenar(c.subs,function(n){return n;}):[],v||'','(sin subcategoría)'); }
    subs(sub0);
    function otra(sel,etq){ var ww=sel.parentNode, i=ww.querySelector('input.otra'); if(sel.value!=='__otra'){ if(i) i.hidden=true; return; } if(!i){ i=document.createElement('input'); i.type='text'; i.className='otra'; ww.appendChild(i); } i.placeholder=etq; i.hidden=false; i.value=''; i.focus(); }
    cat.addEventListener('change',function(){ otra(cat,'Nombre de la categoría nueva'); subs(''); });
    sub.addEventListener('change',function(){ otra(sub,'Nombre de la subcategoría nueva'); });
    mon.addEventListener('input',function(){ var d=mon.value.replace(/[^\d]/g,''); mon.value=d?fmt.format(+d):''; actualizar(); });
    var q={w:w,h:h,x:x,mon:mon,cat:cat,sub:sub,nota:nota};
    x.addEventListener('click',function(){ P.splice(P.indexOf(q),1); lista.removeChild(w); actualizar(); });
    P.push(q); lista.appendChild(w); return q;
  }
  function val(sel){ if(sel.value!=='__otra') return sel.value; var i=sel.parentNode.querySelector('input.otra'); return i?i.value.trim():''; }
  parte(m.cat,m.sub,m.nota,null); parte('','','',null);
  P[0].mon.addEventListener('focus',function(){ if(!P[0].mon.value){ var r=Math.abs(total)-sumaOtras(P[0]); if(r>0) P[0].mon.value=fmt.format(r); actualizar(); } });
  /* Partes iguales: la primera se lleva los pesos que sobran de la división */
  igual.addEventListener('click',function(){ var n=P.length, a=Math.abs(total), c=Math.floor(a/n); P.forEach(function(q,i){ q.mon.value=fmt.format(i===0?a-c*(n-1):c); limpiarErrorCampo(q.mon); }); actualizar(); });
  add.addEventListener('click',function(){ var q=parte('','','',null); var r=Math.abs(total)-sumaOtras(q); if(r>0){ q.mon.value=fmt.format(r); } actualizar(); q.cat.focus(); });
  actualizar();
  botones(box,[['Cancelar',atras],['Revisar división',function(){
    if(actualizar()!==0){ aviso(falta.textContent); falta.scrollIntoView({block:'center',behavior:'smooth'}); return; }
    var partes=[], mal='', malI=null;
    P.forEach(function(q,i){ var mo=+(q.mon.value.replace(/[^\d]/g,''))||0, c=val(q.cat); if(mal) return; if(!mo){ mal='Esta parte no tiene monto.'; malI=q.mon; } else if(!c){ mal='Elige la categoría de esta parte.'; malI=campoDe(q.cat); } });
    if(mal){ errorCampo(malI,mal); return; }
    P.forEach(function(q){ partes.push({categoria:val(q.cat), sub:val(q.sub), nota:q.nota.value.trim(), monto:signo*(+(q.mon.value.replace(/[^\d]/g,''))||0)}); });
    confirmarCambio('Dividir en '+partes.length+' partes', partes.map(function(p,i){ return (i+1)+'. '+pesos(Math.abs(p.monto))+' · '+p.categoria+(p.sub?' · '+p.sub:'')+(p.nota?' — '+p.nota:''); }).concat(['Total: '+pesos(Math.abs(total))+' (igual al cobro del banco)']),
      function(){ return guardarMov('dividir',{id:m.id,antes:m.raw,partes:partes},'división de '+(m.nota||titulo(o))); },
      'Cada parte queda con su nota y, entre paréntesis, «(1/'+partes.length+' de '+pesos(Math.abs(total))+')», igual que cuando divides por Telegram. '+PIE_DESHACER,{volver:VOLVER_ED});
  }]]);
  fijarPie(box.lastChild).lastChild.classList.add('pri');
}
function borrarMov(o){
  var m=o.m, mt=montoTxt(o);
  confirmarCambio('Borrar movimiento',[titulo(o)+' · '+mt.t, fechaCorta(o.fecha)+' · '+o.cuenta, 'Nota: '+(o.nota||'(sin nota)')],
    function(){ return guardarMov('borrar',{id:m.id,antes:m.raw},titulo(o)+' borrado'); },
    null,{etiqueta:'Borrar', peligro:true, hecho:'Borrado: '+titulo(o)});
}
$('fab').addEventListener('click',fabClic);
$('fab2').addEventListener('click',pagarTarjeta);
