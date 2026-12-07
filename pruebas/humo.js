/* Prueba de humo: abre la app con una planilla simulada (datos ficticios), recorre todas las
   pestañas y vistas principales y falla si hay errores de JavaScript.
   Uso:  node pruebas/humo.js [--guardar archivo.json] [--fotos carpeta]
   --guardar  escribe el texto visible de cada vista (sirve para comparar antes/después de un cambio)
   --fotos    guarda una captura por vista (solo cuando haga falta mirarlas) */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var { chromium } = require('playwright');
var datos = require('./datos-ficticios');

var RAIZ = path.resolve(__dirname, '..');
var args = process.argv.slice(2);
function opcion(n) { var i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; }
var GUARDAR = opcion('--guardar'), FOTOS = opcion('--fotos');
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
  var page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  var errores = [], escrituras = 0, faltan = [], vistas = {};
  page.on('pageerror', function (e) { errores.push('pageerror: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') errores.push('console: ' + m.text()); });
  page.on('response', function (r) { if (r.status() === 404) faltan.push(r.url()); });
  await page.route('https://telegram.org/**', function (r) { r.abort(); });
  await page.route('https://script.google.com/**', function (r) {
    var cuerpo = {}; try { cuerpo = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    var resp = datos.responder(cuerpo); if (resp.escritura) escrituras++;
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await page.addInitScript(function () {
    window.__WEB = true;
    try { localStorage.setItem('finanzas.token', 'token-de-prueba-0123456789abcdef'); localStorage.removeItem('finanzas.privado'); } catch (e) {}
  });

  async function foto(nombre) { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await page.screenshot({ path: path.join(FOTOS, nombre + '.png'), fullPage: true }); } }
  async function anotar(nombre, sel) {
    await page.waitForTimeout(250);
    vistas[nombre] = await page.evaluate(function (s) {
      var e = document.querySelector(s); var t = document.getElementById('titulo');
      return (t ? '[' + t.textContent + '] ' : '') + (e ? e.innerText : '(no existe ' + s + ')');
    }, sel);
    await foto(nombre);
    /* el «+» solo donde agregar es natural (regla 1 del plan UX) */
    var conMas = /^(movimientos.*|modo-privado|estadisticas|estadisticas-ingresos|presupuestos-(topes|fijos|planeados|metas)|cuenta-detalle|cuenta-tarjeta|me-deben|pagos-por-confirmar|cobro-detalle|personas|yo-debo)$/.test(nombre);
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
  await page.click('#prev'); await anotar('movimientos-mes-anterior', '#vdet'); await page.click('#next');
  /* Filtro (embudo): mes, resumen y pestañas Ingresos / Gastos / Cuenta */
  if (await clicPrimera('#bFil')) {
    await anotar('filtro-movimientos', '#fondo');
    if (await clicPrimera('#fondo .fil > .seg button:nth-child(3)')) await anotar('filtro-cuenta', '#fondo');
    await cerrarFicha();
  }
  await page.click('#fab'); await anotar('nuevo-movimiento', '#fondo'); await cerrarFicha();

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
    if (await clicPrimera('#fondo .adm-n')) { await anotar('cuenta-editar', '#fondo'); await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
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

  await browser.close(); srv.close();
  if (GUARDAR) fs.writeFileSync(GUARDAR, JSON.stringify(vistas, null, 1));
  var nVistas = Object.keys(vistas).length;
  console.log('Vistas recorridas: ' + nVistas + ' (' + Object.keys(vistas).join(', ') + ')');
  if (faltan.length) errores.push('archivos que no existen: ' + faltan.join(', '));
  if (escrituras) errores.push('la prueba intentó escribir en la planilla ' + escrituras + ' veces');
  if (errores.length) { console.log('FALLÓ:\n- ' + errores.join('\n- ')); process.exit(1); }
  console.log('OK: sin errores.');
})().catch(function (e) { console.error('FALLÓ: ' + e.message); process.exit(1); });
