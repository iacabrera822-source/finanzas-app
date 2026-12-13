/* Guardado instantáneo (13-dic-2026, pedido por Ignacio): al guardar, el cambio se ve AL TIRO y la planilla se entera por detrás.
   · Todo lo que se guarda (panelGuardar, escritura.js) entra a una cola: se aplica en el teléfono con las mismas reglas del panel
     (SIM = espejo de bot/src/PanelApi.js) y se manda a la planilla de a uno, en orden. La cola queda guardada en el teléfono
     (localStorage «finanzas.cola»): si se cierra la app o no hay conexión, se manda sola al volver.
   · La planilla sigue mandando: lo que se ve = lo último que dijo la nube (NUBE) + lo que falta por confirmar (GUARD). Cuando la
     planilla confirma un guardado, se relee y ese guardado sale de la cola. Si lo rechaza, se saca (con lo que dependía de él), la
     vista vuelve a lo que dice la planilla y se avisa.
   · Cada guardado lleva una clave (idem): si hay que reintentarlo, la planilla no lo repite (PanelApi.js, panelAccion).
   · Lo que no se sabe simular (filas antiguas sin ID, otra moneda al dividir…) espera la respuesta de la planilla, como antes. */
var GUARD=[], COLA_KEY='finanzas.cola', NUBE={mov:null, aux:{}, sq:{}}, VISTA_LOC={}, ESPERA={}, COLA_OCUP=false, COLA_SQ=1, COLA_LEE={}, IDEM_OK=false;
var COLA_MAX_DUDA=5*3600000;          /* la planilla recuerda 6 h cada guardado: pasado eso, uno dudoso se reintenta sobre la fila como esté hoy (colaAndar) */
var AUX_CLAVE={Cuentas:'Cuenta'}, AUX_COLS_NUEVAS={Cuentas:['Últimos 4']};   /* como PANEL.AUX y PANEL.COLS_NUEVAS (PanelApi.js) */

/* ---------- La cola en el teléfono ---------- */
function colaId(p){ var s=''; for(var i=0;i<12;i++) s+=Math.floor(Math.random()*16).toString(16); return (p||'k')+s; }
function colaOp(id){ for(var i=0;i<GUARD.length;i++) if(GUARD[i].id===id) return GUARD[i]; return null; }
function colaGuardar(){
  try{
    var L=GUARD.filter(function(op){ return op.sim || op.accion==='deshacer'; });   /* lo que esperaba respuesta en pantalla no se retoma al reabrir */
    if(L.length) localStorage.setItem(COLA_KEY,JSON.stringify({id:INPUT.spreadsheetId, ops:L})); else localStorage.removeItem(COLA_KEY);
  }catch(e){}
}
function colaCargar(){
  try{
    var x=JSON.parse(localStorage.getItem(COLA_KEY)||'null'); if(!x || x.id!==INPUT.spreadsheetId || !Array.isArray(x.ops)) return;
    GUARD=x.ops.filter(function(op){ return op && typeof op==='object' && op.id && op.accion && op.datos && typeof op.datos==='object'; });
    GUARD.forEach(function(op){
      if(op.est==='enviando'){ op.est='cola'; op.dudoso=true; }       /* se cerró la app mientras se mandaba: no se sabe si llegó */
      if(op.est==='hecho'){ op.tAck=0; if(!op.falta) op.falta={}; }   /* guardado, faltaba releer: cualquier lectura nueva sirve */
      op.sig=0;
    });
    GUARD=GUARD.filter(function(op){ return op.est!=='hecho' || Object.keys(op.falta).length; });
  }catch(e){ GUARD=[]; }
}
function colaHaySim(){ return GUARD.some(function(op){ return op.sim; }); }
/* Guardados que ya fallaron una vez y siguen esperando (sin conexión, Google lento): el estado lo dice arriba (estado(), conexion.js) */
function colaAtrasados(){ return GUARD.filter(function(op){ return op.sim && op.est!=='hecho' && op.n>0 && (op.est==='cola' || op.n>1); }).length; }

/* ---------- La copia de trabajo: lo que dice la nube, sobre la que se repiten los guardados pendientes ---------- */
function wFila(v){ var r=[]; for(var i=0;i<17;i++) r.push(v[i]==null?'':String(v[i])); return r; }
function colaMundo(){
  var W={mov:null, aux:{}, loc:{}, toca:null, hs:null, salta:null, dudoso:false};
  if(NUBE.mov){ var v=NUBE.mov.v, hs=NUBE.mov.horas||{}; W.mov=[];
    for(var j=1;j<v.length;j++){ var r=v[j]; if(!r || !r.length || !String(r[0]||'').trim()) continue; W.mov.push({r:r, h:hs[j]||'', n:j+1}); } }
  return W;
}
function wTocar(W,hoja,k){ var x=(hoja==='Movimientos'?'m:':'a:'+hoja+':')+k; W.loc[x]=1; if(W.toca) W.toca[x]=1; if(W.hs) W.hs[hoja]=1; }
function wMovs(W){ if(!W.mov) throw new Error('sin movimientos'); return W.mov; }
function wBuscar(W,id){ var M=wMovs(W); if(!id) return -1; for(var i=0;i<M.length;i++) if(M[i].r[13]===id) return i; return -1; }
/* Una fila nueva va donde la pone el bot (insertarFilas, Bot.js): antes de la primera que no es posterior; sin hora, bajo las que tienen hora ese día */
function wInsertar(W,it){
  var M=wMovs(W), f=fecha(it.r[0]), p=M.length;
  for(var i=0;i<M.length;i++){ var fi=fecha(M[i].r[0]); if(fi && (fi<f || (fi===f && !M[i].h))){ p=i; break; } }
  M.splice(p,0,it);
}
function wHoja(W,h,cols){
  if(W.aux[h]) return W.aux[h];
  var v=NUBE.aux[h]?NUBE.aux[h].slice():null;
  if(!v || !v.length){                       /* hoja que aún no existe (Cobros y Categorías se crean solas al primer guardado) */
    var enc=h==='Cobros'?CB_COLS:h==='Categorías'?CT_COLS:h==='Plan'?PLAN_COLS:null;
    if(!enc) throw new Error('no conozco la hoja '+h);
    v=[enc.slice()];
  }
  return (W.aux[h]=v);
}
function wEnc(v){ var e=(v[0]||[]).map(function(x){ return String(x==null?'':x).trim(); }); while(e.length && !e[e.length-1]) e.pop(); return e; }
function wAuxBuscar(v,k,clave){ for(var i=1;i<v.length;i++) if(String((v[i]||[])[k]==null?'':v[i][k])===clave) return i; return 0; }

/* Textos del bot al dividir (Bot.js: notaSegura, sinMarcaDiv, marcaNotaDivision) */
function simNotaSegura(orig,nueva){
  orig=String(orig||''); nueva=String(nueva||'').trim(); if(!nueva) return orig;
  var pre=/^(Transferencia (a|de) [^—]*?|Traspaso entre cuentas propias)(?=\s—|$)/.exec(orig);
  if(pre && nueva.indexOf(pre[1].trim())!==0) nueva=pre[1].trim()+' — '+nueva;
  if(/\(USD\)\s*$/.test(orig) && !/\(USD\)\s*$/.test(nueva)) nueva+=' (USD)';
  return nueva;
}
function simSinMarcaDiv(d){ return String(d||'').replace(/\s*·?\s*compra dividida \d+\/\d+ \(total [^)]*\)\s*$/i,'').trim(); }
function simMarca(nota,k,n,tot){ var b=cpSinMarca(nota); return (b?b+' ':'')+'('+k+'/'+n+' de '+tot+')'; }

/* ---------- SIM: lo que hace cada acción del panel, sobre la copia de trabajo. Devuelve lo mismo que responde el panel.
   Si algo no calza (no está la fila, no suma, otra moneda) lanza un error: ese guardado no se simula y espera a la planilla. ---------- */
var SIM={
  agregar:function(d,W){
    var ids=[]; if(!(d.filas||[]).length) throw new Error('sin filas');
    d.filas.forEach(function(a){
      var r=wFila(a), f=fecha(r[0]); if(!f || !r[13] || a.length!==17) throw new Error('fila no válida');
      if(!r[10]) r[10]='Panel';
      var k=f.slice(0,7), mv=mesCont(r[12],k);       /* mes contable de lo nuevo: el que trae o el de las reglas (mesFilaNueva_, MesContable.js) */
      r[12]=mv!==k?mv:mesPorReglas({fecha:f, cat:r[2], sub:r[3], desc:r[7], nota:r[4]});
      if(wBuscar(W,r[13])<0) wInsertar(W,{r:r, h:'', loc:1});
      wTocar(W,'Movimientos',r[13]); ids.push(r[13]);
    });
    return {ids:ids};
  },
  editar:function(d,W){
    var i=wBuscar(W,d.id); if(i<0) throw new Error('no está');
    var it=W.mov[i], r=wFila(d.despues||[]), f=fecha(r[0]); if(!f) throw new Error('fecha no válida');
    r[13]=d.id; wTocar(W,'Movimientos',d.id);
    if(f===fecha(it.r[0])) W.mov[i]={r:r, h:it.h, n:it.n, loc:1};
    else { W.mov.splice(i,1); wInsertar(W,{r:r, h:'', loc:1}); }      /* cambió el día: se mueve a su lugar y pierde la hora (guardarFilaPorID) */
    return {id:d.id};
  },
  borrar:function(d,W){ var i=wBuscar(W,d.id); if(i<0) throw new Error('no está'); W.mov.splice(i,1); wTocar(W,'Movimientos',d.id); return {id:d.id}; },
  confirmar:function(d,W){
    var h=[]; (d.ids||[]).forEach(function(id){ var i=wBuscar(W,String(id)); if(i<0) return; var it=W.mov[i], r=wFila(it.r); r[16]='Confirmado'; r[11]='';
      W.mov[i]={r:r, h:it.h, n:it.n, loc:1}; wTocar(W,'Movimientos',String(id)); h.push(String(id)); });
    if(!h.length) throw new Error('no están'); return {ids:h};
  },
  /* panelDividir + aplicarDivision (Bot.js): la fila pasa a ser la parte 1 y las demás nacen debajo con ID base-2, base-3… */
  dividir:function(d,W){
    var i=wBuscar(W,d.id); if(i<0) throw new Error('no está');
    var it=W.mov[i], v=wFila(it.r), P=(d.partes||[]).map(function(p){ return {cat:String(p.categoria||''), sub:String(p.sub||''), nota:String(p.nota||''), m:+p.monto}; });
    if((v[9]||'CLP')!=='CLP' || P.some(function(p){ return isNaN(p.m); })) throw new Error('no se simula');
    var N=P.length, yaTot=num(v[5]);
    /* un reintento dudoso sobre una lectura que ya trae la división: no se divide de nuevo en pantalla */
    if(W.dudoso && N>1 && v[4]===simMarca(simNotaSegura(cpSinMarca(v[4]),P[0].nota),1,N,pesosReal(P.reduce(function(a,p){ return a+p.m; },0))) && yaTot===P[0].m) return {id:d.id, nuevos:[]};
    if(d.unir){                                   /* panelUnir_: las otras partes vuelven a la principal */
      var tot=yaTot||0;
      d.unir.forEach(function(x){ var j=wBuscar(W,String(x.id||'')); if(j<0 || x.id===d.id || cbBase(x.id)!==cbBase(d.id)) throw new Error('parte no válida');
        tot+=num(W.mov[j].r[5])||0; W.mov.splice(j,1); wTocar(W,'Movimientos',x.id); });
      i=wBuscar(W,d.id); v[5]=String(tot); v[8]=String(tot); if(d.tipo) v[6]=String(d.tipo);
    }
    var total=num(v[5]); if(total==null) total=num(v[8]);
    if(total==null) throw new Error('sin monto');
    wTocar(W,'Movimientos',d.id);
    if(d.unir && N===1){                           /* panelUnaParte_: la compra vuelve a una sola fila */
      if(Math.round(P[0].m)!==Math.round(total)) throw new Error('no suma');
      v[2]=P[0].cat; v[3]=P[0].sub; v[4]=simNotaSegura(cpSinMarca(v[4]),P[0].nota); if(P[0].cat===CTA_DEB) v[6]='Dinero gastado'; v[16]='Confirmado'; v[11]='';
      W.mov[i]={r:v, h:it.h, n:it.n, loc:1}; return {id:d.id, nuevos:[]};
    }
    if(N<2 || Math.round(P.reduce(function(a,p){ return a+p.m; },0))!==Math.round(total)) throw new Error('no suma');
    var nv=v[4], desc=simSinMarcaDiv(v[7]||nv), base=cbBase(d.id), tt=pesosReal(total), tipo0=v[6], extras=[], nuevos=[];
    P.forEach(function(p,k){
      var tipo=p.cat===CTA_DEB?'Dinero gastado':tipo0;
      if(!k){ v[2]=p.cat; v[3]=p.sub; v[4]=simMarca(simNotaSegura(nv,p.nota),1,N,tt); v[5]=v[8]=String(p.m); v[6]=tipo; v[7]=desc; v[9]='CLP'; v[16]='Confirmado'; v[11]=''; return; }
      var j=2; while(wBuscar(W,base+'-'+j)>=0 || nuevos.indexOf(base+'-'+j)>=0) j++;
      var r=wFila([]); r[0]=v[0]; r[1]=v[1]; r[2]=p.cat; r[3]=p.sub; r[4]=simMarca(p.nota,k+1,N,tt); r[5]=r[8]=String(p.m); r[6]=tipo; r[7]=desc; r[9]='CLP';
      r[10]=v[10]||'Telegram'; r[12]=v[12]; r[13]=base+'-'+j; r[16]='Confirmado';
      extras.push({r:r, h:it.h, loc:1}); nuevos.push(r[13]); wTocar(W,'Movimientos',r[13]);
    });
    W.mov[i]={r:v, h:it.h, n:it.n, loc:1};
    Array.prototype.splice.apply(W.mov,[i+1,0].concat(extras));
    return {id:d.id, nuevos:nuevos};
  },
  recategorizar:function(d,W){
    var de=d.de||{}, a=d.a||{}, re=d.tipo==='I'?/^ingreso/i:/^gasto/i, M=wMovs(W), n=0; if(!de.cat || !a.cat) throw new Error('falta la categoría');
    for(var i=0;i<M.length;i++){ var it=M[i], r0=it.r;
      if(String(r0[2]||'')!==String(de.cat) || !re.test(String(r0[6]||'')) || (de.sub!=null && String(r0[3]||'')!==String(de.sub))) continue;
      var r=wFila(r0); r[2]=String(a.cat); if(a.sub!=null) r[3]=String(a.sub);
      M[i]={r:r, h:it.h, n:it.n, loc:1}; if(r[13]) wTocar(W,'Movimientos',r[13]); n++; }
    if(W.hs) W.hs.Movimientos=1;
    return {n:n};
  },
  guardarAux:function(d,W){
    var h=d.hoja, v=wHoja(W,h), enc=wEnc(v), claves=[];
    var k=enc.indexOf(AUX_CLAVE[h]||'ID'); if(k<0) throw new Error('sin columna clave');
    var map=null;
    if(d.columnas){
      d.columnas.forEach(function(nom){ nom=String(nom||'').trim(); if(nom && enc.indexOf(nom)<0 && (AUX_COLS_NUEVAS[h]||[]).indexOf(nom)>=0){ enc.push(nom); v[0]=enc.slice(); } });
      map=d.columnas.map(function(nom){ return enc.indexOf(String(nom||'').trim()); });
    }
    (d.filas||[]).forEach(function(f0){
      var f=f0;
      if(map){ if(!f0 || f0.length!==map.length) throw new Error('fila no válida'); f=enc.map(function(){ return ''; }); map.forEach(function(j,i){ if(j>=0) f[j]=f0[i]; }); }
      if(!f || f.length!==enc.length) throw new Error('fila no válida');
      f=f.map(function(x){ return x==null?'':String(x); });
      var clave=f[k]; if(!clave) throw new Error('sin clave');
      var n=wAuxBuscar(v,k,clave);
      if(n){ if(map){ var a0=v[n]; f=f.map(function(x,j){ return map.indexOf(j)>=0?x:(a0[j]==null?'':String(a0[j])); }); } v[n]=f; } else v.push(f);
      wTocar(W,h,clave); claves.push(clave);
    });
    return {claves:claves};
  },
  borrarAux:function(d,W){
    var h=d.hoja, v=wHoja(W,h), k=wEnc(v).indexOf(AUX_CLAVE[h]||'ID'), hechas=[]; if(k<0) throw new Error('sin columna clave');
    (d.ids||[]).forEach(function(c){ var n=wAuxBuscar(v,k,String(c)); wTocar(W,h,String(c)); if(!n) return; v.splice(n,1); hechas.push(String(c)); });
    return {claves:hechas};
  },
  lote:function(d,W){
    if(!(d.pasos||[]).length) throw new Error('lote vacío');
    return {resultados:d.pasos.map(function(p){ if(!p || p.accion==='lote') throw new Error('paso no válido'); return simPaso(p.accion,p.datos||{},W); })};
  }
};
var SIM_AUX={guardarAux:1, borrarAux:1};
function simPaso(accion,d,W){
  if(!SIM[accion]) throw new Error('no se simula '+accion);
  if(W.salta && accion!=='lote' && W.salta[SIM_AUX[accion]?d.hoja:'Movimientos']) return null;   /* esa hoja ya trae este guardado */
  return SIM[accion](d,W);
}
/* Repite sobre la copia los guardados de la cola. Cada uno entero o nada (si uno no calza con lo que hay ahora, no se muestra a medias). */
function colaRepetir(W){
  GUARD.forEach(function(op){
    if(!op.sim) return;
    var b={mov:W.mov?W.mov.slice():null, aux:{}, loc:{}}, k;
    for(k in W.aux) b.aux[k]=W.aux[k].slice(); for(k in W.loc) b.loc[k]=1;
    W.salta=null; W.dudoso=!!op.dudoso;
    if(op.est==='hecho'){ W.salta={}; Object.keys(op.hs||{}).forEach(function(h){ if(!op.falta[h]) W.salta[h]=1; }); }
    try{ simPaso(op.accion,op.datos,W); }catch(e){ W.mov=b.mov; W.aux=b.aux; W.loc=b.loc; }
  });
  W.salta=null; W.dudoso=false;
}
/* Filas tal como las dejó un guardado nuestro. Un formulario abierto sobre una de ellas trae ese «antes» (no el texto de la planilla):
   al guardarlo se pone al día con la fila de la planilla, igual que si el guardado anterior siguiera sin confirmar (colaPreparar). */
var PROPIO={};
function colaEsPropia(k,r){
  return !!r && (PROPIO[k]||[]).some(function(s){ for(var i=0;i<Math.min(s.length,r.length);i++) if(s[i]!==String(r[i]==null?'':r[i]).trim()) return false; return true; });
}
function colaPropia(k,r){
  if(!r || colaEsPropia(k,r)) return;
  (PROPIO[k]=PROPIO[k]||[]).push(r.map(function(x){ return String(x==null?'':x).trim(); })); if(PROPIO[k].length>6) PROPIO[k].shift();
}
function colaFilaAux(v,h,clave){ if(!v) return null; var c=wEnc(v).indexOf(AUX_CLAVE[h]||'ID'), n=c<0?0:wAuxBuscar(v,c,clave); return n?v[n]:null; }
/* Deja en pantalla la copia: hojas auxiliares, movimientos, saldos y dibujo */
function colaPoner(W){
  VISTA_LOC=W.loc; var k;
  try{
    for(k in W.loc) if(k.slice(0,2)==='a:'){ var kk=k.slice(2), pp=kk.indexOf(':'), hh=kk.slice(0,pp); colaPropia(k,colaFilaAux(W.aux[hh],hh,kk.slice(pp+1))); }
    if(W.mov) W.mov.forEach(function(it){ if(it.loc && it.r[13]) colaPropia('m:'+it.r[13],it.r); });
  }catch(e){ console.warn(e); }
  for(k in NUBE.aux) AUXD[k]=NUBE.aux[k];
  for(k in W.aux) AUXD[k]=W.aux[k];
  if(!W.mov){ if(listo){ recalcSaldos(); dibujar(); } return; }
  var movs=[], malas=0;
  W.mov.forEach(function(it){ var m=desdeHoja(it.r,it.n); if(!m){ malas++; return; } if(it.h) m.hora=it.h; if(it.loc) m.loc=1; movs.push(m); });
  cargar(movs, malas?(malas+' fila'+(malas>1?'s':'')+' con una fecha que no entiendo quedaron fuera.'):'');
}
/* Lo que se ve = la nube + la cola */
function colaVista(){
  var W=colaMundo();
  try{ colaRepetir(W); }catch(e){ console.warn(e); W=colaMundo(); }   /* pase lo que pase con la cola, lo que dice la planilla se muestra */
  colaPoner(W);
}

/* ---------- Entrar a la cola ---------- */
function colaItems(accion,d,f){   /* cada {id, antes[, despues]} de Movimientos que trae un guardado */
  if(accion==='lote'){ (d.pasos||[]).forEach(function(p){ if(p) colaItems(p.accion,p.datos||{},f); }); return; }
  if(accion==='editar' || accion==='borrar' || accion==='dividir'){ f(d); (d.unir||[]).forEach(f); }
}
function colaPasos(accion,d,f){ if(accion==='lote') (d.pasos||[]).forEach(function(p){ if(p) f(p.accion,p.datos||{}); }); else f(accion,d); }
/* Columnas que el formulario cambió (fechas y montos se comparan por su valor, no por cómo están escritos) */
function colaCambiadas(a,b){
  var c=[]; for(var i=0;i<17;i++){ var x=a[i]==null?'':String(a[i]).trim(), y=b[i]==null?'':String(b[i]).trim();
    if(i===0){ x=fecha(x)||x; y=fecha(y)||y; } else if(i===5 || i===8 || i===15){ var nx=num(x), ny=num(y); x=nx==null?'':String(nx); y=ny==null?'':String(ny); }
    if(x!==y) c.push(i); }
  return c;
}
/* Prepara un guardado: pone los ID de lo nuevo, anota qué filas vienen de un guardado aún sin confirmar (se ponen al día al mandar,
   colaAlDia) y lo prueba sobre lo que se ve. Devuelve {r, W} o lanza un error si no se puede simular. */
function colaPreparar(op){
  var sinId=false; op.rb=false;
  colaPasos(op.accion,op.datos,function(a,d){
    if(a==='agregar') (d.filas||[]).forEach(function(f){ if(f && f.length===17 && !String(f[13]==null?'':f[13])) f[13]=colaId('b'); });   /* mismo formato que nuevoId() del bot */
    if(SIM_AUX[a] && d.antes) Object.keys(d.antes).forEach(function(k){ var x='a:'+d.hoja+':'+k, ant=d.antes[k];
      if(VISTA_LOC[x]){ delete d.antes[k]; return; }                 /* fila con un guardado nuestro sin confirmar: no se compara */
      if(!ant || !colaEsPropia(x,ant)) return;                        /* el formulario la vio como la dejamos nosotros: se compara con lo que dice hoy la planilla */
      var nb=colaFilaAux(NUBE.aux[d.hoja],d.hoja,k); if(nb) d.antes[k]=ant.map(function(_,i){ return nb[i]==null?'':String(nb[i]); }); else delete d.antes[k]; });
  });
  colaItems(op.accion,op.datos,function(x){
    if(!x.id || !x.antes) sinId=true;
    else if(VISTA_LOC['m:'+x.id] || colaEsPropia('m:'+x.id,x.antes)){ op.rb=true; x._rb=x.despues?colaCambiadas(x.antes,x.despues):[]; }
  });
  if(sinId) throw new Error('fila sin ID');
  var W=colaMundo(); colaRepetir(W);
  W.toca={}; W.hs={};
  var r=simPaso(op.accion,op.datos,W);
  op.toca=W.toca; op.hs=W.hs; (op.hojas||[]).forEach(function(h){ op.hs[h]=1; });
  W.toca=W.hs=null;
  return {r:r, W:W};
}
/* La única puerta para guardar por el panel (la usa panelGuardar, escritura.js) */
function colaEntrar(accion,datos,desc,hojas){
  if(!PEDIR) return Promise.reject(new Error('No hay conexión con Google Sheets.'));
  var op={id:colaId(), accion:accion, datos:datos, desc:desc, hojas:hojas||[], est:'cola', t:Date.now(), n:0}, p=null;
  try{ p=colaPreparar(op); }catch(e){ p=null; }
  if(!p) return colaEsperar(op);
  op.sim=true; GUARD.push(op); colaGuardar();
  ULT={op:op.id, desc:desc, hojas:Object.keys(op.hs)};
  try{ colaPoner(p.W); }catch(e){ console.warn(e); }
  colaEstado(); colaAndar();
  return Promise.resolve(p.r);
}
/* Como antes: se manda y se espera la respuesta (lo que no se simula, y «Deshacer» de algo que ya salió) */
function colaEsperar(op){
  colaItems(op.accion,op.datos,function(x){ delete x._rb; }); op.rb=false;
  op.sim=false; op.est='cola'; op.n=0; op.t=op.t||Date.now(); if(!op.id) op.id=colaId();
  op.hs={Movimientos:1}; (op.hojas||[]).forEach(function(h){ op.hs[h]=1; });
  if(colaAtrasados() || navigator.onLine===false) return Promise.reject(new Error(navigator.onLine===false?'sin conexión':'hay cambios anteriores que todavía no llegan a la planilla; inténtalo cuando se guarden'));
  return new Promise(function(ok,ko){ ESPERA[op.id]={ok:ok, ko:ko}; GUARD.push(op); if(op.accion==='deshacer') colaGuardar(); colaEstado(); colaAndar(); });
}

/* ---------- Mandar a la planilla, de a uno ---------- */
function colaSiguiente(){ for(var i=0;i<GUARD.length;i++) if(GUARD[i].est!=='hecho') return GUARD[i]; return null; }
function colaAndar(){
  if(COLA_OCUP || !PEDIR || !listo) return;
  var op=colaSiguiente(); if(!op) return;
  if(op.sig && Date.now()<op.sig) return;                                  /* esperando para reintentar */
  if(op.rb && GUARD.some(function(x){ return x.est==='hecho'; })){ colaReleer(); return; }   /* primero la lectura que trae lo anterior */
  if(op.accion==='deshacer' && !op.datos.cambio){                          /* lo que iba a deshacer no alcanzó a guardarse */
    colaSacar([op],new Error('Ese cambio no se había guardado.')); colaAndar(); return;
  }
  if(op.dudoso){
    if(!IDEM_OK){ colaSaberIdem(op); return; }
    /* muy viejo: la planilla ya olvidó su clave. Lo nuevo no se duplica (su ID ya existiría: «duplicado» = ya estaba guardado, colaTropiezo)
       y lo editado se manda sobre la fila como esté hoy (si ya se había aplicado, queda igual) */
    if(Date.now()-(op.t1||op.t)>COLA_MAX_DUDA){ colaItems(op.accion,op.datos,function(x){ if(x.id && x.antes && !x._rb) x._rb=x.despues?colaCambiadas(x.antes,x.despues):[]; }); op.rb=true; }
  }
  COLA_OCUP=true; op.est='enviando'; op.n=(op.n||0)+1; if(!op.t1) op.t1=Date.now(); op.red=navigator.onLine!==false; colaGuardar(); colaEstado();
  PEDIR('panel',{accion:op.accion, datos:colaAlDia(op), idem:op.id}).then(function(res){ colaListo(op,res&&res.payload); },function(e){ colaTropiezo(op,e); });
}
/* Lo que se manda: sin marcas internas y, en las filas que venían de un guardado sin confirmar, el «antes» que tiene hoy la planilla
   y el «después» = eso mismo con solo las columnas que el formulario cambió */
function colaAlDia(op){
  var d=JSON.parse(JSON.stringify(op.datos)), ids={}, hay=false;
  colaItems(op.accion,d,function(x){ if(x._rb){ ids[x.id]=null; hay=true; } });
  if(hay && NUBE.mov){ var v=NUBE.mov.v; for(var j=1;j<v.length;j++){ var id=v[j] && v[j][13]; if(id && ids[id]===null) ids[id]=wFila(v[j]); } }
  colaItems(op.accion,d,function(x){
    var cols=x._rb, s=cols?ids[x.id]:null; delete x._rb; if(!s) return;
    if(x.despues){ var nd=s.slice(); cols.forEach(function(i){ nd[i]=x.despues[i]; }); nd[0]=fecha(nd[0])||nd[0]; x.despues=nd; }
    x.antes=s;
  });
  return d;
}
function colaListo(op,r){
  COLA_OCUP=false; HIST=null; ULT_OK=Date.now(); op.est='hecho'; op.res={cambio:r&&r.cambio}; op.tAck=++COLA_SQ; op.tA=Date.now(); op.dudoso=false; op.sig=0;
  op.falta={}; Object.keys(op.hs||{}).forEach(function(h){ op.falta[h]=1; });
  if(ULT && ULT.op===op.id) ULT.c=op.res.cambio;
  GUARD.forEach(function(x){ if(x.de===op.id) x.datos.cambio=op.res.cambio; });
  if(ESPERA[op.id]){ ESPERA[op.id].r=r; if(!op.sim && op.accion!=='deshacer') ULT={op:op.id, c:op.res.cambio, desc:op.desc, hojas:op.hojas}; }
  if(!Object.keys(op.falta).length) colaFin(op);
  colaGuardar(); colaReleer(); colaEstado(); colaAndar();
}
function colaFin(op){ var i=GUARD.indexOf(op); if(i>=0) GUARD.splice(i,1); var e=ESPERA[op.id]; if(e){ delete ESPERA[op.id]; e.ok(e.r); } }
var COLA_MAL={};   /* guardados que se sacaron sin guardarse (rechazados o deshechos) */
/* '' = aún no llega a la planilla · 'ok' = ya la recibió · 'mal' = se sacó sin guardarse */
function colaSalio(id){ var op=colaOp(id); return COLA_MAL[id]?'mal':(!op || op.est==='hecho')?'ok':''; }
function colaSacar(L,err){
  L.forEach(function(x){ COLA_MAL[x.id]=1; });
  GUARD=GUARD.filter(function(x){ return L.indexOf(x)<0; });
  L.forEach(function(x){ var e=ESPERA[x.id]; if(e){ delete ESPERA[x.id]; e.ko(err||new Error('No se guardó.')); } });
  if(ULT && L.some(function(x){ return x.id===ULT.op; })){ ULT=null; quitarAviso('undo'); }
  colaGuardar();
}
/* Un guardado y los que dependían de él (tocan lo mismo, o lo deshacían) */
function colaDependientes(op){
  var L=[op], K={}, i=GUARD.indexOf(op), k; for(k in (op.toca||{})) K[k]=1;
  for(i=i+1;i<GUARD.length;i++){ var x=GUARD[i], dep=L.some(function(y){ return x.de===y.id; });
    if(!dep) for(k in (x.toca||{})) if(K[k]){ dep=true; break; }
    if(dep){ L.push(x); for(k in (x.toca||{})) K[k]=1; } }
  return L;
}
function colaTropiezo(op,e){
  COLA_OCUP=false; op.est='cola';
  var token=!!(e && e.message==='token no válido');
  if(e && e.err==='duplicado' && op.dudoso){ colaListo(op,{}); return; }       /* el reintento encontró su propio movimiento: el primer intento sí se había guardado */
  if(e && e.err==='incierto' && op.sim){ colaFallo(op,null,true); return; }  /* un intento anterior quedó a medias en la planilla: se avisa, no se repite */
  if(e && e.code==='tool_error' && !token){ colaFallo(op,e); return; }       /* la planilla dijo que no: no se reintenta */
  if(!(e && e.resp) && op.red!==false) op.dudoso=true;                       /* sin respuesta: puede que sí se haya guardado (sin red al mandarlo, seguro que no) */
  if(!op.sim){ colaSacar([op],e); colaEstado(); colaAndar(); return; }       /* quien espera en pantalla ve el error, como antes */
  /* la planilla sí responde a lo demás (se pudo leer hace poco) y este guardado lleva ~10 min fallando: no se queda trabando a los que vienen */
  if(op.n>=12 && navigator.onLine!==false && Date.now()-ULT_OK<90000){ colaFallo(op,e,!!op.dudoso); return; }
  op.sig=Date.now()+Math.min(60000,3000*Math.pow(2,Math.min(op.n-1,5)));
  colaGuardar(); colaEstado(); setTimeout(colaAndar,op.sig-Date.now()+50);
}
/* La planilla lo rechazó (o ya no se puede saber si se guardó): fuera de la cola, con lo que dependía de él; se ve lo que dice la planilla */
function colaFallo(op,e,incierto){
  if(!op.desc) op.desc='un cambio';
  var L=colaDependientes(op), sim=op.sim, mas=L.filter(function(x){ return x!==op && x.sim; }).length, hs={Movimientos:1};
  L.forEach(function(x){ Object.keys(x.hs||{}).forEach(function(h){ hs[h]=1; }); });
  COLA_OCUP=false; colaSacar(L,e||new Error('No pude confirmar si se guardó.'));
  if(sim){
    colaVista();
    var m=String((e && e.message) || e || '').replace(/\.$/,'');
    var tam=mas?' Tampoco '+(mas>1?'los '+mas+' cambios':'el cambio')+' que hiciste después sobre lo mismo.':'';
    aviso(incierto?('No pude confirmar si se guardó «'+op.desc+'» (se cortó la conexión). Revisa si está; si falta, hazlo de nuevo.'+tam)
      :('No se guardó «'+op.desc+'»: '+m+'. Lo dejé como estaba.'+tam),'error');
  }
  Object.keys(hs).forEach(function(h){ if(h!=='*') releer(colaRango(h)); });
  colaEstado(); colaAndar();
}
/* ¿El panel instalado reconoce un guardado repetido? (lo dice al pedir firmas). Si no, un guardado dudoso no se reintenta solo. */
function colaSaberIdem(op){
  COLA_OCUP=true;
  PEDIR('firmas',{spreadsheetId:INPUT.spreadsheetId, rangos:[]}).then(function(r){
    COLA_OCUP=false; IDEM_OK=!!(r && r.payload && r.payload.idem);
    if(IDEM_OK) colaAndar(); else colaFallo(op,null,true);
  },function(){ COLA_OCUP=false; op.sig=Date.now()+10000; colaEstado(); setTimeout(colaAndar,10050); });
}

/* ---------- Releer tras guardar: cuando llega una lectura pedida después de la confirmación, el guardado sale de la cola ---------- */
function colaRango(h){ return h==='Movimientos'?INPUT.range:h+'!A1:Z'; }
function colaToca(op,h){ return !!(op.hs && (op.hs[h] || op.hs['*'])); }
function colaReleer(){
  var pedir={};
  GUARD.forEach(function(op){ if(op.est!=='hecho') return;
    Object.keys(op.falta).forEach(function(h){ var L=COLA_LEE[h]; if(L && L.sq>op.tAck && (L.viva || Date.now()-L.t<4000)) return; pedir[h]=1; }); });
  Object.keys(pedir).forEach(function(h){ releer(colaRango(h)); });
}
/* releer (conexion.js) avisa cada lectura que pide y cada una que llega. Devuelve false si esa lectura NO se debe usar: es más vieja
   que la que ya hay, o salió mientras un guardado iba en camino (puede traerlo o no: se usa la que se pide al confirmarse). */
function colaPidio(h){ var sq=++COLA_SQ; COLA_LEE[h]={sq:sq, t:Date.now(), viva:true}; return sq; }
/* e: la lectura falló. Si la planilla respondió que esa hoja no existe (aún no se crea), no se la sigue esperando; un error pasajero sí se espera */
function colaNoLlego(h,sq,e){
  var L=COLA_LEE[h]; if(L && L.sq===sq) L.viva=false;
  if(e && e.resp && h!=='Movimientos' && /^No existe la hoja|no está permitida|^Hoja desconocida/.test(String(e.message||''))) colaSoltar(h,sq);
}
/* Los guardados confirmados antes de la lectura número sq ya no esperan la hoja h; el que no espera ninguna sale de la cola */
function colaSoltar(h,sq){
  var fin=[];
  GUARD.forEach(function(op){ if(op.est==='hecho' && op.falta[h] && op.tAck<sq){ delete op.falta[h]; if(!Object.keys(op.falta).length) fin.push(op); } });
  fin.forEach(colaFin); if(fin.length){ colaGuardar(); setTimeout(colaAndar,0); }
}
function colaLlego(h,sq){
  colaNoLlego(h,sq); sq=sq||0;
  if(sq && NUBE.sq[h] && sq<NUBE.sq[h]) return false;
  for(var i=0;i<GUARD.length;i++){ var op=GUARD[i];
    if(op.est==='enviando' && colaToca(op,h)) return false;
    if(op.est==='hecho' && op.falta[h] && op.tAck>sq) return false; }
  if(sq) NUBE.sq[h]=sq;
  colaSoltar(h,sq);
  return true;
}

/* ---------- Estado arriba, reintentos y «Deshacer» ---------- */
var COLA_EST=false;   /* el mensaje de arriba lo puso la cola («Guardando…» o el aviso de que no ha podido): al terminar lo quita */
function colaEstado(){
  if(!listo) return;
  var pend=GUARD.filter(function(op){ return op.est!=='hecho'; }).length;
  if(!pend){ if(COLA_EST){ COLA_EST=false; estado('on','Guardado '+hora(Date.now())+' · '+ALL.length.toLocaleString('es-CL')+' movimientos',BTN_ACT); } return; }
  COLA_EST=true;
  if(colaAtrasados()) estado('warn',navigator.onLine===false?SIN_RED:'La planilla no responde.',{t:'Reintentar', f:colaYa});
  else estado('sync','Guardando…',null);
}
function colaYa(){ GUARD.forEach(function(op){ op.sig=0; }); colaAndar(); }
/* Cada 5 s (inicio.js): reintenta lo pendiente, vuelve a pedir una lectura que falló y suelta a quien esperaba hace mucho */
function colaLatido(){
  if(!GUARD.length) return;
  GUARD.forEach(function(op){ var e=ESPERA[op.id]; if(e && op.est==='hecho' && Date.now()-op.tA>10000){ delete ESPERA[op.id]; e.ok(e.r); } });
  /* lo que espera respuesta en pantalla y a los 45 s ni siquiera ha podido salir (la cola de adelante no avanza): se le dice que no */
  GUARD.filter(function(op){ return !op.sim && op.est==='cola' && ESPERA[op.id] && Date.now()-op.t>45000; }).forEach(function(op){ colaSacar([op],new Error('la planilla no responde; inténtalo de nuevo')); });
  /* confirmado hace más de 3 min y su relectura no llega aunque la planilla sí responde: no se queda en la cola para siempre */
  var viejos=GUARD.filter(function(op){ return op.est==='hecho' && op.tA && Date.now()-op.tA>180000 && Date.now()-ULT_OK<90000; });
  if(viejos.length){ viejos.forEach(colaFin); colaGuardar(); colaVista(); }
  colaAndar(); colaReleer();
}
function colaDeshacer(u){
  var op=colaOp(u.op);
  if(op && op.sim && op.est==='cola' && !op.dudoso){                      /* aún no salía del teléfono: se saca y listo */
    colaSacar(colaDependientes(op)); colaVista(); colaEstado(); aviso('Deshecho: '+u.desc); return;
  }
  aviso('Deshaciendo…');
  colaEsperar({accion:'deshacer', datos:{cambio:u.c||''}, de:(op && !u.c)?op.id:'', desc:u.desc, hojas:(u.hojas||[]).filter(function(h){ return h!=='Movimientos' && h!=='*'; })})
    .then(function(){ aviso('Deshecho: '+u.desc); },function(){ aviso(ERR_DESHACER,'error'); });
}
