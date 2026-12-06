/* Pestaña Estadísticas: torta por categoría y detalle de una categoría. */
/* ---------- Estadísticas ---------- */
function delRango(){ var S={}; estMeses().forEach(function(k){ S[k]=1; }); return ALL.filter(function(o){ return S[o.mc] && !o.pend && o.fecha<=FHOY; }); }
function dEstad(){
  $('estMain').hidden=!!estCat; $('estDet').hidden=!estCat;
  if(estCat){ dEstDet(); return; }
  var fs=delRango(), em=$('estMc'); em.innerHTML=''; btnReglasMes(em);   /* ⚙️ Mes contable (mes-contable.js) */
  var tot={G:0,I:0}, por={G:{},I:{}};
  fs.forEach(function(o){ if(o.tipo==='T') return; tot[o.tipo]+=o.monto; por[o.tipo][o.cat]=(por[o.tipo][o.cat]||0)+o.monto; });
  var bs=$('estSeg').children; bs[0].textContent='Gastos '+pesos(tot.G); bs[1].textContent='Ingresos '+pesos(tot.I);
  bs[0].setAttribute('aria-pressed',tipoEst==='G'); bs[1].setAttribute('aria-pressed',tipoEst==='I');
  var items=Object.keys(por[tipoEst]).map(function(k){return {n:k,v:por[tipoEst][k]};}).filter(function(x){return x.v>0;}).sort(function(a,b){return b.v-a.v;});
  var neg=Object.keys(por[tipoEst]).filter(function(k){return por[tipoEst][k]<=0;});
  var pos=items.reduce(function(a,x){return a+x.v;},0);
  items.forEach(function(x,i){ x.c='var(--s'+(i<8?i+1:9)+')'; x.p=pos?x.v/pos*100:0; });
  /* Inversiones es ahorro: se marca y se muestra el consumo sin ella */
  var inv=tipoEst==='G'?(por.G.Inversiones||0):0, ec=$('estCons'); ec.hidden=!(inv>0); ec.textContent=inv>0?'Consumo sin inversiones: '+pesos(tot.G-inv):'';
  /* Flechas ↑/↓ vs el promedio de los 3 meses anteriores (solo modo Mes y si la diferencia pasa de 15 %).
     En el mes en curso solo ↑: el mes aún no termina y casi todo saldría ↓. */
  var prom=E.modo==='mes'?promCats(E.anc,tipoEst):null;
  function tend(x){
    if(!prom || !prom[x.n] || prom[x.n]<1000) return null; var d=(x.v-prom[x.n])/prom[x.n];
    if(Math.abs(d)<=0.15 || (d<0 && E.anc>=KHOY)) return null;
    return {t:(d>0?'↑ ':'↓ ')+Math.round(Math.abs(d)*100)+'%', c:d>0?'sube':'baja', a:Math.round(Math.abs(d)*100)+'% '+(d>0?'más':'menos')+' que el promedio de los 3 meses anteriores ('+pesos(prom[x.n])+')'};
  }
  var pie=$('pie'); pie.innerHTML=''; $('tip').textContent='';
  var lista=$('lista'); lista.innerHTML='';
  if(!items.length && !neg.length){ lista.appendChild(vacio('No hay '+(tipoEst==='G'?'gastos':'ingresos')+' en este rango. Prueba con otro mes o rango.')); return; }
  var filas={}, selN=null;
  function marcar(x){   /* tocar una porción resalta su fila; tocarla de nuevo abre la categoría */
    if(selN===x.n){ abrir(x.n); return; } selN=x.n;
    Object.keys(filas).forEach(function(k){ filas[k].classList.toggle('sel',k===x.n); });
    pie.querySelectorAll('[data-n]').forEach(function(p){ p.classList.toggle('apag',p.getAttribute('data-n')!==x.n); });
    $('tip').textContent=x.n+' · '+x.p.toFixed(1).replace('.',',')+' % · '+pesos(x.v)+' — toca de nuevo para ver el detalle';
    try{ filas[x.n].scrollIntoView({block:'nearest',behavior:'smooth'}); }catch(e){}
  }
  if(items.length){
    var svg=sv('svg',{viewBox:'-110 -110 220 220',role:'img','aria-label':'Gráfico de dona por categoría'}), ang=-Math.PI/2, R=100, r0=62;
    items.forEach(function(x){
      var a2=ang+x.p/100*2*Math.PI, p, big=(a2-ang)>Math.PI?1:0, P=function(r,a){ return (r*Math.cos(a)).toFixed(2)+' '+(r*Math.sin(a)).toFixed(2); };
      if(items.length===1) p=sv('path',{d:'M0 -'+R+' A'+R+' '+R+' 0 1 1 0 '+R+' A'+R+' '+R+' 0 1 1 0 -'+R+' Z M0 -'+r0+' A'+r0+' '+r0+' 0 1 0 0 '+r0+' A'+r0+' '+r0+' 0 1 0 0 -'+r0+' Z','fill-rule':'evenodd'});
      else p=sv('path',{d:'M'+P(R,ang)+' A'+R+' '+R+' 0 '+big+' 1 '+P(R,a2)+' L'+P(r0,a2)+' A'+r0+' '+r0+' 0 '+big+' 0 '+P(r0,ang)+' Z'});
      p.setAttribute('fill',x.c); p.setAttribute('tabindex','0'); p.setAttribute('data-n',x.n); p.setAttribute('aria-label',x.n+' '+x.p.toFixed(1)+' %');
      p.addEventListener('click',function(){ marcar(x); });
      p.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); abrir(x.n); } });
      svg.appendChild(p); ang=a2;
    });
    var t1=sv('text',{x:0,y:2,'text-anchor':'middle','class':'dtx'}); t1.textContent=pesos(tot[tipoEst]); svg.appendChild(t1);
    var t2=sv('text',{x:0,y:22,'text-anchor':'middle','class':'dtx2'}); t2.textContent=tipoEst==='G'?'gastos':'ingresos'; svg.appendChild(t2);
    pie.appendChild(svg);
  }
  items.forEach(function(x){
    var tt=tend(x), r=lfila(Math.round(x.p)+'%',x.c,x.n==='Inversiones'&&tipoEst==='G'?'Inversiones (ahorro)':x.n,pesos(x.v),function(){abrir(x.n);});
    if(x.n==='Inversiones' && tipoEst==='G') r.classList.add('inv');
    if(tt){ var sm=el('small','tend '+tt.c,tt.t); sm.setAttribute('aria-label',tt.a); sm.title=tt.a; r.querySelector('.n').appendChild(sm); }
    filas[x.n]=r; lista.appendChild(r);
  });
  neg.forEach(function(n){ lista.appendChild(lfila('—',null,n+' (reembolsos)',pesos(por[tipoEst][n]),function(){abrir(n);})); });
}
/* Promedio mensual por categoría de los 3 meses anteriores a M */
function promCats(M,tipo){
  var ms={}, r={}; for(var k=1;k<=3;k++) ms[sumarMeses(M,-k)]=1;
  ALL.forEach(function(o){ if(ms[o.mc] && o.tipo===tipo && !o.pend && o.fecha<=FHOY) r[o.cat]=(r[o.cat]||0)+o.monto/3; });
  return r;
}
/* Texto legible sobre un color de serie (var(--sN)): oscuro o blanco según su luminancia (sirve en tema claro y oscuro) */
function tintaSobre(c){
  var m=/var\((--[\w-]+)\)/.exec(c), v=m?getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim():c, h=/^#([\da-f]{6})$/i.exec(v); if(!h) return null;
  var L=[0,2,4].map(function(i){ var x=parseInt(h[1].substr(i,2),16)/255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4); });
  return 0.2126*L[0]+0.7152*L[1]+0.0722*L[2]>0.18?'#0b1416':'#fff';
}
function lfila(badge,color,nom,monto,cb,sel){
  var r=el('button','lrow'+(sel?' sel':'')); r.type='button';
  var b=el('span','badge'+(color?'':' plain'),badge); if(color){ b.style.background=color; var tc=tintaSobre(color); if(tc) b.style.color=tc; }
  r.appendChild(b); r.appendChild(el('span',null,nom)); r.appendChild(el('span','n',monto)); r.appendChild(el('span','go','›'));
  r.addEventListener('click',cb); return r;
}
function abrir(cat){ navEntrar(function(){ estCat=cat; estSub=null; }); }

function dEstDet(){
  var ms=estMeses();
  var fs=delRango().filter(function(o){ return o.tipo===tipoEst && o.cat===estCat; });
  var tot=fs.reduce(function(a,o){return a+o.monto;},0), subs={};
  fs.forEach(function(o){ var s=o.sub||'Sin subcategoría'; subs[s]=(subs[s]||0)+o.monto; });
  $('dTot').textContent=pesos(tot); $('dTot').appendChild(el('small',null,E.modo==='mes'?'en '+nombre(E.anc):E.modo==='anio'?'en '+E.anc.slice(0,4):(E.modo==='todo'?'en todo el registro':'entre '+mesC(ms[0])+' y '+mesC(ms[ms.length-1]))));
  var host=$('dSubs'); host.innerHTML='';
  host.appendChild(lfila('100%',null,'Todas',pesos(tot),function(){ estSub=null; dibujar(); },!estSub));
  Object.keys(subs).sort(function(a,b){return subs[b]-subs[a];}).forEach(function(s){
    var p=tot?Math.round(subs[s]/tot*100):0;
    host.appendChild(lfila(p+'%',null,s,pesos(subs[s]),function(){ estSub=s; dibujar(); },estSub===s));
  });
  /* Tope de ese mes (solo gastos y modo Mes): «Tope $X · quedan $Y» o botón «Ponerle tope» */
  var dt=$('dTope'), tp=null; dt.innerHTML=''; dt.hidden=true;
  if(tipoEst==='G' && E.modo==='mes' && estCat!=='Inversiones' && estCat!=='Sin categoría'){
    tp=topeDe(E.anc,estCat);
    if(tp){ var mt=num(tp.Monto)||0, q=mt-tot; dt.hidden=false; dt.className='dtope'+(q<0?' mal':'');
      dt.appendChild(el('span',null,'Tope '+pesos(mt)+' · '+(q>=0?'quedan '+pesos(q):'te pasaste '+pesos(-q))));
      var vt=el('button','btn link','Ver tope ›'); vt.type='button'; vt.addEventListener('click',function(){ abrirPresup(presupX(tp,E.anc),E.anc); }); dt.appendChild(vt); }
    else if(E.anc===KHOY){ dt.hidden=false; dt.className='dtope';
      var pr=promedio3(KHOY)[estCat]||tot;
      var bt=el('button','btn','Ponerle tope'); bt.type='button'; bt.addEventListener('click',function(){ abrirTope(KHOY,{cat:estCat, monto:redondeoTope(pr)}); });
      dt.appendChild(el('span',null,'Sin tope este mes.')); dt.appendChild(bt); }
  }
  var dc=$('dChart'); dc.innerHTML='';
  var cat=estCat, sub=estSub;
  var mg=ms.length>=2?ms:mesesEntre(sumarMeses(E.anc,-11),E.anc);
  grafico(dc,(sub||cat)+' por mes'+(ms.length<2?' (12 meses hasta '+mesC(E.anc)+')':''),function(o){ return o.fecha<=FHOY && o.tipo===tipoEst && o.cat===cat && (!sub || (o.sub||'Sin subcategoría')===sub); },tipoEst==='G'?'var(--gasto)':'var(--ingreso)',null,mg,(tp && !sub)?{v:num(tp.Monto)||0, t:'tope '+MESC[+E.anc.slice(5,7)-1]}:null,true);
  var lst=fs.filter(function(o){ return !sub || (o.sub||'Sin subcategoría')===sub; });
  pintarDias($('dDias'),lst,ms.length>1&&ms[0].slice(0,4)!==ms[ms.length-1].slice(0,4)||E.modo==='anio',LIM,{fila:function(o){ return fila(o,{mc:true}); }});
}
