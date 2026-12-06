/* Presupuestos, parte de cálculo: fijos, plan del mes, cierre de mes y metas (planMes). */
/* ---------- Presupuestos = Plan del mes ----------
   Dos bolsillos: la cuenta corriente (lo que entra y sale de las cuentas) y la tarjeta
   (lo que cargas este mes y pagas el próximo). Solo escribe en la hoja «Plan», con confirmación,
   respaldo en «Cambios» y deshacer. Nunca toca «Movimientos». */
var PM={mes:null}, AHORRO_DESDE='2026-11';
var RX_TILDES=new RegExp('['+String.fromCharCode(0x300)+'-'+String.fromCharCode(0x36f)+']','g');
function sinT(s){ return String(s||'').toLowerCase().normalize('NFD').replace(RX_TILDES,''); }
function textoMov(o){ return sinT(o.m.nota+' '+o.m.desc); }
function compacto(s){ return sinT(s).replace(/[^a-z0-9ñ]/g,''); }
function alternativas(b){ return String(b||'').split('|').map(compacto).filter(Boolean); }
function calzaBuscar(alts,o){ if(!alts.length) return false; var t=compacto(o.m.nota+' '+o.m.desc); return alts.some(function(a){ return t.indexOf(a)>=0; }); }
function cfgUSD(){ var v=AUXD.Config; if(v) for(var i=0;i<v.length;i++){ if(/usd/i.test(String(v[i][0]||''))){ var n=num(v[i][1]); if(n) return n; } } return null; }
/* Clave de un movimiento: su ID; si no tiene, fecha|monto|cuenta (sin espacios, para que la nota la conserve entera) */
function claveMov(o){ return o.m.id || (o.fecha+'|'+o.m.clp+'|'+compacto(o.m.cuenta)); }
function movPorClave(k){
  for(var i=0;i<ALL.length;i++) if(claveMov(ALL[i])===k) return ALL[i];
  /* asociaciones antiguas: la cuenta quedó cortada en el primer espacio */
  var p=k.split('|'); if(p.length<3) return null;
  for(var j=0;j<ALL.length;j++){ var o=ALL[j]; if(o.m.id) continue; if(o.fecha===p[0] && String(o.m.clp)===p[1] && sinT(o.m.cuenta).indexOf(sinT(p[2]))===0) return o; }
  return null;
}
/* Valor UF estimado con el último pago del fijo en UF más grande (el arriendo) */
function valorUF(fijos){
  var f=fijos.filter(function(x){ return x.Moneda==='UF' && x.Buscar; }).sort(function(a,b){ return num(b.Monto)-num(a.Monto); })[0];
  if(!f) return null;
  var alts=alternativas(f.Buscar), u=num(f.Monto);
  for(var i=0;i<ALL.length;i++){ var o=ALL[i]; if(o.fecha<=FHOY && o.tipo==='G' && o.monto>0 && o.m.cat===f['Categoría'] && calzaBuscar(alts,o)) return {v:o.monto/u, de:f.Nombre, fecha:o.fecha}; }
  return null;
}
function montoCLP(f,UF,USD){
  var m=num(f.Monto); if(m==null) return null;
  if(f.Moneda==='UF') return UF?Math.round(m*UF.v):null;
  if(f.Moneda==='USD') return USD?Math.round(m*USD):null;
  return m;
}
function esTarjetaMedio(m){ return /tarjeta/i.test(m||'') || infoCta(m).t==='tarjeta'; }
/* Un fijo se busca en su mes contable (o.mc): el sueldo que llega el 28 cuenta para el mes siguiente por su regla (mes-contable.js) */
function enVentana(f,o,M){ return o.mc===M; }
/* Lo que entró o salió en el mes K (hasta el día «hasta») pero cuenta en otro mes: su efecto en las cuentas no es de K y se aparta
   (ingreso +, gasto −). Generaliza el «sueldo adelantado» de antes; un gasto pagado por adelantado se devuelve. */
function deOtroMes(K,hasta){ return ALL.filter(function(o){ return o.k===K && o.mc!==K && !o.pend && (o.tipo==='G'||o.tipo==='I') && o.fecha<=hasta; }); }
function aparteDe(l){ return l.reduce(function(s,o){ return s+(o.tipo==='I'?o.monto:-o.monto); },0); }
function candidatoFijo(f,M,usados,o){
  var tipo=f.Tipo==='Ingreso'?'I':'G';
  if(usados.has(o) || o.tipo!==tipo || o.pend || o.monto<=0 || o.fecha>FHOY || !enVentana(f,o,M)) return false;
  if(f._soloMedio && o.m.cuenta!==f.Medio) return false;          /* mismo texto en varias tarjetas: debe ser su tarjeta */
  return true;
}
/* modo 'texto': el texto de «Buscar» aparece en la nota (y, si es de otra categoría, el monto es parecido).
   modo 'monto': misma categoría y monto ±15 % (el más cercano). */
function buscaFijo(f,M,usados,modo,monto){
  var cand=null, mejor=1, cat=f['Categoría'];
  if(modo!=='monto'){
    var alts=alternativas(f.Buscar); if(!alts.length) return null;
    for(var i=0;i<ALL.length;i++){ var o=ALL[i];
      if(!candidatoFijo(f,M,usados,o) || !calzaBuscar(alts,o)) continue;
      if(monto && f.Tipo!=='Ingreso' && Math.abs(o.monto-monto)/monto>tolFijo(f)) continue;   /* «Arriendo auto» o YouTube no son el arriendo ni Google */
      cand=o; break; }
  } else {
    if(!cat || !monto) return null;
    ALL.forEach(function(o){
      if(!candidatoFijo(f,M,usados,o) || o.m.cat!==cat || (f['Subcategoría'] && o.m.sub!==f['Subcategoría'])) return;
      var d=Math.abs(o.monto-monto)/monto; if(d<=0.15 && d<mejor){ mejor=d; cand=o; }
    });
  }
  if(cand) usados.add(cand);
  return cand;
}
/* Cuánto puede variar el monto: las cuentas de la casa (agua, luz, gas, gastos comunes) varían mucho; el resto poco */
function tolFijo(f){ return (/bimes/.test(sinT(f.Frecuencia)) || /^(cuentas|gastos comunes)$/i.test(f['Subcategoría']||'')) ? 2 : 0.35; }
function buscaFijoTodo(f,M,monto){ var u=new Set(); return buscaFijo(f,M,u,'texto',monto)||buscaFijo(f,M,u,'monto',monto); }
function tocaEnMes(f,M){
  if(!si(f.Activo)) return 'pausado';
  if(f.Desde && M<f.Desde) return 'no';
  if(f.Hasta && M>f.Hasta) return 'no';
  if(/^anual/.test(sinT(f.Frecuencia))) return (f.Desde && f.Desde.slice(5)===M.slice(5))?'si':'no';
  return 'si';
}
/* ¿Un movimiento corresponde a este ítem del plan? Por palabras del nombre o por categoría y monto casi igual */
function coincidePalabras(p,o){
  var w=sinT(p.Nombre).split(/[^a-z0-9ñ]+/).filter(function(x){ return x.length>=4; }), t=textoMov(o), h=0;
  w.forEach(function(x){ if(t.indexOf(x)>=0) h++; });
  return w.length>0 && h>=Math.min(2,w.length);
}
function coincideMonto(p,o){ var m=num(p.Monto); return !!(p['Categoría'] && o.m.cat===p['Categoría'] && m && Math.abs(Math.abs(o.monto)-m)/m<=0.03); }
function movAsociado(p){ var m=/mov:([^\s·]+)/.exec(p.Nota||''); return m?movPorClave(m[1]):null; }
function realDe(p){ var m=/real:(-?\d+)/.exec(p.Nota||''); return m?+m[1]:null; }
/* Nota del plan con marcas: conserva el texto libre y reemplaza mov:/real:/fijo: */
function notaCon(nota,marcas){
  var base=String(nota||'').replace(/\s*·?\s*(mov|real|fijo):[^\s·]+/g,'').trim(), extra=[];
  ['fijo','mov','real'].forEach(function(k){ if(marcas[k]!=null && marcas[k]!=='') extra.push(k+':'+marcas[k]); });
  return [base].concat(extra).filter(Boolean).join(' · ');
}

/* Saldo de una cuenta al cierre de un día (desde el saldo de hoy, deshaciendo lo posterior; antes de la fecha del saldo inicial
   sigue deshaciendo el historial, así los meses anteriores no quedan planos) */
function saldoAl(a,f){
  var s=a.s;
  ALL.forEach(function(o){ if(o.fecha>f && o.fecha<=FHOY && (o.m.cuenta===a.n || (o.m.tipoRaw==='T' && o.m.cat===a.n))){ var e=efecto(o,a.n,a.m); if(e!=null) s-=e; } });
  return s;
}
function finDeMes(M){ var y=+M.slice(0,4), m=+M.slice(5,7); return M+'-'+('0'+dim(y,m)).slice(-2); }
/* Cómo cerró realmente un mes pasado: cuentas − lo apartado para otro mes − deuda de tarjetas */
function cierreMes(M,fijos,USD){
  var f=finDeMes(M), cuentas=0, deuda=0;
  SAL.forEach(function(a){
    if(!enTotal(a)) return;                       /* qué suma: regla única de Cuentas (cuentas.js); dólares convertidos */
    if(a.t==='cuenta') cuentas+=enPesos(a,saldoAl(a,f));
    else if(a.t==='tarjeta'){ var s=enPesos(a,saldoAl(a,f)); if(s<0) deuda+=-s; }
  });
  var aparte=aparteDe(deOtroMes(M,f));
  return {M:M, cuentas:cuentas, deuda:deuda, aparte:aparte, sobra:cuentas-aparte-deuda};
}
/* Recorrido diario de «cuentas − tarjetas − lo apartado para otro mes» (lo mismo que cierreMes, día a día)
   de los meses desde..hasta. Un solo recorrido de ALL: parte del saldo de hoy y retrocede día a día deshaciendo lo de cada día.
   Devuelve {'2026-11':[día 1, día 2, … último]} (los días posteriores a hoy quedan en null). */
function curvasMeses(desde,hasta,fijos){
  var cs=[], ix={}, ef={}, ini=desde+'-01', out={}, sl={};
  SAL.forEach(function(a){
    if((a.t!=='cuenta' && a.t!=='tarjeta') || !enTotal(a)) return;     /* qué suma: la misma regla que cierreMes y «Hoy tienes» */
    ix[a.n]=cs.length; cs.push({a:a, tc:a.t==='tarjeta', s:a.s});
  });
  function suma(f,n,o){ var i=ix[n]; if(i==null) return; var e=efecto(o,n,cs[i].a.m); if(e!=null) (ef[f]=ef[f]||[]).push([i,e]); }
  ALL.forEach(function(o){ if(o.fecha<=ini || o.fecha>FHOY) return; suma(o.fecha,o.m.cuenta,o); if(o.m.tipoRaw==='T' && o.m.cat!==o.m.cuenta) suma(o.fecha,o.m.cat,o); });
  for(var K=desde; K<=hasta; K=sumarMeses(K,1)){
    var y=+K.slice(0,4), m=+K.slice(5,7); out[K]=new Array(dim(y,m)); for(var j=0;j<out[K].length;j++) out[K][j]=null;
    sl[K]=deOtroMes(K,FHOY);
  }
  var d=new Date(FHOY+'T12:00:00'), f=FHOY;
  while(f>=ini){
    var K2=f.slice(0,7);
    if(out[K2]){
      var v=0; cs.forEach(function(c){ var p=enPesos(c.a,c.s); if(!c.tc || p<0) v+=p; });
      sl[K2].forEach(function(o){ if(o.fecha<=f) v-=(o.tipo==='I'?o.monto:-o.monto); });
      out[K2][+f.slice(8)-1]=Math.round(v);
    }
    (ef[f]||[]).forEach(function(p){ cs[p[0]].s-=p[1]; });
    d.setDate(d.getDate()-1); f=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  }
  return out;
}
/* Datos de «Cómo vas vs. otros meses» para el mes M (en curso: al día de hoy y cierre proyectado R.sobra; pasado: su cierre) */
function datosVs(M,R){
  var fijos=AUXD.Fijos?tablaObj(AUXD.Fijos):[], actual=M===KHOY, C=curvasMeses(sumarMeses(M,-6),M,fijos);
  var v=C[M], N=actual?+FHOY.slice(8):v.length, meses=[];
  for(var k=1;k<=6;k++){ var K=sumarMeses(M,-k), w=C[K], n=Math.min(N,w.length); meses.push({M:K, v:w, n:n, al:w[n-1], cie:w[w.length-1]}); }
  var yo={M:M, v:v, n:N, al:v[N-1], cie:actual&&R?Math.round(R.sobra):v[v.length-1], proy:actual};
  var pa=meses.map(function(x){ return x.al; }).filter(function(x){ return x!=null; });
  return {M:M, N:N, actual:actual, yo:yo, meses:meses, apartado:actual&&R?Math.round(R.netoHoy-yo.al):0, prom:pa.length?Math.round(pa.reduce(function(s,x){ return s+x; },0)/pa.length):null};
}

function planMes(M){
  var fijos=AUXD.Fijos?tablaObj(AUXD.Fijos):[], plan=AUXD.Plan?tablaObj(AUXD.Plan):[], metas=AUXD.Metas?tablaObj(AUXD.Metas):[];
  var USD=cfgUSD(), UF=valorUF(fijos), R={M:M, USD:USD, UF:UF, actual:M===KHOY};
  var cuenta={}; fijos.forEach(function(f){ var k=compacto(f.Buscar); if(k) cuenta[k]=(cuenta[k]||0)+1; });
  fijos.forEach(function(f){ f._soloMedio=cuenta[compacto(f.Buscar)]>1 && !/^tarjeta$/i.test(f.Medio||''); });
  /* Ajustes de un fijo para este mes: filas Tipo «Fijo» de la hoja Plan (Nota «fijo:<ID>») */
  var ajustes={};
  plan.forEach(function(p){ if(p.Tipo!=='Fijo' || p.Mes!==M) return; var m=/fijo:([^\s·]+)/.exec(p.Nota||''); if(m) ajustes[m[1]]=p; });
  /* Fijos: primero los ajustados a mano, después por texto y por último por categoría y monto */
  var usados=new Set();
  R.fijos=fijos.map(function(f){
    var x={f:f, nombre:f.Nombre||f.ID, tipo:f.Tipo==='Ingreso'?'I':'G', monto:montoCLP(f,UF,USD), dia:+f['Día']||0,
      orig:(f.Moneda&&f.Moneda!=='CLP')?(String(f.Monto).replace('.',',')+' '+f.Moneda):''};
    x.t=tocaEnMes(f,M); x.fila=ajustes[f.ID]||null;
    var e=x.fila?sinT(x.fila.Estado):'';
    x.aj=(e==='hecho'||e==='descartado')?e:null;
    if(x.aj){ x.mov=movAsociado(x.fila); if(x.mov) usados.add(x.mov); x.real=realDe(x.fila); }
    else if(x.fila && realDe(x.fila)!=null){ x.monto=realDe(x.fila); x.ajMonto=true; }
    return x;
  });
  R.fijos.forEach(function(x){ if(!x.aj && x.t==='si') x.mov=buscaFijo(x.f,M,usados,'texto',x.monto); });
  R.fijos.forEach(function(x){ if(!x.aj && x.t==='si' && !x.mov) x.mov=buscaFijo(x.f,M,usados,'monto',x.monto); });
  R.fijos.forEach(function(x){
    if(x.real==null && x.mov) x.real=x.mov.monto;
    if(x.aj==='descartado') x.estado='omitido';
    else if(x.aj==='hecho') x.estado='pagado';
    else if(x.mov) x.estado='pagado';
    else if(x.t==='pausado') x.estado='pausado';
    else if(x.t==='no') x.estado='no';
    else if(/^bimes/.test(sinT(x.f.Frecuencia)) && buscaFijoTodo(x.f,sumarMeses(M,-1),x.monto)) x.estado='no';
    else x.estado=(M<KHOY)?'falto':'pendiente';
    x.bolsillo=x.mov?(infoCta(x.mov.cuenta).t==='tarjeta'?'tarjeta':'cuenta'):(esTarjetaMedio(x.f.Medio)?'tarjeta':'cuenta');
  });
  /* Ítems del plan de este mes */
  var delMes=ALL.filter(function(o){ return o.mc===M && !o.pend && o.fecha<=FHOY; });
  var Mant=sumarMeses(M,-1), delMes2=ALL.filter(function(o){ return (o.mc===M || o.mc===Mant) && !o.pend && o.fecha<=FHOY; });
  R.plan=plan;
  var items=plan.filter(function(p){ return p.Mes===M; });
  R.presup=items.filter(function(p){ return p.Tipo==='Presupuesto' && sinT(p.Estado)!=='descartado'; }).map(function(p){
    var g=0, movs=[];
    ALL.forEach(function(o){ if(o.mc===M && o.tipo==='G' && !o.pend && o.cat===p['Categoría'] && (!p['Subcategoría'] || o.sub===p['Subcategoría'])){ g+=o.monto; movs.push(o); } });
    return {p:p, monto:num(p.Monto)||0, gastado:g, movs:movs, tarjeta:esTarjetaMedio(p.Medio)};
  });
  function conEstado(tipo,esMov,lista){
    return items.filter(function(p){ return p.Tipo===tipo; }).map(function(p){
      var x={p:p, tipo:tipo, monto:num(p.Monto)||0, tarjeta:esTarjetaMedio(p.Medio)}, e=sinT(p.Estado);
      x.mov=movAsociado(p);
      if(e==='hecho') x.estado='hecho';
      else if(e==='descartado') x.estado='descartado';
      else {
        x.mov=lista.filter(function(o){ return esMov(o) && coincidePalabras(p,o); })[0] || lista.filter(function(o){ return esMov(o) && coincideMonto(p,o); })[0] || null;
        x.estado=x.mov?'detectado':'pendiente';
      }
      x.real=realDe(p); if(x.real==null && x.mov && x.estado!=='descartado') x.real=Math.abs(x.mov.monto);
      return x;
    });
  }
  R.esMovPunt=function(o){ return o.tipo==='G' && o.monto>0; };
  R.esMovCobro=function(o){ return (o.tipo==='G' && o.monto<0) || o.tipo==='I'; };
  R.puntuales=conEstado('Puntual',R.esMovPunt,delMes);
  R.cobrar=conEstado('Por cobrar',R.esMovCobro,delMes2);
  R.postergados=plan.filter(function(p){ return p.Tipo==='Postergado' && sinT(p.Estado)==='pendiente'; });
  /* Metas: cada traspaso a Fintual va a la meta cuya palabra («Buscar») aparece en la nota; si ninguna, a «general» */
  R.metas=metas.filter(function(m){ return si(m.Activa); }).map(function(m){ return {m:m, plan:num(m['Aporte mensual'])||0, mes:0, acum:num(m['Acumulado inicial'])||0, movs:[]}; });
  var porDefecto=R.metas.filter(function(x){ return /general/.test(sinT(x.m.ID+' '+x.m.Nombre)); })[0]||R.metas[0];
  R.ahorroHecho=0;
  ALL.forEach(function(o){
    if(o.m.tipoRaw!=='T' || !esFin(o.m.cat) || o.fecha>FHOY || o.k<AHORRO_DESDE) return;
    var w=' '+sinT(o.m.nota).replace(/[^a-z0-9ñ]+/g,' ')+' ', dest=null;
    R.metas.forEach(function(x){ var b=sinT(x.m.Buscar).trim(); if(!dest && b && w.indexOf(' '+b+' ')>=0) dest=x; });
    dest=dest||porDefecto; if(!dest) return;
    var v=o.m.clp||0; dest.acum+=v;
    if(o.mc===M){ dest.mes+=v; dest.movs.push(o); R.ahorroHecho+=v; }
  });
  R.ahorroPlan=R.metas.reduce(function(a,x){ return a+x.plan; },0);
  /* Tarjetas */
  var dHoy=+FHOY.slice(8);
  R.tarjetas=[];
  SAL.forEach(function(a){
    if(a.t!=='tarjeta' || !enTotal(a)) return;
    var rate=tasaCta(a);
    var C=0,P=0,fut=0,cuotas=[];
    ALL.forEach(function(o){
      if(o.k!==M || !(o.m.cuenta===a.n || (o.m.tipoRaw==='T' && o.m.cat===a.n))) return;
      var e=efecto(o,a.n,a.m); if(e==null) return;
      var entra=o.m.tipoRaw==='T' && o.m.cat===a.n;
      if(o.fecha>FHOY){ if(!entra){ fut+=-e; cuotas.push(o); } return; }
      if(entra) P+=e; else C+=-e;
    });
    var deuda=Math.max(0,-a.s), vieja=Math.max(0,deuda-C);
    R.tarjetas.push({a:a, deuda:deuda*rate, C:C*rate, P:P*rate, fut:fut*rate, cuotas:cuotas, vieja:vieja*rate,
      esteMes:a.dPago ? (dHoy<=a.dPago) : !(P>0)});
  });
  /* Bolsillo cuenta corriente */
  var pend=function(b,t){ return R.fijos.filter(function(x){ return x.bolsillo===b && x.tipo===t && x.estado==='pendiente' && x.monto; }); };
  var suma=function(l,k){ return l.reduce(function(s,x){ return s+(k?x[k]:x.monto); },0); };
  var c={}; R.cuenta=c;
  c.cuentas=SAL.filter(function(a){ return a.t==='cuenta' && enTotal(a); });
  c.hoy=c.cuentas.reduce(function(s,a){ return s+enPesos(a,a.s); },0);
  c.aparteL=deOtroMes(M,FHOY); c.aparte=aparteDe(c.aparteL);      /* mes contable: el sueldo que ya llegó para el mes siguiente, etc. */
  c.ingresos=pend('cuenta','I'); c.fijos=pend('cuenta','G');
  c.pagos=R.tarjetas.filter(function(x){ return x.esteMes && x.vieja>0; });
  c.cobrar=R.cobrar.filter(function(x){ return x.estado==='pendiente'; });
  c.punt=R.puntuales.filter(function(x){ return x.estado==='pendiente' && !x.tarjeta; });
  c.debo=typeof ydDelMes==='function'?ydDelMes(M):[];      /* «Yo debo» pendiente de este mes (yo-debo.js): sale de la cuenta, como un planeado */
  c.pres=R.presup.filter(function(x){ return !x.tarjeta && x.monto>x.gastado; });
  /* El ahorro no compensa entre metas: lo que pusiste de más en una no cubre lo que falta en otra */
  R.metas.forEach(function(x){ x.falta=Math.max(0,x.plan-x.mes); });
  c.ahorroPend=R.metas.reduce(function(s,x){ return s+x.falta; },0);
  c.fin=c.hoy-c.aparte+suma(c.ingresos)-suma(c.fijos)-suma(c.pagos,'vieja')-c.ahorroPend+suma(c.cobrar)-suma(c.punt)-suma(c.debo)
    -c.pres.reduce(function(s,x){ return s+x.monto-x.gastado; },0);
  /* Bolsillo tarjeta */
  var t={}; R.tarjeta=t;
  t.arrastre=R.tarjetas.filter(function(x){ return !x.esteMes && x.vieja>0; });
  t.cargos=R.tarjetas.filter(function(x){ return x.C; });
  t.cuotas=[]; R.tarjetas.forEach(function(x){ t.cuotas=t.cuotas.concat(x.cuotas); });
  t.fijos=pend('tarjeta','G');
  t.pres=R.presup.filter(function(x){ return x.tarjeta && x.monto>x.gastado; });
  t.punt=R.puntuales.filter(function(x){ return x.estado==='pendiente' && x.tarjeta; });
  t.hoy=suma(R.tarjetas,'deuda');                         /* lo que debes hoy en todas las tarjetas */
  t.pagaCuenta=suma(c.pagos,'vieja');                     /* facturas que pagas este mes desde la cuenta (ya restadas allá) */
  t.nueva=t.hoy-t.pagaCuenta+suma(R.tarjetas,'fut')+suma(t.fijos)
    +t.pres.reduce(function(s,x){ return s+x.monto-x.gastado; },0)+suma(t.punt);
  t.venia=R.tarjetas.reduce(function(s,x){ return s+x.vieja+x.P; },0);
  R.sobra=c.fin-t.nueva;
  /* Vista neta (la misma cuenta, las facturas se cancelan): sobra = netoHoy − lo apartado para otro mes + entra − sale */
  var resto=function(l){ return l.reduce(function(s,x){ return s+x.monto-x.gastado; },0); };
  R.netoHoy=c.hoy-t.hoy;
  R.entra={ingresos:suma(c.ingresos), cobrar:suma(c.cobrar)}; R.entra.total=R.entra.ingresos+R.entra.cobrar;
  R.sale={pres:resto(c.pres)+resto(t.pres), fijos:suma(c.fijos)+suma(t.fijos), cuotas:suma(R.tarjetas,'fut'), punt:suma(c.punt)+suma(t.punt), debo:suma(c.debo), ahorro:c.ahorroPend};
  R.sale.total=R.sale.pres+R.sale.fijos+R.sale.cuotas+R.sale.punt+R.sale.debo+R.sale.ahorro;
  R.ahorroMes=R.ahorroHecho+c.ahorroPend;            /* lo que ahorras este mes si cumples el plan */
  /* Fijos pendientes con un movimiento parecido (otro monto o sin la palabra exacta): «¿Es este?» */
  R.fijos.forEach(function(x){
    if(x.estado!=='pendiente' && x.estado!=='falto') return;
    var alts=alternativas(x.f.Buscar), cat=x.f['Categoría'], m=x.monto, c=ALL.filter(function(o){ return candidatoFijo(x.f,M,usados,o); });
    x.parecido=c.filter(function(o){ return calzaBuscar(alts,o); })[0]            /* primero por la palabra, después por categoría y monto ±35 % */
      || c.filter(function(o){ return cat && m && o.m.cat===cat && Math.abs(o.monto-m)/m<=0.35; })[0] || null;
  });
  return R;
}
/* Promedio mensual de gasto por categoría en los 3 meses anteriores a M (sin Inversiones ni traspasos) */
function promedio3(M){
  var ms={}, r={}; for(var k=1;k<=3;k++) ms[sumarMeses(M,-k)]=1;
  ALL.forEach(function(o){ if(!ms[o.mc] || o.tipo!=='G' || o.pend || o.fecha>FHOY || o.cat==='Inversiones' || esFin(o.m.cat)) return; r[o.cat]=(r[o.cat]||0)+o.monto/3; });
  return r;
}
function redondeoTope(v){ var p=v>=100000?10000:5000; return Math.max(p,Math.ceil(v/p)*p); }
/* Topes de un mes (sin los descartados) */
function topesDe(M){ return (AUXD.Plan?tablaObj(AUXD.Plan):[]).filter(function(p){ return p.Tipo==='Presupuesto' && p.Mes===M && sinT(p.Estado)!=='descartado'; }); }
function topeDe(M,cat){ return topesDe(M).filter(function(p){ return p['Categoría']===cat && !p['Subcategoría']; })[0]||null; }
/* Sugerencias de tope: las categorías donde más gastas (promedio de 3 meses), sin tope ese mes y que no son fijos */
function sugerenciasTopes(M,n){
  var pr=promedio3(M), ya={}, fij={};
  topesDe(M).forEach(function(p){ ya[p['Categoría']]=1; });
  (AUXD.Fijos?tablaObj(AUXD.Fijos):[]).forEach(function(f){ if(f.Tipo!=='Ingreso' && si(f.Activo)) fij[f['Categoría']]=1; });
  return Object.keys(pr).filter(function(c){ return pr[c]>=1000 && !ya[c] && !fij[c] && c!=='Sin categoría'; })
    .sort(function(a,b){ return pr[b]-pr[a]; }).slice(0,n||3).map(function(c){ return {cat:c, prom:pr[c], monto:redondeoTope(pr[c])}; });
}
/* Topes del mes anterior que faltan en M (por categoría y subcategoría) */
function topesFaltan(M){
  var ya={};   /* un tope quitado a propósito este mes (descartado) no se vuelve a ofrecer */
  (AUXD.Plan?tablaObj(AUXD.Plan):[]).forEach(function(p){ if(p.Tipo==='Presupuesto' && p.Mes===M) ya[p['Categoría']+'|'+(p['Subcategoría']||'')]=1; });
  return topesDe(sumarMeses(M,-1)).filter(function(p){ return !ya[p['Categoría']+'|'+(p['Subcategoría']||'')]; });
}
