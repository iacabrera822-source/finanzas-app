/* Categorías (Ignacio, 7-dic-2026): ordenar, agregar, renombrar y quitar (mover sus movimientos o archivar) categorías y
   subcategorías, de gastos y de ingresos. Se abre con el ✏️ de la grilla de «Categoría» (zona.js).
   Hoja «Categorías» (bot/src/PanelApi.js, se crea sola): ID, Tipo (Gasto/Ingreso), Categoría, Subcategoría (vacía = la categoría),
   Orden, Estado («archivada»). Lo que no está en la hoja sale de lo usado en 24 meses (catalogo), después de lo ordenado; al guardar
   un nivel (categorías, o las subcategorías de una) queda entero en la hoja con su orden.
   Renombrar o mover cambia también los movimientos antiguos (Ignacio, 7-dic-2026; acción «recategorizar» del panel, de una vez) y los
   topes, fijos, reglas de mes y cobros que la nombran. Las grillas usan este orden (ctSincronizarSelect, al abrir la grilla). */
var CT_COLS=['ID','Tipo','Categoría','Subcategoría','Orden','Estado'], CT={tipo:'G', ref:[], lista:null, det:null};
function ctTipo(t){ return /^ingr/i.test(t||'')?'I':'G'; }
function ctArch(r){ return /archiv/i.test((r&&r.Estado)||''); }
function ctOrd(a,b){ return (num(a.Orden)||0)-(num(b.Orden)||0); }
/* Las categorías de un tipo, en orden: [{n, fila, arch, subs:[{n, fila, arch}]}] */
function ctModelo(tipo){
  var R=hojaObj('Categorías').filter(function(r){ return r['Categoría'] && ctTipo(r.Tipo)===tipo; }), U=catalogo(tipo), L=[], P={};
  function cat(n){ if(!P[n]){ P[n]={n:n, fila:null, arch:false, subs:[], S:{}}; L.push(P[n]); } return P[n]; }
  R.filter(function(r){ return !r['Subcategoría']; }).sort(ctOrd).forEach(function(r){ var c=cat(r['Categoría']); c.fila=r; c.arch=ctArch(r); });
  ordenar(U,function(x){ return x.n; }).forEach(function(n){ cat(n); });
  R.filter(function(r){ return r['Subcategoría']; }).sort(ctOrd).forEach(function(r){ var c=cat(r['Categoría']), s=r['Subcategoría']; if(c.S[s]) return; c.S[s]={n:s, fila:r, arch:ctArch(r)}; c.subs.push(c.S[s]); });
  L.forEach(function(c){ var u=U[c.n]; if(u) ordenar(u.subs,function(n){ return n; }).forEach(function(s){ if(!c.S[s]){ c.S[s]={n:s, fila:null, arch:false}; c.subs.push(c.S[s]); } }); });
  return L;
}
function ctBuscar(tipo,cat){ var M=ctModelo(tipo); for(var i=0;i<M.length;i++) if(M[i].n===cat) return M[i]; return null; }
function catsOrden(tipo){ return ctModelo(tipo).filter(function(c){ return !c.arch; }).map(function(c){ return c.n; }); }
function catsConSubs(){ var o={}; ['G','I'].forEach(function(t){ ctModelo(t).forEach(function(c){ if(c.subs.some(function(s){ return !s.arch; })) o[c.n]=1; }); }); return o; }
function ctCuantos(tipo,cat,sub){ return ALL.filter(function(o){ return o.m.tipoRaw===tipo && o.m.cat===cat && (sub==null || o.m.sub===sub); }).length; }

/* ---------- Grillas: el <select> de «Categoría» (o «Subcategoría») toma el orden fijo al abrir la grilla (zona.js) ---------- */
function ctTipoDe(s){   /* ¿lista de gastos o de ingresos? la que más opciones comparte */
  var v={}; [].forEach.call(s.options,function(o){ v[o.value]=1; });
  function n(t){ return catsOrden(t).filter(function(c){ return v[c]; }).length; }
  return n('I')>n('G')?'I':'G';
}
function ctOrdenarSelect(s,orden,arch){
  var ops=[].slice.call(s.options), fijos=ops.filter(function(o){ return o.value===''; }), otra=ops.filter(function(o){ return o.value==='__otra'; }), por={}, nuevo=[], v=s.value, agregadas=0;
  ops.forEach(function(o){ if(o.value!=='' && o.value!=='__otra') por[o.value]=o; });
  orden.forEach(function(n){ if(por[n]){ nuevo.push(por[n]); delete por[n]; } else { nuevo.push(new Option(n,n)); agregadas++; } });
  ops.forEach(function(o){ if(por[o.value] && !(arch[o.value] && o.value!==v)) nuevo.push(o); });
  s.innerHTML=''; fijos.concat(nuevo,otra).forEach(function(o){ s.appendChild(o); }); s.value=v;
  if(agregadas && s.disabled) s.disabled=false;
}
function ctArchSet(L){ var a={}; L.forEach(function(x){ if(x.arch) a[x.n]=1; }); return a; }
function ctSincronizarSelect(s){ var t=ctTipoDe(s), M=ctModelo(t); ctOrdenarSelect(s,catsOrden(t),ctArchSet(M)); return t; }
function ctSincronizarSub(cat,sub,tipo){
  var c=ctBuscar(tipo,cat)||ctBuscar(tipo==='I'?'G':'I',cat); if(!c || !sub) return;
  ctOrdenarSelect(sub,c.subs.filter(function(x){ return !x.arch; }).map(function(x){ return x.n; }),ctArchSet(c.subs));
}

/* ---------- Pasos para la planilla ---------- */
var CT_N=0;
function ctId(){ return 'ct'+Date.now().toString(36)+(++CT_N).toString(36); }
/* Deja un nivel entero en la hoja, en el orden de items (1, 2, 3…). cat: null = nivel de categorías; si no, la categoría madre.
   cam(item) → cambios {Categoría, Subcategoría, Estado} para ese item. */
function ctPasosNivel(tipo,cat,items,cam){
  var nuevas=[], upd=[];
  items.forEach(function(it,i){
    var c=(cam && cam(it))||{}, o=String(i+1), est=c.Estado!=null?c.Estado:(it.arch?'archivada':'');
    var cn=c['Categoría']!=null?c['Categoría']:(cat==null?it.n:cat), sn=cat==null?'':(c['Subcategoría']!=null?c['Subcategoría']:it.n);
    if(!it.fila){ nuevas.push([ctId(), tipo==='I'?'Ingreso':'Gasto', cn, sn, o, est]); return; }
    var f=it.fila; if(f['Categoría']!==cn || (f['Subcategoría']||'')!==sn || String(num(f.Orden))!==o || (f.Estado||'')!==est) upd.push([f.ID,cn,sn,o,est]);
  });
  var p=[];
  if(upd.length) p.push({accion:'guardarAux', datos:{hoja:'Categorías', columnas:['ID','Categoría','Subcategoría','Orden','Estado'], filas:upd}});
  if(nuevas.length) p.push({accion:'guardarAux', datos:{hoja:'Categorías', columnas:CT_COLS, filas:nuevas}});
  return p;
}
/* Topes, fijos, reglas de mes (hojas Plan y Fijos) y cobros que nombran la categoría: pasan al nombre nuevo */
function ctPasosRefs(de,a){
  var p=[];
  ['Plan','Fijos','Cobros'].forEach(function(h){
    var sk=h==='Cobros'?null:'Subcategoría', filas=[];
    hojaObj(h).forEach(function(r){
      if(!r.ID || r['Categoría']!==de.cat) return;
      if(de.sub!=null && (!sk || (r[sk]||'')!==de.sub)) return;
      var f=[r.ID, a.cat]; if(sk) f.push(a.sub!=null?a.sub:(r[sk]||'')); filas.push(f);
    });
    if(filas.length) p.push({accion:'guardarAux', datos:{hoja:h, columnas:sk?['ID','Categoría','Subcategoría']:['ID','Categoría'], filas:filas}});
  });
  return p;
}
function ctRefsN(de){ return ctPasosRefs(de,de).reduce(function(n,p){ return n+p.datos.filas.length; },0); }
function ctBorrar(ids){ return ids.length?[{accion:'borrarAux', datos:{hoja:'Categorías', ids:ids}}]:[]; }
var CT_HOJAS=['Categorías','Plan','Fijos','Cobros'];
/* Tras confirmar: cerrar las hojas que están sobre la lista de categorías (nivel categoría) o sobre la categoría abierta (subcategoría) */
function ctHasta(box){ return function(){ for(var i=CAPAS.length-1;i>=0;i--) if(CAPAS[i].box===box) return CAPAS.length-1-i; return CAPAS.length; }; }
function ctSobre(sub){ return ctHasta(sub?CT.det:CT.lista); }
function ctRefrescar(){ CT.ref=CT.ref.filter(function(r){ return document.contains(r.box); }); CT.ref.forEach(function(r){ r.pintar(); }); }
function ctGuardar(pasos,desc){
  if(!pasos.length){ ctRefrescar(); return Promise.resolve(); }
  return guardarLote(pasos,desc,CT_HOJAS).then(function(){ ctRefrescar(); });
}

/* ---------- Pantalla ---------- */
function abrirCategorias(tipo){
  if(tipo) CT.tipo=tipo;
  var box=hojaBase('Categorías','Así aparecen al elegir. Arrastra ≡ para cambiar el orden.'), cuerpo=el('div'); box.appendChild(cuerpo); CT.lista=box;
  fijarPie(botones(box,[['+ Categoría',function(){ ctNombre(null,null); }]]));
  function pintar(){
    cuerpo.innerHTML='';
    var seg=el('div','seg full ctseg'); [['G','Gastos'],['I','Ingresos']].forEach(function(x){
      var b=el('button',null,x[1]); b.type='button'; b.setAttribute('aria-pressed',CT.tipo===x[0]); b.addEventListener('click',function(){ CT.tipo=x[0]; pintar(); }); seg.appendChild(b); });
    cuerpo.appendChild(seg);
    var M=ctModelo(CT.tipo), act=M.filter(function(c){ return !c.arch; }), arc=M.filter(function(c){ return c.arch; });
    if(!act.length) cuerpo.appendChild(el('p','mcp','Todavía no hay categorías de '+(CT.tipo==='I'?'ingresos':'gastos')+'.'));
    ctLista(cuerpo,act,{
      sub:function(c){ return c.subs.filter(function(s){ return !s.arch; }).map(function(s){ return s.n; }).join(', '); },
      abrir:function(c){ ctDetalle(c.n); }, editar:function(c){ ctNombre(null,c); }, quitar:function(c){ ctQuitar(null,c); },
      orden:function(L){ return ctGuardar(ctPasosNivel(CT.tipo,null,L.concat(arc)),'Orden de categorías'); }
    });
    ctArchivadas(cuerpo,arc,function(c){ return ctGuardar(ctPasosNivel(CT.tipo,null,M,function(x){ return x.n===c.n?{Estado:''}:null; }),'Desarchivar '+c.n); });
  }
  CT.ref.push({box:box, pintar:pintar}); pintar();
}
function ctDetalle(n){
  var tipo=CT.tipo, box=hojaBase(n,tipo==='I'?'Categoría de ingresos':'Categoría de gastos'), cuerpo=el('div'); box.appendChild(cuerpo); CT.det=box;
  fijarPie(botones(box,[['+ Subcategoría',function(){ ctNombre(n,null); }]]));
  function pintar(){
    cuerpo.innerHTML=''; var c=ctBuscar(tipo,n);
    if(!c){ cuerpo.appendChild(el('p','mcp','Esta categoría ya no está en la lista.')); return; }
    botones(cuerpo,[['✏️ Renombrar',function(){ ctNombre(null,c); }],['⛔ Quitar',function(){ ctQuitar(null,c); }]]);
    var act=c.subs.filter(function(s){ return !s.arch; }), arc=c.subs.filter(function(s){ return s.arch; });
    cuerpo.appendChild(el('div','balsec','Subcategorías'));
    if(!act.length) cuerpo.appendChild(el('p','mcp','Sin subcategorías. Agrega una con «+ Subcategoría».'));
    ctLista(cuerpo,act,{
      abrir:function(s){ ctNombre(n,s); }, editar:function(s){ ctNombre(n,s); }, quitar:function(s){ ctQuitar(n,s); },
      orden:function(L){ return ctGuardar(ctPasosNivel(tipo,n,L.concat(arc)),'Orden de subcategorías de '+n); }
    });
    ctArchivadas(cuerpo,arc,function(s){ return ctGuardar(ctPasosNivel(tipo,n,c.subs,function(x){ return x.n===s.n?{Estado:''}:null; }),'Desarchivar '+s.n); });
  }
  CT.ref.push({box:box, pintar:pintar}); pintar();
}
/* Lista con ⛔ · nombre · ✏️ · ≡ (arrastrar para ordenar) */
function ctLista(host,L,op){
  var l=el('div','lcard ctlist'); host.appendChild(l);
  L.forEach(function(it){
    var r=el('div','ctrow'); r.dataset.n=it.n;
    var q=el('button','ctq','⛔'); q.type='button'; q.setAttribute('aria-label','Quitar '+it.n); q.addEventListener('click',function(){ op.quitar(it); });
    var t=el('button','ctt'); t.type='button'; t.appendChild(el('b',null,it.n)); var sb=op.sub?op.sub(it):''; if(sb) t.appendChild(el('small',null,sb));
    t.addEventListener('click',function(){ op.abrir(it); });
    var e=el('button','cte','✏️'); e.type='button'; e.setAttribute('aria-label','Renombrar '+it.n); e.addEventListener('click',function(){ op.editar(it); });
    var h=el('span','ctmov','≡'); h.setAttribute('role','button'); h.setAttribute('aria-label','Mover '+it.n+' (arrastra)');
    r.appendChild(q); r.appendChild(t); r.appendChild(e); r.appendChild(h); l.appendChild(r);
    ctArrastre(l,r,h,function(){
      var orden=[].map.call(l.children,function(x){ return x.dataset.n; });
      if(orden.join('\u0001')===L.map(function(x){ return x.n; }).join('\u0001')) return;
      var por={}; L.forEach(function(x){ por[x.n]=x; });
      op.orden(orden.map(function(n){ return por[n]; })).then(function(){ aviso('Orden guardado',true); },function(er){ aviso('No se pudo guardar el orden: '+String(er&&er.message||er),'error'); ctRefrescar(); });
    });
  });
}
function ctArrastre(l,r,h,fin){
  var y0=0, on=false;
  h.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); on=true; y0=e.clientY; r.classList.add('arr'); try{ h.setPointerCapture(e.pointerId); }catch(x){} });
  h.addEventListener('pointermove',function(e){
    if(!on) return; var dy=e.clientY-y0; r.style.transform='translateY('+dy+'px)';
    var rc=r.getBoundingClientRect(), mid=rc.top+rc.height/2, sg=r.nextElementSibling, an=r.previousElementSibling;
    if(sg){ var s=sg.getBoundingClientRect(); if(mid>s.top+s.height/2){ l.insertBefore(sg,r); y0+=sg.offsetHeight; r.style.transform='translateY('+(e.clientY-y0)+'px)'; } }
    if(an){ var a=an.getBoundingClientRect(); if(mid<a.top+a.height/2){ l.insertBefore(r,an); y0-=an.offsetHeight; r.style.transform='translateY('+(e.clientY-y0)+'px)'; } }
  });
  function soltar(){ if(!on) return; on=false; r.style.transform=''; r.classList.remove('arr'); fin(); }
  h.addEventListener('pointerup',soltar); h.addEventListener('pointercancel',soltar);
  h.addEventListener('keydown',function(e){   /* sin dedo: flechas arriba / abajo */
    if(e.key==='ArrowUp' && r.previousElementSibling){ l.insertBefore(r,r.previousElementSibling); h.focus(); fin(); e.preventDefault(); }
    if(e.key==='ArrowDown' && r.nextElementSibling){ l.insertBefore(r.nextElementSibling,r); h.focus(); fin(); e.preventDefault(); }
  });
  h.tabIndex=0;
}
function ctArchivadas(host,L,desarchivar){
  if(!L.length) return;
  var d=plegable(host,'Archivadas ('+L.length+')'), l=el('div','lcard'); d.appendChild(l);
  L.forEach(function(it){
    var r=el('div','ctrow'); r.appendChild(el('span','ctt',it.n));
    var b=el('button','btn','Desarchivar'); b.type='button';
    b.addEventListener('click',function(){ b.disabled=true; b.textContent='Guardando…'; desarchivar(it).then(function(){ aviso('Desarchivada: '+it.n,true); },function(er){ b.disabled=false; b.textContent='Desarchivar'; aviso('No se pudo: '+String(er&&er.message||er),'error'); }); });
    r.appendChild(b); l.appendChild(r);
  });
}
/* Nueva o renombrar. cat: null = categoría; si no, la categoría madre (subcategoría). it: null = nueva */
function ctNombre(cat,it){
  var tipo=CT.tipo, nivel=cat==null?'categoría':'subcategoría', nuevo=!it;
  var box=hojaBase(nuevo?'Nueva '+nivel:'Renombrar «'+it.n+'»',cat!=null?'En '+cat:(tipo==='I'?'Ingresos':'Gastos'));
  var i=campo(box,'Nombre','text',it?it.n:'',cat==null?'Ej.: 🐶 Mascotas (puede partir con un emoji)':'Ej.: Veterinario'); i.autocomplete='off';
  var b=fijarPie(botones(box,[[nuevo?'Agregar':'Revisar cambio',function(){
    var v=i.value.replace(/\s+/g,' ').trim(); if(!v){ errorCampo(i,'Escribe un nombre.'); return; }
    var hermanos=cat==null?ctModelo(tipo):((ctBuscar(tipo,cat)||{subs:[]}).subs);
    if(hermanos.some(function(x){ return x.n!==(it&&it.n) && sinT(x.n).trim()===sinT(v); })){ errorCampo(i,'Ya existe «'+v+'».'); return; }
    if(v==='__otra' || (cat==null && v===CTA_DEB)){ errorCampo(i,'Ese nombre no se puede usar.'); return; }
    if(it && v===it.n){ atras(); return; }
    if(nuevo){
      var bt=b.querySelector('button'); bt.disabled=true; bt.textContent='Guardando…';
      ctGuardar(ctPasosNivel(tipo,cat,hermanos.concat([{n:v, fila:null, arch:false}])),(cat==null?'Categoría':'Subcategoría')+' nueva: '+v)
        .then(function(){ atras(); aviso('Agregada: '+v,true); },function(er){ bt.disabled=false; bt.textContent='Agregar'; errorCampo(i,'No se pudo guardar: '+String(er&&er.message||er)); });
      return;
    }
    ctRenombrar(tipo,cat,it,v,hermanos);
  }]]));
  setTimeout(function(){ i.focus(); },60);
}
function ctRenombrar(tipo,cat,it,v,hermanos){
  var de=cat==null?{cat:it.n}:{cat:cat, sub:it.n}, a=cat==null?{cat:v}:{cat:cat, sub:v};
  var N=ctCuantos(tipo,de.cat,de.sub), R=ctRefsN(de), c=cat==null?ctBuscar(tipo,it.n):null;
  var pasos=ctPasosNivel(tipo,cat,hermanos,function(x){ return x.n===it.n?(cat==null?{'Categoría':v}:{'Subcategoría':v}):null; });
  if(c) pasos=pasos.concat(ctPasosNivel(tipo,v,c.subs));   /* sus subcategorías pasan a la categoría con el nombre nuevo */
  if(N) pasos.push({accion:'recategorizar', datos:{tipo:tipo, de:de, a:a}});
  pasos=pasos.concat(ctPasosRefs(de,a));
  var lin=['«'+it.n+'» → «'+v+'»', N?N.toLocaleString('es-CL')+' movimiento'+(N>1?'s':'')+' (también los antiguos) pasa'+(N>1?'n':'')+' al nombre nuevo.':'No tiene movimientos.'];
  if(R) lin.push('También '+R+' tope'+(R>1?'s, fijos, reglas o cobros':', fijo, regla o cobro')+' que la nombra'+(R>1?'n':'')+'.');
  confirmarCambio('Renombrar '+(cat==null?'categoría':'subcategoría'),lin,function(){ return ctGuardar(pasos,'Renombrar '+it.n+' → '+v); },null,
    {etiqueta:'Renombrar', hecho:'Renombrada: '+v, cierra:ctSobre(cat!=null), luego:ctRefrescar});
}
/* ⛔: sin movimientos se borra; con movimientos, moverlos a otra o archivarla (Ignacio, 7-dic-2026) */
function ctQuitar(cat,it){
  var tipo=CT.tipo, sub=cat!=null, catN=sub?cat:it.n, N=ctCuantos(tipo,catN,sub?it.n:null), c=sub?null:ctBuscar(tipo,it.n);
  var ids=[]; if(it.fila) ids.push(it.fila.ID); if(c) c.subs.forEach(function(s){ if(s.fila) ids.push(s.fila.ID); });
  if(!N){
    confirmarCambio('Quitar «'+it.n+'»',['No tiene movimientos: se borra de la lista'+(c && c.subs.length?' junto con sus subcategorías':'')+'.'],function(){ return ctGuardar(ctBorrar(ids),'Quitar '+it.n); },null,
      {etiqueta:'Quitar', peligro:true, hecho:'Quitada: '+it.n, cierra:ctSobre(sub), luego:ctRefrescar});
    return;
  }
  var box=hojaBase('Quitar «'+it.n+'»',N.toLocaleString('es-CL')+' movimiento'+(N>1?'s':''));
  box.appendChild(el('p','mcp','«'+it.n+'» tiene '+N.toLocaleString('es-CL')+' movimiento'+(N>1?'s':'')+'. ¿Qué hago con '+(N>1?'ellos':'él')+'?'));
  var acc=botones(box,[['Moverlos a otra '+(sub?'subcategoría':'categoría'),function(){ ctMover(cat,it,N,ids); }],['Solo archivarla',function(){
    var hermanos=sub?(ctBuscar(tipo,cat)||{subs:[]}).subs:ctModelo(tipo);
    confirmarCambio('Archivar «'+it.n+'»',['Deja de aparecer al elegir '+(sub?'subcategoría':'categoría')+'.','Sus '+N.toLocaleString('es-CL')+' movimientos quedan como están.','Puedes desarchivarla cuando quieras (abajo, en «Archivadas»).'],
      function(){ return ctGuardar(ctPasosNivel(tipo,sub?cat:null,hermanos,function(x){ return x.n===it.n?{Estado:'archivada'}:null; }),'Archivar '+it.n); },null,
      {etiqueta:'Archivar', hecho:'Archivada: '+it.n, cierra:ctSobre(sub), luego:ctRefrescar});
  }]]);
  acc.style.gridTemplateColumns='1fr'; acc.classList.add('ctacc');
}
function ctMover(cat,it,N,ids){
  var tipo=CT.tipo, sub=cat!=null, box=hojaBase('Mover '+N.toLocaleString('es-CL')+' movimiento'+(N>1?'s':''),'De «'+(sub?cat+' › ':'')+it.n+'»');
  var dc=null, ds;
  if(!sub){
    dc=opciones(campo(box,'Categoría','select'),[['','(elige)']].concat(catsOrden(tipo).filter(function(n){ return n!==it.n; }).map(function(n){ return [n,n]; })),'');
    ds=campo(box,'Subcategoría','select');
    var subs=function(){ ds.innerHTML=''; var x=dc.value?ctBuscar(tipo,dc.value):null; opciones(ds,[['','(ninguna)']].concat((x?x.subs.filter(function(s){ return !s.arch; }):[]).map(function(s){ return [s.n,s.n]; })),''); ds.disabled=!dc.value; };
    dc.addEventListener('change',subs); subs();
  } else {
    var c=ctBuscar(tipo,cat)||{subs:[]};
    ds=opciones(campo(box,'Pasar a','select'),[['','(sin subcategoría)']].concat(c.subs.filter(function(s){ return !s.arch && s.n!==it.n; }).map(function(s){ return [s.n,s.n]; })),'');
  }
  box.appendChild(el('p','mcp','También los antiguos. Después, «'+it.n+'» se borra de la lista.'));
  fijarPie(botones(box,[['Revisar',function(){
    if(dc && !dc.value){ errorCampo(dc,'Elige a qué categoría.'); return; }
    var de=sub?{cat:cat, sub:it.n}:{cat:it.n}, a=sub?{cat:cat, sub:ds.value}:{cat:dc.value, sub:ds.value};
    var dest=a.cat+(a.sub?' › '+a.sub:''), pasos=[{accion:'recategorizar', datos:{tipo:tipo, de:de, a:a}}].concat(ctPasosRefs(de,a),ctBorrar(ids)), R=ctRefsN(de);
    var lin=[N.toLocaleString('es-CL')+' movimiento'+(N>1?'s':'')+' de «'+(sub?cat+' › ':'')+it.n+'» pasan a «'+dest+'» (también los antiguos).'];
    if(R) lin.push('También '+R+' tope'+(R>1?'s, fijos, reglas o cobros':', fijo, regla o cobro')+'.');
    lin.push('«'+it.n+'» se borra de la lista.');
    confirmarCambio('Mover movimientos',lin,function(){ return ctGuardar(pasos,'Mover '+it.n+' → '+dest); },null,
      {etiqueta:'Mover', hecho:'Movidos a '+dest, cierra:ctSobre(sub), luego:ctRefrescar});
  }]]));
}
