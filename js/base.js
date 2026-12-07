/* Configuración, formatos de números y fechas, lectura de filas de «Movimientos», carga de datos y utilidades de toda la app (al final). */
/* ---------- Conexión ---------- */
var TG_ABIERTO=false, ENLACE=location.hash||'';      /* se guarda antes de que el panel reescriba la dirección */
if(/mov=/.test(ENLACE)){                              /* abierto desde Telegram: su SDK permite cerrar la ventana al guardar */
  var tgs=document.createElement('script'); tgs.src='https://telegram.org/js/telegram-web-app.js';
  tgs.onload=function(){ try{ Telegram.WebApp.ready(); Telegram.WebApp.expand(); }catch(e){} }; document.head.appendChild(tgs);
}
/* La app instalada (GitHub Pages) lee y escribe la planilla por el endpoint de Apps Script, con el token guardado en el teléfono. */
var ENDPOINT='https://script.google.com/macros/s/AKfycby765iQo8VrIMPqGKPclVEQNlGm9rBJaBw_ugVNRv2Z_TqDJUMZsMJGBO5D-hevIFT2/exec', TOKEN_KEY='finanzas.token';
var INPUT={spreadsheetId:'1KkKHs9Emc5SIoj2vLTW_fLIUDNy3LB0ulzc67mAPCJE', range:'Movimientos!A1:Q'};
var COLS=['Fecha','Cuenta','Categoría','Subcategorías','Nota','CLP','Ingreso/Gasto','Descripción','Importe','Moneda','Fuente','Revisar','Mes','ID','Clave','Tipo de cambio','Estado'];


var MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
var MESC=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
var DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
var VISTAS=['det','est','pre','cue','pen'];
var AUXD={}, fuenteSal='', HOJAS_AUX=['Cuentas','Fijos','Plan','Metas','Cobros','Categorías'];
var ALL=[], SAL=[], vista='det', clave='', tipoDet='todo', tipoEst='G';
var TRAS_CARGA=null, estCat=null, estSub=null, rango={modo:'12',desde:'',hasta:''}, listo=false;
var E={modo:'mes', anc:'', desde:'', hasta:''};           /* rango de Estadísticas */
var CU={sel:null, modo:'m', per:null, anio:null};          /* detalle de cuenta */
var $=function(id){return document.getElementById(id);};
var fmt=new Intl.NumberFormat('es-CL',{maximumFractionDigits:0});
var fmtD=new Intl.NumberFormat('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2});
var hoy=new Date(), KHOY=hoy.getFullYear()+'-'+('0'+(hoy.getMonth()+1)).slice(-2), FHOY=KHOY+'-'+('0'+hoy.getDate()).slice(-2);
/* Si la app queda abierta pasada la medianoche, «hoy» se pone al día (lo llama sondear cada pocos segundos). true = cambió */
function hoyAlDia(){ var d=new Date(), k=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2), f=k+'-'+('0'+d.getDate()).slice(-2); if(f===FHOY) return false; var kv=KHOY; KHOY=k; FHOY=f; return kv; }
/* Modo privado (ojo): oculta los montos y deja los porcentajes. Se recuerda en este equipo. */
var PRIV=false, OCU='•••'; try{ PRIV=localStorage.getItem('finanzas.privado')==='1'; }catch(e){}
function pct(a,b){ return b?Math.round(a/b*100)+'%':'—'; }
function cifra(v){ return PRIV?OCU:fmtD.format(v); }
function ocTxt(t){ return PRIV?String(t).replace(/(US|COL)?\$\s?\d[\d.,]*/g,function(x){ return x.replace(/\d[\d.,]*/,OCU); }):t; }
var COLS_MONTO={'CLP':1,'Importe':1,'Tipo de cambio':1};
function pesosReal(n){ return (n<0?'-':'')+'$'+fmt.format(Math.abs(Math.round(n))); }  /* siempre la cifra: para textos que se envían (WhatsApp, copiar) */
function pesos(n){ return PRIV?'$'+OCU:pesosReal(n); }
function corto(n){ if(PRIV) return '$'+OCU; var a=Math.abs(n), s=n<0?'-':''; if(a>=1e6) return s+'$'+(a/1e6).toFixed(a>=1e7?0:1).replace('.',',')+'M'; if(a>=1e3) return s+'$'+Math.round(a/1e3)+'k'; return s+'$'+Math.round(a); }
function esFin(s){ return /fintual/i.test(s||''); }
function simb(m){ return m==='USD'?'US$ ':m==='EUR'?'€ ':m==='COP'?'COL$ ':'$ '; }
function enMon(v,mon){ return mon==='CLP'?pesos(v):PRIV?simb(mon)+OCU:(v<0?'-':'')+simb(mon)+fmtD.format(Math.abs(v)); }
function hora(t){ var d=new Date(t); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
function el(tag,cls,txt){ var e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; }
function mesC(k){ return MESC[+k.slice(5,7)-1]+' '+k.slice(0,4); }
function fechaC(d){ return d.getDate()+' '+MESC[d.getMonth()]; }

function num(v){
  if(v===null||v===undefined||v==='') return null;
  if(typeof v==='number') return v;
  var s=String(v).replace(/[\s$]/g,'').replace(/^US/,'');
  if(s==='') return null;
  if(s.indexOf(',')>=0) s=s.replace(/\./g,'').replace(',','.');
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  var n=parseFloat(s); return isNaN(n)?null:n;
}
function fecha(v){
  var s=String(v||'').trim(), m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);
  if((m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/))) return m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);
  return null;
}
function si(v){ var s=String(v==null?'':v).trim(); return !!s && !/^(no|false|falso|0)$/i.test(s); }

/* Convierte una fila de la hoja (17 columnas) en un movimiento. nfila = número de fila en la planilla. */
function desdeHoja(r,nfila){
  var f=fecha(r[0]); if(!f) return null;
  var t=String(r[6]||'').trim(), tipo=/^gasto/i.test(t)?'G':/^ingreso/i.test(t)?'I':'T';
  var mon=String(r[9]||'CLP').trim()||'CLP', imp=num(r[8]), clp=num(r[5]);
  if(clp===null && mon==='CLP') clp=imp;
  var raw=[]; for(var i=0;i<17;i++) raw.push(r[i]==null?'':String(r[i]));
  return {fecha:f, cuenta:String(r[1]||'').trim(), cat:String(r[2]||'').trim(), sub:String(r[3]||'').trim(), nota:String(r[4]||'').trim(),
    clp:clp, tipoRaw:tipo, desc:String(r[7]||'').trim(), importe:imp, moneda:mon, fuente:String(r[10]||'').trim(),
    revisar:si(r[11]), id:String(r[13]||'').trim(), estado:String(r[16]||'').trim(), tc:num(r[15]), raw:raw, nfila:nfila};
}
function clasificar(m){
  var o={m:m, fecha:m.fecha, k:m.fecha.slice(0,7), cuenta:m.cuenta, cat:m.cat||'Sin categoría', sub:m.sub||'', nota:m.nota||'',
    rev:m.revisar, pendEst:/^pendiente$/i.test(m.estado)};
  o.mc=mesCont(m.raw[12],o.k);   /* mes contable: en qué mes cuenta para Estadísticas y Plan (mes-contable.js) */
  o.pend=(m.clp===null||m.clp===undefined); o.monto=o.pend?0:m.clp;
  if(m.tipoRaw==='G'){ o.tipo='G'; }
  else if(m.tipoRaw==='I'){ o.tipo='I'; }
  else if(esFin(m.cat)){ o.tipo='G'; o.sub=''; o.cat='Inversiones'; o.via='desde '+m.cuenta; }
  else if(esFin(m.cuenta)){ o.tipo='I'; o.sub=''; o.cat='Retiro desde Fintual'; o.via='a '+(m.cat||''); }  /* via: de/a qué cuenta (va en la 2.ª línea de la fila, no en la nota) */
  else { o.tipo='T'; o.origen=m.cuenta; o.destino=m.cat||'cuenta sin identificar'; }
  return o;
}

/* Mes contable (grupo 8): la columna «Mes» puede decir el mes anterior o el siguiente al de la fecha; si no, cuenta en su mes */
function mesCont(v,k){ v=String(v||'').trim(); return (/^\d{4}-\d{2}$/.test(v) && (v===sumarMeses(k,1) || v===sumarMeses(k,-1)))?v:k; }
function nombre(k){ if(k.length===4) return k; var p=k.split('-'); return MESES[+p[1]-1]+' '+p[0]; }
var _meses=null;
function mesesData(){ if(_meses) return _meses; var s={}; ALL.forEach(function(o){ s[o.k]=1; }); _meses=Object.keys(s).sort(); return _meses; }
function claves(){ return mesesData().slice().reverse(); }
function fuenteDe(o){ var f=o.m.fuente||''; if(!f) return 'Money Manager (antiguo)'; if(/^correo/i.test(f)) return 'Correo'; if(/telegram/i.test(f)) return 'Telegram'; if(/cuota/i.test(f)) return 'Cuota programada'; if(/panel/i.test(f)) return 'Panel'; return f; }

function cargar(movs, avisos){
  ALL=movs.map(clasificar).sort(function(a,b){ return a.fecha<b.fecha?1:a.fecha>b.fecha?-1:0; });
  _meses=null;
  if(!listo){
    var h=(location.hash||'').replace('#','').split('/');
    if(VISTAS.indexOf(h[0])>=0) vista=h[0];
    var ks=claves();
    clave=(h[1]&&ks.indexOf(h[1])>=0)?h[1]:(ks.indexOf(KHOY)>=0?KHOY:(ks.filter(function(k){return k<=KHOY;})[0]||ks[0]));
    E.anc=clave;
    listo=true; $('cargando').hidden=true;
    setTimeout(abrirDesdeEnlace,0);
  }
  $('avisos').dataset.extra=avisos||'';
  var np=ALL.filter(function(o){return o.pendEst||o.rev;}).length;
  $('penCnt').hidden=!np; $('penCnt').textContent=np>99?'99+':np;
  recalcSaldos();
  dibujar();
  if(TRAS_CARGA){ var f=TRAS_CARGA; TRAS_CARGA=null; try{ f(); }catch(e){ console.warn(e); } }   /* p. ej. abrir «Pagué por otros» del gasto recién guardado */
}
/* ---------- Utilidades de toda la app: texto, fechas, hojas y movimientos ---------- */
var RX_TILDES=new RegExp('['+String.fromCharCode(0x300)+'-'+String.fromCharCode(0x36f)+']','g');
function sinT(s){ return String(s||'').toLowerCase().normalize('NFD').replace(RX_TILDES,''); }
function compacto(s){ return sinT(s).replace(/[^a-z0-9ñ]/g,''); }
function cbH(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(x){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]; }); }
function ordenar(obj,f){ return Object.keys(obj).sort(function(a,b){ return f(obj[b])-f(obj[a]) || a.localeCompare(b); }); }
function mesesEntre(a,b){ var r=[], y=+a.slice(0,4), m=+a.slice(5,7); while(true){ var k=y+'-'+('0'+m).slice(-2); if(k>b) break; r.push(k); m++; if(m>12){m=1;y++;} if(r.length>600) break; } return r; }
function sumarMeses(k,n){ var y=+k.slice(0,4), m=+k.slice(5,7)+n; while(m<1){m+=12;y--;} while(m>12){m-=12;y++;} return y+'-'+('0'+m).slice(-2); }
function dim(y,m){ return new Date(y,m,0).getDate(); }
function fechaISO(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
function fechaCorta(f){ var d=new Date(f+'T12:00:00'); return d.getDate()+' '+MESC[d.getMonth()]; }
/* Tabla de una hoja (encabezado + filas) -> lista de objetos por nombre de columna */
function tablaObj(v){
  var h=(v[0]||[]).map(function(x){return String(x).trim();});
  return v.slice(1).filter(function(r){ return r && r.length && String(r[0]||'').trim(); }).map(function(r){
    var o={}; h.forEach(function(k,i){ o[k]=r[i]==null?'':String(r[i]).trim(); }); return o; });
}
/* Una hoja auxiliar ya leída (Cuentas, Fijos, Plan, Metas, Cobros) como lista de objetos; vacía si aún no llega */
/* Monto escrito a mano («$ 1.500», «-2.000») → número; null si no hay dígitos. neg: respeta un «-» adelante. La única lectura de montos en pesos */
function pesosDe(s,neg){ var t=String(s==null?'':s), d=t.replace(/[^\d]/g,''); return d?(neg && /^\s*-/.test(t)?-1:1)*(+d):null; }
function hojaObj(h){ return AUXD[h]?tablaObj(AUXD[h]):[]; }
var SINSUB='Sin subcategoría';
function cfgUSD(){ var v=AUXD.Config; if(v) for(var i=0;i<v.length;i++){ if(/usd/i.test(String(v[i][0]||''))){ var n=num(v[i][1]); if(n) return n; } } return null; }
var CTA_DEB='Me deben';
function cbMovId(id){ if(!id) return null; for(var i=0;i<ALL.length;i++) if(ALL[i].m.id===id) return ALL[i]; return null; }
function cbBase(id){ return String(id||'').replace(/-\d+$/,''); }
