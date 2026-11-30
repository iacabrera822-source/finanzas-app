/* Escritura en la planilla (hojas Plan/Fijos/Metas/Cuentas), deshacer y piezas comunes de interfaz: avisos, confirmaciones, errores de campo, estados vacíos, pie fijo. */
/* ---------- Escritura en la planilla (vía el endpoint con token) ---------- */
var PLAN_COLS=['ID','Mes','Tipo','Nombre','Categoría','Subcategoría','Monto','Medio','Estado','Nota'], ULT=null;
/* Hojas que el panel puede escribir (todas del panel; nunca «Movimientos»). Columna 1 = clave. */
function ncolHoja(h){ return h==='Plan'?10:((AUXD[h]&&AUXD[h][0])?AUXD[h][0].length:10); }
function letra(n){ return String.fromCharCode(64+n); }
function filasHoja(h){ var n=ncolHoja(h); return (AUXD[h]||[]).map(function(r){ var o=[]; for(var i=0;i<n;i++) o.push(r[i]==null?'':String(r[i])); return o; }); }
function filaDePlan(p){ return PLAN_COLS.map(function(c){ return p[c]==null?'':String(p[c]); }); }
function nroFila(h,id){ var v=filasHoja(h); for(var i=1;i<v.length;i++) if(v[i][0]===id) return i+1; return 0; }
function buscarRango(x){ if(!x || typeof x!=='object') return null; if(typeof x.updatedRange==='string') return x.updatedRange; for(var k in x){ var r=buscarRango(x[k]); if(r) return r; } return null; }
function payloadDe(res){ var p=res&&res.payload; if(p===undefined && res && res.content && res.content[0] && typeof res.content[0].text==='string'){ try{ p=JSON.parse(res.content[0].text); }catch(e){} } return p; }
function llamar(tool,input){ if(!MCP) return Promise.reject(new Error('No hay conexión con Google Sheets.')); return MCP.callTool(SRV,tool,input).then(payloadDe); }
function ahoraTxt(){ var d=new Date(); return FHOY+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
function nuevoCambio(){ return 'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,5); }
function refrescarHoja(h){
  return MCP.callTool(SRV,TOOL,{spreadsheetId:INPUT.spreadsheetId, range:h+'!A1:Z'})
    .then(function(res){ var v=valoresDe(res); if(v){ AUXD[h]=v; if(h==='Cuentas') recalcSaldos(); dibujar(); } });
}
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
     tipo true|'deshacer' → con botón «Deshacer» (25 s) · 'error' → no se cierra solo, botón «Cerrar» · sin tipo → informativo (5 s)
     · {boton:'Recuperar', fn, ms:10000} → informativo con un botón propio (p. ej. borrador guardado).
     Un informativo o un error NO borra un «Deshacer» vigente: se apilan (arriba el mensaje, abajo el Deshacer). */
var AV={msg:null, undo:null}, PIE_DESHACER='Podrás deshacerlo por unos segundos.';
function aviso(txt,tipo){
  var t=$('toast'), des=tipo===true||tipo==='deshacer', err=tipo==='error', obj=(tipo&&typeof tipo==='object')?tipo:null, c=el('div','tcard'+(err?' error':''));
  c.appendChild(el('span',null,txt)); if(err) c.setAttribute('role','alert');
  if(des){
    var b=el('button','btn','Deshacer'); b.type='button'; b.addEventListener('click',function(){ quitarAviso('undo'); deshacerUltimo(); }); c.appendChild(b);
    quitarAviso('msg'); quitarAviso('undo'); AV.undo={c:c, t:setTimeout(function(){ quitarAviso('undo'); },25000)}; t.appendChild(c);
  } else {
    quitarAviso('msg');
    if(err){ var x=el('button','btn','Cerrar'); x.type='button'; x.addEventListener('click',function(){ quitarAviso('msg'); }); c.appendChild(x); }
    if(obj){ var rb=el('button','btn',obj.boton); rb.type='button'; rb.addEventListener('click',function(){ quitarAviso('msg'); obj.fn(); }); c.appendChild(rb); }
    AV.msg={c:c, t:err?null:setTimeout(function(){ quitarAviso('msg'); },(obj&&obj.ms)||5000)}; t.insertBefore(c,AV.undo?AV.undo.c:null);
  }
  ajustarToast();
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
  box.appendChild(el('div','asa')); box.appendChild(el('div','ftit',titulo));
  var ul=el('div','prev'); lineas.forEach(function(l){ ul.appendChild(el('div',null,l)); }); box.appendChild(ul);
  box.appendChild(el('div','pie2',pie||PIE_DESHACER));
  var pa=el('div'), er=el('div','err-acc'); er.setAttribute('role','alert'); er.hidden=true; pa.appendChild(er);
  var acc=el('div','acc'); acc.style.gridTemplateColumns='1fr 1fr';
  var bn=el('button','btn',op.volver||(sobre?'← Volver':'Cancelar')), bs=el('button','btn '+(op.peligro?'peligro':'pri'),etq);
  bn.addEventListener('click',atras);
  bs.addEventListener('click',function(){
    bs.disabled=bn.disabled=true; bs.textContent=op.peligro?'Borrando…':'Guardando…'; er.hidden=true;
    Promise.resolve().then(ok).then(function(){ cerrarCapas(); if(op.avisa!==false) aviso(op.hecho||('Guardado: '+titulo),true); },function(e){
      bs.disabled=bn.disabled=false; bs.textContent='Reintentar';
      er.textContent=(op.peligro?'No se pudo borrar: ':'No se pudo guardar: ')+String(e&&e.message||e); er.hidden=false; });
  });
  acc.appendChild(bn); acc.appendChild(bs); pa.appendChild(acc); box.appendChild(pa);
  capaAbrir(box); fijarPie(pa); (op.peligro?bn:bs).focus();  /* al borrar, el foco queda en Cancelar */
}
function cambiarItem(x,cambios,titulo,detalle){
  var antes=filaDePlan(x.p), despues=antes.slice();
  Object.keys(cambios).forEach(function(k){ despues[PLAN_COLS.indexOf(k)]=cambios[k]; });
  confirmarCambio(titulo,detalle,function(){ return escribirPlan([{id:x.p.ID, antes:antes, despues:despues}],[],titulo); });
}
/* Buscador de movimientos para asociar: sin texto muestra este mes y el anterior; con texto, todos los meses */
function selectorMov(box,filtro,mes,onPick){
  var mAnt=sumarMeses(mes,-1);
  box.appendChild(el('h2',null,'Asociar a un movimiento'));
  box.appendChild(el('div','ffec','Se muestran '+nombre(mes).split(' ')[0]+' y '+nombre(mAnt).split(' ')[0]+'. Escribe para buscar en todos los meses (nota, comercio, categoría, subcategoría, cuenta o monto).'));
  var q=document.createElement('input'); q.type='search'; q.placeholder='Buscar'; q.style.width='100%'; q.style.marginTop='6px'; box.appendChild(q);
  var lista=el('div','lcard'); lista.style.marginTop='8px'; box.appendChild(lista);
  var todos=ALL.filter(function(o){ return o.fecha<=FHOY && filtro(o); });
  function pintar(){
    lista.innerHTML=''; var t=sinT(q.value.trim()), n=0;
    (t?todos:todos.filter(function(o){ return o.k===mes || o.k===mAnt; })).forEach(function(o){
      if(t && (textoMov(o)+' '+sinT(o.cat+' '+o.sub+' '+o.cuenta)+' '+Math.abs(Math.round(o.monto))).indexOf(t)<0) return; if(++n>80) return;
      var r=el('div','row rowc'), tt=el('div','t'); tt.appendChild(el('b',null,ocTxt(o.nota||o.cat)));
      tt.appendChild(el('div','sub',o.cat+(o.sub?' · '+o.sub:'')+' · '+o.cuenta+' · '+fechaCorta(o.fecha)+(o.k!==mes?' '+o.fecha.slice(0,4):''))); r.appendChild(tt);
      r.appendChild(el('div','amt'+(o.monto<0?' neg':''),pesos(o.monto))); r.tabIndex=0;
      r.addEventListener('click',function(){ onPick(o); });
      lista.appendChild(r);
    });
    if(!n) lista.appendChild(el('div','empty','No hay movimientos que calcen.'));
  }
  q.addEventListener('input',pintar); pintar();
}
/* Campo «monto real» (opcional): para cuando lo que costó no es el movimiento completo o no hay movimiento */
function campoReal(box,valor,ayuda){
  var w=el('label','creal'); w.appendChild(el('span',null,'Monto real (opcional)'));
  var i=document.createElement('input'); i.type='number'; i.inputMode='numeric'; i.placeholder=ayuda; if(valor!=null) i.value=Math.round(valor);
  w.appendChild(i); box.appendChild(w); return i;
}
function leerReal(i){ var v=String(i.value||'').replace(/[^\d-]/g,''); return v===''?null:+v; }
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
/* Gasto puntual o por cobrar */
function abrirItem(x,R){
  var hecho=x.tipo==='Por cobrar'?'Recibido':'Hecho';
  var box=hojaBase(x.p.Nombre,x.tipo+' · presupuestado '+pesos(x.monto)+' · '+nombre(x.p.Mes)+(x.mov?' · '+(x.estado==='detectado'?'parece ser':'asociado a')+': '+ocTxt(x.mov.nota||x.mov.cat):''));
  var ir=campoReal(box,realDe(x.p),'vacío = monto del movimiento');
  botones(box,[
    ['Marcar '+hecho.toLowerCase(),function(){ var r=leerReal(ir); cambiarItem(x,{Estado:'Hecho', Nota:notaCon(x.p.Nota,{mov:x.mov?claveMov(x.mov):null, real:r})},x.p.Nombre+': '+hecho.toLowerCase(),['Estado: '+(x.p.Estado||'—')+' → Hecho'].concat(r!=null?['Monto real: '+pesos(r)+' (presupuestado '+pesos(x.monto)+')']:[])); }],
    ['Descartar',function(){ cambiarItem(x,{Estado:'Descartado'},x.p.Nombre+': descartado',['Estado: '+(x.p.Estado||'—')+' → Descartado','Deja de contar en el plan.']); }],
    ['Volver a pendiente',function(){ cambiarItem(x,{Estado:'Pendiente', Nota:notaCon(x.p.Nota,{})},x.p.Nombre+': pendiente',['Estado: '+(x.p.Estado||'—')+' → Pendiente','Se quita la asociación y el monto real.']); }]
  ]);
  bloqueEditar(box,x.p,true);
  selectorMov(box,x.tipo==='Por cobrar'?R.esMovCobro:R.esMovPunt,x.p.Mes,function(o){
    var r=leerReal(ir);
    cambiarItem(x,{Estado:'Hecho', Nota:notaCon(x.p.Nota,{mov:claveMov(o), real:r})},x.p.Nombre+': asociado',
      ['Asociar a: '+(o.nota||o.cat)+' ('+pesos(o.monto)+', '+fechaCorta(o.fecha)+')','Estado: '+(x.p.Estado||'—')+' → Hecho',
       'Monto que cuenta: '+pesos(r!=null?r:Math.abs(o.monto))+' (presupuestado '+pesos(x.monto)+')']);
  });
}
/* Fijo: ajuste solo para este mes, guardado como fila Tipo «Fijo» en la hoja Plan */
function guardarAjusteFijo(x,M,estado,marcas,titulo,detalle){
  var nota=notaCon(x.fila?x.fila.Nota:'',Object.assign({fijo:x.f.ID},marcas));
  if(x.fila){
    var antes=filaDePlan(x.fila), despues=antes.slice(); despues[8]=estado; despues[9]=nota;
    confirmarCambio(titulo,detalle,function(){ return escribirPlan([{id:x.fila.ID, antes:antes, despues:despues}],[],titulo); });
  } else {
    var nueva=['f-'+x.f.ID+'-'+M, M, 'Fijo', x.nombre, x.f['Categoría']||'', x.f['Subcategoría']||'', x.monto!=null?String(Math.round(x.monto)):'', x.f.Medio||'', estado, nota];
    confirmarCambio(titulo,detalle,function(){ return escribirPlan([],[nueva],titulo); });
  }
}
function abrirFijo(x,R){
  var M=R.M, est={pagado:'pagado',pendiente:'pendiente',omitido:'no toca este mes',pausado:'pausado',no:'no toca este mes',falto:'no lo encontré'}[x.estado]||x.estado;
  var box=hojaBase(x.nombre,'Fijo · '+(x.monto!=null?pesos(x.monto):'')+(x.orig?' ('+x.orig+')':'')+' · '+(x.f.Medio||'')+' · '+nombre(M)+': '+est+(x.aj?' (ajustado a mano)':''));
  if(x.mov){ var vm=el('button','btn','Ver el movimiento: '+ocTxt(x.mov.nota||x.mov.cat)+' · '+fechaCorta(x.mov.fecha)); vm.style.width='100%'; vm.style.margin='8px 0';
    vm.addEventListener('click',function(){ ficha(x.mov); }); box.appendChild(vm); }
  if(x.t==='pausado'){ box.appendChild(el('div','note','Este fijo está pausado: no se cuenta en el plan.')); }
  var ir=campoReal(box,x.aj?x.real:null,'vacío = monto del movimiento');
  var lst=[
    ['No toca este mes',function(){ guardarAjusteFijo(x,M,'Descartado',{},x.nombre+': no toca en '+nombre(M).split(' ')[0],['Este mes no cuenta en el plan.','El próximo mes vuelve a aparecer como siempre.']); }],
    ['Marcar '+(x.tipo==='I'?'recibido':'pagado'),function(){ var r=leerReal(ir); guardarAjusteFijo(x,M,'Hecho',{mov:x.mov?claveMov(x.mov):null, real:r},x.nombre+': '+(x.tipo==='I'?'recibido':'pagado'),['Queda como '+(x.tipo==='I'?'recibido':'pagado')+' en '+nombre(M)+'.'].concat(r!=null?['Monto real: '+pesos(r)]:[])); }]
  ];
  if(x.aj) lst.push(['Volver a automático',function(){ guardarAjusteFijo(x,M,'Pendiente',{},x.nombre+': automático',['Se quita el ajuste de este mes; el panel vuelve a buscar el cobro solo.']); }]);
  botones(box,lst);
  bloqueMontoFijo(box,x,M);
  selectorMov(box,function(o){ return x.tipo==='I'?o.tipo==='I':(o.tipo==='G' && o.monto>0); },M,function(o){
    var r=leerReal(ir);
    guardarAjusteFijo(x,M,'Hecho',{mov:claveMov(o), real:r},x.nombre+': asociado',
      ['Asociar a: '+(o.nota||o.cat)+' ('+pesos(o.monto)+', '+fechaCorta(o.fecha)+')','Queda como pagado en '+nombre(M)+'.']);
  });
}
