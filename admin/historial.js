// Adaptador del panel. Solo envía al motor los campos necesarios para el cálculo.
const Historial = (() => {
  const id = valor => String(valor ?? '').trim();
  const centavos = valor => Math.round(Number(valor ?? 0) * 100);
  const unidades = valor => Number(valor ?? 1);
  const telefono = valor => id(valor).replace(/[\s()+.-]/g, '');
  let modulo;

  async function ejecutar(datos) {
    if (window.__TAURI__?.core) return window.__TAURI__.core.invoke('resumen', { datos });
    modulo ??= import('./wasm/motor.js').then(async motor => {
      await motor.default();
      return motor;
    }).catch(error => { modulo = null; throw error; });
    const motor = await modulo;
    return JSON.parse(motor.resumen(JSON.stringify(datos)));
  }

  async function calcular({ solicitudesVenta, ventasReales, productos, accesorios, garantias, referidos }) {
    const completadas = solicitudesVenta.filter(s => s.estado === 'completada');
    const resultado = await ejecutar({
      solicitudes: completadas.map(s => ({
        id: id(s.id),
        cliente: id(s.telefono || s.email || s.nombre).toLowerCase() || 'solicitud:' + id(s.id),
        telefono: telefono(s.telefono),
        producto: id(s.producto),
        fecha: Date.parse(s.creado_en) || 0,
        precio: s.precio == null ? null : centavos(s.precio),
        cantidad: unidades(s.cantidad)
      })),
      ventas: ventasReales.map(v => ({
        id: id(v.id),
        solicitud: id(v.solicitud_id) || null,
        producto: id(v.nombre_item),
        telefono: telefono(v.cliente_telefono),
        cantidad: unidades(v.cantidad),
        total: centavos(v.total)
      })),
      catalogo: [...productos, ...accesorios].map(p => ({
        nombre: id(p.nombre), precio: centavos(p.precio), puntos: Number(p.puntos ?? 0)
      })),
      garantias: garantias.map(g => id(g.venta_id)).filter(Boolean),
      referidos: referidos.filter(r => r.activo).map(r => [id(r.referido_key), id(r.referidor_key)])
    });

    const clientes = resultado.clientes.map(c => {
      const ultima = completadas[c.ultima];
      const compras = c.compras.map(compra => {
        const s = completadas[compra.solicitud];
        return {
          producto: s.producto, orden: s.orden, fecha: s.creado_en,
          precio: compra.total / 100 / compra.cantidad, cantidad: compra.cantidad,
          tieneGarantia: compra.garantia,
          ventaId: compra.venta == null ? null : ventasReales[compra.venta].id
        };
      });
      return {
        key: c.key, nombre: ultima.nombre, telefono: ultima.telefono, email: ultima.email,
        compras, totalGastado: c.total / 100, ultimaCompra: ultima.creado_en
      };
    });
    const filas = resultado.clientes.map((c, i) => ({
      cliente: clientes[i], puntosPropios: c.puntosPropios, puntosTotal: c.puntosTotal,
      comprasTotal: c.comprasTotal, fusionadoCon: c.raiz == null ? null : clientes[c.raiz].nombre,
      raizKey: c.raiz == null ? null : clientes[c.raiz].key, fusionadosDe: []
    }));
    const fusionados = [];
    resultado.clientes.forEach(({ raiz }, i) => {
      if (raiz == null) return;
      filas[raiz].fusionadosDe.push(clientes[i].nombre);
      fusionados.push(filas[i]);
    });
    return {
      clientes, ranking: resultado.ranking.map(i => filas[i]), fusionados,
      todos: new Map(filas.map(f => [f.cliente.key, f]))
    };
  }

  return { calcular };
})();
