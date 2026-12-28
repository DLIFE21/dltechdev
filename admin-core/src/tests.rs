use super::*;

fn solicitud(id: u32, cliente: &str) -> Solicitud {
    Solicitud {
        id: id.to_string(),
        cliente: cliente.into(),
        telefono: cliente.into(),
        producto: "Modelo".into(),
        fecha: id as i64,
        cantidad: 1,
        precio: Some(100_01),
    }
}

fn venta(id: u32, solicitud: Option<u32>, telefono: &str) -> Venta {
    Venta {
        id: id.to_string(),
        solicitud: solicitud.map(|n| n.to_string()),
        telefono: telefono.into(),
        producto: "Modelo".into(),
        cantidad: 5,
        total: 500_03,
    }
}

fn datos() -> Entrada {
    Entrada {
        solicitudes: vec![solicitud(1, "a"), solicitud(2, "b")],
        ventas: vec![venta(102, Some(2), "b")],
        catalogo: vec![Articulo {
            nombre: "Modelo".into(),
            precio: 999_00,
            puntos: 7.0,
        }],
        garantias: HashSet::from(["102".into()]),
        referidos: vec![],
    }
}

#[test]
fn dos_personas_mismo_producto_no_comparten_venta_ni_garantia() {
    let r = calcular(datos()).unwrap();
    let b = &r.clientes[0];
    let a = &r.clientes[1];
    assert_eq!(
        (b.key.as_str(), b.total, b.puntos_total),
        ("b", 500_03, 35.0)
    );
    assert!(b.compras[0].garantia);
    assert_eq!(a.compras[0].venta, None);
    assert!(!a.compras[0].garantia);
    assert_eq!((a.total, a.puntos_total), (100_01, 7.0));
}

#[test]
fn reserva_la_venta_exacta_aunque_cambie_el_telefono() {
    let mut d = datos();
    d.ventas[0].telefono = "a".into();
    d.ventas.push(venta(103, None, "a"));
    assert_eq!(vincular(&d).unwrap(), [Some(1), Some(0)]);
}

#[test]
fn historicas_requieren_telefono_producto_y_correspondencia_unica() {
    let mut d = datos();
    d.ventas = vec![venta(20, None, "a")];
    assert_eq!(vincular(&d).unwrap(), [Some(0), None]);
    d.ventas.push(venta(21, None, "a"));
    assert_eq!(vincular(&d).unwrap(), [None, None]);
    d.ventas.pop();
    d.solicitudes.push(solicitud(3, "a"));
    assert_eq!(vincular(&d).unwrap(), [None, None, None]);
    d.solicitudes.pop();
    d.solicitudes[0].telefono.clear();
    d.ventas[0].telefono.clear();
    assert_eq!(vincular(&d).unwrap(), [None, None]);
}

#[test]
fn dos_ventas_con_un_mismo_enlace_se_consideran_ambiguas() {
    let mut d = datos();
    d.ventas.push(venta(103, Some(2), "b"));
    assert_eq!(vincular(&d).unwrap(), [None, None]);
}

#[test]
fn suma_importes_en_centavos_y_prioriza_el_precio_historico() {
    let mut d = datos();
    d.solicitudes.push(solicitud(3, "b"));
    d.solicitudes[0].precio = None;
    let r = calcular(d).unwrap();
    assert_eq!((r.clientes[0].ultima, r.clientes[0].total), (2, 600_04));
    assert_eq!(r.clientes[1].total, 999_00);
}

#[test]
fn referidos_multinivel_cuentan_cada_compra_una_vez() {
    let mut d = datos();
    d.solicitudes.push(solicitud(3, "c"));
    d.referidos = vec![("a".into(), "b".into()), ("b".into(), "c".into())];
    let r = calcular(d).unwrap();
    assert_eq!(r.ranking, [0]);
    assert_eq!(r.clientes[0].puntos_total, 49.0);
    assert_eq!(r.clientes[0].compras_total, 3);
    assert_eq!(r.clientes[2].raiz, Some(0));
    assert_eq!(r.clientes[1].puntos_propios, 35.0);
}

#[test]
fn ciclos_y_raices_ausentes_conservan_los_saldos_individuales() {
    for destino in ["a", "ausente"] {
        let mut d = datos();
        d.referidos = vec![("a".into(), "b".into()), ("b".into(), destino.into())];
        let r = calcular(d).unwrap();
        assert_eq!(r.ranking, [0, 1]);
        assert!(r
            .clientes
            .iter()
            .all(|c| c.puntos_total == c.puntos_propios && c.raiz.is_none()));
    }
}

#[test]
fn rechaza_ids_duplicados_cantidades_cero_y_desbordamientos() {
    let mut d = datos();
    d.solicitudes.push(solicitud(1, "c"));
    assert!(calcular(d).is_err());
    let mut d = datos();
    d.ventas[0].cantidad = 0;
    assert!(calcular(d).is_err());
    let mut d = datos();
    d.solicitudes[0].precio = Some(u64::MAX);
    d.solicitudes[0].cantidad = 2;
    assert!(calcular(d).is_err());
}

#[test]
fn cadena_larga_sin_recursion() {
    let mut d = datos();
    d.ventas.clear();
    d.solicitudes = (1..=5000).map(|i| solicitud(i, &i.to_string())).collect();
    d.referidos = (2..=5000)
        .map(|i| (i.to_string(), (i - 1).to_string()))
        .collect();
    let r = calcular(d).unwrap();
    assert_eq!(r.ranking, [4999]);
    assert_eq!(r.clientes[4999].compras_total, 5000);
}
