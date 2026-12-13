/* Prueba de humo: abre la app con una planilla simulada (datos ficticios), recorre todas las
   pestañas y vistas principales y falla si hay errores de JavaScript o si CAMBIA LO QUE SE VE
   (textos y, sobre todo, números: saldos, totales, cobros) respecto de pruebas/esperado.json.
   Para que los números no dependan del día, la prueba corre con una fecha fija (FECHA_FIJA).
   Uso:  node pruebas/humo.js [--actualizar] [--hoy real|AAAA-MM-DD] [--guardar archivo.json] [--fotos carpeta]
   --actualizar  el cambio en lo que se ve es a propósito: reescribe esperado.json (revisa su diff antes de commitear)
   --hoy         corre con la fecha de hoy («real») u otra; ahí solo busca errores, no compara con esperado.json
   --guardar     escribe el texto visible de cada vista en otro archivo
   --fotos       guarda una captura por vista (solo cuando haga falta mirarlas) */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var { chromium } = require('playwright');
var datos = require('./datos-ficticios');

var RAIZ = path.resolve(__dirname, '..');
var args = process.argv.slice(2);
function opcion(n) { var i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; }
var GUARDAR = opcion('--guardar'), FOTOS = opcion('--fotos');
var FECHA_FIJA = '2026-12-15', ESPERADO = path.join(__dirname, 'esperado.json');
var HOY = opcion('--hoy') || FECHA_FIJA, ACTUALIZAR = args.indexOf('--actualizar') >= 0, COMPARAR = HOY === FECHA_FIJA;
if (HOY !== 'real' && !/^\d{4}-\d{2}-\d{2}$/.test(HOY)) { console.error('--hoy debe ser «real» o AAAA-MM-DD'); process.exit(1); }
if (HOY !== 'real') datos.fijarHoy(new Date(+HOY.slice(0, 4), +HOY.slice(5, 7) - 1, +HOY.slice(8, 10), 12));
/* Texto de una vista, línea por línea (sin espacios de más): así el diff de esperado.json muestra justo el número que cambió */
function lineas(t) { return String(t).split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
var TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

function servidor() {
  return new Promise(function (ok) {
    var s = http.createServer(function (req, res) {
      var p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      var f = path.join(RAIZ, path.normalize(p));
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', function () { ok(s); });
  });
}

(async function () {
  var srv = await servidor(), url = 'http://127.0.0.1:' + srv.address().port + '/';
  var browser = await chromium.launch();
  var page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'America/Santiago' });
  if (HOY !== 'real') await page.clock.setFixedTime(new Date(HOY + 'T12:00:00-03:00'));   /* la app cree que es ese día (los temporizadores siguen normales) */
  var errores = [], escrituras = 0, faltan = [], vistas = {};
  page.on('pageerror', function (e) { errores.push('pageerror: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') errores.push('console: ' + m.text()); });
  page.on('response', function (r) { if (r.status() === 404) faltan.push(r.url()); });
  await page.route('https://telegram.org/**', function (r) { r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  await page.route('https://script.google.com/**', function (r) {
    var cuerpo = {}; try { cuerpo = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    var resp = datos.responder(cuerpo); if (resp.escritura) escrituras++;
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await page.addInitScript(function () {
    try { localStorage.setItem('finanzas.token', 'token-de-prueba-0123456789abcdef'); localStorage.removeItem('finanzas.privado'); } catch (e) {}
  });

  async function foto(nombre) { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nombre + '.png'), fullPage: true }); } }
  async function anotar(nombre, sel) {
    await page.waitForTimeout(250);
    vistas[nombre] = await page.evaluate(function (s) {
      var e = document.querySelector(s); var t = document.getElementById('titulo');
      /* el título completo aunque en pantalla se acorte («Dic 2026») por el ancho: no depende de la letra instalada */
      var nb = document.getElementById('navbar'), conBarra = t && !nb.hidden && !nb.classList.contains('sinmes');   /* sin barra de mes (p. ej. Pendientes) el título es solo el nombre de la pestaña */
      return (conBarra ? '[' + (t.getAttribute('aria-label') || t.textContent) + ']\n' : '') + (e ? e.innerText : '(no existe ' + s + ')');
    }, sel);
    await foto(nombre);
    /* el «+» solo donde agregar es natural (regla 1 del plan UX) */
    var conMas = /^(movimientos.*|al-dia-sola-movimientos|modo-privado|estadisticas|estadisticas-ingresos|presupuestos-(topes|fijos|planeados|metas)|cuenta-detalle|cuenta-tarjeta|me-deben|pagos-por-confirmar|cobro-detalle|personas|yo-debo)$/.test(nombre);
    if (!(await page.isVisible('#fondo')) && (await page.isVisible('#fab')) !== conMas) errores.push((conMas ? 'no se ve' : 'sobra') + ' el «+» en ' + nombre);
  }
  async function clicPrimera(sel) { var e = await page.$(sel); if (e) { await e.click(); return true; } return false; }
  async function cerrarFicha() { for (var k = 0; k < 5 && await page.isVisible('#fondo'); k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } }  /* las hojas se apilan: Escape cierra una por vez */

  await page.goto(url);
  await page.waitForFunction(function () { return /Actualizado/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 15000 });

  var estilos = await page.evaluate(function () { return getComputedStyle(document.querySelector('.bnav')).position; });
  if (estilos !== 'fixed') errores.push('los estilos (app.css) no se aplicaron: .bnav tiene position ' + estilos);
  await anotar('movimientos', '#vdet');
  if (await clicPrimera('#dias .rowc')) { await anotar('ficha-movimiento', '#fondo'); await cerrarFicha(); }
  /* Compra dividida: una sola fila con el monto del banco; al tocarla, sus partes y «Ajustar partes» (panel de partes) */
  if (await clicPrimera('#dias .row.compra')) {
    await anotar('compra-dividida', '#fondo');
    if (await clicPrimera('#fondo [data-a="cpAjustar"]')) await anotar('ajustar-partes', '#fondo');
    await cerrarFicha();
  }
  /* «Dividir» desde la ficha de un gasto: el mismo panel de partes */
  var gasto = await page.$('#dias .rowc:not(.compra) .amt.g');
  if (gasto) { await gasto.click(); if (await clicPrimera('#fondo .acc button:nth-child(2):not([disabled])')) await anotar('dividir', '#fondo'); await cerrarFicha(); }
  /* Encabezado en 2 filas: los avisos van en el ⚠ (con «Ver solo esos») y el mes contable se explica al tocar «Balance» */
  if (!(await page.isVisible('#bAv'))) errores.push('no se ve el ⚠ de avisos en movimientos');
  else { await page.click('#bAv'); await anotar('avisos', '#fondo'); await page.locator('#fondo button', { hasText: 'Ver solo esos' }).first().click(); await anotar('movimientos-solo-avisos', '#vdet'); await page.click('#avisos .avl.on'); }
  await page.click('#resumen .tt.bal'); await anotar('balance-mes-contable', '#fondo'); await cerrarFicha();
  /* El estado es solo el punto: tocarlo abre el globo con el detalle y «Actualizar»; tocar fuera lo cierra */
  if (await page.isVisible('#estado')) errores.push('el estado se ve sin tocar el punto (debería ser solo el punto verde)');
  await page.click('#eDotB'); if (!(await page.isVisible('#estado #eBtn'))) errores.push('tocar el punto de estado no muestra «Actualizar»');
  await page.click('#titulo'); if (await page.isVisible('#estado')) errores.push('el globo de estado no se cierra al tocar fuera');
  await page.click('#prev'); await anotar('movimientos-mes-anterior', '#vdet'); await page.click('#next');
  /* Filtro (embudo): mes, resumen y pestañas Ingresos / Gastos / Cuenta */
  if (await clicPrimera('#bFil')) {
    await anotar('filtro-movimientos', '#fondo');
    if (await clicPrimera('#fondo .fil > .seg button:nth-child(3)')) await anotar('filtro-cuenta', '#fondo');
    await cerrarFicha();
  }
  await page.click('#fab'); await anotar('nuevo-movimiento', '#fondo'); await cerrarFicha();
  /* Zona de ingreso fija abajo (zona.js): teclado de montos con calculadora; grilla de categorías con sus subcategorías al lado */
  await page.click('#fab'); await page.waitForTimeout(200); var monto = '#fondo label.creal.big input';   /* el panel enfoca la Nota a los 50 ms */
  await page.click(monto);
  if (!(await page.isVisible('#zona .zkeys'))) errores.push('tocar el monto no abre el teclado propio');
  else {
    if ((await page.getAttribute(monto, 'inputmode')) !== 'none') errores.push('el monto sigue abriendo el teclado del celular');
    var teclas = ['5', '7', '6', '3', '0', '÷', '3']; for (var q = 0; q < teclas.length; q++) await page.click('#zona .zk[data-k="' + teclas[q] + '"]');
    await foto('zona-teclado'); var vm = await page.inputValue(monto); if (vm !== '19.210') errores.push('la calculadora del monto dio «' + vm + '» en vez de 19.210');
    await page.click('#zona .zk.ok'); if (await page.isVisible('#zona')) errores.push('«Listo» no cierra el teclado de montos');
  }
  await page.locator('#fondo label.creal', { hasText: /^Categoría/ }).first().click();
  if (!(await page.isVisible('#zona .zdos'))) errores.push('tocar «Categoría» no abre la grilla con subcategorías al lado');
  else {
    var izq = await page.$$eval('#zona .zcol:not(.der) .zop', function (L) { return L.map(function (b) { return b.textContent.replace(' ›', ''); }); });
    if (izq[0] !== 'Transporte' || izq[1] !== 'Comida') errores.push('la grilla no sigue el orden fijo de Categorías (empieza con ' + izq.slice(0, 2).join(', ') + ')');
    if (izq.indexOf('Deporte') >= 0) errores.push('una categoría archivada aparece en la grilla');
    await page.locator('#zona .zcol:not(.der) .zop', { hasText: 'Comida' }).first().click();
    await foto('zona-categorias'); if (!(await page.isVisible('#zona .zcol.der .zop'))) errores.push('al tocar una categoría no aparecen sus subcategorías a la derecha');
    else {
      await page.locator('#zona .zcol.der .zop', { hasText: 'Restaurant' }).first().click();
      var cs = await page.evaluate(function () { var L = document.querySelectorAll('#fondo select'); return [].map.call(L, function (s) { return s.value; }).join('|'); });
      if (cs.indexOf('Comida|Restaurant') < 0) errores.push('la grilla no dejó elegida Comida › Restaurant (quedó ' + cs + ')');
      if (await page.isVisible('#zona')) errores.push('elegir la subcategoría no cierra la grilla');
    }
  }
  await cerrarFicha();
  /* Pantalla Categorías: desde el ✏️ de la grilla; la lista en su orden, archivadas aparte y el detalle con sus subcategorías */
  await page.click('#fab'); await page.waitForTimeout(200);
  await page.locator('#fondo label.creal', { hasText: /^Categoría/ }).first().click();
  await page.click('#zona [aria-label="Editar categorías"]');
  await anotar('categorias', '#fondo');
  await page.locator('#fondo .ctt', { hasText: 'Comida' }).first().click(); await anotar('categoria-detalle', '#fondo');
  await cerrarFicha();

  await page.click('#bnav button[data-v="est"]'); await anotar('estadisticas', '#vest');
  if (await clicPrimera('#lista .lrow')) { await anotar('estadisticas-categoria', '#vest'); await page.click('#vBtn'); }
  await page.click('#estSeg button[data-t="I"]'); await anotar('estadisticas-ingresos', '#vest');
  /* Mes contable (grupo 8): ⚙️ con sus reglas, una regla, y la etiqueta «↪» en el detalle de una categoría movida */
  if (await clicPrimera('#fab.on')) {
    await anotar('mes-contable-reglas', '#fondo');
    if (await clicPrimera('#fondo .mcrow')) await anotar('regla-mes', '#fondo');
    await cerrarFicha(); await cerrarFicha();
  } else errores.push('no está «+ Regla» (mes contable) en Estadísticas');
  var bonos = await page.$('#lista .lrow:has-text("Bonos")');
  if (bonos) { await bonos.click(); if (!(await page.$('#dDias .chip.mc'))) errores.push('no se ve la etiqueta «↪» del mes contable en Estadísticas'); await page.click('#vBtn'); }
  else errores.push('no está «Bonos» en Estadísticas › Ingresos (mes contable)');

  await page.click('#bnav button[data-v="pre"]'); await anotar('presupuestos', '#vpre');
  var tabs = await page.$$eval('#preCont .ptab', function (bs) { return bs.map(function (b) { return b.textContent; }); });
  for (var i = 0; i < tabs.length; i++) {
    await page.click('#preCont .ptab >> nth=' + i); await anotar('presupuestos-' + tabs[i].toLowerCase(), '#vpre');
  }
  await page.click('#preCont .ptab >> nth=0');
  if (await clicPrimera('#vpre .vscmp')) {
    await clicPrimera('.ficha .vstab tbody tr.rowc'); await anotar('plan-vs-otros-meses', '.ficha'); await cerrarFicha();
  } else errores.push('no está la línea «vs. otros meses» en Plan › Resumen');

  await page.click('#bnav button[data-v="cue"]'); await anotar('cuentas', '#vcue');
  if (await clicPrimera('#grupos .arow')) { await anotar('cuenta-detalle', '#vcue'); await page.click('#vBtn'); }
  /* ⚙️ Administrar: lista, ficha de una cuenta (editar) y cuenta nueva */
  if (await clicPrimera('#cueNota .cue-adm')) {
    await anotar('cuentas-administrar', '#fondo');
    if (await clicPrimera('#fondo .adm-n')) { await anotar('cuenta-editar', '#fondo'); await page.click('#fondo .cta-sync'); await anotar('cuenta-sincronizacion', '#fondo'); await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
    if (await clicPrimera('#fondo .cta-nueva')) { await anotar('cuenta-nueva', '#fondo'); }
    await cerrarFicha();
  }
  /* Una tarjeta: «Pagar» junto al «+», y tocar el saldo abre «Cuadrar saldo» */
  var tj = await page.$('#grupos .grp:nth-child(3) .arow');
  if (tj) {
    await tj.click(); await anotar('cuenta-tarjeta', '#vcue');
    if (!(await page.isVisible('#fab2'))) errores.push('no se ve «Pagar» en una tarjeta');
    if (await clicPrimera('#cueDet .csal')) { await anotar('cuadrar-saldo', '#fondo'); await cerrarFicha(); }
    await page.click('#vBtn');
  }
  if (await page.isVisible('#fab2')) errores.push('sobra «Pagar» fuera de una tarjeta');

  await page.click('#bnav button[data-v="pen"]'); await anotar('pendientes', '#vpen');
  await page.click('#penSeg button[data-t="deb"]'); await anotar('me-deben', '#vpen');
  if (await clicPrimera('#cbHost [data-a="inbox"]')) { await anotar('pagos-por-confirmar', '#vpen'); await page.click('#vBtn'); }
  if (await clicPrimera('#cbHost .cb-card[data-a="det"]')) {
    await anotar('cobro-detalle', '#vpen');
    if (await clicPrimera('#cbHost [data-a="pagar"]')) { await anotar('cobro-pagar', '#fondo');
      if (await clicPrimera('#fondo [data-a="pgMas"]')) await anotar('cobro-pagar-repartir', '#fondo');
      await cerrarFicha(); }
    if (await clicPrimera('#cbHost .cb-pt')) { await anotar('cobro-persona', '#fondo'); await cerrarFicha(); }
    if (await clicPrimera('#cbHost [data-a="cpAjC"]')) { await anotar('cobro-ajustar-partes', '#fondo'); await cerrarFicha(); }
    await page.click('#vBtn');
  }
  if (await clicPrimera('#cbHost [data-a="ajustes"]') && await clicPrimera('#fondo [data-a="pers"]')) {
    await anotar('personas', '#vpen');
    if (await clicPrimera('#cbHost [data-a="pedit"]')) { await anotar('persona-ficha', '#fondo'); await cerrarFicha(); }
    await page.click('#vBtn');
  }
  /* en Me deben, «+ Cobro»: «¿Lo pagaste tú?» → gasto (buscador de movimientos), gasto que aún no llega o cobro sin pago */
  await page.click('#fab'); await anotar('nuevo-cobro-tipo', '#fondo');
  if (await clicPrimera('#fondo [data-x="gasto"]') && await clicPrimera('#fondo .bmov .rowc')) await anotar('nuevo-cobro', '#fondo');
  await cerrarFicha();
  await page.click('#fab'); if (await clicPrimera('#fondo [data-x="espera"]')) await anotar('cobro-gasto-por-llegar', '#fondo'); await cerrarFicha();
  await page.click('#fab'); if (await clicPrimera('#fondo [data-x="sinpago"]')) await anotar('cobro-sin-pago', '#fondo'); await cerrarFicha();
  /* «Yo debo» (yo-debo.js): lista, ficha, enlazar pago y formulario */
  await page.click('#penSeg button[data-t="debo"]'); await anotar('yo-debo', '#vpen');
  if (await clicPrimera('#ydHost .rowc')) {
    await anotar('yo-debo-ficha', '#fondo');
    var bEnl = await page.$('xpath=//div[@id="fondo"]//button[normalize-space()="Enlazar pago"]');
    if (bEnl) { await bEnl.click(); await anotar('yo-debo-enlazar', '#fondo'); }
    await cerrarFicha();
  }
  await page.click('#fab'); await anotar('yo-debo-nuevo', '#fondo'); await cerrarFicha();
  await page.click('#penSeg button[data-t="rev"]');

  /* Chat (chat.js): globito en toda la app, solo preguntas */
  if (await clicPrimera('#chatB')) {
    await anotar('chat', '#fondo');
    await page.fill('#fondo .chat-pie textarea', '¿Cuánto gasté en comida este mes?'); await page.click('#fondo .chat-e');
    await page.waitForFunction(function () { return !document.querySelector('#fondo .chat-m.pens'); }, null, { timeout: 5000 });
    await anotar('chat-respuesta', '#fondo'); await cerrarFicha();
  }
  await page.click('#bnav button[data-v="det"]'); await page.click('#ojo'); await anotar('modo-privado', '#vdet'); await page.click('#ojo');
  /* Volver a abrir: dibuja al instante con lo guardado en el teléfono (IndexedDB) y solo pregunta las firmas */
  var antesRe = escrituras; await page.reload();
  await page.waitForFunction(function () { return /Al día|Actualizado/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 15000 });
  await anotar('movimientos-reabrir-con-datos-guardados', '#vdet');
  if (escrituras !== antesRe) errores.push('volver a abrir intentó escribir');
  /* Al día sola: la planilla cambia (un movimiento nuevo y un saldo inicial); el sondeo ve que cambiaron las firmas y relee solo eso */
  datos.cambiar(); await page.evaluate(function () { sondear(true); });
  try { await page.waitForFunction(function () { return /llegó después/.test(document.getElementById('dias').innerText); }, null, { timeout: 8000 }); }
  catch (e) { errores.push('al día sola: el movimiento nuevo no apareció tras el sondeo'); }
  await anotar('al-dia-sola-movimientos', '#vdet');
  await page.click('#bnav button[data-v="cue"]'); await anotar('al-dia-sola-cuentas', '#vcue');
  /* La app queda abierta pasada la medianoche: «hoy» se pone al día solo (sin reabrirla) */
  if (HOY !== 'real') {
    var t0 = new Date(HOY + 'T12:00:00-03:00'), manana = new Date(+t0 + 24 * 3600000).toISOString().slice(0, 10);
    await page.clock.setFixedTime(new Date(+t0 + 12.1 * 3600000));   /* 00:06 del día siguiente */
    await page.evaluate(function () { sondear(true); });
    var fh = await page.evaluate(function () { return FHOY; });
    if (fh !== manana) errores.push('medianoche: «hoy» quedó en ' + fh + ' (debía ser ' + manana + ')');
    await page.clock.setFixedTime(t0);
  }

  /* Abierta desde un aviso de Telegram (#mov=ID): no usa lo guardado en el teléfono, baja todo y abre ese movimiento para editarlo */
  await page.goto('about:blank'); await page.goto(url + '#mov=fc4');
  try { await page.waitForSelector('#fondo:not([hidden])', { timeout: 15000 }); } catch (e) { errores.push('desde Telegram: no se abrió el movimiento del enlace'); }
  /* solo el encabezado: el resto del formulario depende de qué hojas alcanzaron a llegar */
  vistas['abrir-desde-telegram'] = await page.evaluate(function () { return document.getElementById('fondo').innerText.split('\n').filter(function (x) { return x.trim(); }).slice(0, 2).join('\n'); });
  await cerrarFicha();
  /* Sin token guardado: pide el token, lo prueba contra la planilla y carga */
  var p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'America/Santiago' });
  if (HOY !== 'real') await p2.clock.setFixedTime(new Date(HOY + 'T12:00:00-03:00'));
  p2.on('pageerror', function (e) { errores.push('pageerror (token): ' + e.message); });
  await p2.route('https://script.google.com/**', function (r) {
    var cuerpo = {}; try { cuerpo = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuerpo.token === 'token-nuevo-de-prueba-0123456789' ? datos.responder(cuerpo) : { error: 'token' }) });
  });
  await p2.addInitScript(function () { try { if (!sessionStorage.getItem('limpio')) { localStorage.clear(); indexedDB.deleteDatabase('finanzas'); sessionStorage.setItem('limpio', '1'); } } catch (e) {} });
  await p2.goto(url);
  try {
    await p2.waitForSelector('#cargando .tokbox input', { timeout: 8000 });
    vistas['pedir-token'] = await p2.evaluate(function () { return document.getElementById('cargando').innerText; });
    await p2.fill('#cargando .tokbox input', 'token-nuevo-de-prueba-0123456789'); await p2.click('#cargando .tokbox button');
    await p2.waitForFunction(function () { return /Actualizado/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 15000 });
    vistas['tras-conectar'] = await p2.evaluate(function () { return document.getElementById('resumen').innerText; });
  } catch (e) { errores.push('token: no pude conectar con un token nuevo (' + e.message.split('\n')[0] + ')'); }
  /* Guardar: en otra página, con la planilla simulada aceptando escrituras, se hace una de cada tipo y se graba QUÉ se le manda
     a la planilla (queda en esperado.json como «guardar-…»). Si un cambio altera lo que se guarda, la prueba avisa. */
  var p3 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'America/Santiago' }), grabado = [];
  if (HOY !== 'real') await p3.clock.setFixedTime(new Date(HOY + 'T12:00:00-03:00'));
  p3.on('pageerror', function (e) { errores.push('pageerror (guardar): ' + e.message); });
  p3.on('console', function (m) { if (m.type() === 'error') errores.push('console (guardar): ' + m.text()); });
  await p3.route('https://script.google.com/**', function (r) {
    var cuerpo = {}; try { cuerpo = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    var resp = datos.responder(cuerpo); if (resp.escritura) grabado.push(JSON.stringify(cuerpo.web));
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await p3.addInitScript(function () {
    var s = 42; Math.random = function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };   /* IDs nuevos siempre iguales */
    try { localStorage.setItem('finanzas.token', 'token-de-prueba-0123456789abcdef'); } catch (e) {}
  });
  async function guardar(nombre, pasos) {
    var n0 = grabado.length;
    try {
      await pasos();
      await p3.waitForFunction(function () { return /Deshacer|Deshecho/.test(document.getElementById('toast').innerText); }, null, { timeout: 8000 });
      await p3.waitForTimeout(300);
    } catch (e) { errores.push('guardar «' + nombre + '»: ' + e.message.split('\n')[0]); }
    var av = await p3.evaluate(function () { return document.getElementById('toast').innerText; });
    vistas['guardar-' + nombre] = grabado.slice(n0).concat(['aviso: ' + av.replace(/\n/g, ' · ')]).join('\n');
    await p3.evaluate(function () { quitarAviso('undo'); quitarAviso('msg'); cerrarCapas(); });
  }
  function boton(txt, raiz) { return p3.locator((raiz || '#fondo') + ' button', { hasText: txt }).first(); }
  await p3.goto(url);
  await p3.waitForFunction(function () { return /Actualizado|Al día/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 15000 });
  /* un movimiento por revisar: confirmar con un toque, y deshacerlo */
  await guardar('confirmar-movimiento', async function () { await p3.locator('#dias .rowc', { hasText: 'Transferencia de AMIGA DOS' }).first().click(); await boton('confirmar').click(); });
  /* editar la nota de un gasto (pasa por «Guardar cambios») */
  await guardar('editar-movimiento', async function () {
    await p3.locator('#dias .rowc', { hasText: 'Pizza con amigos' }).first().click(); await boton('Editar').click();
    await p3.locator('#fondo input[type=text]').first().fill('Pizza con amigas'); await boton('Revisar cambios').click(); await boton('Confirmar').click();
  });
  /* copiar un gasto en dólares: la copia conserva el importe y la moneda */
  await guardar('copiar-en-dolares', async function () {
    await p3.click('#prev'); await p3.locator('#dias .rowc', { hasText: 'Servicio en la nube' }).first().click(); await boton('Copiar').click(); await boton('Guardar').click();
  });
  await p3.click('#next');
  await guardar('deshacer', async function () { await p3.evaluate(function () { deshacerUltimo(); }); });
  /* cuadrar el saldo de una tarjeta (agrega un movimiento) y desarchivar una cuenta (lote en la hoja Cuentas) */
  await p3.click('#bnav button[data-v="cue"]');
  await guardar('cuadrar-saldo', async function () {
    await p3.locator('#grupos .arow', { hasText: 'Lider BCI' }).first().click(); await p3.click('#cueDet .csal');
    await p3.fill('#fondo input[type=text]', '300000'); await boton('Cuadrar').click();
  });
  await p3.click('#vBtn');
  await guardar('desarchivar-cuenta', async function () { await p3.click('#cueNota .cue-adm'); await p3.locator('#fondo summary').first().click(); await boton('Desarchivar').click(); });
  /* confirmar el pago de un cobro (lote en Movimientos + hoja Cobros) */
  await p3.click('#bnav button[data-v="pen"]'); await p3.click('#penSeg button[data-t="deb"]');
  await guardar('pago-de-cobro', async function () { await p3.click('#cbHost [data-a="inbox"]'); await p3.locator('#cbHost [data-a="conf"]').first().click(); });
  /* «Pago recibido» de un deudor antiguo (por persona): el traspaso lleva el nombre de la persona, si no no le baja la deuda */
  await p3.click('#bnav button[data-v="cue"]'); await p3.click('#bnav button[data-v="pen"]'); await p3.click('#penSeg button[data-t="deb"]');
  await guardar('pago-deudor-antiguo', async function () { await p3.locator('#cbHost [data-a="antiguo"]').first().click(); await boton('Registrar pago recibido').click(); await boton('Guardar').click(); });
  /* cobro «sin pago» (Venta bicicleta): agregar una persona también sube el total del cobro */
  await guardar('persona-en-cobro-sin-pago', async function () {
    await p3.evaluate(function () { CB.sel = 'c2'; shCbEditP(cbM().porId.c2, null); });
    await p3.fill('#cbPnom', 'Amigo Uno'); await p3.fill('#cbPtoca', '20000'); await p3.click('#fondo [data-a="okp"]');
  });
  /* marcar pagado un fijo del Plan (el teléfono escribe la hoja Plan y anota en Cambios) */
  await p3.click('#bnav button[data-v="pre"]'); await p3.locator('#preCont .ptab', { hasText: 'Fijos' }).click();
  await guardar('fijo-pagado', async function () { await p3.locator('#vpre .rowc', { hasText: 'Gimnasio' }).locator('button').first().click(); });
  /* cambiar una regla de mes contable (lote en la hoja Plan) */
  await p3.click('#bnav button[data-v="est"]');
  await guardar('regla-de-mes', async function () {
    await p3.click('#fab.on'); await p3.click('#fondo .mcrow'); await p3.locator('#fondo select').last().selectOption('20'); await boton('Guardar').click();
  });
  /* Categorías: renombrar cambia en un lote la hoja Categorías (con sus subcategorías), sus movimientos (también los antiguos:
     «recategorizar») y los topes, fijos y cobros que la nombran; ordenar (≡ con flechas) guarda el orden del nivel */
  await guardar('renombrar-categoria', async function () {
    await p3.evaluate(function () { abrirCategorias('G'); });
    await p3.locator('#fondo .cte[aria-label="Renombrar Comida"]').click();
    await p3.locator('#fondo input[type=text]').last().fill('Comida rica'); await boton('Revisar cambio').click(); await boton('Renombrar').click();
  });
  await guardar('ordenar-categorias', async function () {
    await p3.evaluate(function () { abrirCategorias('G'); });
    await p3.focus('#fondo .ctmov[aria-label^="Mover Transporte"]'); await p3.keyboard.press('ArrowDown');
  });
  /* Guardado instantáneo (js/cola.js): con una planilla que SÍ guarda (datos.planillaViva) y que se puede retener, caer o enmudecer.
     Cada caso mira lo que se ve en el teléfono Y lo que quedó en la planilla. */
  var viva = datos.planillaViva(), modo = 'ok', retenidas = [], pedidos4 = [];
  var p4 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'America/Santiago' });
  if (HOY !== 'real') await p4.clock.install({ time: new Date(HOY + 'T12:00:00-03:00') });   /* el reloj corre (los reintentos esperan de verdad) */
  p4.on('pageerror', function (e) { errores.push('pageerror (instantáneo): ' + e.message); });
  await p4.route('https://telegram.org/**', function (r) { r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  await p4.route('https://script.google.com/**', async function (r) {
    var cuerpo = {}; try { cuerpo = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    var esPanel = !!(cuerpo.web && cuerpo.web.tool === 'panel');
    if (modo === 'caida') return r.abort();                                                        /* no hay cómo llegar a la planilla */
    if (esPanel && modo === 'retenida') await new Promise(function (ok) { retenidas.push(ok); });   /* la planilla se demora en responder */
    var resp = viva.responder(cuerpo); if (esPanel) pedidos4.push(cuerpo.web.input);
    if (esPanel && modo === 'muda') return r.abort();                                               /* guardó, pero la respuesta se perdió */
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await p4.addInitScript(function () {
    var s = 7; try { var n = +sessionStorage.getItem('abierta') || 0; sessionStorage.setItem('abierta', n + 1); s += n * 1000; } catch (e) {}   /* al reabrir, IDs distintos (como en la vida real) */
    Math.random = function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    try { localStorage.setItem('finanzas.token', 'token-de-prueba-0123456789abcdef'); } catch (e) {}
  });
  function ver(caso, ok, msg) { if (!ok) errores.push('instantáneo «' + caso + '»: ' + msg); }
  function b4(txt) { return p4.locator('#fondo button', { hasText: txt }).first(); }
  function veo(txt) { return p4.locator('#dias .rowc', { hasText: txt }).count(); }
  function soltar() { modo = 'ok'; retenidas.splice(0).forEach(function (f) { f(); }); }
  async function colaVacia(caso) { try { await p4.waitForFunction(function () { return !GUARD.length; }, null, { timeout: 15000 }); } catch (e) { ver(caso, false, 'la cola no se vació'); } }
  async function avisoDe(caso, rx) {
    try { await p4.waitForFunction(function (s) { return new RegExp(s).test(document.getElementById('toast').innerText); }, rx.source, { timeout: 15000 }); } catch (e) { ver(caso, false, 'no salió el aviso /' + rx.source + '/'); }
    return (await p4.evaluate(function () { return document.getElementById('toast').innerText; })).replace(/\n/g, ' · ');
  }
  async function limpiar() { await p4.evaluate(function () { quitarAviso('undo'); quitarAviso('msg'); cerrarCapas(); }); }
  async function copiar(txt) { await p4.locator('#dias .rowc', { hasText: txt }).first().click(); await b4('Copiar').click(); await b4('Guardar').click(); }
  async function editarNota(txt, nueva) {
    await p4.locator('#dias .rowc', { hasText: txt }).first().click(); await b4('Editar').click();
    await p4.locator('#fondo input[type=text]').first().fill(nueva); await b4('Revisar cambios').click(); await b4('Confirmar').click();
  }
  await p4.goto(url);
  await p4.waitForFunction(function () { return /Actualizado|Al día/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 15000 });
  try {
    /* 1) Al tiro: con la planilla sin responder, el movimiento nuevo ya se ve; y se puede editar de inmediato (el segundo guardado
          se pone al día con la fila tal como quedó en la planilla: fecha «15/12/2026», no la que escribió el teléfono) */
    modo = 'retenida';
    await copiar('Pizza con amigos'); await avisoDe('al tiro', /Deshacer/);
    ver('al tiro', await veo('Pizza con amigos') === 2 && viva.filas('Pizza con amigos').length === 1, 'el movimiento nuevo debe verse antes de que responda la planilla');
    await limpiar(); await editarNota('Pizza con amigos', 'Pizza copiada'); await avisoDe('al tiro', /Deshacer/);
    ver('al tiro', await veo('Pizza copiada') === 1 && await veo('Pizza con amigos') === 1 && !viva.filas('Pizza copiada').length, 'la edición de lo recién agregado debe verse antes de que responda la planilla');
    vistas['instantaneo-al-tiro'] = await p4.evaluate(function () { return 'en cola: ' + GUARD.length + '\n' + document.getElementById('toast').innerText; });
    soltar(); await colaVacia('al tiro');
    var ed4 = pedidos4.filter(function (x) { return x.accion === 'editar'; })[0];
    ver('al tiro', viva.filas('Pizza copiada').length === 1 && viva.filas('Pizza con amigos').length === 1, 'en la planilla debe quedar la copia editada y el original intacto');
    ver('al tiro', !!ed4 && /^\d\d\/\d\d\/\d{4}$/.test(ed4.datos.antes[0]) && ed4.datos.despues[4] === 'Pizza copiada', 'la edición debe mandarse sobre la fila como quedó en la planilla');
    ver('al tiro', await veo('Pizza copiada') === 1 && await veo('Pizza con amigos') === 1, 'tras confirmarse, se ve lo mismo');
    await limpiar();
    /* 1b) Un formulario abierto sobre lo recién agregado y guardado DESPUÉS de que la planilla lo confirmó: no es un conflicto
           (el formulario vio la fila como la escribió el teléfono; se manda sobre la fila como quedó en la planilla) */
    modo = 'retenida';
    await copiar('Almuerzo con amigos'); await avisoDe('formulario abierto', /Deshacer/); await limpiar();
    await p4.locator('#dias .rowc', { hasText: 'Almuerzo con amigos' }).first().click(); await b4('Editar').click();
    soltar(); await colaVacia('formulario abierto');
    await p4.locator('#fondo input[type=text]').first().fill('Almuerzo copiado'); await b4('Revisar cambios').click(); await b4('Confirmar').click();
    await avisoDe('formulario abierto', /Deshacer/); await colaVacia('formulario abierto');
    ver('formulario abierto', viva.filas('Almuerzo copiado').length === 1 && await veo('Almuerzo copiado') === 1 && !/No se guardó/.test(await p4.evaluate(function () { return document.getElementById('toast').innerText; })), 'la edición debe guardarse sin conflicto');
    await limpiar();
    /* 2) La planilla lo rechaza (el bot cambió ese movimiento por detrás): se avisa y se ve lo que dice la planilla */
    modo = 'retenida';
    await editarNota('Pizza con amigos', 'Pizza editada'); await avisoDe('rechazo', /Deshacer/);
    ver('rechazo', await veo('Pizza editada') === 1, 'el cambio debe verse al tiro');
    viva.cambiarNota('fc4', 'Pizza cambiada por el bot'); soltar();
    vistas['instantaneo-rechazo'] = await avisoDe('rechazo', /No se guardó/);
    await colaVacia('rechazo');
    try { await p4.waitForFunction(function () { return /Pizza cambiada por el bot/.test(document.getElementById('dias').innerText); }, null, { timeout: 8000 }); } catch (e) {}
    ver('rechazo', await veo('Pizza editada') === 0 && await veo('Pizza cambiada por el bot') === 1 && !viva.filas('Pizza editada').length, 'debe volver a lo que dice la planilla');
    await limpiar();
    /* 3) Sin llegar a la planilla: queda anotado en el teléfono, lo dice arriba, sobrevive a cerrar y abrir, y sale solo al volver */
    modo = 'caida';
    await p4.locator('#dias .rowc', { hasText: 'Transferencia de AMIGA DOS' }).first().click(); await b4('confirmar').click(); await avisoDe('sin conexión', /Deshacer/);
    try { await p4.waitForFunction(function () { return /sin guardar todavía/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 8000 }); } catch (e) {}
    vistas['instantaneo-sin-conexion'] = await p4.evaluate(function () { return document.getElementById('eMsg').textContent; });
    ver('sin conexión', /1 cambio sin guardar todavía/.test(vistas['instantaneo-sin-conexion']), 'arriba debe decir que hay 1 cambio sin guardar');
    await p4.reload(); await p4.waitForFunction(function () { return typeof listo !== 'undefined' && listo; }, null, { timeout: 15000 });
    var tras = await p4.evaluate(function () { var o = ALL.filter(function (x) { return x.m.id === 'fc3'; })[0]; return { cola: GUARD.length, est: o && o.m.raw[16] }; });
    ver('sin conexión', tras.cola === 1 && tras.est === 'Confirmado' && viva.filas('AMIGA DOS')[0][16] === 'Pendiente', 'al reabrir, el cambio sigue en el teléfono y aún no en la planilla');
    var h0 = viva.hechas; modo = 'ok'; await p4.evaluate(function () { colaYa(); }); await colaVacia('sin conexión');
    ver('sin conexión', viva.filas('AMIGA DOS')[0][16] === 'Confirmado' && viva.hechas === h0 + 1, 'al volver la conexión se guarda solo, una sola vez');
    await limpiar();
    /* 4) La planilla guardó pero la respuesta se perdió: se reintenta solo y NO queda dos veces */
    modo = 'muda';
    await copiar('Supermercado semana'); await avisoDe('respuesta perdida', /Deshacer/);
    try { await p4.waitForFunction(function () { return GUARD.length === 1 && GUARD[0].dudoso && GUARD[0].est === 'cola'; }, null, { timeout: 8000 }); } catch (e) { ver('respuesta perdida', false, 'el guardado debía quedar por reintentar'); }
    modo = 'ok'; await p4.evaluate(function () { colaYa(); }); await colaVacia('respuesta perdida');
    ver('respuesta perdida', viva.filas('Supermercado semana').length === 5 && await veo('Supermercado semana') === 2, 'el movimiento debe quedar una sola vez (planilla ' + viva.filas('Supermercado semana').length + ', a la vista ' + await veo('Supermercado semana') + ')');
    await limpiar();
    /* 4b) Igual, pero el reintento llega cuando la planilla ya olvidó la clave (más de 6 h después): el movimiento ya está (por su ID)
           y se da por guardado, sin duplicar ni avisar un error */
    modo = 'muda';
    await copiar('Ahorro mensual viaje'); await avisoDe('reintento tardío', /Deshacer/);
    try { await p4.waitForFunction(function () { return GUARD.length === 1 && GUARD[0].dudoso && GUARD[0].est === 'cola'; }, null, { timeout: 8000 }); } catch (e) { ver('reintento tardío', false, 'el guardado debía quedar por reintentar'); }
    viva.olvidar(); modo = 'ok'; await p4.evaluate(function () { GUARD[0].t1 = Date.now() - 7 * 3600000; colaYa(); }); await colaVacia('reintento tardío');
    ver('reintento tardío', viva.filas('Ahorro mensual viaje').length === 5 && await veo('Ahorro mensual viaje') === 2 && !/No se guardó|No pude/.test(await p4.evaluate(function () { return document.getElementById('toast').innerText; })), 'debe quedar una sola vez y sin aviso de error');
    await limpiar();
    /* 5) Lo mismo con un panel antiguo (no reconoce repetidos): no se reintenta a ciegas; se avisa y se muestra lo que hay en la planilla */
    viva.sinIdem = true; await p4.evaluate(function () { IDEM_OK = false; }); modo = 'muda';
    await copiar('Arriendo depto'); await avisoDe('sin confirmar', /Deshacer/);
    try { await p4.waitForFunction(function () { return GUARD.length === 1 && GUARD[0].dudoso && GUARD[0].est === 'cola'; }, null, { timeout: 8000 }); } catch (e) {}
    modo = 'ok'; await p4.evaluate(function () { colaYa(); });
    vistas['instantaneo-sin-confirmar'] = await avisoDe('sin confirmar', /No pude confirmar/);
    await colaVacia('sin confirmar');
    try { await p4.waitForFunction(function () { return document.querySelectorAll('#dias .rowc').length && /Actualizado|Guardado|Al día/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 8000 }); } catch (e) {}
    ver('sin confirmar', viva.filas('Arriendo depto').length === 5, 'no debe mandarse dos veces');
    viva.sinIdem = false; await p4.evaluate(function () { IDEM_OK = true; }); await limpiar();
    /* 6) Sin conexión, «Deshacer» saca el cambio antes de que salga del teléfono: no llega nada a la planilla */
    var n6 = pedidos4.length; modo = 'caida'; await p4.context().setOffline(true);   /* el teléfono sabe que no hay red */
    await copiar('Carga tarjeta bip'); await avisoDe('deshacer', /Deshacer/);
    try { await p4.waitForFunction(function () { return /sin guardar todavía/.test(document.getElementById('eMsg').textContent); }, null, { timeout: 8000 }); } catch (e) {}
    var e6 = await p4.evaluate(function () { return document.getElementById('eMsg').textContent; });
    ver('deshacer', await veo('Carga tarjeta bip') === 2 && /1 cambio sin guardar todavía/.test(e6), 'sin conexión se ve el movimiento y arriba dice que falta guardarlo');
    await p4.locator('#toast button', { hasText: 'Deshacer' }).click();
    vistas['instantaneo-deshacer'] = await avisoDe('deshacer', /Deshecho/);
    var c6 = await p4.evaluate(function () { return { cola: GUARD.length, guardada: localStorage.getItem('finanzas.cola') }; });
    modo = 'ok'; await p4.context().setOffline(false); await p4.waitForTimeout(600);
    ver('deshacer', await veo('Carga tarjeta bip') === 1 && c6.cola === 0 && !c6.guardada && pedidos4.length === n6 && viva.filas('Carga tarjeta bip').length === 4, 'el cambio deshecho no debe llegar a la planilla');
    /* 7) Dividir una compra: las partes se ven al tiro con los mismos textos que escribe el bot («Nota (1/2 de $45.990)», ID base-2) */
    modo = 'retenida';
    var div = await p4.evaluate(function () {
      var o = ALL.filter(function (x) { return x.m.id === 'f3'; })[0];
      return panelGuardar('dividir', { id: 'f3', antes: o.m.raw, partes: [{ categoria: 'Comida', sub: 'Supermercado', nota: 'Comida', monto: 40000 }, { categoria: 'Hogar', sub: '', nota: 'Detergente', monto: 5990 }] }, 'división de prueba').then(function () {
        return ALL.filter(function (x) { return cbBase(x.m.id) === 'f3'; }).map(function (x) { return [x.m.id, x.m.raw[2], x.m.raw[4], x.m.raw[5], x.m.raw[16]].join(' · '); }).join('\n');
      });
    });
    vistas['instantaneo-dividir'] = div; soltar(); await colaVacia('dividir');
    ver('dividir', pedidos4[pedidos4.length - 1].accion === 'dividir', 'la división debe mandarse a la planilla');
    /* 8) «Pagué por otros»: el gasto recién guardado ya está en pantalla, así que el panel del cobro se abre sin esperar a la planilla */
    modo = 'retenida';
    var por = await p4.evaluate(function () {
      var v = [FHOY, 'Lider BCI', 'Comida', 'Restaurant', 'Cena de prueba', '36000', 'Gasto', '', '36000', 'CLP', '', '', '', '', '', '', 'Confirmado'];
      return guardarMov('agregar', { filas: [v] }, 'Cena de prueba agregado').then(function (r) {
        var id = r.ids[0], x = ALL.filter(function (y) { return y.m.id === id; })[0];
        capasReservar(); if (x && cbMovId(id) && cbPuedeCobro(x)) nuevoCobro(x);
        return document.getElementById('fondo').innerText.split('\n').filter(function (l) { return l.trim(); }).slice(0, 3).join('\n');
      });
    });
    ver('pagué por otros', /Pagué por otros/.test(por) && /36\.000/.test(por) && !viva.filas('Cena de prueba').length, 'el panel del cobro debe abrirse antes de que responda la planilla');
    vistas['instantaneo-pague-por-otros'] = por; await limpiar(); soltar(); await colaVacia('pagué por otros');
    ver('pagué por otros', viva.filas('Cena de prueba').length === 1, 'el gasto debe quedar en la planilla');
    /* 9) Una cola dañada en el teléfono no impide abrir la app: lo que no sirve se descarta y lo que la planilla rechaza se avisa */
    await p4.evaluate(function () { localStorage.setItem('finanzas.cola', JSON.stringify({ id: INPUT.spreadsheetId, ops: [7, null, { id: 'kdanada00001', accion: 'editar', datos: 'x', sim: true, est: 'cola' },
      { id: 'kdanada00002', accion: 'editar', datos: { id: 'no-existe', antes: [], despues: [] }, sim: true, est: 'cola', n: 0 }] })); });
    await p4.reload(); await p4.waitForFunction(function () { return typeof listo !== 'undefined' && listo; }, null, { timeout: 15000 });
    await colaVacia('cola dañada');
    ver('cola dañada', await p4.locator('#dias .rowc').count() > 5, 'la app debe abrir y mostrar los movimientos');
  } catch (e) { errores.push('instantáneo: ' + e.message.split('\n')[0]); }
  await browser.close(); srv.close();
  if (GUARDAR) fs.writeFileSync(GUARDAR, JSON.stringify(vistas, null, 1));
  var nVistas = Object.keys(vistas).length, visto = {};
  Object.keys(vistas).forEach(function (n) { visto[n] = lineas(vistas[n]); });
  /* Anclas: números calculados A MANO desde datos-ficticios.js (no copiados de la app). Si la app deja de mostrarlos, el cálculo cambió.
     Cada una: vista, etiqueta y el valor que debe venir en una de las 2 líneas siguientes. */
  var ANCLAS = [
    ['cuentas', 'Efectivo', '$10.000'],                 /* 50.000 inicial − 4 cargas de $10.000 */
    ['cuentas', 'Linea de crédito BCI', '$6.362.040'],  /* 800.000 + 4 × (2.000.000 − 500.000 − 150.000 − 64.490 − 30.000) + 30.000 + 30.000 + 30.000 + 50.000 + 300.000 + 100.000 */
    ['cuentas', 'Lider BCI', '$245.620'],               /* 4 × (45.990 + 18.500 + 12.990 − 5.990 − 64.490) + 15.990 + 30.000 + 90.000 + 24.000 + 57.630; la cuota futura no cuenta */
    ['cuentas', 'Fintual', '$1.600.000'],               /* 1.000.000 + 4 traspasos de $150.000 */
    ['cuentas', 'Me deben', '$200.000'],                /* 4 × 30.000 − 30.000 + 90.000 − 30.000 + 50.000 del cobro sin movimiento */
    ['cuentas', 'CAPITAL', '$6.372.040'],               /* Efectivo + Linea de crédito BCI */
    ['cuentas', 'A DEBER', '$264.620'],                 /* Lider BCI + US$ 20 × 950 */
    ['cuentas', 'BALANCE', '$6.107.420'],
    ['movimientos', 'Ingresos', '$2.330.000'],          /* sueldo + transferencia de $30.000 + bono del 28-nov que cuenta en diciembre (el adelantado cuenta en enero) */
    ['movimientos', 'Gastos', '$799.110'],              /* 500.000 + 45.990 + 18.500 + 10.000 + 150.000 + 12.990 + 30.000 + 24.000 − 50.000 + 57.630 */
    ['movimientos', 'Balance ⓘ', '$1.530.890'],
    ['me-deben', 'Te deben', '$200.000'],
    ['me-deben', 'Viaje playa', '$60.000'],             /* 3 partes de $30.000 de otros, pagó una */
    ['me-deben', 'Amigo Uno', '$90.000'],               /* antiguo: 4 × 30.000 − 30.000 que devolvió */
    ['yo-debo', 'Yo debo 1', 'Debes $67.990 en 3 pendientes.'],  /* 15.000 + 40.000 + 12.990 */
    ['al-dia-sola-cuentas', 'Efectivo', '$18.766']      /* tras el cambio: 60.000 inicial − 4 × 10.000 − 1.234 del movimiento nuevo */
  ];
  if (COMPARAR) ANCLAS.forEach(function (x) {
    var L = visto[x[0]] || [], ok = L.some(function (l, i) { return l === x[1] && (L[i + 1] === x[2] || L[i + 2] === x[2]); });
    if (!ok) errores.push('número calculado a mano que ya no calza: en «' + x[0] + '», «' + x[1] + '» debería decir ' + x[2]);
  });
  if (COMPARAR && ACTUALIZAR && !errores.length) { fs.writeFileSync(ESPERADO, JSON.stringify(visto, null, 1) + '\n'); console.log('esperado.json actualizado: revisa su diff antes de commitear.'); }
  else if (COMPARAR) {
    var esp = fs.existsSync(ESPERADO) ? JSON.parse(fs.readFileSync(ESPERADO, 'utf8')) : {}, cambios = [];
    Object.keys(esp).concat(Object.keys(visto)).filter(function (n, i, a) { return a.indexOf(n) === i; }).forEach(function (n) {
      var a = esp[n], b = visto[n];
      if (!a) { cambios.push('«' + n + '»: vista nueva, no está en esperado.json'); return; }
      if (!b) { cambios.push('«' + n + '»: ya no se recorre'); return; }
      var dif = []; for (var i = 0; i < Math.max(a.length, b.length) && dif.length < 4; i++) if (a[i] !== b[i]) dif.push('     línea ' + (i + 1) + ': antes «' + (a[i] === undefined ? '(nada)' : a[i]) + '» · ahora «' + (b[i] === undefined ? '(nada)' : b[i]) + '»');
      if (dif.length) cambios.push('«' + n + '»:\n' + dif.join('\n'));
    });
    if (cambios.length) errores.push('cambió lo que se ve en ' + cambios.length + ' vista(s). Si es a propósito: node app/pruebas/humo.js --actualizar\n   ' + cambios.join('\n   '));
  }
  console.log('Vistas recorridas: ' + nVistas + ' (' + Object.keys(vistas).join(', ') + ')');
  if (faltan.length) errores.push('archivos que no existen: ' + faltan.join(', '));
  if (escrituras) errores.push('el recorrido de vistas (que solo mira) intentó escribir en la planilla ' + escrituras + ' veces');
  if (errores.length) { console.log('FALLÓ:\n- ' + errores.join('\n- ')); process.exit(1); }
  console.log('OK: sin errores' + (COMPARAR ? ' y todo se ve igual que en esperado.json (fecha fija ' + FECHA_FIJA + ').' : ' (fecha ' + HOY + ', sin comparar con esperado.json).'));
})().catch(function (e) { console.error('FALLÓ: ' + e.message); process.exit(1); });
