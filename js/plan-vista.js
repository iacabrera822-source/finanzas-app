/* Presupuestos, parte de dibujo: pestañas Resumen, Presupuestos, Fijos, Planeados y Metas. */
/* ---------- Dibujo ---------- */
function fechaCorta(f){ var d=new Date(f+'T12:00:00'); return d.getDate()+' '+MESC[d.getMonth()]; }
function filaLinea(etq,val,cls,sub,signo){
  var r=el('div','pl'); var a=el('span',null,etq); if(sub) a.appendChild(el('small',null,sub)); r.appendChild(a);
  var cero=!Math.round(val);
  r.appendChild(el('span','n'+(cls&&!cero?' '+cls:''),(cero?'':(signo||''))+pesos(Math.abs(val)))); return r;
}
function linea(host,etq,val,cls,sub,signo){ var r=filaLinea(etq,val,cls,sub,signo); host.appendChild(r); return r; }
/* Línea que se despliega para mostrar de dónde sale el número. items: [{t, n, s, mov}] */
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
function barra(p,over){ var b=el('div','bar'), i=el('i',over?'over':null); i.style.width=Math.max(0,Math.min(100,p))+'%'; b.appendChild(i); return b; }
function chipE(txt,cls){ return el('span','chip'+(cls?' '+cls:''),txt); }
function caja(host,titulo,ayuda){ var c=el('article','grp'), h=el('h3'); h.appendChild(el('span',null,titulo)); c.appendChild(h); if(ayuda) c.appendChild(el('div','ayuda',ayuda)); host.appendChild(c); return {c:c,h:h}; }
function itemsMov(l){ return l.map(function(o){ return {t:o.nota||o.cat, s:o.cuenta+' · '+fechaCorta(o.fecha), n:o.monto, mov:o}; }); }

/* Presupuestos en pestañas: se arma todo y luego se muestra solo la pestaña elegida */
var PRE_TABS=[['res','Resumen'],['pre','Presupuestos'],['fij','Fijos'],['pla','Planeados'],['met','Metas']], preTab='res';
function tabDe(n){
  if(n.classList.contains('hero')) return 'res';
  var h=n.querySelector&&n.querySelector('h3>span'); if(!h) return null; var t=h.textContent;
  if(/^Cuenta corriente|^Tarjeta/.test(t)) return 'res';
  if(/^Presupuestos/.test(t)) return 'pre';
  if(/^Lo que viene|^Fijos/.test(t)) return 'fij';
  if(/^Gastos puntuales|^Por cobrar|^Postergados/.test(t)) return 'pla';
  if(/^Metas/.test(t)) return 'met';
  return null;
}
function dPre(){
  dPreTodo();
  var host=$('preCont'), kids=Array.prototype.slice.call(host.children), hay={}, ancla=null;
  kids.forEach(function(n){ var t=tabDe(n); n.dataset.tab=t||''; if(t) hay[t]=1; if(!ancla && t) ancla=n; });
  if(!ancla) return;
  if(!hay[preTab]) preTab=hay.res?'res':Object.keys(hay)[0];
  var bar=el('div','ptabs'); bar.setAttribute('role','tablist');
  PRE_TABS.forEach(function(x){ if(!hay[x[0]]) return; var b=el('button','ptab',x[1]); b.type='button'; b.setAttribute('role','tab'); b.setAttribute('aria-selected',preTab===x[0]);
    b.addEventListener('click',function(){ preTab=x[0]; dibujar(); }); bar.appendChild(b); });
  host.insertBefore(bar,ancla);
  kids.forEach(function(n){ if(n.dataset.tab) n.hidden=n.dataset.tab!==preTab; });
  var sel=bar.querySelector('[aria-selected=true]'); if(sel && sel.scrollIntoView) try{ bar.scrollLeft=sel.offsetLeft-16; }catch(e){}
}
function dPreTodo(){
  var host=$('preCont'); host.innerHTML='';
  if(!AUXD.Fijos && !AUXD.Plan){ host.appendChild(el('div','note','Todavía no puedo leer las hojas «Fijos» y «Plan». Revisa la conexión arriba.')); return; }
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
  var bAg=el('button','btn pri','+ Agregar al plan'); bAg.style.width='100%'; bAg.style.margin='4px 0 8px';
  bAg.addEventListener('click',function(){ abrirNuevo(M); }); host.appendChild(bAg);

  if(R.actual){
    var c=R.cuenta, t=R.tarjeta;
    /* ¿Cuánto me sobra? */
    var hero=el('section','hero');
    hero.appendChild(el('div','k','¿Cuánto me sobra a fin de mes?'));
    hero.appendChild(el('div','big '+(R.sobra<0?'neg2':'pos'),pesos(R.sobra)));
    hero.appendChild(el('p',null,'En la cuenta quedarían '+pesos(c.fin)+' y la deuda de tarjeta que pagas el próximo mes sería '+pesos(t.nueva)+'.'));
    var mx=Math.max(Math.abs(c.fin),t.nueva,1), cmp=el('div','cmp');
    [['Cuenta a fin de mes',c.fin,false],['Deuda de tarjeta',t.nueva,true]].forEach(function(x){
      var r=el('div','cmprow'); r.appendChild(el('span',null,x[0])); r.appendChild(barra(Math.abs(x[1])/mx*100,x[2])); r.appendChild(el('span','n',pesos(x[1]))); cmp.appendChild(r); });
    hero.appendChild(cmp);
    var ant=R.historia[R.historia.length-1], dif=R.sobra-ant.sobra;
    hero.appendChild(el('p','desf '+(dif>=0?'pos':'neg2'),(dif>=0?'↑ Mejoras ':'↓ Empeoras ')+pesos(Math.abs(dif))+' respecto de cómo cerraste '+nombre(ant.M).split(' ')[0]+' ('+pesos(ant.sobra)+').'));
    /* Historia de cierres */
    var hs=el('details','hist'); hs.appendChild(el('summary',null,'Cómo cerraste los meses anteriores'));
    var hmax=Math.max.apply(null,R.historia.map(function(h){ return Math.abs(h.sobra); }).concat([Math.abs(R.sobra),1]));
    R.historia.concat([{M:M, sobra:R.sobra, proy:true}]).forEach(function(h){
      var r=el('div','cmprow'); r.appendChild(el('span',null,MESC[+h.M.slice(5,7)-1]+' '+h.M.slice(2,4)+(h.proy?' (proyección)':'')));
      r.appendChild(barra(Math.abs(h.sobra)/hmax*100,h.sobra<0)); r.appendChild(el('span','n '+(h.sobra<0?'neg2':'pos'),pesos(h.sobra))); hs.appendChild(r);
      if(!h.proy) hs.appendChild(el('small',null,'cuentas '+pesos(h.cuentas)+(h.sueldo?' − sueldo adelantado '+pesos(h.sueldo):'')+' − tarjetas '+pesos(h.deuda)));
    });
    hs.appendChild(el('small',null,'Cierre = lo que había en tus cuentas el último día del mes (sin el sueldo que ya llegó para el mes siguiente) menos todo lo que debías en tarjetas ese día.'));
    hero.appendChild(hs);
    host.appendChild(hero);

    /* Bolsillo cuenta */
    var bc=caja(host,'Cuenta corriente','Toca una línea para ver el detalle.'); bc.h.appendChild(el('span','n',pesos(c.fin)));
    lineaDet(bc.c,'Hoy en tus cuentas',c.hoy,'','',c.hoy<0?'-':'',c.cuentas.map(function(a){ return {t:a.n, n:a.s, fn:function(){ vista='cue'; CU.sel=a.n; CU.modo='m'; CU.per=null; dibujar(); window.scrollTo(0,0); }}; }));
    if(c.sueldoProx) lineaDet(bc.c,'Sueldo del próximo mes (lo aparto)',c.sueldoProx,'neg2','ya llegó, pero es para '+nombre(sumarMeses(M,1)).split(' ')[0],'-',[{t:c.sueldoProxDe.nota||'Sueldo', s:fechaCorta(c.sueldoProxDe.fecha), n:c.sueldoProxDe.monto, mov:c.sueldoProxDe}]);
    if(c.ingresos.length) lineaDet(bc.c,'Ingresos fijos por llegar',c.ingresos.reduce(function(s,x){return s+x.monto;},0),'pos',null,'+',c.ingresos.map(function(x){ return {t:x.nombre,n:x.monto}; }));
    lineaDet(bc.c,'Por cobrar',c.cobrar.reduce(function(s,x){return s+x.monto;},0),'pos','reembolsos y pagos que esperas','+',c.cobrar.map(function(x){ return {t:x.p.Nombre, s:'toca para asociarlo cuando llegue', n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
    lineaDet(bc.c,'Pago de tarjetas de este mes',c.pagos.reduce(function(s,x){return s+x.vieja;},0),'neg2',c.pagos.length?'facturas que aún no pagas':'ya pagaste las de este mes','-',c.pagos.map(function(x){ return {t:x.a.n, s:x.a.dPago?'~día '+x.a.dPago:'', n:x.vieja}; }));
    lineaDet(bc.c,'Fijos que se pagan por cuenta',c.fijos.reduce(function(s,x){return s+x.monto;},0),'neg2',c.fijos.length?'los que faltan':'ya están todos pagados','-',c.fijos.map(function(x){ return {t:x.nombre, s:x.dia?'día '+x.dia:'', n:x.monto, fn:function(){ abrirFijo(x,R); }}; }));
    lineaDet(bc.c,'Ahorro que falta',c.ahorroPend,'neg2','aportado '+pesos(R.ahorroHecho)+' de '+pesos(R.ahorroPlan),'-',R.metas.map(function(x){ return {t:x.m.Nombre, s:'aportado este mes '+pesos(x.mes), n:Math.max(0,x.plan-x.mes), txt:'falta '+pesos(Math.max(0,x.plan-x.mes))}; }));
    if(c.punt.length) lineaDet(bc.c,'Gastos planeados por cuenta',c.punt.reduce(function(s,x){return s+x.monto;},0),'neg2',null,'-',c.punt.map(function(x){ return {t:x.p.Nombre, n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
    if(c.pres.length) lineaDet(bc.c,'Presupuesto por cuenta que queda',c.pres.reduce(function(s,x){return s+x.monto-x.gastado;},0),'neg2',null,'-',c.pres.map(function(x){ return {t:x.p['Categoría'], n:x.monto-x.gastado}; }));
    linea(bc.c,'Queda a fin de mes',c.fin,c.fin<0?'neg2':'pos',null,c.fin<0?'-':'').classList.add('tot');

    /* Bolsillo tarjeta */
    var bt=caja(host,'Tarjeta (se paga el próximo mes)','Todo lo que se va a cobrar en tus próximas facturas. Toca una línea para ver el detalle.'); bt.h.appendChild(el('span','n',pesos(t.nueva)));
    lineaDet(bt.c,'Lo que debes hoy en tarjetas',t.hoy,'neg2','sin cuotas futuras','',R.tarjetas.filter(function(x){ return x.deuda||x.C||x.P; }).map(function(x){ return {t:x.a.n, s:'este mes: cargado '+pesos(x.C)+' · pagado '+pesos(x.P), n:x.deuda, fn:function(){ vista='cue'; CU.sel=x.a.n; CU.modo='m'; CU.per=null; dibujar(); window.scrollTo(0,0); }}; }));
    if(t.pagaCuenta) lineaDet(bt.c,'Facturas que pagas este mes',t.pagaCuenta,'pos','salen de la cuenta corriente (arriba)','-',c.pagos.map(function(x){ return {t:x.a.n, n:x.vieja}; }));
    if(t.cuotas.length) lineaDet(bt.c,'Cuotas que faltan este mes',t.cuotas.reduce(function(s,o){return s+o.monto;},0),'neg2','ya programadas','+',itemsMov(t.cuotas));
    lineaDet(bt.c,'Cuentas fijas que aún no se cobran',t.fijos.reduce(function(s,x){return s+x.monto;},0),'neg2','fijos que pagas con tarjeta y todavía no aparecen','+',t.fijos.map(function(x){ return {t:x.nombre, s:(x.f.Medio||'tarjeta')+(x.dia?' · ~día '+x.dia:''), n:x.monto, fn:function(){ abrirFijo(x,R); }}; }));
    lineaDet(bt.c,'Lo que aún te queda del presupuesto',t.pres.reduce(function(s,x){return s+x.monto-x.gastado;},0),'neg2','si lo gastas, se carga a la tarjeta','+',t.pres.map(function(x){ return {t:x.p['Categoría'], s:'gastado '+pesos(x.gastado)+' de '+pesos(x.monto), n:x.monto-x.gastado}; }));
    lineaDet(bt.c,'Gastos planeados que aún no veo',t.punt.reduce(function(s,x){return s+x.monto;},0),'neg2','de tu lista de gastos puntuales; toca para asociarlos','+',t.punt.map(function(x){ return {t:x.p.Nombre, s:'toca para asociar o marcar', n:x.monto, fn:function(){ abrirItem(x,R); }}; }));
    linea(bt.c,'Deuda de tarjeta estimada',t.nueva,'neg2',null,'').classList.add('tot');

    /* Lo que viene */
    var dHoy=+FHOY.slice(8), vienen=[];
    R.fijos.forEach(function(x){ if(x.estado==='pendiente' && x.tipo==='G') vienen.push({d:x.dia||99, t:x.nombre, n:x.monto, s:(x.f.Medio||x.bolsillo)+(x.dia?(x.dia<dHoy?' · suele llegar el día '+x.dia+', aún no aparece':' · ~día '+x.dia):' · sin día fijo'), fn:function(){ abrirFijo(x,R); }}); });
    c.pagos.forEach(function(x){ vienen.push({d:x.a.dPago||98, t:'Pago '+x.a.n, n:x.vieja, s:(x.a.pago||'cuenta')+(x.a.dPago?' · ~día '+x.a.dPago:''), fn:function(){ vista='cue'; CU.sel=x.a.n; CU.modo='m'; CU.per=null; dibujar(); window.scrollTo(0,0); }}); });
    t.cuotas.forEach(function(o){ vienen.push({d:+o.fecha.slice(8), t:o.nota||o.cat, n:o.monto, s:o.cuenta+' · '+fechaCorta(o.fecha), mov:o}); });
    if(vienen.length){
      var lv=caja(host,'Lo que viene','Toca uno para ajustarlo (por ejemplo, decir que este mes no toca).');
      vienen.sort(function(a,b){ return a.d-b.d; }).forEach(function(v){ var r=linea(lv.c,v.t,v.n||0,'',v.s,''); var fn=v.fn||(v.mov?function(){ ficha(v.mov); }:null); if(fn){ r.classList.add('rowc'); r.tabIndex=0; r.addEventListener('click',fn); } });
    }
  } else if(M<KHOY){
    var cm=cierreMes(M,AUXD.Fijos?tablaObj(AUXD.Fijos):[],R.USD);
    var hp=el('section','hero'); hp.appendChild(el('div','k','Cómo cerraste '+nombre(M)));
    hp.appendChild(el('div','big '+(cm.sobra<0?'neg2':'pos'),pesos(cm.sobra)));
    hp.appendChild(el('p',null,'Cuentas '+pesos(cm.cuentas)+(cm.sueldo?' − sueldo adelantado '+pesos(cm.sueldo):'')+' − tarjetas '+pesos(cm.deuda)+'.'));
    host.appendChild(hp);
  } else {
    host.appendChild(el('div','info','Mes que viene: copia los presupuestos del mes anterior para empezar a planificarlo.'));
  }

  /* Fijos */
  var bf=caja(host,'Fijos','Toca uno para asociarlo a un movimiento, marcarlo pagado o decir que este mes no toca.'), totF=0;
  R.fijos.forEach(function(x){
    if(x.estado!=='pausado' && x.estado!=='no' && x.estado!=='omitido' && x.tipo==='G' && x.monto) totF+=x.real!=null?x.real:x.monto;
    var r=el('div','pl'), a=el('span',null,x.nombre+(x.tipo==='I'?' (ingreso)':''));
    var sub=[]; if(x.orig) sub.push(x.orig); sub.push(x.mov?x.mov.cuenta:(x.f.Medio||x.bolsillo)); if(x.dia) sub.push('~día '+x.dia); if(x.ajMonto) sub.push('monto ajustado este mes');
    a.appendChild(el('small',null,sub.join(' · '))); r.appendChild(a);
    var der=el('span','n');
    der.appendChild(document.createTextNode(x.real!=null?pesos(x.real):(x.monto!=null?pesos(x.monto):'¿?')));
    der.appendChild(x.estado==='pagado'?chipE((x.tipo==='I'?'Recibido':'Pagado')+(x.mov?' '+fechaCorta(x.mov.fecha):' (a mano)'),'ok')
      :x.estado==='pausado'?chipE('Pausado'):x.estado==='no'?chipE('No toca este mes'):x.estado==='omitido'?chipE('No este mes'):x.estado==='falto'?chipE('No lo encontré','rev'):chipE('Pendiente','rev'));
    r.appendChild(der);
    r.classList.add('rowc'); r.tabIndex=0; r.addEventListener('click',function(){ abrirFijo(x,R); });
    if(x.estado==='pausado'||x.estado==='no'||x.estado==='omitido') r.classList.add('dim');
    bf.c.appendChild(r);
  });
  bf.h.appendChild(el('span','n',pesos(totF)));
  var notas=[];
  if(R.UF) notas.push('UF ≈ '+pesos(R.UF.v)+' (según tu pago de '+R.UF.de+' del '+fechaCorta(R.UF.fecha)+')');
  if(R.USD) notas.push('US$ 1 = '+pesos(R.USD)+' (hoja Config)');
  if(notas.length) bf.c.appendChild(el('div','foot2',notas.join(' · ')));

  /* Presupuestos */
  var bp=caja(host,'Presupuestos');
  R.presup.forEach(function(x){
    var r=el('div','pl col'), top=el('div','plt'), over=x.gastado>x.monto;
    top.appendChild(el('span',null,x.p['Categoría']+(x.p['Subcategoría']?' · '+x.p['Subcategoría']:'')));
    top.appendChild(el('span','n'+(over?' neg2':''),PRIV?pct(x.gastado,x.monto)+' usado':pesos(x.gastado)+' de '+pesos(x.monto)));
    r.appendChild(top); r.appendChild(barra(x.monto?x.gastado/x.monto*100:0,over));
    r.appendChild(el('small',null,(over?('Exceso '+(PRIV?pct(x.gastado-x.monto,x.monto):pesos(x.gastado-x.monto))):('Quedan '+(PRIV?pct(x.monto-x.gastado,x.monto):pesos(x.monto-x.gastado))))+' · toca para editar o ver los gastos'));
    r.classList.add('rowc'); r.tabIndex=0;
    r.addEventListener('click',function(){ abrirPresup(x,M); });
    bp.c.appendChild(r);
  });
  if(!R.presup.length) bp.c.appendChild(vacio('No hay presupuestos para este mes.','Agregar presupuesto',function(){ abrirNuevo(M,'Presupuesto'); }));
  var prev=R.plan.filter(function(p){ return p.Mes===sumarMeses(M,-1) && p.Tipo==='Presupuesto'; });
  if(M>=KHOY && !R.presup.length && prev.length){
    var bcp=el('button','btn pri','Copiar presupuestos de '+nombre(sumarMeses(M,-1)).split(' ')[0]); bcp.style.margin='10px 14px';
    bcp.addEventListener('click',function(){ copiarPresupuestos(prev,M); }); bp.c.appendChild(bcp);
  }

  /* Puntuales y por cobrar */
  function listaItems(titulo,lst,txtHecho,ayuda,tipo){
    var b=caja(host,titulo,ayuda), tot=0;
    lst.forEach(function(x){
      if(x.estado!=='descartado') tot+=(x.real!=null?x.real:x.monto);
      var r=el('div','pl'), a=el('span',null,x.p.Nombre);
      if(x.mov) a.appendChild(el('small',null,(x.estado==='detectado'?'parece ser: ':'asociado a: ')+ocTxt(x.mov.nota||x.mov.cat)+' · '+fechaCorta(x.mov.fecha)));
      else if(x.p.Medio) a.appendChild(el('small',null,x.p.Medio));
      r.appendChild(a);
      var der=el('span','n',pesos(x.real!=null?x.real:x.monto));
      if(x.real!=null && Math.round(x.real)!==Math.round(x.monto)){ var dfi=x.real-x.monto; der.appendChild(el('small',null,'presupuestado '+pesos(x.monto)+' ('+(dfi>0?'+':'−')+pesos(Math.abs(dfi))+')')); }
      der.appendChild(x.estado==='hecho'?chipE(txtHecho,'ok'):x.estado==='detectado'?chipE(txtHecho+' (detectado)','ok'):x.estado==='descartado'?chipE('Descartado'):chipE('Pendiente','rev'));
      r.appendChild(der);
      r.classList.add('rowc'); r.tabIndex=0; r.addEventListener('click',function(){ abrirItem(x,R); });
      if(x.estado==='descartado') r.classList.add('dim');
      b.c.appendChild(r);
    });
    if(!lst.length) b.c.appendChild(vacio('No hay nada para este mes.','Agregar',function(){ abrirNuevo(M,tipo); }));
    b.h.appendChild(el('span','n',pesos(tot)));
  }
  listaItems('Gastos puntuales',R.puntuales,'Hecho','Toca uno para asociarlo a un movimiento, marcarlo hecho o descartarlo.','Puntual');
  listaItems('Por cobrar',R.cobrar,'Recibido','Toca uno para asociarlo al pago que recibiste.','Por cobrar');

  /* Metas */
  if(R.metas.length){
    var mdef=R.metas.filter(function(x){ return /general/.test(sinT(x.m.ID+' '+x.m.Nombre)); })[0]||R.metas[0], pals=R.metas.filter(function(x){ return x!==mdef && x.m.Buscar; }).map(function(x){ return '«'+x.m.Buscar+'»'; }).join(', ');
    var bm=caja(host,'Metas de ahorro','Cada traspaso a Fintual cuenta para la meta cuya palabra aparece en la nota ('+pals+'); si no tiene ninguna, va a '+mdef.m.Nombre+'. Avance desde '+nombre(AHORRO_DESDE)+'.');
    bm.h.appendChild(el('span','n',PRIV?pct(R.ahorroHecho,R.ahorroPlan)+' del plan':pesos(R.ahorroHecho)+' de '+pesos(R.ahorroPlan)));
    R.metas.forEach(function(x){
      var m=x.m, r=el('div','pl col'), top=el('div','plt'), obj=num(m.Objetivo);
      top.appendChild(el('span',null,m.Nombre)); top.appendChild(el('span','n',PRIV?pct(x.mes,x.plan)+' este mes':pesos(x.mes)+' de '+pesos(x.plan)+' este mes'));
      r.appendChild(top);
      if(obj){ r.appendChild(barra(x.acum/obj*100)); r.appendChild(el('small',null,'Llevas '+(PRIV?pct(x.acum,obj)+' del objetivo':pesos(x.acum)+' de '+pesos(obj))+(m['Fecha objetivo']?' · meta '+m['Fecha objetivo']:''))); }
      else r.appendChild(el('small',null,'Llevas '+pesos(x.acum)+' · sin objetivo todavía'+(m['Fecha objetivo']?' · pensado para '+m['Fecha objetivo']:'')+(m.Buscar?' · palabra en la nota: «'+m.Buscar+'»':'')));
      bm.c.appendChild(r);
    });
  }
  /* Postergados */
  if(R.postergados.length){
    var bpo=caja(host,'Postergados','Toca uno para editar su monto o pasarlo a un mes.'), tp=0;
    R.postergados.forEach(function(p){ var m=num(p.Monto)||0; tp+=m; var r=el('div','pl rowc'); r.tabIndex=0; r.appendChild(el('span',null,p.Nombre)); r.appendChild(el('span','n',m?pesos(m):'—'));
      r.addEventListener('click',function(){ abrirPostergado(p,M); }); bpo.c.appendChild(r); });
    bpo.h.appendChild(el('span','n',pesos(tp)));
  }
  host.appendChild(el('div','foot2','El plan es una estimación: no cambia ninguna transacción. Lo que cambies aquí queda en Pendientes › Últimos cambios.'));
}
