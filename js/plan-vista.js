/* Plan (antes «Presupuestos»), parte de dibujo: pestañas Resumen, Topes, Fijos, Planeados y Metas. */
/* ---------- Piezas de dibujo ---------- */
function fechaCorta(f){ var d=new Date(f+'T12:00:00'); return d.getDate()+' '+MESC[d.getMonth()]; }
function filaLinea(etq,val,cls,sub,signo){
  var r=el('div','pl'); var a=el('span',null,etq); if(sub) a.appendChild(el('small',null,sub)); r.appendChild(a);
  var cero=!Math.round(val);
  r.appendChild(el('span','n'+(cls&&!cero?' '+cls:''),(cero?'':(signo||''))+pesos(Math.abs(val)))); return r;
}
function linea(host,etq,val,cls,sub,signo){ var r=filaLinea(etq,val,cls,sub,signo); host.appendChild(r); return r; }
/* Línea que se despliega para mostrar de dónde sale el número. items: [{t, n, s, mov, fn, txt}] */
function lineaDet(host,etq,val,cls,sub,signo,items){
  if(!items || !items.length){ return linea(host,etq,val,cls,sub,signo); }
  var d=el('details','pld'), s=el('summary'), r=filaLinea(etq,val,cls,sub,signo);
  r.firstChild.insertBefore(el('span','tri','▸ '),r.firstChild.firstChild);
  s.appendChild(r); d.appendChild(s);
  var box=el('div','pldet');
  items.forEach(function(it){
    var q=el('div','pli'), a=el('span',null,it.t); if(it.s) a.appendChild(el('small',null,it.s)); q.appendChild(a);
    q.appendChild(el('span','n',it.txt!=null?it.txt:pesos(it.n)));
    if(it.mov){ q.classList.add('rowc'); q.tabIndex=0; q.addEventListener('click',function(){ ficha(it.mov); }); }
    if(it.fn){ q.classList.add('rowc'); q.tabIndex=0; q.addEventListener('click',it.fn); }
    box.appendChild(q);
  });
  d.appendChild(box); host.appendChild(d); return d;
}
/* Línea con signo («+» entra, «−» sale) que no aparece si es $0 */
function lineaS(host,etq,val,signo,items,sub){ if(!Math.round(val)) return null; return lineaDet(host,etq,val,signo==='−'?'neg2':signo==='+'?'pos':'',sub,signo,items); }
/* Línea que se despliega en partes, cada una con su detalle. partes: [{t, n, s, items}] (las de $0 no se muestran) */
function lineaPartes(host,etq,val,cls,signo,partes){
  var d=el('details','pld grupo'), s=el('summary'), r=filaLinea(etq,val,cls,null,signo);
  r.firstChild.insertBefore(el('span','tri','▸ '),r.firstChild.firstChild); s.appendChild(r); d.appendChild(s);
  var box=el('div','pldet'); partes.forEach(function(p){ if(Math.round(p.n)) lineaDet(box,p.t,p.n,'',p.s,'',p.items); });
  d.appendChild(box); host.appendChild(d); return d;
}
/* Barra de avance; marca = % del mes transcurrido (raya vertical) */
function barra(p,over,marca){
  var b=el('div','bar'), i=el('i',over?'over':null); i.style.width=Math.max(0,Math.min(100,p))+'%'; b.appendChild(i);
  if(marca!=null){ var k=el('b','marca'); k.style.left=Math.max(0,Math.min(100,marca))+'%'; b.appendChild(k); b.classList.add('conm'); }
  return b;
}
function chipE(txt,cls){ return el('span','chip'+(cls?' '+cls:''),txt); }
function caja(host,titulo,ayuda){ var c=el('article','grp'), h=el('h3'); h.appendChild(el('span',null,titulo)); c.appendChild(h); if(ayuda) c.appendChild(el('div','ayuda',ayuda)); host.appendChild(c); return {c:c,h:h}; }
function itemsMov(l){ return l.map(function(o){ return {t:o.nota||o.cat, s:o.cuenta+' · '+fechaCorta(o.fecha), n:o.monto, mov:o}; }); }
function plegable(host,titulo,cls){ var d=el('details','masop'+(cls?' '+cls:'')); d.appendChild(el('summary',null,titulo)); host.appendChild(d); return d; }
function mesCorto(M){ return nombre(M).split(' ')[0]; }
function irCuenta(n){ navSaltar('cue',function(){ CU.sel=n; CU.modo='m'; CU.per=null; CU.anio=null; }); }
function irPreTab(t){ preTab=t; dibujar(); scrollA(0); }
function diaFijo(x,M){ return x.dia?(x.dia+' '+MESC[+M.slice(5,7)-1]):''; }
function atrasado(x,M){ return M===KHOY && x.dia && x.dia<+FHOY.slice(8) && (x.estado==='pendiente'); }

/* ---------- Pestañas ---------- */
var PRE_TABS=[['res','Resumen'],['top','Topes'],['fij','Fijos'],['pla','Planeados'],['met','Metas']], preTab='res', PRE_FAB=null;
function dPre(){
  var host=$('preCont'); host.innerHTML=''; PRE_FAB=null;
  if(!AUXD.Fijos && !AUXD.Plan){ host.appendChild(el('div','note','Todavía no puedo leer tu plan (fijos, topes y metas). Revisa la conexión arriba.')); pintarFabPre(); return; }
  if(!PM.mes) PM.mes=KHOY;
  var R=planMes(PM.mes), M=PM.mes;

  var nav=el('div','cnav'), pv=el('button','btn','←'), nx=el('button','btn','→'), ti=el('div','ti');
  pv.setAttribute('aria-label','Mes anterior'); nx.setAttribute('aria-label','Mes siguiente');
  var tb=el('b',null,nombre(M)); tb.style.textTransform='capitalize'; ti.appendChild(tb);
  ti.appendChild(el('span',null,M===KHOY?'mes en curso':M<KHOY?'mes pasado: cómo resultó':'mes que viene: solo plan'));
  nx.disabled=M>=sumarMeses(KHOY,1);
  pv.addEventListener('click',function(){ PM.mes=sumarMeses(M,-1); dibujar(); });
  nx.addEventListener('click',function(){ PM.mes=sumarMeses(M,1); dibujar(); });
  nav.appendChild(pv); nav.appendChild(ti); nav.appendChild(nx); host.appendChild(nav);

  var bar=el('div','ptabs'); bar.setAttribute('role','tablist');
  PRE_TABS.forEach(function(x){ var b=el('button','ptab',x[1]); b.type='button'; b.setAttribute('role','tab'); b.setAttribute('aria-selected',preTab===x[0]);
    b.addEventListener('click',function(){ if(preTab!==x[0]) irPreTab(x[0]); }); bar.appendChild(b); });
  host.appendChild(bar);
  var sec=el('div','psec'); host.appendChild(sec);
  ({res:pResumen, top:pTopes, fij:pFijos, pla:pPlaneados, met:pMetas})[preTab](sec,R,M);
  pintarFabPre();
}
/* Botón flotante con la acción de la pestaña interna («+ Tope», «+ Fijo»…). En Resumen no hay. */
function pintarFabPre(){
  var f=$('fab'); if(vista!=='pre') return;
  f.classList.toggle('on',!!PRE_FAB); f.classList.toggle('ext',!!PRE_FAB);
  if(PRE_FAB){ f.textContent=PRE_FAB.t; f.setAttribute('aria-label',PRE_FAB.t.replace(/^\+ /,'Agregar ')); }
}
/* «Faltan tus topes de dic: [Copiar 2 de nov]»: copia solo los que faltan */
function avisoTopes(host,M){
  if(M<KHOY) return; var f=topesFaltan(M); if(!f.length) return;
  var d=el('div','info pav'); d.appendChild(el('span',null,(topesDe(M).length?'Faltan topes de ':'Faltan tus topes de ')+mesCorto(M)+'.'));
  var b=el('button','btn','Copiar '+f.length+' de '+mesCorto(sumarMeses(M,-1))); b.type='button';
  b.addEventListener('click',function(){ copiarPresupuestos(f,M,b); }); d.appendChild(b); host.appendChild(d);
}

/* ---------- Resumen: «Te sobran» ---------- */
function pResumen(host,R,M){
  avisoTopes(host,M);
  if(M<KHOY){
    var cm=cierreMes(M,AUXD.Fijos?tablaObj(AUXD.Fijos):[],R.USD);
    var hp=el('section','hero'); hp.appendChild(el('div','k','Cómo cerraste '+nombre(M)));
    hp.appendChild(el('div','big '+(cm.sobra<0?'neg2':'pos'),pesos(cm.sobra)));
    hp.appendChild(el('p',null,'Cuentas '+pesos(cm.cuentas)+(cm.sueldo?' − sueldo adelantado '+pesos(cm.sueldo):'')+' − tarjetas '+pesos(cm.deuda)+'.'));
    host.appendChild(hp); return;
  }
  if(!R.actual){ host.appendChild(el('div','info','Mes que viene: aquí anotas topes y gastos planeados. «Te sobran» se calcula cuando empiece el mes.')); return; }
  var c=R.cuenta, t=R.tarjeta, mesN=mesCorto(M), sig=mesCorto(sumarMeses(M,1));
  var dHoy=+FHOY.slice(8), dias=dim(+M.slice(0,4),+M.slice(5,7))-dHoy;
  var hero=el('section','hero sobra');
  hero.appendChild(el('div','k',(R.sobra<0?'Te faltarían a fin de ':'Te sobran a fin de ')+mesN));
  hero.appendChild(el('div','big '+(R.sobra<0?'neg2':'pos'),pesos(Math.abs(R.sobra))));
  hero.appendChild(el('p','hsub','si gastas tus topes y ahorras lo planeado · '+(dias>0?'quedan '+dias+' día'+(dias>1?'s':''):'hoy termina el mes')));
  var L=el('div','hlin'); hero.appendChild(L);
  /* Hoy tienes = cuentas − tarjetas */
  var itHoy=c.cuentas.map(function(a){ return {t:a.n, n:a.s, txt:(a.s<0?'−':'')+pesos(Math.abs(a.s)), fn:function(){ irCuenta(a.n); }}; })
    .concat(R.tarjetas.filter(function(x){ return Math.round(x.deuda); }).map(function(x){ return {t:x.a.n, s:'deuda de tarjeta', n:x.deuda, txt:'−'+pesos(x.deuda), fn:function(){ irCuenta(x.a.n); }}; }));
  lineaDet(L,'Hoy tienes',R.netoHoy,R.netoHoy<0?'neg2':'','cuentas − tarjetas',R.netoHoy<0?'−':'',itHoy);
  if(Math.round(c.sueldoProx)) linea(L,'Sueldo de '+sig+' (apartado)',c.sueldoProx,'neg2','ya llegó, pero es para '+sig,'−');
  if(Math.round(R.entra.total)) lineaPartes(L,'Por entrar',R.entra.total,'pos','+',[
    {t:'Ingresos fijos', n:R.entra.ingresos, items:c.ingresos.map(function(x){ return {t:x.nombre, s:x.dia?'~día '+x.dia:'', n:x.monto, fn:function(){ abrirFijo(x,R); }}; })},
    {t:'Reembolso esperado', n:R.entra.cobrar, items:c.cobrar.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; })}]);
  if(Math.round(R.sale.total)) lineaPartes(L,'Por salir',R.sale.total,'neg2','−',partesSale(R,M));
  var deb=typeof cbTotal==='function'?cbTotal():0;
  if(Math.round(deb)>0){
    var rd=filaLinea('Te deben (cobros) ›',deb,'',"no suma hasta que te paguen",''); rd.classList.add('rowc','tedeben'); rd.tabIndex=0; rd.setAttribute('role','button');
    rd.addEventListener('click',function(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='lista'; CB.sel=null; }); }); L.appendChild(rd);
  }
  /* Próximos pagos (3) */
  var vienen=proximosPagos(R,M);
  if(vienen.length){
    var pp=el('div','prox'); pp.appendChild(el('div','k','Próximos pagos'));
    vienen.slice(0,3).forEach(function(v){ var r=el('div','pl rowc'); r.tabIndex=0; var a=el('span',null,v.t); a.appendChild(el('small',null,v.f)); r.appendChild(a); r.appendChild(el('span','n',pesos(v.n)));
      r.addEventListener('click',v.fn); pp.appendChild(r); });
    var vt=el('button','btn link','Ver todos ▸'); vt.type='button'; vt.addEventListener('click',function(){ irPreTab('fij'); }); pp.appendChild(vt);
    hero.appendChild(pp);
  }
  host.appendChild(hero);

  /* ¿Cómo se calcula? */
  var cc=plegable(host,'¿Cómo se calcula?','pfold');
  cc.appendChild(el('p',null,'Lo que tienes hoy en tus cuentas, menos lo que debes en tarjetas, más lo que falta que te entre, menos lo que falta pagar este mes (fijos, cuotas, planeados, lo que te queda de cada tope y el ahorro del mes). El sueldo que ya llegó para el próximo mes se aparta. Fintual y el efectivo no cuentan. Lo que te deben no suma hasta que te paguen.'));
  cc.appendChild(el('small',null,'Es una estimación: no cambia tus movimientos. Lo que cambies aquí queda en Pendientes › Últimos cambios.'));
  if(R.UF || R.USD) cc.appendChild(el('small',null,[R.UF?'UF ≈ '+pesos(R.UF.v)+' (según tu pago de '+R.UF.de+' del '+fechaCorta(R.UF.fecha)+')':'', R.USD?'US$ 1 = '+pesos(R.USD):''].filter(Boolean).join(' · ')));

  /* Por cuenta y tarjeta */
  var pc=plegable(host,'Por cuenta y tarjeta','pfold');
  var bc=caja(pc,'Cuenta corriente','+ entra · − sale'); bc.h.appendChild(el('span','n',pesos(c.fin)));
  lineaDet(bc.c,'Hoy en tus cuentas',c.hoy,c.hoy<0?'neg2':'','',c.hoy<0?'−':'',c.cuentas.map(function(a){ return {t:a.n, n:a.s, fn:function(){ irCuenta(a.n); }}; }));
  lineaS(bc.c,'Sueldo de '+sig+' (apartado)',c.sueldoProx,'−');
  lineaS(bc.c,'Ingresos fijos',suma0(c.ingresos),'+',c.ingresos.map(function(x){ return {t:x.nombre, n:x.monto, fn:function(){ abrirFijo(x,R); }}; }));
  lineaS(bc.c,'Reembolso esperado',suma0(c.cobrar),'+',c.cobrar.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
  lineaS(bc.c,'Facturas de tarjeta',t.pagaCuenta,'−',c.pagos.map(function(x){ return {t:x.a.n, s:x.a.dPago?'~día '+x.a.dPago:'', n:x.vieja}; }));
  lineaS(bc.c,'Fijos pendientes',suma0(c.fijos),'−',c.fijos.map(function(x){ return {t:x.nombre, s:x.dia?'~día '+x.dia:'', n:x.monto, fn:function(){ abrirFijo(x,R); }}; }));
  lineaS(bc.c,'Ahorro pendiente',c.ahorroPend,'−',itemsAhorro(R));
  lineaS(bc.c,'Planeados',suma0(c.punt),'−',c.punt.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
  lineaS(bc.c,'Resto de topes',c.pres.reduce(function(s,x){ return s+x.monto-x.gastado; },0),'−',itemsTopes(c.pres,M));
  linea(bc.c,'Queda a fin de mes',c.fin,c.fin<0?'neg2':'pos',null,c.fin<0?'−':'').classList.add('tot');
  var bt=caja(pc,'Tarjetas (se pagan el próximo mes)','+ suma a la deuda · − la baja'); bt.h.appendChild(el('span','n',pesos(t.nueva)));
  lineaDet(bt.c,'Deuda hoy',t.hoy,'','',''  ,R.tarjetas.filter(function(x){ return x.deuda||x.C||x.P; }).map(function(x){ return {t:x.a.n, s:'este mes: cargado '+pesos(x.C)+' · pagado '+pesos(x.P), n:x.deuda, fn:function(){ irCuenta(x.a.n); }}; }));
  lineaS(bt.c,'Facturas que pagas este mes',t.pagaCuenta,'−',c.pagos.map(function(x){ return {t:x.a.n, n:x.vieja}; }));
  lineaS(bt.c,'Cuotas',R.sale.cuotas,'+',itemsMov(t.cuotas));
  lineaS(bt.c,'Fijos pendientes',suma0(t.fijos),'+',t.fijos.map(function(x){ return {t:x.nombre, s:(x.f.Medio||'tarjeta')+(x.dia?' · ~día '+x.dia:''), n:x.monto, fn:function(){ abrirFijo(x,R); }}; }));
  lineaS(bt.c,'Resto de topes',t.pres.reduce(function(s,x){ return s+x.monto-x.gastado; },0),'+',itemsTopes(t.pres,M));
  lineaS(bt.c,'Planeados',suma0(t.punt),'+',t.punt.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
  linea(bt.c,'Deuda estimada',t.nueva,'',null,'').classList.add('tot');

  /* Meses anteriores */
  var hs=plegable(host,'Meses anteriores','pfold hist2');
  var ant=R.historia[R.historia.length-1], dif=R.sobra+R.ahorroMes-ant.sobra;
  hs.appendChild(el('p','desf '+(dif>=0?'pos':'neg2'),(dif>=0?'↑ Mejoras ':'↓ Empeoras ')+pesos(Math.abs(dif))+' respecto de cómo cerraste '+mesCorto(ant.M)+' ('+pesos(ant.sobra)+'), sin contar lo que ahorras este mes'+(R.ahorroMes?' ('+pesos(R.ahorroMes)+')':'')+'.'));
  var hmax=Math.max.apply(null,R.historia.map(function(h){ return Math.abs(h.sobra); }).concat([Math.abs(R.sobra),1]));
  R.historia.concat([{M:M, sobra:R.sobra, proy:true}]).forEach(function(h){
    var r=el('div','cmprow'); r.appendChild(el('span',null,MESC[+h.M.slice(5,7)-1]+' '+h.M.slice(2,4)+(h.proy?' (proyección)':'')));
    r.appendChild(barra(Math.abs(h.sobra)/hmax*100,h.sobra<0)); r.appendChild(el('span','n '+(h.sobra<0?'neg2':'pos'),pesos(h.sobra))); hs.appendChild(r);
    if(!h.proy) hs.appendChild(el('small',null,'cuentas '+pesos(h.cuentas)+(h.sueldo?' − sueldo adelantado '+pesos(h.sueldo):'')+' − tarjetas '+pesos(h.deuda)));
  });
  hs.appendChild(el('small',null,'Cierre = lo que había en tus cuentas el último día del mes (sin el sueldo que ya llegó para el mes siguiente) menos lo que debías en tarjetas ese día.'));
}
function suma0(l){ return l.reduce(function(s,x){ return s+(x.monto||0); },0); }
function itemsTopes(l,M){ return l.map(function(x){ return {t:x.p['Categoría']+(x.p['Subcategoría']?' · '+x.p['Subcategoría']:''), s:'gastado '+pesos(x.gastado)+' de '+pesos(x.monto), n:x.monto-x.gastado, fn:function(){ abrirPresup(x,M); }}; }); }
function itemsAhorro(R){ return R.metas.filter(function(x){ return x.falta; }).map(function(x){ return {t:x.m.Nombre, s:'aportado '+pesos(x.mes)+' de '+pesos(x.plan), n:x.falta, fn:function(){ abrirMeta(x); }}; }); }
function partesSale(R,M){
  var c=R.cuenta, t=R.tarjeta, fij=c.fijos.concat(t.fijos).sort(function(a,b){ return (a.dia||99)-(b.dia||99); }), punt=c.punt.concat(t.punt);
  return [
    {t:'Resto de topes', n:R.sale.pres, s:'lo que te queda de cada tope', items:itemsTopes(c.pres.concat(t.pres),M)},
    {t:'Fijos pendientes', n:R.sale.fijos, items:fij.map(function(x){ return {t:x.nombre, s:(x.dia?'~día '+x.dia+' · ':'')+(x.f.Medio||x.bolsillo), n:x.monto, fn:function(){ abrirFijo(x,R); }}; })},
    {t:'Cuotas', n:R.sale.cuotas, items:itemsMov(t.cuotas)},
    {t:'Planeados', n:R.sale.punt, items:punt.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; })},
    {t:'Ahorro pendiente', n:R.sale.ahorro, items:itemsAhorro(R)}];
}
function proximosPagos(R,M){
  var dHoy=+FHOY.slice(8), v=[];
  R.fijos.forEach(function(x){ if(x.estado==='pendiente' && x.tipo==='G') v.push({d:x.dia||99, t:x.nombre, n:x.monto||0, f:x.dia?(x.dia<dHoy?'atrasado · día '+x.dia:diaFijo(x,M)):'sin día fijo', fn:function(){ abrirFijo(x,R); }}); });
  R.cuenta.pagos.forEach(function(x){ v.push({d:x.a.dPago||98, t:'Pago '+x.a.n, n:x.vieja, f:x.a.dPago?'~'+x.a.dPago+' '+MESC[+M.slice(5,7)-1]:'este mes', fn:function(){ irCuenta(x.a.n); }}); });
  R.tarjeta.cuotas.forEach(function(o){ v.push({d:+o.fecha.slice(8), t:o.nota||o.cat, n:o.monto, f:fechaCorta(o.fecha)+' · cuota', fn:function(){ ficha(o); }}); });
  return v.sort(function(a,b){ return a.d-b.d; });
}

/* ---------- Topes ---------- */
function pTopes(host,R,M){
  PRE_FAB={t:'+ Tope', fn:function(){ abrirTope(M); }};
  avisoTopes(host,M);
  if(!R.presup.length){
    var copia={}; if(M>=KHOY) topesFaltan(M).forEach(function(p){ copia[p['Categoría']]=1; });
    var v=el('div','empty vacio topes0'); v.appendChild(el('div',null,'Pon un tope a lo que más gastas y te aviso si vas rápido.'));
    var sg=M>=KHOY?sugerenciasTopes(M,6).filter(function(s){ return !copia[s.cat]; }).slice(0,3):[];
    if(sg.length){
      var l=el('div','lcard sugt'); l.appendChild(el('div','psub','Lo que más gastas (promedio de 3 meses)'));
      sg.forEach(function(s){ var r=el('div','pl'), a=el('span',null,s.cat); a.appendChild(el('small',null,'promedio '+pesos(s.prom)+' al mes'));
        var b=el('button','btn','Poner tope'); b.type='button'; b.addEventListener('click',function(){ abrirTope(M,{cat:s.cat, monto:s.monto}); });
        r.appendChild(a); r.appendChild(b); l.appendChild(r); });
      v.appendChild(l);
    }
    var bo=el('button','btn','+ Otro tope'); bo.type='button'; bo.addEventListener('click',function(){ abrirTope(M); }); v.appendChild(bo);
    host.appendChild(v); return;
  }
  var dimM=dim(+M.slice(0,4),+M.slice(5,7)), frac=M===KHOY?(+FHOY.slice(8))/dimM:null;
  var totG=0, totM=0; R.presup.forEach(function(x){ totG+=x.gastado; totM+=x.monto; });
  var b=caja(host,'Topes'); b.h.appendChild(el('span','n',PRIV?pct(totG,totM)+' usado':'Gastado '+pesos(totG)+' de '+pesos(totM)));
  R.presup.forEach(function(x){
    var r=el('div','pl col'), top=el('div','plt'), over=x.gastado>x.monto, u=x.monto?x.gastado/x.monto:0;
    top.appendChild(el('span',null,x.p['Categoría']+(x.p['Subcategoría']?' · '+x.p['Subcategoría']:'')));
    top.appendChild(el('span','n'+(over?' neg2':''),PRIV?pct(x.gastado,x.monto)+' usado':pesos(x.gastado)+' de '+pesos(x.monto)));
    r.appendChild(top); r.appendChild(barra(u*100,over,frac!=null?frac*100:null));
    var pie=el('div','plb');
    pie.appendChild(el('small',null,over?('Te pasaste '+(PRIV?pct(x.gastado-x.monto,x.monto):pesos(x.gastado-x.monto))):('Quedan '+(PRIV?pct(x.monto-x.gastado,x.monto):pesos(x.monto-x.gastado)))));
    if(over) pie.appendChild(chipE('Te pasaste','mal'));
    else if(frac!=null) pie.appendChild(u>frac+0.1?chipE('Ojo, vas rápido','rev'):chipE('Vas bien','ok'));
    else if(M<KHOY) pie.appendChild(chipE('Cumplido','ok'));
    r.appendChild(pie);
    r.classList.add('rowc'); r.tabIndex=0; r.setAttribute('role','button');
    r.addEventListener('click',function(){ abrirPresup(x,M); });
    b.c.appendChild(r);
  });
  /* Gastos del mes en categorías sin tope (sin Inversiones) */
  var con=function(o){ return R.presup.some(function(x){ return x.p['Categoría']===o.cat && (!x.p['Subcategoría'] || x.p['Subcategoría']===o.sub); }); };
  var sin=ALL.reduce(function(s,o){ return (o.k===M && o.tipo==='G' && !o.pend && o.fecha<=FHOY && o.cat!=='Inversiones' && !con(o))?s+o.monto:s; },0);
  if(frac!=null) b.c.appendChild(el('div','foot2','La raya marca cuánto del mes ya pasó: si la barra la supera, vas rápido.'));
  linea(b.c,'Gastos sin tope este mes',sin,'',null,'').classList.add('dim');
}

/* ---------- Fijos ---------- */
function pFijos(host,R,M){
  PRE_FAB={t:'+ Fijo', fn:function(){ abrirNuevoFijo({}); }};
  if(!R.fijos.length){ host.appendChild(vacio('Anota lo que pagas todos los meses (arriendo, plan del celular…) y te aviso si falta pagarlo.','+ Fijo',function(){ abrirNuevoFijo({}); })); return; }
  var fuera=function(x){ return x.estado==='pausado'||x.estado==='no'||x.estado==='omitido'; };
  var G=R.fijos.filter(function(x){ return x.tipo==='G' && !fuera(x); }), I=R.fijos.filter(function(x){ return x.tipo==='I' && !fuera(x); });
  var porPagar=G.filter(function(x){ return x.estado==='pendiente'||x.estado==='falto'; }).sort(function(a,b){ return (a.dia||99)-(b.dia||99); });
  var pagados=G.filter(function(x){ return x.estado==='pagado'; }), apagados=R.fijos.filter(fuera);
  var val=function(x){ return x.real!=null?x.real:(x.monto||0); };
  var tot=G.reduce(function(s,x){ return s+val(x); },0), falta=porPagar.reduce(function(s,x){ return s+(x.monto||0); },0);
  var b=caja(host,'Gastos fijos: '+pesos(tot)+' al mes'); b.h.appendChild(el('span','n'+(falta?' neg2':''),falta?'faltan '+pesos(falta):'todo pagado'));
  b.c.appendChild(el('div','psub','Por pagar'));
  porPagar.forEach(function(x){ b.c.appendChild(filaFijo(x,R,M,true)); });
  if(!porPagar.length) b.c.appendChild(el('div','pl dim','No queda nada por pagar en '+mesCorto(M)+'.'));
  if(pagados.length){ var dp=plegable(b.c,'Pagados ('+pagados.length+')','enGrp'); pagados.forEach(function(x){ dp.appendChild(filaFijo(x,R,M,false)); }); }
  if(I.length){ var bi=caja(host,'Ingresos fijos'); I.forEach(function(x){ bi.c.appendChild(filaFijo(x,R,M,x.estado==='pendiente'||x.estado==='falto')); }); }
  if(apagados.length){ var da=plegable(host,'Pausados / no tocan este mes ('+apagados.length+')','pfold'); var l=el('div','lcard'); apagados.forEach(function(x){ l.appendChild(filaFijo(x,R,M,false)); }); da.appendChild(l); }
}
function filaFijo(x,R,M,conCheck){
  var r=el('div','pl fijo rowc'), a=el('span',null,x.nombre), I=x.tipo==='I', sub=[];
  if(x.orig) sub.push(x.orig);
  sub.push(x.mov?x.mov.cuenta:(x.f.Medio||x.bolsillo)); if(x.dia) sub.push('día '+x.dia); if(x.ajMonto) sub.push('monto ajustado este mes');
  a.appendChild(el('small',null,sub.join(' · ')));
  if(x.parecido && conCheck) a.appendChild(el('small','parec','¿Es este? '+ocTxt(x.parecido.nota||x.parecido.cat)+' · '+fechaCorta(x.parecido.fecha)+' · '+pesos(x.parecido.monto)));
  r.appendChild(a);
  var der=el('span','n'); der.appendChild(document.createTextNode(x.real!=null?pesos(x.real):(x.monto!=null?pesos(x.monto):'¿?')));
  der.appendChild(x.estado==='pagado'?chipE((I?'Recibido':'Pagado')+(x.mov?' '+fechaCorta(x.mov.fecha):' (a mano)'),'ok')
    :x.estado==='pausado'?chipE('Pausado'):(x.estado==='no'||x.estado==='omitido')?chipE('No toca este mes')
    :x.estado==='falto'?chipE('No lo encontré','rev'):atrasado(x,M)?chipE('Atrasado','mal'):chipE('Pendiente','rev'));
  r.appendChild(der);
  r.tabIndex=0; r.setAttribute('role','button'); r.addEventListener('click',function(){ abrirFijo(x,R); });
  if(conCheck){
    var ck=el('button','btn chk','✓'); ck.type='button';
    ck.setAttribute('aria-label',x.parecido?'Sí, es este: marcar '+x.nombre+' '+(I?'recibido':'pagado'):'Marcar '+x.nombre+' '+(I?'recibido':'pagado'));
    ck.addEventListener('click',function(e){ e.stopPropagation(); marcarFijo(x,M,'Hecho',{mov:x.parecido?claveMov(x.parecido):null},(I?'Recibido: ':'Pagado: ')+x.nombre,ck); });
    r.appendChild(ck);
  }
  if(x.estado==='pausado'||x.estado==='no'||x.estado==='omitido') r.classList.add('dim');
  return r;
}

/* ---------- Planeados ---------- */
function pPlaneados(host,R,M){
  var nuevo=function(){ abrirNuevo(M,'Puntual'); };
  PRE_FAB={t:'+ Gasto planeado', fn:nuevo};
  function listaItems(titulo,lst,txtHecho){
    var b=caja(host,titulo), tot=0;
    lst.forEach(function(x){
      if(x.estado!=='descartado') tot+=(x.real!=null?x.real:x.monto);
      var r=el('div','pl'), a=el('span',null,x.p.Nombre);
      if(x.mov) a.appendChild(el('small',null,(x.estado==='detectado'?'parece ser: ':'asociado a: ')+ocTxt(x.mov.nota||x.mov.cat)+' · '+fechaCorta(x.mov.fecha)));
      else if(x.p['Categoría']) a.appendChild(el('small',null,x.p['Categoría']));
      r.appendChild(a);
      var der=el('span','n',pesos(x.real!=null?x.real:x.monto));
      if(x.real!=null && Math.round(x.real)!==Math.round(x.monto)){ var dfi=x.real-x.monto; der.appendChild(el('small',null,'planeado '+pesos(x.monto)+' ('+(dfi>0?'+':'−')+pesos(Math.abs(dfi))+')')); }
      der.appendChild(x.estado==='hecho'?chipE(txtHecho,'ok'):x.estado==='detectado'?chipE(txtHecho+' (detectado)','ok'):x.estado==='descartado'?chipE('Descartado'):chipE('Pendiente','rev'));
      r.appendChild(der);
      r.classList.add('rowc'); r.tabIndex=0; r.setAttribute('role','button'); r.addEventListener('click',function(){ abrirItem(x,R); });
      if(x.estado==='descartado') r.classList.add('dim');
      b.c.appendChild(r);
    });
    b.h.appendChild(el('span','n',pesos(tot)));
  }
  if(R.puntuales.length) listaItems('Gastos planeados de '+mesCorto(M),R.puntuales,'Hecho');
  else host.appendChild(vacio('Anota gastos que sabes que vienen (regalo, revisión técnica…) para que «Te sobran» los descuente.','+ Gasto planeado',nuevo));
  if(R.cobrar.length) listaItems('Reembolso esperado',R.cobrar,'Recibido');
  if(R.postergados.length){
    var bpo=caja(host,'Algún día (sin mes)'), tp=0;
    R.postergados.forEach(function(p){ var m=num(p.Monto)||0; tp+=m; var r=el('div','pl rowc'); r.tabIndex=0; r.setAttribute('role','button'); r.appendChild(el('span',null,p.Nombre)); r.appendChild(el('span','n',m?pesos(m):'—'));
      r.addEventListener('click',function(){ abrirPostergado(p,M); }); bpo.c.appendChild(r); });
    bpo.h.appendChild(el('span','n',pesos(tp)));
  }
}

/* ---------- Metas ---------- */
function pMetas(host,R,M){
  PRE_FAB={t:'+ Meta', fn:abrirNuevaMeta};
  if(!R.metas.length){ host.appendChild(vacio('Crea una meta para apartar plata cada mes en Fintual.','+ Meta',abrirNuevaMeta)); return; }
  var mdef=R.metas.filter(function(x){ return /general/.test(sinT(x.m.ID+' '+x.m.Nombre)); })[0]||R.metas[0], pals=R.metas.filter(function(x){ return x!==mdef && x.m.Buscar; }).map(function(x){ return '«'+x.m.Buscar+'» → '+x.m.Nombre; }).join(', ');
  var bm=caja(host,'Metas de ahorro','Lo que traspasas a Fintual cuenta para tus metas.');
  bm.h.appendChild(el('span','n',PRIV?pct(R.ahorroHecho,R.ahorroPlan)+' del plan':pesos(R.ahorroHecho)+' de '+pesos(R.ahorroPlan)));
  var ca=plegable(bm.c,'¿Cómo se asignan?','enGrp');
  ca.appendChild(el('p',null,'Cada traspaso a Fintual va a la meta cuya palabra aparece en la nota'+(pals?' ('+pals+')':'')+'; si no tiene ninguna, va a '+mdef.m.Nombre+'. Lo que pones de más en una meta no cubre lo que falta en otra. Avance desde '+nombre(AHORRO_DESDE)+'.'));
  R.metas.forEach(function(x){
    var m=x.m, r=el('div','pl col rowc'), top=el('div','plt'), obj=num(m.Objetivo);
    top.appendChild(el('span',null,m.Nombre)); top.appendChild(el('span','n',PRIV?pct(x.mes,x.plan)+' este mes':pesos(x.mes)+' de '+pesos(x.plan)+' este mes'));
    r.appendChild(top);
    if(obj){ r.appendChild(barra(x.acum/obj*100)); r.appendChild(el('small',null,'Llevas '+(PRIV?pct(x.acum,obj)+' del objetivo':pesos(x.acum)+' de '+pesos(obj))+(m['Fecha objetivo']?' · meta '+m['Fecha objetivo']:''))); }
    else r.appendChild(el('small',null,'Llevas '+pesos(x.acum)+' · sin objetivo todavía'+(m['Fecha objetivo']?' · pensado para '+m['Fecha objetivo']:'')));
    r.tabIndex=0; r.setAttribute('role','button'); r.addEventListener('click',function(){ abrirMeta(x); });
    bm.c.appendChild(r);
  });
}
