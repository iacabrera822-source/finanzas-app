/* Pestaña Cuentas: administrar las cuentas (⚙️), la ficha de una cuenta (crear = editar, archivar, desarchivar) y «Cuadrar saldo».
   Todo se guarda en la hoja «Cuentas» con el lote de PanelApi.js (un solo cambio, se deshace junto). Una cuenta nueva parte en $0
   (sin «Fecha saldo inicial»: suman todos sus movimientos) y el Apps Script la agrega a la lista de la columna Categoría. */
var GRUPO_HOJA={efectivo:'Efectivo', cuenta:'Cuentas', tarjeta:'Tarjetas de crédito', inversion:'Inversiones', cobrar:'Por cobrar'};
var TIPOS_CTA=[['efectivo','Efectivo'],['cuenta','Cuenta'],['tarjeta','Tarjeta'],['inversion','Inversión']];
var MONEDAS=[['CLP','Pesos (CLP)'],['USD','Dólares (USD)'],['EUR','Euros (EUR)'],['COP','Pesos colombianos (COP)']];
var MAX_RENOMBRAR=80;     /* renombrar reescribe cada movimiento de la cuenta: más que esto, mejor pedírselo a Claude */

/* Qué cuentas registra el bot solo (botCubre en bot/src/Code.js). null = todavía no se sabe o el Apps Script no lo informa. */
var BOTI=null, BOTV=null;
function botInfo(){
  if(!BOTI) BOTI=llamar('panel',{accion:'bot'}).then(function(r){ BOTV=(r && r.avisos)?r:null; return BOTV; },function(){ BOTI=null; return null; });
  return BOTI;
}
/* «Sincronización»: Transacciones (avisos por correo) y Estado de cuenta (PDF mensual), en verde si el bot la registra y en naranjo si no */
/* Tocar la fila muestra (o esconde) qué significa cada una; se recuerda mientras la ficha está abierta (se repinta al llegar la lista del bot) */
function pintarSync(box,n,v){
  box.innerHTML=''; box.hidden=!v; if(!v) return;
  var tr=v.avisos.indexOf(n)>=0, ec=(v.estados||[]).indexOf(n)>=0;
  box.appendChild(el('span','sync-t','Sincronización ⓘ'));
  [['Transacciones',tr],['Estado de cuenta',ec]].forEach(function(x){
    var p=el('span','sync '+(x[1]?'on':'off'),x[0]); p.setAttribute('aria-label',x[0]+(x[1]?': conectado':': no conectado')); box.appendChild(p); });
  box.setAttribute('role','button'); box.tabIndex=0; box.setAttribute('aria-expanded',box._ab?'true':'false');
  if(box._ab){ var a=el('div','sync-ayuda');
    a.appendChild(el('div',null,tr?'Transacciones ✓: el bot anota solo lo que el banco avisa por correo. Puede faltar algo (por ejemplo, una transferencia que te hacen sin poner tu email).'
      :'Transacciones: el bot no recibe correos de esta cuenta que sepa leer; sus movimientos se anotan a mano'+(ec?' o salen del estado de cuenta.':'.')));
    a.appendChild(el('div',null,ec?'Estado de cuenta ✓: cada mes el bot lee la cartola, la compara con tus movimientos y te deja en «Por revisar» lo que faltó.'
      :'Estado de cuenta: el bot no lee la cartola de esta cuenta, así que lo que falte no se detecta solo.'));
    box.appendChild(a); }
  if(!box._clic){ box._clic=1; var tog=function(){ box._ab=!box._ab; pintarSync(box,box._n,box._v); };
    box.addEventListener('click',tog); box.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); tog(); } }); }
  box._n=n; box._v=v;
}
/* El bot la registra (lista del Apps Script o, si no llegó, algún movimiento suyo vino de un correo o estado de cuenta) */
function botLaUsa(n){
  if(BOTV) return BOTV.avisos.indexOf(n)>=0 || (BOTV.estados||[]).indexOf(n)>=0;
  return movsCuenta(n).some(function(o){ return /^(correo|estado|aviso)/i.test(o.m.fuente||''); });
}

/* ---------- escritura ---------- */
function ctaCols(){ var c=cabe('Cuentas').filter(function(x){ return x; }); if(c.indexOf('Últimos 4')<0) c.push('Últimos 4'); return c; }
/* filas: objetos {columna: valor}; cols: solo esas columnas (la clave «Cuenta» siempre). Las que no se mandan quedan como estaban. */
function pCuentas(filas,cols){
  cols=cols||ctaCols(); if(cols.indexOf('Cuenta')<0) cols=['Cuenta'].concat(cols);
  return {accion:'guardarAux', datos:{hoja:'Cuentas', columnas:cols, filas:filas.map(function(o){ return cols.map(function(k){ return o[k]==null?'':String(o[k]); }); })}};
}
function pAuxCampos(h,clave,cam){ var c=Object.keys(cam), o={}; o[clave.k]=clave.v; c.forEach(function(k){ o[k]=cam[k]; });
  return {accion:'guardarAux', datos:{hoja:h, columnas:[clave.k].concat(c), filas:[[clave.v].concat(c.map(function(k){ return String(cam[k]); }))]}}; }
function ctaLote(pasos,desc,hojas){ return guardarLote(pasos,desc,hojas||['Cuentas']); }
/* Cuenta desde la que se pagan las otras tarjetas (la más repetida): la propone al crear una tarjeta */
function pagoHabitual(){ var c={}; SAL.forEach(function(a){ if(a.t==='tarjeta' && a.pago) c[a.pago]=(c[a.pago]||0)+1; }); return ordenar(c,function(n){ return n; })[0]||''; }
function todasCtas(){ return SAL.concat(SALARCH); }
function ordenNuevo(){ var m=0; todasCtas().forEach(function(a){ if(a.orden<999 && a.orden>m) m=a.orden; }); return Math.floor(m)+1; }
function nombreUsado(n,salvo){ var t=sinT(n).trim(); return todasCtas().some(function(a){ return a.n!==salvo && sinT(a.n).trim()===t; }); }

/* ---------- ⚙️ Administrar cuentas (en la lista de Cuentas, en vez del «+») ---------- */
function adminCuentas(){
  var box=hojaBase('Tus cuentas','Agrega, edita o archiva. Toca una cuenta para editarla.');
  var nb=el('button','btn pri cta-nueva','+ Nueva cuenta'); nb.type='button'; nb.addEventListener('click',function(){ fichaCuenta(null); }); box.appendChild(nb);
  GRUPOS.forEach(function(g){
    var its=SAL.filter(function(a){ return a.t===g[0]; }); if(!its.length) return;
    var gr=el('article','grp'), h=el('h3'); h.appendChild(el('span',null,g[1])); gr.appendChild(h);
    its.forEach(function(a){ gr.appendChild(filaAdm(a)); });
    box.appendChild(gr);
  });
  if(SALARCH.length){
    var ar=plegable(box,'Archivadas ('+SALARCH.length+')'), gr=el('article','grp');
    SALARCH.forEach(function(a){ gr.appendChild(filaAdm(a,true)); });
    ar.appendChild(gr);
  }
}
function filaAdm(a,arch){
  var r=el('div','arow adm'), b=el('button','adm-n'); b.type='button';
  b.appendChild(el('span',null,a.n));
  var det=[a.m!=='CLP'?a.m:'', a.d4?'•••• '+a.d4:'', enTotal(a)||arch?'':'no suma al total'].filter(Boolean).join(' · ');
  if(det) b.appendChild(el('small','ns',det));
  r.addEventListener('click',function(){ fichaCuenta(a); }); r.appendChild(b);   /* toda la fila (nombre, saldo o ✏️) abre la ficha */
  if(arch){ var d=el('button','btn','Desarchivar'); d.type='button'; d.addEventListener('click',function(e){ e.stopPropagation(); desarchivar(a,d); }); r.appendChild(d); }
  else { var tj=a.t==='tarjeta', v=tj?Math.abs(a.s||0):(a.s||0); r.appendChild(el('span','n'+(a.s<0?' neg2':''),(!tj&&v<0?'−':'')+enMon(Math.abs(v),a.m))); r.appendChild(el('span','go','✏️')); }
  return r;
}
function desarchivar(a,btn){
  return guardarDirecto(btn,function(){ return ctaLote([pCuentas([{Cuenta:a.n, Oculta:'FALSE'}],['Cuenta','Oculta'])],'Desarchivada: '+a.n); },'Desarchivada: '+a.n);
}
function archivar(a){
  var l=['Deja de aparecer en Cuentas y al elegir cuenta.','Su historial y sus estadísticas se mantienen.'];
  if(a.s) l.push('Tiene saldo '+enMon(a.s,a.m)+': mientras esté archivada no suma al total.');
  l.push('Puedes desarchivarla en Cuentas › ⚙️ Administrar › Archivadas.');
  confirmarCambio('Archivar '+a.n,l,function(){ return ctaLote([pCuentas([{Cuenta:a.n, Oculta:'TRUE'}],['Cuenta','Oculta'])],'Archivada: '+a.n); },null,{etiqueta:'Archivar', hecho:'Archivada: '+a.n});
}

/* ---------- Ficha de una cuenta: crear = editar (ideas 4 y 7) ---------- */
function fichaCuenta(a){
  var nueva=!a, deb=a && a.n===CTA_DEB, conMov=a && a.nMov>0;
  var F={n:a?a.n:'', t:a?a.t:'cuenta', m:a?a.m:'CLP', dFac:a&&a.dFac?String(a.dFac):'', dPago:a&&a.dPago?String(a.dPago):'', pago:a?a.pago:pagoHabitual(), d4:a?a.d4:'', incl:a?inclCta(a):true};
  var inclTocado=!nueva;
  var box=hojaBase(nueva?'Nueva cuenta':'Editar cuenta', nueva?'Parte en $0: suman todos sus movimientos, también los que agregues con fecha anterior.':
    (a.n+(a.s!=null?' · '+(a.t==='tarjeta'?enMon(Math.abs(a.s),a.m)+(a.s<0?' por pagar':''):enMon(a.s,a.m))+' hoy':'')+(archivada(a.n)?' · archivada':'')));
  var sy=el('div','cta-sync'); box.appendChild(sy);
  pintarSync(sy,F.n,nueva?{avisos:[],estados:[]}:BOTV); if(!nueva) botInfo().then(function(v){ pintarSync(sy,a.n,v); pintarD4(); });
  var nom=campo(box,'Nombre','text',F.n,'Ej.: Tarjeta Cencosud'); nom.autocomplete='off'; nom.maxLength=40;
  if(deb){ nom.disabled=true; nom.parentNode.appendChild(el('span','ayudac','«Me deben» no se renombra: la usan los cobros.')); }
  var tw=el('div','creal'); tw.appendChild(el('span',null,'Tipo')); box.appendChild(tw);
  var seg=el('div','seg full'); seg.setAttribute('role','group'); seg.setAttribute('aria-label','Tipo de cuenta'); tw.appendChild(seg);
  (a&&a.t==='cobrar'?[['cobrar','Por cobrar']]:TIPOS_CTA).forEach(function(x){ var b=el('button',null,x[1]); b.type='button'; b.dataset.t=x[0]; seg.appendChild(b); });
  var mo=campo(box,'Moneda','select'); opciones(mo,MONEDAS.concat(MONEDAS.some(function(x){ return x[0]===F.m; })?[]:[[F.m,F.m]]),F.m);
  if(nueva) opciones(mo,[['AMBAS','Pesos y dólares (crea las dos)']]);
  if(conMov){ mo.disabled=true; mo.parentNode.appendChild(el('span','ayudac','No se cambia: ya tiene movimientos en '+a.m+'.')); }
  var am=el('div','ayudac'); mo.parentNode.appendChild(am);
  /* Tarjetas: días, cuenta de pago, últimos 4 dígitos y vista previa de los períodos */
  var tb=el('div'); box.appendChild(tb);
  var dos=el('div','dos'); tb.appendChild(dos);
  var dF=campo(dos,'Día de facturación','number',F.dFac,'Ej.: 25'), dP=campo(dos,'Día de pago','number',F.dPago,'Ej.: 5');
  [dF,dP].forEach(function(i){ i.min=1; i.max=31; });
  var pg=campo(tb,'Se paga desde','select');
  opciones(pg,[['','(sin definir)']].concat(conValor(SAL.filter(function(x){ return x.t==='cuenta' && x.m==='CLP'; }).map(function(x){ return [x.n,x.n]; }),F.pago)),F.pago);
  pg.parentNode.appendChild(el('span','ayudac','«Pagar» la propone al pagar la tarjeta.'));
  var d4=campo(tb,'Últimos 4 dígitos (opcional)','text',F.d4,'Ej.: 1234'); d4.inputMode='numeric'; d4.maxLength=4; d4.autocomplete='off';
  d4.parentNode.appendChild(el('span','ayudac','Los de la tarjeta (no la clave del PDF). Servirán para que el bot reconozca sus correos.'));
  /* solo en tarjetas que el bot todavía no conoce (o si ya tienen los dígitos puestos) */
  function pintarD4(){ d4.parentNode.hidden=!nueva && !F.d4 && botLaUsa(a.n); }
  pintarD4();
  var per=el('div','ffec cta-per'); tb.appendChild(per);
  /* Incluir en el total */
  var iw=el('label','creal chk'), ic=document.createElement('input'); ic.type='checkbox'; ic.checked=F.incl; iw.appendChild(ic); iw.appendChild(el('span',null,'Incluir en el total')); box.appendChild(iw);
  box.appendChild(el('div','ayudac','Apagado: no suma en Capital, A deber ni Balance, ni en Plan. Movimientos y Estadísticas no cambian.'));
  if(a && CU.sel!==a.n && !archivada(a.n)){ var vm=el('button','btn fanc','Ver sus movimientos ›'); vm.type='button';
    vm.addEventListener('click',function(){ irCuenta(a.n); }); box.appendChild(vm); }
  if(a && !deb){ var ab=el('div','acc-borrar'), arB=el('button','btn',archivada(a.n)?'Desarchivar':'Archivar esta cuenta'); arB.type='button';
    arB.addEventListener('click',function(){ if(archivada(a.n)) desarchivar(a,arB); else archivar(a); }); ab.appendChild(arB); box.appendChild(ab); }

  function pintar(){
    Array.prototype.forEach.call(seg.children,function(b){ b.setAttribute('aria-pressed',b.dataset.t===F.t); });
    tb.hidden=F.t!=='tarjeta';
    var hayAmbas=!!mo.querySelector('option[value="AMBAS"]');
    if(nueva && F.t!=='tarjeta' && mo.value==='AMBAS') mo.value='CLP';
    if(hayAmbas) mo.querySelector('option[value="AMBAS"]').hidden=F.t!=='tarjeta';
    var n=nom.value.trim()||'Tarjeta';
    am.textContent=mo.value==='AMBAS'?'Se crean «'+n+'» (pesos) y «'+n+' Dolares» (dólares), con los mismos días.':'';
    var D=+dF.value, P=+dP.value;
    if(F.t==='tarjeta' && D>=1 && D<=31){
      var k=perDe(FHOY,D), f1=perFechas(k,D), f2=perFechas(sumarMeses(k,1),D);
      function pago(kk){ return P?' · se paga ~'+P+' '+MESC[+sumarMeses(kk,1).slice(5,7)-1]:''; }
      per.textContent='Factura actual: compras '+fechaC(f1.ini)+' – '+fechaC(f1.fin)+pago(k)+'. Siguiente: '+fechaC(f2.ini)+' – '+fechaC(f2.fin)+pago(sumarMeses(k,1))+'.';
    } else per.textContent=F.t==='tarjeta'?'Con el día de facturación agrupo sus compras por factura (si no, por mes).':'';
  }
  seg.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b||deb) return; F.t=b.dataset.t; if(!inclTocado) ic.checked=F.t!=='inversion'; pintar(); });
  ic.addEventListener('change',function(){ inclTocado=true; });
  [nom,dF,dP,mo].forEach(function(i){ i.addEventListener('input',pintar); i.addEventListener('change',pintar); });
  pintar();
  botInfo();

  var pie=botones(box,[['Cancelar',atras],[nueva?'Crear cuenta':'Revisar cambios',function(){ guardar(this); }]]); pie.lastChild.classList.add('pri'); fijarPie(pie);
  function guardar(btn){
    var n=nom.value.trim().replace(/\s+/g,' '), D=dF.value.trim(), P=dP.value.trim(), dg=d4.value.replace(/\s/g,'');
    if(!n){ errorCampo(nom,'Ponle un nombre.'); return; }
    if(nombreUsado(n,a?a.n:null)){ errorCampo(nom,'Ya tienes una cuenta con ese nombre'+(SALARCH.some(function(x){ return sinT(x.n).trim()===sinT(n).trim(); })?' (archivada: desarchívala en ⚙️)':'')+'.'); return; }
    if(nueva && mo.value==='AMBAS' && nombreUsado(n+' Dolares')){ errorCampo(nom,'Ya existe «'+n+' Dolares».'); return; }
    if(F.t==='tarjeta'){
      if(D && !(+D>=1 && +D<=31)){ errorCampo(dF,'Un día entre 1 y 31.'); return; }
      if(P && !(+P>=1 && +P<=31)){ errorCampo(dP,'Un día entre 1 y 31.'); return; }
      if(dg && !/^\d{4}$/.test(dg)){ errorCampo(d4,'Son 4 números (o déjalo vacío).'); return; }
    }
    var tj=F.t==='tarjeta', o={Grupo:GRUPO_HOJA[F.t], 'Día facturación':tj?D:'', 'Día pago':tj?P:'', 'Cuenta de pago':tj?pg.value:'', 'Últimos 4':tj?dg:'', 'Incluir en total':ic.checked?'TRUE':'FALSE'};
    if(nueva){ crear(n,o,btn); return; }
    editar(n,o);
  }
  function crear(n,o,btn){
    var base={'Saldo inicial':'0', 'Fecha saldo inicial':'', Oculta:'FALSE', Orden:ordenNuevo()}, filas;
    Object.keys(o).forEach(function(k){ base[k]=o[k]; });
    if(mo.value==='AMBAS'){
      var u=n+' Dolares';
      filas=[Object.assign({},base,{Cuenta:n, Moneda:'CLP', 'Tarjeta pareja':u}), Object.assign({},base,{Cuenta:u, Moneda:'USD', 'Tarjeta pareja':n, Orden:base.Orden+1})];
    } else filas=[Object.assign({},base,{Cuenta:n, Moneda:mo.value})];
    var txt='Cuenta creada: '+filas.map(function(f){ return f.Cuenta; }).join(' y ');
    guardarDirecto(btn,function(){ return ctaLote([pCuentas(filas)],txt); },txt);
  }
  function editar(n,o){
    var cam={}, lin=[], ETQ={'Grupo':'Tipo','Moneda':'Moneda','Día facturación':'Día de facturación','Día pago':'Día de pago','Cuenta de pago':'Se paga desde','Últimos 4':'Últimos 4 dígitos','Incluir en total':'Incluir en el total'};
    if(!conMov) o.Moneda=mo.value;
    var fila=a.fila||{};
    function ver(k,v){ v=String(v==null?'':v); if(k==='Incluir en total') return si(v)?'Sí':'No'; if(k==='Grupo') return (TIPOS_CTA.filter(function(x){ return GRUPO_HOJA[x[0]]===v; })[0]||[0,v])[1]; return v||'—'; }
    Object.keys(o).forEach(function(k){
      var antes=k==='Grupo'?GRUPO_HOJA[a.t]:k==='Incluir en total'?(inclCta(a)?'TRUE':'FALSE'):String(fila[k]==null?'':fila[k]);
      if(k==='Últimos 4' && !('Últimos 4' in fila) && !o[k]) return;
      if(String(o[k])!==antes && !(k==='Incluir en total' && si(o[k])===si(antes))){ cam[k]=o[k]; lin.push(ETQ[k]+': '+ver(k,antes)+' → '+ver(k,o[k])); }
    });
    var ren=n!==a.n;
    if(!ren && !lin.length){ aviso('No cambiaste nada.'); return; }
    var pasos=[], hojas=['Cuentas'];
    /* La pareja en dólares (o en pesos) de una tarjeta comparte días y cuenta de pago */
    var par=a.pareja?infoCta(a.pareja):null, camPar={};
    if(par && par.fila) ['Día facturación','Día pago','Cuenta de pago'].forEach(function(k){ if(k in cam) camPar[k]=cam[k]; });
    if(Object.keys(camPar).length) lin.push('También en «'+par.n+'» (su pareja): '+Object.keys(camPar).map(function(k){ return ETQ[k].toLowerCase(); }).join(', ')+'.');
    if(ren){
      if(botLaUsa(a.n)){ errorCampo(nom,'El bot registra «'+a.n+'» con ese nombre: si lo cambias, dejaría de reconocerla. Pídeselo a Claude.'); return; }
      var movs=movsCuenta(a.n);
      if(movs.length>MAX_RENOMBRAR){ errorCampo(nom,'Tiene '+movs.length+' movimientos: cambiarle el nombre aquí sería lento. Pídeselo a Claude.'); return; }
      /* Cuenta nueva con el nombre nuevo (mismos datos) + borrar la antigua; cada movimiento y lo que la nombra (otras cuentas, Fijos, Plan, Metas) */
      var nf={}; Object.keys(fila).forEach(function(k){ nf[k]=fila[k]; }); Object.keys(cam).forEach(function(k){ nf[k]=cam[k]; }); nf.Cuenta=n;
      pasos.push(pCuentas([nf]));
      pasos.push({accion:'borrarAux', datos:{hoja:'Cuentas', ids:[a.n]}});
      todasCtas().forEach(function(x){ if(x.n===a.n || !x.fila) return; var c2={};
        if(x.pago===a.n) c2['Cuenta de pago']=n; if(x.pareja===a.n) c2['Tarjeta pareja']=n;
        if(x===par) Object.keys(camPar).forEach(function(k){ if(!(k in c2)) c2[k]=camPar[k]; });
        if(Object.keys(c2).length) pasos.push(pAuxCampos('Cuentas',{k:'Cuenta',v:x.n},c2)); });
      movs.forEach(function(m){ var v=filaMov(m.m.raw); v[0]=m.fecha; if(v[1]===a.n) v[1]=n; if(m.m.tipoRaw==='T' && v[2]===a.n) v[2]=n; pasos.push({accion:'editar', datos:{id:m.m.id, antes:m.m.raw, despues:v}}); });
      var refs=0;
      ['Fijos','Plan','Metas'].forEach(function(h){ var c=cabe(h), k=c.indexOf('ID'); if(k<0) return;
        filasHoja(h).slice(1).forEach(function(r){ var c3={}; r.forEach(function(x,j){ if(j!==k && x===a.n && c[j]) c3[c[j]]=n; });
          if(r[k] && Object.keys(c3).length){ pasos.push(pAuxCampos(h,{k:'ID',v:r[k]},c3)); refs++; if(hojas.indexOf(h)<0) hojas.push(h); } }); });
      lin.unshift('Nombre: '+a.n+' → '+n);
      lin.push('Se cambia en '+movs.length+' movimiento'+(movs.length===1?'':'s')+(refs?' y en '+refs+' fijo'+(refs===1?'':'s')+' o ítem'+(refs===1?'':'es')+' del Plan':'')+'.');
    } else {
      pasos.push(pCuentas([Object.assign({Cuenta:a.n},cam)],['Cuenta'].concat(Object.keys(cam))));
      if(par && par.fila && Object.keys(camPar).length) pasos.push(pAuxCampos('Cuentas',{k:'Cuenta',v:par.n},camPar));
    }
    if('Incluir en total' in cam) lin.push(si(cam['Incluir en total'])?'Vuelve a sumar en Capital, A deber, Balance y Plan.':'Deja de sumar en Capital, A deber, Balance y Plan (Movimientos y Estadísticas no cambian).');
    var desc='Cuenta guardada: '+n;
    confirmarCambio(ren?'Cambiar nombre y datos':'Editar '+a.n,lin,function(){ return ctaLote(pasos,desc,hojas); },ren?'Puede tardar un poco. '+PIE_DESHACER:null,{volver:VOLVER_ED, hecho:desc});
  }
}

/* ---------- Cuadrar saldo (idea 7): se abre tocando el saldo en el detalle de la cuenta ----------
   Escribes el saldo del banco; la diferencia queda como gasto o ingreso de hoy en «Ajuste de saldo» (cuenta en Estadísticas y
   Presupuestos, para notar si los ajustes crecen). Se guarda al tiro, con «Deshacer». */
function cuadrarSaldo(a){
  var tj=a.t==='tarjeta', mon=a.m, dec=mon!=='CLP', tasa=tasaCta(a);
  var hoyTxt=tj?enMon(Math.abs(a.s),mon)+(a.s<0?' por pagar':a.s>0?' a favor':''):enMon(a.s,mon);
  var box=hojaBase('Cuadrar saldo',a.n+' · en la app: '+hoyTxt+' hoy');
  var w=el('label','creal big'); w.appendChild(el('span',null,tj?'¿Cuánto debes hoy según el banco?':'¿Cuánto tienes hoy según el banco?'));
  var i=document.createElement('input'); i.type='text'; i.inputMode=dec?'decimal':'numeric'; i.placeholder=dec?simb(mon)+'0,00':'$0'; i.autocomplete='off'; w.appendChild(i); box.appendChild(w);
  var sw=el('label','creal chk'), sg=document.createElement('input'); sg.type='checkbox'; sw.appendChild(sg); sw.appendChild(el('span',null,tj?'Está a favor (el banco te debe a ti)':'Está en negativo')); box.appendChild(sw);
  if(tj && a.s>0) sg.checked=true; if(!tj && a.s<0) sg.checked=true;
  var res=el('div','prev'); box.appendChild(res);
  box.appendChild(el('div','ayudac','Queda en Movimientos con fecha de hoy, en la categoría «Ajuste de saldo», y cuenta en Estadísticas y Presupuestos para que notes si los ajustes crecen.'+(dec && !tasa?' Sin tipo de cambio para '+mon+': el ajuste queda sin pesos.':'')));
  function leer(){ var t=String(i.value||'').replace(/[^\d,.]/g,''); if(!t) return null; var n=num(dec?t:t.replace(/[.,]/g,'')); return n==null?null:n; }
  function calc(){ var v=leer(); if(v==null) return null; var real=tj?(sg.checked?v:-v):(sg.checked?-v:v); return {real:real, dif:Math.round((real-a.s)*100)/100}; }
  function pintar(){
    if(!dec) ponerMiles(i);
    res.innerHTML=''; var c=calc(); if(!c){ res.appendChild(el('div',null,'Escribe el saldo que muestra el banco.')); return; }
    if(!Math.round(c.dif*100)){ res.appendChild(el('div',null,'Cuadra: no hay nada que ajustar.')); return; }
    var m=Math.abs(c.dif);
    res.appendChild(el('div',null,'Diferencia: '+(c.dif>0?'+':'−')+enMon(m,mon)));
    res.appendChild(el('div',null,'Se agrega '+(c.dif>0?'un ingreso':'un gasto')+' «Ajuste de saldo» de '+enMon(m,mon)+(dec&&tasa?' (≈ '+pesos(Math.round(m*tasa))+')':'')+' hoy.'));
  }
  i.addEventListener('input',pintar); sg.addEventListener('change',pintar); pintar();
  var pie=botones(box,[['Cancelar',atras],['Cuadrar',function(){
    var c=calc(), btn=this; if(!c){ errorCampo(i,'Escribe el saldo del banco.'); return; }
    if(!Math.round(c.dif*100)){ aviso('Ya cuadra: no agregué nada.'); atras(); return; }
    var m=Math.abs(c.dif), imp=dec?String(m).replace('.',','):String(Math.round(m)), clp=dec?(tasa?String(Math.round(m*tasa)):''):imp;
    var fila=[FHOY, a.n, 'Ajuste de saldo', '', 'Cuadrar saldo con el banco', clp, c.dif>0?'Ingreso':'Gasto', '', imp, mon, 'Panel', '', '', '', '', dec&&tasa?String(tasa).replace('.',','):'', 'Confirmado'];
    var txt='Saldo cuadrado: '+a.n+' ('+(c.dif>0?'+':'−')+enMon(m,mon)+')';
    guardarDirecto(btn,function(){ return guardarMov('agregar',{filas:[fila]},txt); },txt);
  }]]);
  pie.lastChild.classList.add('pri'); fijarPie(pie);
  setTimeout(function(){ try{ i.focus(); }catch(e){} },50);
}
