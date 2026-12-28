import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { initSync, resumen } from '../../admin/wasm/motor.js';

initSync({ module: await readFile('../admin/wasm/motor_bg.wasm') });

function simularDatos() {
  const solicitud = { producto: 'Equipo', cantidad: 1, precio: 100, estado: 'completada', creado_en: '2026-12-20T10:00:00Z' };
  const tablas = {
    ventas_contactos: [
      { ...solicitud, id: 1, nombre: 'Ana', telefono: '111' },
      { ...solicitud, id: 2, nombre: 'Bea', telefono: '222' },
      { ...solicitud, id: 3, nombre: 'Cris', telefono: '333', estado: 'pendiente' }
    ],
    ventas_realizadas: [
      { id: 102, solicitud_id: '2', nombre_item: 'Equipo', cliente_telefono: '222', cantidad: 5, total: 500, fecha: solicitud.creado_en }
    ],
    productos: [{ id: 15, nombre: 'Equipo', puntos: 7, stock: 10, precio: 999 }],
    garantias: [{ venta_id: '102' }],
    referidos: [{ referido_key: '111', referidor_key: '222', activo: false }]
  };
  window.tablas = tablas;
  window.supabase = {
    createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { email: 'demo@example.invalid' } } } }) },
      from: table => ({
        select: () => ({
          order: async () => ({ data: structuredClone(tablas[table] ?? []), error: window.fallo === table ? { message: 'Simulado' } : null })
        })
      })
    })
  };
  window.Chart = class { destroy() {} };
}

for (const app of [false, true]) {
  test(app ? 'Panel empaquetado con puente Tauri simulado' : 'Panel estático con Rust/WebAssembly', async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: app ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
    page.setDefaultTimeout(6000);
    const errores = [];
    page.on('pageerror', e => errores.push(e.message));
    if (app) {
      await page.exposeFunction('invocar', (nombre, { datos }) => {
        assert.equal(nombre, 'resumen');
        return JSON.parse(resumen(JSON.stringify(datos)));
      });
      await page.addInitScript(() => { window.__TAURI__ = { core: { invoke: window.invocar } }; });
    }
    // Ninguna petición llega a Internet. Se sirve únicamente la interfaz bajo prueba.
    const base = app ? 'dist/' : '../admin/';
    const archivos = new Set(['index.html', 'historial.js', 'wasm/motor.js', 'wasm/motor_bg.wasm', 'vendor.js', 'panel.js', 'styles.css', 'vendor.css']);
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const ruta = url.pathname.slice(1);
      if (url.host !== 'panel.invalid' || !archivos.has(ruta)) return route.abort();
      if (app && ruta.startsWith('wasm/')) return route.abort();
      if (ruta === 'index.html' || ruta === 'panel.js') {
        let body = await readFile(base + ruta, 'utf8');
        body = body.replace(/const ADMIN_EMAILS = .*?;/, "const ADMIN_EMAILS = ['demo@example.invalid'];")
          .replace('const adminSupabase =', '(' + simularDatos.toString() + ')(); const adminSupabase =');
        return route.fulfill({ body, contentType: ruta === 'panel.js' ? 'text/javascript' : 'text/html; charset=utf-8' });
      }
      return route.fulfill({ path: !app && ruta === 'styles.css' ? '../styles.css' : base + ruta, contentType: ruta.endsWith('.wasm') ? 'application/wasm' : undefined });
    });
    await page.goto('https://panel.invalid/index.html');
    await page.click('[data-tab="clientes"]');
    await page.waitForSelector('#clientesTableContainer tbody');
    assert.equal(await page.locator('#clientesTableContainer tbody tr').count(), 2);
    await page.fill('#clientesSearch', 'Ana');
    await page.click('#clientesTableContainer [data-action="ver"]');
    assert.match(await page.innerText('.purchase-list'), /Estimada/);
    assert.doesNotMatch(await page.innerText('.purchase-list'), /Con garantía/);
    await page.click('#closeClienteModalBtn');
    await page.fill('#clientesSearch', '222');
    await page.click('#clientesTableContainer [data-action="ver"]');
    assert.match(await page.innerText('.purchase-list'), /Con garantía/);
    await page.click('#closeClienteModalBtn');
    await page.click('[data-tab="puntos"]');
    await page.locator('#puntosSearch').pressSequentially('Bea');
    const puntos = () => page.locator('#puntosTableContainer tbody tr').first().locator('strong').innerText();
    assert.equal(await puntos(), '35');
    assert.equal(await page.evaluate(() => revisionHistorial), 1);
    await page.evaluate(async () => {
      window.tablas.referidos[0].activo = true;
      await refresh(['referidos']);
    });
    assert.equal(await puntos(), '42');
    await page.click('#puntosTableContainer [data-action="asignar"]');
    assert.equal(await page.locator('#referidorSelect option[value="111"]').count(), 0);
    await page.click('#cancelarReferidorBtn');
    await page.evaluate(async () => {
      window.tablas.ventas_realizadas[0].cantidad = 2;
      await refresh(['ventasReales']);
    });
    assert.equal(await puntos(), '21');
    await page.evaluate(async () => {
      window.fallo = 'ventas_realizadas';
      await refresh(['ventasReales']);
    });
    assert.match(await page.innerText('#puntosTableContainer'), /No se pudieron/);
    assert.deepEqual(errores, []);
  });
}
