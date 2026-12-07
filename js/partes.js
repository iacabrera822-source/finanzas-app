/* Compras divididas y el panel de partes (plan UX, grupo 5: ideas 9 + 5 + crear de la 6).
   Una compra dividida = varias filas con el mismo ID base (base, base-2…), la misma cuenta y fecha. En las listas se ve como UNA
   fila con el monto del banco; al tocarla, sus partes (shCompra). El panel de partes (abrirPartes) es uno solo y lo abren
   «🤝 Pagué por otros» y «Dividir» (ficha), «+ Cobro» (gasto que aún no llega o cobro sin pago) y «Ajustar partes» (después).
   Montos: «Tu parte» y «Cada uno te paga» lado a lado (escribes en uno y el otro se calcula); «Ajustar montos» por persona, en $ o %.
   Lo que no fijas se reparte en partes iguales. Usa las piezas de cobros.js (cbHoja, cbLote, CBA, hoja «Cobros»). */
var CPX=null, CPV=null, PT=null;

/* ---------- compras divididas: una fila por compra ---------- */
function cpN(o){ var m=/-(\d+)$/.exec(o.m.id); return m?+m[1]:1; }
function cpGrupos(){
  if(CPX && CPX._a===ALL) return CPX.g;
  var por={}, g={};
  ALL.forEach(function(o){ var id=o.m.id; if(id){ var b=cbBase(id); (por[b]=por[b]||[]).push(o); } });
  Object.keys(por).forEach(function(b){ var L=por[b];
    if(L.length<2 || !L.some(function(o){ return o.m.id!==b; }) || L.some(function(o){ return o.fecha!==L[0].fecha || o.m.cuenta!==L[0].m.cuenta; })) return;
    g[b]=L.slice().sort(function(x,y){ return cpN(x)-cpN(y); }); });
  CPX={_a:ALL, g:g}; return g;
}
function compraDe(o){ return o && o.m.id ? cpGrupos()[cbBase(o.m.id)]||null : null; }
function cpSinMarca(n){ return String(n||'').replace(/\s*\(\d+\/\d+ de [^)]*\)\s*$/,'').trim(); }
function cpDeb(o){ return o.m.tipoRaw==='T' && o.m.cat===CTA_DEB; }
function cpTotal(L){ return L.reduce(function(a,o){ return a+(o.monto||0); },0); }
function cpTuyas(L){ return L.filter(function(o){ return !cpDeb(o); }); }
function cpIng(L){ return L.every(function(o){ return o.tipo==='I'; }); }
function cpTitulo(L){ return cpSinMarca(L[0].nota).replace(/\s*·\s*pagado por otros$/,'')||L[0].cat; }
function cpCobro(L){ var d=L.filter(cpDeb)[0]; return d?cbM().cobros.filter(function(c){ return c.n===d.m.sub; })[0]||null:null; }
/* 2.ª línea: «🧘 Salud · 👥 tu parte $161.280» o «🪑 Hogar · 3 partes» */
function cpLinea(L){
  var t=cpTuyas(L), d=L.length-t.length, cat=(t[0]||L[0]).cat;
  if(d) return t.length?cat+' · 👥 tu parte '+pesos(cpTotal(t)):'👥 todo por otros';
  return cat+' · '+L.length+' partes';
}
function cpMonto(L){ var t=cpTotal(L); return cpIng(L)?{t:(t<0?'-':'+')+pesos(Math.abs(t)), c:'i'}:{t:(t<0?'+':'-')+pesos(Math.abs(t)), c:t<0?'neg':'g'}; }
/* La fila de una compra dividida: igual a la de un movimiento (título = nombre de la compra, en una línea con «…») */
function filaCompra(L,opt){
  opt=opt||{}; var r=el('div','row compra'), t=el('div','t'), s=el('div','sub');
  t.appendChild(el('b',null,ocTxt(cpTitulo(L))));
  s.appendChild(el('span','ls',(opt.fecha?fechaCorta(L[0].fecha)+' · ':'')+cpLinea(L)));
  if(L.some(function(o){ return o.pendEst||o.rev; })) s.appendChild(el('span','chip rev','Por revisar'));
  t.appendChild(s); r.appendChild(t);
  var mt=opt.monto||cpMonto(L), a=el('div','amt '+mt.c,mt.t); if(mt.small) a.appendChild(el('small',null,mt.small)); r.appendChild(a);
  r.dataset.compra=cbBase(L[0].m.id);
  return tocable(r,L[0],function(){ shCompra(L); });
}
function cpAjustable(L){
  var I=cpIng(L);
  if(L.some(cpDeb) && !cpCobro(L)) return false;   /* «Me deben» antiguo (Subcategoría = persona): se perdería al juntar */
  return cpTotal(L)>0 && L.every(function(o){ return !o.pend && o.m.id && (o.m.moneda||'CLP')==='CLP' && (I?o.tipo==='I':(o.m.tipoRaw==='G'||cpDeb(o))); });
}
function cpEstado(c){ var t=cbTocaC(c), p=t-cbFaltaC(c);
  return 'Pagado '+pesos(Math.max(0,p))+' de '+pesos(t)+' · '+c.g.map(function(x){ return cbH(cbNom(x))+(cbListo(x)?' ✓':''); }).join(', '); }
/* Detalle de la compra: monto del banco, sus partes y «Ajustar partes» */
function shCompra(L){
  CPV=L; var b=L[0], c=cpCobro(L), mt=cpMonto(L), dt=new Date(b.fecha+'T12:00:00'), tit=cpTitulo(L), aj=cpAjustable(L);
  var o=cbCab(cbH(ocTxt(tit)),DIAS[dt.getDay()]+' '+dt.getDate()+' de '+MESES[dt.getMonth()]+' de '+dt.getFullYear()+' · '+cbH(b.m.cuenta));
  o+='<div class="cp-tot amt '+mt.c+'">'+mt.t+'</div><div class="cb-mut">Lo que cobró el banco, dividido en '+L.length+' partes</div>';
  o+='<div class="cb-sec">Partes</div><div class="cb-card">';
  L.forEach(function(x,i){
    var nm, det, n=cpSinMarca(x.nota);
    if(cpDeb(x)){ nm='Me deben'+(c?' · '+cbH(c.n):''); det=c?cpEstado(c):cbH(x.m.sub); }
    else if(i===0||!n||n===tit){ nm=c?'Tu parte':cbH(x.cat); det=cbH(c?catSub(x):x.sub); }   /* sin nombre propio: su categoría */
    else { nm=cbH(ocTxt(n)); det=cbH(catSub(x)); }
    o+='<button class="cb-prow cb-tap" data-a="cpParte" data-x="'+cbH(x.m.id)+'"><span class="t">'+nm+'<small>'+det+'</small></span><span class="cb-num">'+pesos(Math.abs(x.monto))+'</span><span class="cb-go">›</span></button>';
  });
  o+='</div>';
  /* Pagos del cobro: cada uno lleva a su movimiento (en la cuenta donde llegó, con el monto real) */
  var PG=[]; if(c) c.g.forEach(function(p){ p.pag.forEach(function(x){ PG.push(x); }); });
  if(PG.length){ o+='<div class="cb-sec">Pagos</div><div class="cb-card">';
    PG.sort(function(a,b){ return a.f<b.f?1:a.f>b.f?-1:0; }).forEach(function(x){ var mv=cbMovId(x.mov);
      o+='<'+(mv?'button class="cb-prow cb-tap" data-a="mov" data-x="'+cbH(x.mov)+'"':'div class="cb-prow"')+'><span class="t">💸 '+cbH(cbNom(x.p))+'<small>'+(x.f?fechaCorta(x.f):'')+(mv?' · '+cbH(mv.m.cuenta===CTA_DEB?mv.m.cat:mv.m.cuenta):'')+(x.demas?' · incluye '+pesos(x.demas)+' de más':'')+'</small></span><span class="cb-num">'+pesos(x.m)+'</span>'+(mv?'<span class="cb-go">›</span></button>':'</div>'); });
    o+='</div>'; }
  if(c) o+='<div class="cb-mut" style="margin-top:8px">Todas las partes van en '+cbH(b.m.cuenta)+'. Cuando te paguen, ese dinero se anota aparte en la cuenta donde llegue.</div>';
  o+='<details class="fmd"><summary>Más detalles</summary><dl><dt>Texto del banco</dt><dd'+(b.m.desc?'':' class="vac"')+'>'+cbH(b.m.desc?ocTxt(b.m.desc):'—')+'</dd><dt>ID</dt><dd>'+cbH(cbBase(b.m.id))+'</dd></dl></details>';
  if(!aj) o+='<div class="pie2">'+((b.m.moneda||'CLP')!=='CLP'?'Las compras en otra moneda no se ajustan desde la app.':L.some(cpDeb)&&!c?'Tiene una parte en «Me deben» sin cobro: ajústala parte por parte (toca cada una).':'Esta compra no se puede ajustar aquí.')+'</div>';
  o+='<div class="cb-acts pie-acc">'+(c?'<button class="btn" data-a="cpVerCobro">Ver cobro</button>':'')+'<button class="btn pri" style="flex:1" data-a="cpAjustar"'+(aj?'':' disabled')+'>Ajustar partes</button></div>';
  cbHoja(o,'compra');
}

/* ---------- panel de partes ---------- */
/* PT: modo 'mov' (un movimiento o compra) | 'espera' (lo pagaste, el gasto aún no llega) | 'sinpago' (no salió de tu bolsillo).
   cats: tus partes [{cat, sub, m (la 1.ª = lo que queda), n (nombre)}]; s: otras personas [{n, id (parte del cobro), fx {v,u}}];
   tu {v,u} y cada ($) fijados en la vista simple; u / uTu: '$' o '%'. */
var PT_K=['nom','total','cats','otros','incl','s','tu','uTu','cada','aj','u','refl'];
function ptFoto(){ var x={}; PT_K.forEach(function(k){ x[k]=PT[k]; }); return JSON.stringify(x); }
function abrirPartes(op){
  var c=op.c||null, L=op.L||null, o=op.o||null;
  if(c && !L && !c.modo){ var g=cbGasto(c); L=g?(compraDe(g)||[g]):null; if(!L){ aviso('No encuentro el gasto de este cobro.','error'); return; } }
  if(L){ o=L[0]; if(!c) c=cpCobro(L); if(L.length>1 && !cpAjustable(L)){ aviso('Esta compra no se puede ajustar desde la app.','error'); return; } }
  var P={modo:c&&c.modo?c.modo:op.modo||'mov', puerta:op.puerta||'', o:o, L:L, c:c, nom:'', total:null, tipo:'G', cats:[], otros:false, incl:true,
    s:[], tu:null, uTu:'$', cada:null, aj:false, u:'$', refl:'I'};
  if(o){ P.total=Math.abs(L?cpTotal(L):o.monto); P.tipo=(L?cpIng(L):o.tipo==='I')?'I':'G'; }
  if(L){ P.nom=cpTitulo(L);
    P.cats=cpTuyas(L).map(function(x,i){ return {cat:x.m.cat, sub:x.m.sub, m:i?Math.abs(x.monto):null, n:i?cpSinMarca(x.nota):''}; }); }
  else if(o){ P.nom=cpSinMarca(o.nota)||cbTitulo(o.m.desc)||o.cat; P.cats=[{cat:o.m.cat, sub:o.m.sub, m:null, n:''}]; }
  if(c){
    P.otros=true; P.refl=c.refl||'I'; if(!L){ P.nom=c.n; P.total=c.total; }
    if(!P.cats.length) P.cats=[{cat:c.cat, sub:'', m:null, n:''}];
    P.incl=P.modo==='sinpago'?false:L?cpTuyas(L).length>0:c.total-cbTocaC(c)>0;
    P.s=c.g.map(function(p){ return {n:p.n, id:p.id, fx:{v:p.toca, u:'$'}}; });
    if(c.g.length && c.g.every(function(p){ return p.toca===c.g[0].toca; })){ P.cada=c.g[0].toca; P.s.forEach(function(x){ x.fx=null; }); } else P.aj=true;
  } else if(P.modo!=='mov'){ P.otros=true; P.incl=P.modo==='espera'; P.cats=[{cat:'', sub:'', m:null, n:''}]; P.s=[{n:'', id:'', fx:null}]; }
  else if(P.puerta==='otros'){ P.otros=true; P.s=[{n:'', id:'', fx:null}]; }
  else if(P.puerta==='cats' && !L) P.cats.push({cat:'', sub:'', m:null, n:''});
  PT=P; var ini=ptFoto(); ptPintar();
  capaBorrador(function(){ var f=ptFoto(); if(f===ini) return null; return function(){ PT=P; var x=JSON.parse(f); PT_K.forEach(function(k){ P[k]=x[k]; }); ptPintar(); }; });
}
function ptInc(){ return !PT.otros || (PT.incl && PT.modo!=='sinpago'); }
function ptVal(x){ return x==null?null:x.u==='%'?Math.round((PT.total||0)*x.v/100):x.v; }
function ptFmt(v,u){ return u==='%'?String(v).replace('.',','):fmt.format(v); }
function ptDisp(v,u){ var T=PT.total||0; return u==='%'?(T?String(Math.round(v/T*1000)/10).replace('.',','):'0'):fmt.format(v||0); }
function ptDispX(x,u){ return x.u===u?ptFmt(x.v,u):ptDisp(ptVal(x),u); }
function ptConv(x,u){ var T=PT.total||0; if(!x||x.u===u) return x; return {v:u==='%'?(T?Math.round(x.v/T*1000)/10:0):Math.round(T*x.v/100), u:u}; }
function ptLeer(v,u){ v=String(v||'').trim(); if(!v) return null; if(u==='%'){ var p=parseFloat(v.replace(',','.')); return isNaN(p)?null:{v:p, u:'%'}; } return {v:cbMonto(v), u:'$'}; }
/* Reparto: lo fijado (tu parte, «cada uno», montos por persona) se respeta; lo libre se reparte en partes iguales (tu parte absorbe el redondeo) */
function ptReparto(sinCada){
  var T=PT.total||0, S=PT.otros?PT.s:[], inc=ptInc(), toca=[], fijo=0, lib=[], cada=sinCada?null:PT.cada, err='';
  S.forEach(function(x,j){ var v=x.fx?ptVal(x.fx):cada; if(v!=null){ toca[j]=v; fijo+=v; } else lib.push(j); });
  var tu=inc?ptVal(PT.tu):0, R=T-fijo-(tu||0), ex=null;
  if(tu==null){ ex=Math.round(R/(lib.length+1)); lib.forEach(function(j){ toca[j]=ex; }); tu=R-ex*lib.length; }
  else if(lib.length){ ex=Math.round(R/lib.length); lib.forEach(function(j,i){ toca[j]=i===lib.length-1?R-ex*(lib.length-1):ex; }); }
  else if(R) err=R>0?'Falta repartir '+pesos(R)+'.':'Los montos suman '+pesos(-R)+' más que el total.';
  var deb=toca.reduce(function(a,v){ return a+v; },0);
  if(!err && toca.some(function(v){ return v<0; })) err='Con esos montos a alguien le toca menos de $0.';
  if(!err && tu<0) err='Les cobras '+pesos(-tu)+' más que el total.';
  return {tu:tu, toca:toca, deb:deb, ex:ex, err:err};
}
function ptValidar(R){
  var P=PT, cm=[], err='';
  if(P.modo!=='mov' && !cbLimpio(P.nom)) err='Ponle un nombre.';
  else if(!(P.total>0)) err=P.modo==='espera'?'Escribe cuánto pagaste.':'Escribe cuánto te deben.';
  else if(P.otros && !P.s.length) err='Agrega al menos una persona.';
  else if(P.otros && !R.err && !(R.deb>0)) err='Así nadie te debe nada: pon cuánto paga cada uno.';
  else if(R.err) err=R.err;
  if(!err && P.modo!=='mov' && !P.cats[0].cat) err='Elige la categoría.';   /* sin pago y gasto por llegar: el cobro necesita su categoría (ahí van las diferencias que se asumen) */
  if(!err && P.modo!=='sinpago' && R.tu>0){
    var resto=R.tu; P.cats.forEach(function(c,i){ if(i){ cm[i]=c.m||0; resto-=cm[i]; } }); cm[0]=resto;
    P.cats.forEach(function(c,i){ if(err) return; if(!c.cat) err='Elige la categoría'+(P.cats.length>1?' de la parte '+(i+1):'')+'.'; else if(i && !(c.m>0)) err='Pon el monto de la parte '+(i+1)+'.'; });
    if(!err && resto<=0) err='Las partes suman más que '+(P.otros?'tu parte':'el total')+' ('+pesos(R.tu)+').';
  }
  if(!err && P.modo==='mov' && !P.otros && P.cats.length<2 && !(P.L && P.L.length>1)) err='Agrega otra parte para dividir.';
  return {cm:cm, err:err};
}
function ptEtq(){ return (PT.L||PT.c)?'Guardar':PT.otros?'Crear cobro':'Dividir'; }
function ptSel(i,tipo,sinSub){
  var c=PT.cats[i], CAT=catalogo(tipo), L=ordenar(CAT,function(x){ return x.n; }), S=c.cat&&CAT[c.cat]?ordenar(CAT[c.cat].subs,function(n){ return n; }):[];
  if(c.cat && L.indexOf(c.cat)<0) L.unshift(c.cat); if(c.sub && S.indexOf(c.sub)<0) S.unshift(c.sub);
  function op(v,t,s){ return '<option value="'+cbH(v)+'"'+(s?' selected':'')+'>'+cbH(t)+'</option>'; }
  return '<div class="'+(sinSub?'':'cp-2')+'"><label class="cb-fld"><span>Categoría</span><select data-in="ptcat" data-j="'+i+'">'+op('','(elige)',!c.cat)+L.map(function(x){ return op(x,x,x===c.cat); }).join('')+'</select></label>'+(sinSub?'</div>':
    '<label class="cb-fld"><span>Subcategoría</span><select data-in="ptsub" data-j="'+i+'"'+(S.length?'':' disabled')+'>'+op('','(ninguna)',!c.sub)+S.map(function(x){ return op(x,x,x===c.sub); }).join('')+'</select></label></div>');
}
function ptUSeg(a,u){ return '<span class="seg mini cp-u" role="group" aria-label="En pesos o porcentaje">'+['$','%'].map(function(x){ return '<button type="button" data-a="'+a+'" data-x="'+x+'" aria-pressed="'+(u===x)+'">'+x+'</button>'; }).join('')+'</span>'; }
function ptSecCats(){
  var P=PT, n=P.cats.length, o='<div class="cb-sec">'+(P.otros?'Tu parte':'Partes')+'</div>';
  P.cats.forEach(function(c,i){
    o+='<div class="cp-cat">';
    if(n>1) o+='<div class="cp-cath"><b>Parte '+(i+1)+'</b>'+(i?'<button class="btn" data-a="ptQuitarCat" data-x="'+i+'" aria-label="Quitar la parte '+(i+1)+'">✕</button>':'<span class="cb-mut">Monto: <b id="ptC0" class="cb-num"></b> · lo que queda</span>')+'</div>';
    o+=ptSel(i,PT.tipo);
    if(i) o+='<div class="cp-2"><label class="cb-fld"><span>Monto</span><input data-in="ptcm" data-j="'+i+'" inputmode="numeric" value="'+(c.m?fmt.format(c.m):'')+'"></label>'+
      '<label class="cb-fld"><span>Nombre (opcional)</span><input data-in="ptcn" data-j="'+i+'" value="'+cbH(c.n)+'" placeholder="Ej: Sartén" autocomplete="off"></label></div>';
    o+='</div>';
  });
  if(P.modo==='mov') o+='<div class="cp-lnks"><button class="cp-lnk" data-a="ptAddCat">+ '+(P.otros?'Otra categoría para tu parte':'Agregar parte')+'</button>'+(n>1?'<button class="cp-lnk" data-a="ptIgualCats">Partes iguales</button>':'')+'</div>';
  return o;
}
function ptSecOtros(){
  var P=PT, sp=P.modo==='sinpago', inc=ptInc(), k=P.s.length, o='<div class="cb-sec">'+(sp?'Quiénes te deben':'Otras personas · pasa a «Me deben»')+'</div>';
  if(!sp) o+='<label class="cb-chk"><input type="checkbox" data-a="ptIncl"'+(P.incl?' checked':'')+'> Yo también pago mi parte</label>';
  o+='<div class="cb-fld"><span>'+(inc?'¿Entre cuántos? (contándote)':'¿Cuántas personas?')+'</span><div class="cb-inl"><button class="btn" data-a="ptMenos" aria-label="Uno menos">−</button><b class="cb-num">'+(k+(inc?1:0))+'</b><button class="btn" data-a="ptMas" aria-label="Uno más">+</button></div></div>';
  if(!P.aj){
    o+='<div class="cp-2">';
    if(inc) o+='<div class="cb-fld"><span>Tu parte '+ptUSeg('ptUTu',P.uTu)+'</span><input id="ptTu" data-in="pttu" inputmode="decimal" autocomplete="off"><small id="ptTuH" class="cp-h"></small></div>';
    o+='<div class="cb-fld"><span>'+(sp?'Cada uno te debe':'Cada uno te paga')+'</span><input id="ptCada" data-in="ptcada" inputmode="numeric" autocomplete="off"><small id="ptCadaH" class="cp-h"></small></div></div><div class="cb-chips" id="ptChips"></div>';
  } else {
    o+='<div class="cp-ajh"><span>Cuánto pone cada uno</span>'+ptUSeg('ptU',P.u)+'</div><div class="cb-card cp-aj">';
    if(inc) o+='<div class="cb-prow"><span class="t">Tú</span><input data-in="ptfx" data-j="t" inputmode="decimal" aria-label="Tu parte" autocomplete="off"><small class="cp-h" data-h="t"></small></div>';
    P.s.forEach(function(x,j){ o+='<div class="cb-prow"><span class="t">'+(x.n?cbH(x.n):'<i>Persona '+(j+1)+'</i>')+'</span><input data-in="ptfx" data-j="'+j+'" inputmode="decimal" aria-label="Monto de '+cbH(x.n||'persona '+(j+1))+'" autocomplete="off"><small class="cp-h" data-h="'+j+'"></small></div>'; });
    o+='</div><div class="cb-mut">Escribe solo lo de quienes ponen distinto: el resto se reparte en partes iguales.</div>';
  }
  o+='<div class="cp-lnks"><button class="cp-lnk" data-a="ptAj">'+(P.aj?'Volver a partes iguales':'Ajustar montos por persona ($ o %)')+'</button></div>';
  var nm=P.s.map(function(x){ return x.n; }).filter(Boolean), lst=cbNombres().slice(0,8); nm.forEach(function(n){ if(lst.indexOf(n)<0) lst.push(n); });
  o+='<div class="cb-fld"><span>¿Quiénes? · '+nm.length+' de '+k+' (puedes completarlo después)</span><div class="cb-chips">';
  lst.forEach(function(n){ var on=nm.indexOf(n)>=0; o+='<button class="cb-chip'+(on?' on':'')+'" data-a="ptTg" data-x="'+cbH(n)+'" aria-pressed="'+on+'">'+(on?'✓ ':'')+cbH(n)+'</button>'; });
  o+='</div><div class="cb-inl" style="margin-top:8px"><input id="cbOtra" data-ac="1" autocomplete="off" placeholder="Otra persona: escribe y te sugiero"><button class="btn" data-a="ptAdd">Agregar</button></div><div id="cbOtra-ac" class="cb-acl"></div>'+
    (cbHayCtc()?'<button class="btn cb-w" style="margin-top:6px" data-a="ctc" data-x="nc">📇 Elegir de mis contactos</button>':'')+'</div>';
  return o;
}
function ptRes(R,V){
  var P=PT, o='<div class="cb-kv">', iguales=R.toca.every(function(v){ return v===R.toca[0]; });
  if(P.modo!=='sinpago' && R.tu>0 && !V.err) P.cats.forEach(function(c,i){ if(V.cm[i]>0) o+='<span>'+(P.otros?'Tu parte':cbH(c.n||'Parte '+(i+1)))+' → '+cbH(c.cat+(c.sub?' · '+c.sub:''))+'</span><span>'+pesos(V.cm[i])+'</span>'; });
  if(P.otros){ o+='<span class="em">Te deben</span><span class="em">'+pesos(R.deb)+'</span>';
    if(P.s.length>1 && !iguales) P.s.forEach(function(x,j){ o+='<span class="cb-mut">· '+cbH(x.n||'Persona '+(j+1))+'</span><span class="cb-mut">'+pesos(R.toca[j]||0)+'</span>'; }); }
  o+='</div>';
  if(V.err) o+='<div class="cb-note">'+cbH(V.err)+'</div>';
  else o+='<div class="cb-mut" style="margin-top:6px">✓ Suma '+pesos(P.total)+(P.o?', lo que cobró el banco':'')+(P.modo==='sinpago'?' · al cobrarlo: '+(P.refl==='G'?'rebaja de gasto':'ingreso')+' en '+cbH(P.cats[0].cat):'')+'</div>';
  return o;
}
function ptPintar(){
  var P=PT, ed=!!(P.L||P.c), o='';
  var tit=ed?'Ajustar partes':P.modo==='espera'?'Nuevo cobro':P.modo==='sinpago'?'Cobro sin pago':P.puerta==='otros'?'Pagué por otros':'Dividir';
  var sub=P.o?pesos(P.total)+' · '+fechaCorta(P.o.fecha)+' · '+cbH(P.o.m.cuenta):ed?cbH(P.c.n):P.modo==='espera'?'Lo pagaste tú, pero el gasto aún no llega':'Algo que te deben sin que tú lo pagaras';
  o+=cbCab(tit,sub);
  if(P.o && !P.L) o+='<div class="cb-card cb-conmov">'+filaHTML(P.o,{fecha:true})+'</div>';
  if(P.o && !P.L && P.puerta==='otros') cbM().cobros.filter(function(c){ return c.modo==='espera'; }).slice(0,3).forEach(function(c){
    o+='<button class="cb-banner" data-a="ptEnlazar" data-x="'+cbH(c.id)+'"><span class="cb-ic">⏳</span><span class="t"><b>¿Es el gasto de «'+cbH(c.n)+'»?</b><small>Cobro que creaste antes de que llegara el gasto · te deben '+pesos(cbTocaC(c))+'</small></span><span>›</span></button>'; });
  var ro=ed && P.modo!=='mov';
  o+='<label class="cb-fld"><span>'+(P.modo==='mov'?'Nombre de la compra':'¿Qué es?')+'</span><input data-in="ptnom" value="'+cbH(P.nom)+'" placeholder="'+(P.modo==='sinpago'?'Ej: Venta bicicleta':'Ej: Asado del sábado')+'" autocomplete="off"'+(ro?' readonly':'')+'></label>';
  if(ro) o+='<div class="cb-mut">El nombre se cambia con ✎ en el cobro.</div>';
  if(P.modo!=='mov') o+='<label class="cb-fld"><span>'+(P.modo==='espera'?'¿Cuánto pagaste en total?':'¿Cuánto te deben en total?')+'</span><input data-in="pttot" inputmode="numeric" value="'+(P.total?fmt.format(P.total):'')+'" autocomplete="off"></label>';
  if(P.modo==='sinpago'){
    o+='<div class="cb-fld"><span>Cuando te paguen, se anota como</span><div class="seg full" role="group">'+[['I','Ingreso'],['G','Rebaja de un gasto']].map(function(x){ return '<button type="button" data-a="ptRefl" data-x="'+x[0]+'" aria-pressed="'+(P.refl===x[0])+'">'+x[1]+'</button>'; }).join('')+'</div></div>';
    o+=ptSel(0,P.refl,true);
    o+='<div class="cb-mut">'+(P.refl==='I'?'Por ejemplo una venta: será un ingreso el día que te paguen.':'Por ejemplo te devuelven parte de algo: restará de esa categoría el día que te paguen.')+' Hasta entonces no sale en Estadísticas.</div>';
  }
  if(P.modo!=='sinpago' && ptInc()) o+=ptSecCats();
  else if(P.modo==='espera') o+=ptSel(0,'G',true);   /* gasto por llegar sin tu parte: igual necesita categoría */
  if(P.otros) o+=ptSecOtros();
  else if(P.modo==='mov' && P.tipo==='G') o+='<button class="btn cb-w" style="margin-top:12px" data-a="ptOtros">🤝 Otras personas pagan parte</button>';
  o+='<div class="cb-card" id="ptRes" style="margin-top:12px"></div>';
  if(P.otros && P.modo==='mov') o+='<div class="cb-mut" style="margin:8px 0">Lo de otros pasa a «Me deben» (no cuenta como gasto tuyo). Todas las partes quedan en '+cbH(P.o.m.cuenta)+'.</div>';
  else if(P.modo==='espera') o+='<div class="cb-mut" style="margin:8px 0">Te deben desde ya. Cuando el banco avise el gasto, lo enlazas desde el cobro (o al tocar «🤝 Pagué por otros» en ese gasto).</div>';
  o+='<div class="pie-acc"><button class="btn pri cb-w" style="margin:0" data-a="ptOk" id="ptOk">'+ptEtq()+'</button></div>';
  var y=CAPAS.length&&CAPAS[CAPAS.length-1].clave==='pt'?capaArriba():null, sc=y?y.scrollTop:0, b=cbHoja(o,'pt'); b.scrollTop=sc;
  ptRefrescar(null);
}
/* Lo calculado (gris), el resumen y el botón: sin redibujar la hoja ni perder el foco del campo que se escribe (src) */
function ptRefrescar(src){
  var b=capaArriba(); if(!b || !$('ptRes')) return; var P=PT, R=ptReparto(), V=ptValidar(R);
  var tu=$('ptTu'); if(tu && tu!==src){ tu.value=P.tu?ptDispX(P.tu,P.uTu):''; tu.placeholder=ptDisp(R.tu,P.uTu); }
  var ca=$('ptCada'); if(ca && ca!==src){ ca.value=P.cada!=null?fmt.format(P.cada):''; ca.placeholder=R.ex!=null?fmt.format(R.ex):''; }
  var e=ptReparto(true).ex, red=P.cada!=null && e!=null && P.cada!==e;
  if($('ptTuH')) $('ptTuH').textContent=P.tu?(P.uTu==='%'?'= '+pesos(R.tu):''):red?'↳ con redondeo queda '+pesos(R.tu):'↳ lo que no te pagan';
  if($('ptCadaH')) $('ptCadaH').textContent=P.cada!=null?'':P.tu?'↳ calculado desde tu parte':'↳ partes iguales';
  var ch=$('ptChips'); if(ch){ var h=''; if(e>0){ var ops=[[null,'Exacto '+pesos(e)]], ab=Math.floor(e/1000)*1000, ar=Math.ceil(e/1000)*1000;
    if(ab!==e && ab>0) ops.push([ab]); if(ar!==e && ar!==ab) ops.push([ar]);
    ops.forEach(function(v){ var on=v[0]===null?(P.cada==null||P.cada===e):P.cada===v[0]; h+='<button class="cb-chip'+(on?' on':'')+'" data-a="ptRed" data-x="'+(v[0]===null?'':v[0])+'">'+(v[1]||'Redondeado '+pesos(v[0]))+'</button>'; }); } ch.innerHTML=h; }
  [].forEach.call(b.querySelectorAll('[data-in=ptfx]'),function(i){ var j=i.dataset.j, x=j==='t'?P.tu:P.s[+j].fx, v=(j==='t'?R.tu:R.toca[+j])||0, h=b.querySelector('[data-h="'+j+'"]');
    if(i!==src){ i.value=x?ptDispX(x,P.u):''; i.placeholder=ptDisp(v,P.u); }
    if(h) h.textContent=(P.u==='%'?pesos(v):ptDisp(v,'%')+'%')+(x?'':' · reparte'); });
  if($('ptC0')) $('ptC0').textContent=pesos(V.cm[0]||0);
  $('ptRes').innerHTML=ptRes(R,V); $('ptOk').disabled=!!V.err;
}
function ptInput(t,k){
  var P=PT, v=t.value, j=t.dataset.j; if(!P) return;
  if(k==='ptnom') P.nom=v;
  else if(k==='pttot') P.total=cbMonto(v)||null;
  else if(k==='pttu'){ P.tu=ptLeer(v,P.uTu); P.cada=null; }
  else if(k==='ptcada'){ var x=ptLeer(v,'$'); P.cada=x?x.v:null; P.tu=null; }
  else if(k==='ptfx'){ var y=ptLeer(v,P.u); if(j==='t') P.tu=y; else P.s[+j].fx=y; }
  else if(k==='ptcat'){ P.cats[+j].cat=v; P.cats[+j].sub=''; ptPintar(); return; }
  else if(k==='ptsub') P.cats[+j].sub=v;
  else if(k==='ptcm') P.cats[+j].m=cbMonto(v)||null;
  else if(k==='ptcn') P.cats[+j].n=v;
  ptRefrescar(t);
}
function ptSlot(n){ var k=cbNorm(n); for(var j=0;j<PT.s.length;j++) if(PT.s[j].n && cbNorm(PT.s[j].n)===k) return j; return -1; }
function ptSumar(n){ if(!n || ptSlot(n)>=0) return; for(var j=0;j<PT.s.length;j++) if(!PT.s[j].n){ PT.s[j].n=n; return; } PT.s.push({n:n, id:'', fx:null}); }
CBA.cpParte=function(t,x){ var o=cbMovId(x); if(o) ficha(o); };
CBA.cpAjustar=function(){ if(CPV) abrirPartes({L:CPV}); };
CBA.cpVerCobro=function(){ var c=CPV&&cpCobro(CPV); if(c) navSaltar('pen',function(){ CB.tab='deb'; CB.v='det'; CB.sel=c.id; }); };
CBA.ptOtros=function(){ PT.otros=true; if(!PT.s.length) PT.s=[{n:'', id:'', fx:null}]; ptPintar(); };
CBA.ptIncl=function(t){ PT.incl=t.checked; PT.tu=null; PT.cada=null; ptPintar(); };
CBA.ptMenos=function(){ if(PT.s.length>1){ PT.s.pop(); ptPintar(); } };
CBA.ptMas=function(){ if(PT.s.length<40){ PT.s.push({n:'', id:'', fx:null}); ptPintar(); } };
CBA.ptUTu=function(t,x){ PT.tu=ptConv(PT.tu,x); PT.uTu=x; ptPintar(); };
CBA.ptU=function(t,x){ PT.tu=ptConv(PT.tu,x); PT.s.forEach(function(s){ s.fx=ptConv(s.fx,x); }); PT.u=x; ptPintar(); };
CBA.ptRed=function(t,x){ PT.cada=x===''?null:+x; if(x!=='') PT.tu=null; ptRefrescar(null); };
CBA.ptAj=function(){
  if(PT.aj){ PT.aj=false; PT.tu=null; PT.cada=null; PT.s.forEach(function(s){ s.fx=null; }); }
  else { PT.aj=true; if(PT.cada!=null) PT.s.forEach(function(s){ if(!s.fx) s.fx={v:PT.cada, u:'$'}; }); PT.cada=null; }
  ptPintar(); };
CBA.ptTg=function(t,x){ var j=ptSlot(x); if(j>=0) PT.s[j].n=''; else ptSumar(x); ptPintar(); };
CBA.ptAdd=function(){ var n=cbLimpio($('cbOtra').value); if(!n) return; var e=cbBuscar(n).filter(function(z){ return cbNorm(z)===cbNorm(n); })[0]; ptSumar(e||n); ptPintar(); };
CBA.ptAddCat=function(){ PT.cats.push({cat:'', sub:'', m:null, n:''}); ptPintar(); };
CBA.ptQuitarCat=function(t,x){ PT.cats.splice(+x,1); ptPintar(); };
CBA.ptIgualCats=function(){ var tu=ptReparto().tu, n=PT.cats.length, c=Math.floor(tu/n); PT.cats.forEach(function(x,i){ if(i) x.m=c; }); ptPintar(); };
CBA.ptRefl=function(t,x){ PT.refl=x; PT.cats[0]={cat:'', sub:'', m:null, n:''}; ptPintar(); };
CBA.ptEnlazar=function(t,x){ var c=cbM().porId[x]; if(c && PT && PT.o) return cbEnlazarGasto(c,PT.o); };
CBA.ptOk=function(){ return ptGuardar(); };

/* Guardar: los movimientos (dividir, o juntar y volver a dividir) y la hoja «Cobros», en un solo lote (se deshace junto) */
function ptGuardar(){
  var P=PT, R=ptReparto(), V=ptValidar(R); if(V.err){ aviso(V.err); return; }
  var c=P.c, nom=cbLimpio(P.nom)||(P.o?cpSinMarca(P.o.nota)||P.o.cat:''), pasos=[], filas=[], borrar=[], cnom=c?c.n:P.otros?cbNombreUnico(nom):'', cid=c?c.id:cbId('c');
  /* 1) hoja «Cobros» */
  if(P.otros){
    var cat=P.cats[0].cat||(c&&c.cat)||(P.o&&P.o.m.cat)||'';
    if(c){ var quedan={}; P.s.forEach(function(x){ if(x.id) quedan[x.id]=1; });
      var fuera=c.g.filter(function(p){ return !quedan[p.id]; }), cp=fuera.filter(function(p){ return p.pag.length||p.asu.length; })[0];
      if(cp){ aviso(cbNom(cp)+' ya tiene pagos: no se puede sacar del cobro.','error'); return; }
      fuera.forEach(function(p){ borrar.push(p.id); });
      filas.push(cbFilaRow(c.row,{Monto:P.total, 'Categoría':cat})); }
    else filas.push({ID:cid, Tipo:'cobro', Cobro:cnom, Monto:P.total, Fecha:P.o?P.o.fecha:FHOY, Mov:P.o?P.o.m.id:'', 'Categoría':cat,
      Nota:P.modo==='espera'?'Gasto por llegar':P.modo==='sinpago'?(P.refl==='G'?'Sin pago · rebaja de gasto':'Sin pago · ingreso'):''});
    P.s.forEach(function(x,j){ var p=x.id?cbP(x.id):null, tc=R.toca[j];
      filas.push(p?cbFilaRow(p.row,{Persona:x.n||p.n, Monto:tc}):{ID:cbId('p'), Tipo:'parte', Cobro:cid, Persona:x.n, Monto:tc});
      cbPersNueva(x.n,filas); });
  }
  /* 2) movimientos: tus partes (la 1.ª lleva el nombre de la compra) y lo de otros en «Me deben» */
  if(P.modo==='mov'){
    var partes=[], b=P.L?P.L[0]:P.o;
    if(R.tu>0) P.cats.forEach(function(x,i){ if(V.cm[i]>0) partes.push({categoria:x.cat, sub:x.sub, nota:i?cbLimpio(x.n):nom, monto:V.cm[i]}); });
    if(P.otros && R.deb>0) partes.push({categoria:CTA_DEB, sub:cnom, nota:nom+' · pagado por otros', monto:R.deb});
    if(P.L) pasos.push({accion:'dividir', datos:{id:b.m.id, antes:b.m.raw, unir:P.L.slice(1).map(function(o){ return {id:o.m.id, antes:o.m.raw}; }), tipo:P.tipo==='I'?'Ingreso':'Gasto', partes:partes}});
    else if(partes.length>1) pasos.push({accion:'dividir', datos:{id:b.m.id, antes:b.m.raw, partes:partes}});
    else if(P.otros) pasos.push(pEditar(b,{'Ingreso/Gasto':'Dinero gastado', 'Categoría':CTA_DEB, 'Subcategorías':cnom, 'Nota':nom+' · pagado por otros', 'Estado':'Confirmado', 'Revisar':''}));
  }
  if(filas.length) pasos.push(pAux(filas)); if(borrar.length) pasos.push(pAuxBorrar(borrar));
  if(!pasos.length) return;
  var nuevo=P.otros && !c, desc=nuevo?'Cobro «'+cnom+'» creado':(P.L||c)?'Partes ajustadas':'Dividido en '+P.cats.length+' partes';
  return cbLote(pasos,desc,nuevo?function(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='det'; CB.sel=cid; }); }:null);
}
/* Cobro creado antes de que llegara el gasto: al enlazarlo, el gasto se divide en tu parte y lo de otros («Me deben») */
function cbEnlazarGasto(c,g){
  var deb=cbTocaC(c), tuya=g.monto-deb, pasos=[];
  if(tuya<0){ aviso('Ese gasto ('+pesos(g.monto)+') es menor que lo que te deben ('+pesos(deb)+').','error'); return; }
  if(tuya>0) pasos.push({accion:'dividir', datos:{id:g.m.id, antes:g.m.raw, partes:[{categoria:c.cat||g.m.cat, sub:c.cat===g.m.cat?g.m.sub:'', nota:cpSinMarca(g.m.nota)||c.n, monto:tuya},{categoria:CTA_DEB, sub:c.n, nota:c.n+' · pagado por otros', monto:deb}]}});
  else pasos.push(pEditar(g,{'Ingreso/Gasto':'Dinero gastado', 'Categoría':CTA_DEB, 'Subcategorías':c.n, 'Nota':c.n+' · pagado por otros', 'Estado':'Confirmado', 'Revisar':''}));
  pasos.push(pAux([cbFilaRow(c.row,{Mov:g.m.id, Monto:g.monto, Fecha:g.fecha, Nota:''})]));
  return cbLote(pasos,'Gasto enlazado a «'+c.n+'»'+(tuya?' · tu parte '+pesos(tuya):''),function(){ navSaltar('pen',function(){ CB.tab='deb'; CB.v='det'; CB.sel=c.id; }); });
}
function shCbEnlazar(c){
  var usados={}, T=cbM().tope; cbM().cobros.forEach(function(x){ if(x.mov) usados[cbBase(x.mov)]=1; });
  var box=cbHoja(cbCab('¿Cuál es el gasto de «'+cbH(c.n)+'»?','Pagaste '+pesos(c.total)+' · te deben '+pesos(cbTocaC(c)))+'<div id="cbPgB"></div>');
  buscadorMov(box.querySelector('#cbPgB'),{filtro:function(o){ return cbPuedeCobro(o) && !usados[cbBase(o.m.id)]; }, max:60,
    inicial:function(L){ return L.filter(function(o){ return o.fecha>=sumarMeses(KHOY,-2)+'-01'; }).sort(function(a,b){ return Math.abs(a.monto-c.total)-Math.abs(b.monto-c.total); }).slice(0,20); },
    ayuda:'Tus gastos recientes, primero los que más se parecen a lo que pagaste. Escribe para buscar en todos.',
    marca:function(o){ return Math.abs(o.monto-c.total)<=T?'calza':''; }, onPick:function(g){ cbEnlazarGasto(c,g); }});
}
/* «+ Cobro» en Me deben: primero «¿Lo pagaste tú?» */
function shCbNuevoTipo(){
  function op(x,t,s){ return '<button class="cb-opt" data-a="ncTipo" data-x="'+x+'"><span class="t">'+t+'<small>'+s+'</small></span><span>›</span></button>'; }
  cbHoja(cbCab('Nuevo cobro','¿Lo pagaste tú?')+op('gasto','Sí, y ya está en mis movimientos','Eliges el gasto y lo divides con otras personas')+
    op('espera','Sí, pero el gasto aún no llega','Lo creas ahora y enlazas el gasto cuando el banco lo avise')+
    op('sinpago','No, no salió de mi bolsillo','Una venta, una apuesta, un servicio… Al cobrarlo será un ingreso o rebaja un gasto'));
}
CBA.ncTipo=function(t,x){ if(x==='gasto') shCbPickGasto(); else abrirPartes({modo:x}); };
CBA.cbEnlazar=function(){ var c=cbM().porId[CB.sel]; if(c) shCbEnlazar(c); };
CBA.cpAjC=function(){ var c=cbM().porId[CB.sel]; if(c) abrirPartes({c:c}); };
function nuevoCobro(o){ abrirPartes({o:o, puerta:'otros'}); }
