/* Escritura en la planilla desde el teléfono (hojas Plan/Fijos/Metas; el resto se guarda por lotes del panel), deshacer, y piezas comunes de
   interfaz: avisos, confirmaciones, panel base (hojaBase), botones, campos de formulario, buscador de movimientos, errores de campo, estados vacíos, pie fijo. */
/* ---------- Escritura en la planilla (vía el endpoint con token) ---------- */
var PLAN_COLS=['ID','Mes','Tipo','Nombre','Categoría','Subcategoría','Monto','Medio','Estado','Nota'], ULT=null;
/* Hojas que el panel puede escribir (todas del panel; nunca «Movimientos»). Columna 1 = clave. */
function ncolHoja(h){ return h==='Plan'?10:((AUXD[h]&&AUXD[h][0])?AUXD[h][0].length:10); }
function letra(n){ return String.fromCharCode(64+n); }
function filasHoja(h){ var n=ncolHoja(h); return (AUXD[h]||[]).map(function(r){ var o=[]; for(var i=0;i<n;i++) o.push(r[i]==null?'':String(r[i])); return o; }); }
function filaDePlan(p){ return PLAN_COLS.map(function(c){ return p[c]==null?'':String(p[c]); }); }
function nroFila(h,id){ var v=filasHoja(h); for(var i=1;i<v.length;i++) if(v[i][0]===id) return i+1; return 0; }
function buscarRango(x){ if(!x || typeof x!=='object') return null; if(typeof x.updatedRange==='string') return x.updatedRange; for(var k in x){ var r=buscarRango(x[k]); if(r) return r; } return null; }
/* llamar(tool,input): una petición al endpoint (conexion.js) → promesa con su payload */
function llamar(tool,input){ if(!PEDIR) return Promise.reject(new Error('No hay conexión con Google Sheets.')); return PEDIR(tool,input).then(function(res){ if(tool!=='get_values') HIST=null; return res&&res.payload; }); }   /* tras escribir, «Últimos cambios» (pendientes.js) se vuelve a pedir */
function ahoraTxt(){ var d=new Date(); return FHOY+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
function nuevoCambio(){ return 'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,5); }
function refrescarHoja(h){ var rg=h+'!A1:Z'; return leerRango(rg).then(function(res){ ponerLeida(rg,res); }); }
/* Guardar por el panel (bot/src/PanelApi.js), la única puerta: deja anotado el «Deshacer», relee Movimientos y las hojas tocadas, y
   devuelve la respuesta del panel. guardarLote: varios pasos como un solo cambio (se deshacen juntos; si uno falla, no queda ninguno). */
function panelGuardar(accion,datos,desc,hojas){
  return llamar('panel',{accion:accion,datos:datos}).then(function(r){
    ULT={mov:true, c:r&&r.cambio, desc:desc, hojas:hojas}; actualizar();
    return Promise.all((hojas||[]).map(refrescarHoja)).then(function(){ return r; });
  });
}
function guardarLote(pasos,desc,hojas){ return panelGuardar('lote',{pasos:pasos},desc,hojas); }
/* ops: [{id, antes:[n], despues:[n]}] filas existentes (se verifica que no hayan cambiado); nuevas: [[n]] filas nuevas */
function escribirHoja(h,ops,nuevas,descripcion){
  var c=nuevoCambio(), sid=INPUT.spreadsheetId, filas=[], n=ncolHoja(h), L=letra(n);
  return Promise.resolve().then(function(){ return Promise.all(ops.map(function(op){
    var k=nroFila(h,op.id); if(!k) throw new Error('No encuentro «'+op.id+'» en la hoja '+h+'.');
    return llamar('get_values',{spreadsheetId:sid, range:h+'!A'+k+':'+L+k}).then(function(p){
      var v=(p&&p.values&&p.values[0])||[], actual=[]; for(var i=0;i<n;i++) actual.push(v[i]==null?'':String(v[i]));
      if(actual.join('|~|')!==op.antes.join('|~|')) throw new Error('«'+op.id+'» cambió en la planilla. Actualiza y vuelve a intentarlo.');
      filas.push({n:k, op:op});
    });
  })); }).then(function(){
    return filas.reduce(function(pr,f){ return pr.then(function(){ return llamar('update_values',{spreadsheetId:sid, range:h+'!A'+f.n+':'+L+f.n, values:[f.op.despues]}); }); },Promise.resolve());
  }).then(function(){
    if(!nuevas.length) return null;
    return llamar('append_values',{spreadsheetId:sid, range:h+'!A1', values:nuevas}).then(buscarRango);
  }).then(function(rangoNuevas){
    var resp=ops.map(function(op){ return [ahoraTxt(),c,'aux',h+':'+op.id,JSON.stringify(op.antes),JSON.stringify(op.despues),'']; })
      .concat(nuevas.map(function(r){ return [ahoraTxt(),c,'aux',h+':'+r[0],'null',JSON.stringify(r),'']; }));
    return llamar('append_values',{spreadsheetId:sid, range:'Cambios!A1', values:resp}).then(function(p){
      ULT={h:h, n:n, c:c, desc:descripcion, filas:filas, rangoNuevas:rangoNuevas, rangoCambios:buscarRango(p)};
    });
  }).then(function(){ return refrescarHoja(h); });
}
function escribirPlan(ops,nuevas,descripcion){ return escribirHoja('Plan',ops,nuevas,descripcion); }
function filasDeRango(r){ var m=/!A?(\d+)(?::[A-Z]+(\d+))?/.exec(r||''); if(!m) return null; return {de:+m[1], a:+(m[2]||m[1])}; }
var ERR_DESHACER='No se pudo deshacer. Revísalo en Pendientes › Últimos cambios.';
function deshacerUltimo(){
  if(!ULT) return; var u=ULT; ULT=null;
  if(u.mov){ aviso('Deshaciendo…'); llamar('panel',{accion:'deshacer',datos:{cambio:u.c}}).then(function(){ actualizar(); (u.hojas||[]).forEach(refrescarHoja); aviso('Deshecho: '+u.desc); },function(){ aviso(ERR_DESHACER,'error'); }); return; }
  var sid=INPUT.spreadsheetId, L=letra(u.n);
  var pr=u.filas.reduce(function(p,f){ return p.then(function(){ return llamar('update_values',{spreadsheetId:sid, range:u.h+'!A'+f.n+':'+L+f.n, values:[f.op.antes]}); }); },Promise.resolve());
  pr.then(function(){
    var r=filasDeRango(u.rangoNuevas); if(!r) return;
    var vacias=[]; for(var i=r.de;i<=r.a;i++){ var v=[]; for(var j=0;j<u.n;j++) v.push(''); vacias.push(v); }
    return llamar('update_values',{spreadsheetId:sid, range:u.h+'!A'+r.de+':'+L+r.a, values:vacias});
  }).then(function(){
    var r=filasDeRango(u.rangoCambios); if(!r) return;
    var marcas=[]; for(var i=r.de;i<=r.a;i++) marcas.push(['sí']);
    return llamar('update_values',{spreadsheetId:sid, range:'Cambios!G'+r.de+':G'+r.a, values:marcas});
  }).then(function(){ return refrescarHoja(u.h); }).then(function(){ aviso('Deshecho: '+u.desc); },function(){ aviso(ERR_DESHACER,'error'); });
}
/* ---------- Piezas comunes de interfaz (las usan todas las pestañas) ----------
   aviso(txt[,tipo]): aviso abajo, sobre la barra inferior.
     tipo true|'deshacer' → con botón «Deshacer» (3,5 s; mientras el dedo está encima no corre) · 'error' → no se cierra solo, botón «Cerrar» · sin tipo → informativo (4 s)
     Todos (menos el error) llevan ✕ y se quitan deslizándolos hacia un lado o hacia abajo (avisoGesto).
     · {boton:'Recuperar', fn, ms:10000} → informativo con un botón propio (p. ej. borrador guardado).
     Un informativo o un error NO borra un «Deshacer» vigente: se apilan (arriba el mensaje, abajo el Deshacer). */
var AV={msg:null, undo:null}, PIE_DESHACER='Podrás deshacerlo por unos segundos.';
function aviso(txt,tipo){
  var t=$('toast'), des=tipo===true||tipo==='deshacer', err=tipo==='error', obj=(tipo&&typeof tipo==='object')?tipo:null, c=el('div','tcard'+(err?' error':'')), k=des?'undo':'msg';
  c.appendChild(el('span',null,txt)); if(err) c.setAttribute('role','alert');
  if(des){
    var b=el('button','btn','Deshacer'); b.type='button'; b.addEventListener('click',function(){ quitarAviso('undo'); deshacerUltimo(); }); c.appendChild(b);
    quitarAviso('msg'); quitarAviso('undo'); AV.undo={c:c, ms:3500}; t.appendChild(c);
  } else {
    quitarAviso('msg');
    if(err){ var x=el('button','btn','Cerrar'); x.type='button'; x.addEventListener('click',function(){ quitarAviso('msg'); }); c.appendChild(x); }
    if(obj){ var rb=el('button','btn',obj.boton); rb.type='button'; rb.addEventListener('click',function(){ quitarAviso('msg'); obj.fn(); }); c.appendChild(rb); }
    AV.msg={c:c, ms:err?0:((obj&&obj.ms)||4000)}; t.insertBefore(c,AV.undo?AV.undo.c:null);
  }
  if(!err){ var cx=el('button','tx','✕'); cx.type='button'; cx.setAttribute('aria-label','Cerrar aviso'); cx.addEventListener('click',function(){ quitarAviso(k); }); c.appendChild(cx); }
  avisoReloj(k,true); avisoGesto(c,k);
  ajustarToast();
}
/* Reloj del aviso: se detiene mientras el dedo está encima y vuelve a partir al soltar */
function avisoReloj(k,on){ var a=AV[k]; if(!a) return; clearTimeout(a.t); a.t=(on&&a.ms)?setTimeout(function(){ if(AV[k]===a) quitarAviso(k); },a.ms):null; }
/* Deslizar un aviso hacia un lado o hacia abajo lo quita */
function avisoGesto(c,k){
  var x0=0,y0=0,dx=0,dy=0,on=false;
  c.addEventListener('touchstart',function(e){ if(e.touches.length!==1) return; on=true; x0=e.touches[0].clientX; y0=e.touches[0].clientY; dx=dy=0; c.style.transition='none'; avisoReloj(k,false); },{passive:true});
  c.addEventListener('touchmove',function(e){ if(!on) return; dx=e.touches[0].clientX-x0; dy=Math.max(0,e.touches[0].clientY-y0); var h=Math.abs(dx)>dy; c.style.transform=h?'translateX('+dx+'px)':'translateY('+dy+'px)'; c.style.opacity=String(1-Math.min(.7,(h?Math.abs(dx):dy*2)/300)); },{passive:true});
  function fin(){ if(!on) return; on=false; c.style.transition='transform .15s,opacity .15s';
    if(Math.abs(dx)>70 || dy>35){ c.style.transform=Math.abs(dx)>dy?'translateX('+(dx>0?1:-1)*window.innerWidth+'px)':'translateY(120px)'; c.style.opacity='0'; setTimeout(function(){ if(AV[k]&&AV[k].c===c) quitarAviso(k); },150); }
    else { c.style.transform=''; c.style.opacity=''; avisoReloj(k,true); } }
  c.addEventListener('touchend',fin); c.addEventListener('touchcancel',function(){ dx=dy=0; fin(); });
}
function quitarAviso(k){ var a=AV[k]; if(!a) return; clearTimeout(a.t); if(a.c.parentNode) a.c.parentNode.removeChild(a.c); AV[k]=null; ajustarToast(); }
/* El botón «+» (.fab) sube mientras hay aviso, para que ninguno tape al otro (--toast-h en app.css) */
function ajustarToast(){ var t=$('toast'); t.hidden=!t.children.length; try{ document.documentElement.style.setProperty('--toast-h',t.hidden?'0px':(t.offsetHeight+8)+'px'); }catch(e){} }
/* Fila de acciones fija abajo dentro de una hoja (.ficha): clase .pie-acc */
function fijarPie(acc){ acc.classList.add('pie-acc'); var f=acc.closest&&acc.closest('.ficha'); if(f && f.lastElementChild===acc) f.classList.add('con-pie'); return acc; }
/* errorCampo(input, txt): marca el campo en rojo, pone el texto bajo él, lo enfoca y lo muestra. Se limpia al escribir. Sin input → aviso. */
function errorCampo(i,txt){
  if(!i){ aviso(txt); return; }
  limpiarErrorCampo(i);
  var ref=(i.parentNode && i.parentNode.classList.contains('cb-inl'))?i.parentNode:i, m=el('div','error-campo',txt);
  m.id='errc'+(++errorCampo.n); m.setAttribute('role','alert'); ref.parentNode.insertBefore(m,ref.nextSibling);
  i.classList.add('campo-error'); i.setAttribute('aria-invalid','true'); i.setAttribute('aria-describedby',m.id); i._errc=m;
  function fuera(){ limpiarErrorCampo(i); i.removeEventListener('input',fuera); i.removeEventListener('change',fuera); }
  i.addEventListener('input',fuera); i.addEventListener('change',fuera);
  try{ i.scrollIntoView({block:'center',behavior:'smooth'}); i.focus({preventScroll:true}); }catch(e){ i.focus(); }
}
errorCampo.n=0;
function limpiarErrorCampo(i){ if(i._errc && i._errc.parentNode) i._errc.parentNode.removeChild(i._errc); i._errc=null; i.classList.remove('campo-error'); i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); }
/* vacio(txt[, accionTxt, fn]): estado vacío con texto y, si hay, un botón con la acción. Devuelve el elemento. */
function vacio(txt,accionTxt,fn){
  var d=el('div','empty vacio'); d.appendChild(el('div',null,txt));
  if(accionTxt && fn){ var b=el('button','btn',accionTxt); b.type='button'; b.addEventListener('click',fn); d.appendChild(b); }
  return d;
}
/* Vista previa y confirmación.
   op: {etiqueta:'Borrar' (texto del botón), peligro:true (botón rojo), hecho:'texto del aviso al terminar', avisa:false (ok() ya avisa),
        volver:'← Volver a editar' (texto del botón que vuelve a la hoja anterior; por omisión «← Volver» si hay hoja debajo, si no «Cancelar»)} */
function confirmarCambio(titulo,lineas,ok,pie,op){
  op=op||{}; var etq=op.etiqueta||'Confirmar', sobre=CAPAS.length>0;
  var box=el('div','ficha'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  box.appendChild(el('div','asa'));
  var fh=el('div','fh'), xx=el('div','x'), cx=el('button','btn','✕'); xx.appendChild(el('div','ftit',titulo)); cx.setAttribute('aria-label','Cerrar'); cx.addEventListener('click',atras);
  fh.appendChild(xx); fh.appendChild(cx); box.appendChild(fh);   /* el mismo encabezado de todos los paneles: título y ✕ */
  var ul=el('div','prev'); lineas.forEach(function(l){ ul.appendChild(el('div',null,l)); }); box.appendChild(ul);
  box.appendChild(el('div','pie2',pie||PIE_DESHACER));
  var pa=el('div'), er=el('div','err-acc'); er.setAttribute('role','alert'); er.hidden=true; pa.appendChild(er);
  var acc=el('div','acc'); acc.style.gridTemplateColumns='1fr 1fr';
  var bn=el('button','btn',op.volver||(sobre?'← Volver':'Cancelar')), bs=el('button','btn '+(op.peligro?'peligro':'pri'),etq);
  bn.addEventListener('click',atras);
  bs.addEventListener('click',function(){
    bs.disabled=bn.disabled=true; bs.textContent=op.peligro?'Borrando…':'Guardando…'; er.hidden=true;
    Promise.resolve().then(ok).then(function(){
      var nc=typeof op.cierra==='function'?op.cierra():op.cierra;   /* op.cierra: cuántas hojas cerrar (o una función que lo dice); por defecto, todas */
      if(nc){ for(var k=0;k<nc && CAPAS.length;k++) capaCerrar(true); navSync(); } else cerrarCapas();
      if(op.avisa!==false) aviso(op.hecho||('Guardado: '+titulo),true); if(op.luego) op.luego(); },function(e){
      bs.disabled=bn.disabled=false; bs.textContent='Reintentar';
      er.textContent=(op.peligro?'No se pudo borrar: ':'No se pudo guardar: ')+String(e&&e.message||e); er.hidden=false; });
  });
  acc.appendChild(bn); acc.appendChild(bs); pa.appendChild(acc); box.appendChild(pa);
  capaAbrir(box); fijarPie(pa); (op.peligro?bn:bs).focus();  /* al borrar, el foco queda en Cancelar */
}
/* El buscador de movimientos, el único de la app (regla 6 del plan UX): para elegir un movimiento que ya existe.
   Sin texto muestra opt.inicial(todos) (por defecto, opt.mes y el anterior); al escribir busca en todos los meses por nota, comercio,
   categoría, subcategoría, cuenta o monto (con o sin puntos). Las filas son las de siempre, agrupadas por día.
   opt: filtro(o) o lista (los elegibles), inicial, mes, ayuda, vacio, max, onPick(o), sel() → id elegido, marca(o) → etiqueta, texto */
function buscadorMov(box,opt){
  var mes=opt.mes||KHOY, mAnt=sumarMeses(mes,-1);
  box.appendChild(el('div','ffec',opt.ayuda||('Se muestran '+nombre(mes).split(' ')[0]+' y '+nombre(mAnt).split(' ')[0]+'. Escribe para buscar en todos los meses (nota, comercio, categoría, cuenta o monto).')));
  var q=document.createElement('input'); q.type='search'; q.className='bmov-q'; q.placeholder='Buscar'; q.autocomplete='off'; q.setAttribute('aria-label','Buscar movimiento'); q.value=opt.texto||''; box.appendChild(q);
  var lista=el('div','bmov'); box.appendChild(lista);
  var todos=(opt.lista||ALL).filter(function(o){ return o.fecha<=FHOY && (!opt.filtro || opt.filtro(o)); });
  function pintar(){
    var t=sinT(q.value.trim()), tn=t.replace(/[.$\s]/g,''), L;
    if(!t) L=opt.inicial?opt.inicial(todos):todos.filter(function(o){ return o.k===mes || o.k===mAnt; });
    else L=todos.filter(function(o){ return (textoMov(o)+' '+sinT(o.cat+' '+o.sub+' '+o.cuenta)).indexOf(t)>=0 || (/^\d+$/.test(tn) && String(Math.abs(Math.round(o.monto))).indexOf(tn)>=0); });
    L=L.slice(0,opt.max||80);
    var y=FHOY.slice(0,4), sel=opt.sel?opt.sel():null;
    pintarDias(lista,L,L.some(function(o){ return o.fecha.slice(0,4)!==y; }),0,{
      totDia:function(){ return []; },
      vacio:function(){ return vacio(t?'No hay movimientos que calcen.':(opt.vacio||'No hay movimientos recientes. Escribe para buscar en todos.')); },
      fila:function(o){
        var r=fila(o,{clic:opt.onPick}), mk=opt.marca&&opt.marca(o);
        if(mk){ var s=r.querySelector('.sub'); if(!s){ s=el('div','sub'); r.firstChild.appendChild(s); } s.appendChild(el('span','chip ok',mk)); }
        if(opt.sel){ r.setAttribute('aria-pressed',o.m.id===sel); if(o.m.id===sel) r.classList.add('sel'); }
        return r;
      }});
  }
  q.addEventListener('input',function(){ if(opt.onTexto) opt.onTexto(q.value); pintar(); }); pintar();
  return q;
}
function hojaBase(titulo,sub){
  var box=el('div','ficha'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  box.appendChild(el('div','asa'));
  var fh=el('div','fh'), xx=el('div','x'); xx.appendChild(el('div','ftit',titulo)); xx.appendChild(el('div','ffec',sub));
  var cerrar=el('button','btn','✕'); cerrar.setAttribute('aria-label','Cerrar'); cerrar.addEventListener('click',atras);
  fh.appendChild(xx); fh.appendChild(cerrar); box.appendChild(fh);
  return capaAbrir(box);
}
function botones(box,lst){
  var acc=el('div','acc'); acc.style.gridTemplateColumns='repeat('+Math.min(lst.length,2)+',1fr)';  /* máx. 2 por fila: botones anchos para el pulgar */
  lst.forEach(function(b){ var bt=el('button','btn',b[0]); bt.addEventListener('click',b[1]); acc.appendChild(bt); });
  box.appendChild(acc); return acc;
}
/* ---------- Piezas de formulario (las usan todos los paneles) ---------- */
function campo(box,etq,tipo,valor,ph){
  var w=el('label','creal'); w.appendChild(el('span',null,etq));
  var i=document.createElement(tipo==='select'?'select':'input'); if(tipo!=='select'){ i.type=tipo; if(tipo==='number') i.inputMode='numeric'; }
  if(ph) i.placeholder=ph; if(valor!=null && tipo!=='select') i.value=valor;
  w.appendChild(i); box.appendChild(w); return i;
}
/* Campo de monto: deja solo los dígitos y los muestra con puntos de miles mientras escribes; devuelve los dígitos */
function ponerMiles(i){ var d=String(i.value||'').replace(/[^\d]/g,''); i.value=d?fmt.format(+d):''; return d; }
function opciones(sel,lst,valor){ lst.forEach(function(x){ var o=document.createElement('option'); o.value=x[0]; o.textContent=x[1]; sel.appendChild(o); }); if(valor!=null) sel.value=valor; return sel; }
function conValor(lst,v){ if(v && !lst.some(function(x){ return x[0]===v; })) lst.push([v,v]); return lst; }
/* Guarda sin pantalla de confirmación: al terminar cierra las hojas y avisa con «Deshacer» */
function guardarDirecto(btn,fn,txt){
  var t0=btn?btn.textContent:''; if(btn){ btn.disabled=true; btn.textContent=btn.classList.contains('chk')?'…':'Guardando…'; }
  return Promise.resolve().then(fn).then(function(){ cerrarCapas(); aviso(txt,true); },
    function(e){ if(btn){ btn.disabled=false; btn.textContent=t0; } aviso('No se pudo guardar: '+String(e&&e.message||e),'error'); });
}
/* Filas de hojas con columnas por nombre (Fijos, Metas): una columna que no existe se ignora */
function cabe(h){ return ((AUXD[h]&&AUXD[h][0])||[]).map(function(x){ return String(x).trim(); }); }
function tieneCol(h,c){ return cabe(h).indexOf(c)>=0; }
function plegable(host,titulo,cls){ var d=el('details','masop'+(cls?' '+cls:'')); d.appendChild(el('summary',null,titulo)); host.appendChild(d); return d; }
