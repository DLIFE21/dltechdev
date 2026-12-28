//! Cálculo local y sin estado. Los índices de salida hacen referencia solo a
//! la misma entrada. Los importes viajan en centavos y las fechas en ms.
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entrada {
    solicitudes: Vec<Solicitud>,
    ventas: Vec<Venta>,
    catalogo: Vec<Articulo>,
    garantias: HashSet<String>,
    referidos: Vec<(String, String)>,
}

#[derive(Deserialize)]
struct Solicitud {
    id: String,
    cliente: String,
    telefono: String,
    producto: String,
    fecha: i64,
    cantidad: u32,
    precio: Option<u64>,
}

#[derive(Deserialize)]
struct Venta {
    id: String,
    solicitud: Option<String>,
    telefono: String,
    producto: String,
    cantidad: u32,
    total: u64,
}

#[derive(Deserialize)]
struct Articulo {
    nombre: String,
    precio: u64,
    puntos: f64,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Resumen {
    clientes: Vec<Cliente>,
    ranking: Vec<usize>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Cliente {
    key: String,
    ultima: usize,
    compras: Vec<Compra>,
    total: u64,
    puntos_propios: f64,
    puntos_total: f64,
    compras_total: usize,
    raiz: Option<usize>,
}

#[derive(Serialize, Debug, PartialEq)]
struct Compra {
    solicitud: usize,
    venta: Option<usize>,
    cantidad: u32,
    total: u64,
    garantia: bool,
}

// Una segunda aparición vuelve ambigua la clave. No depende del orden de la consulta.
fn registrar<K: std::hash::Hash + Eq>(map: &mut HashMap<K, Option<usize>>, key: K, i: usize) {
    map.entry(key).and_modify(|v| *v = None).or_insert(Some(i));
}

fn vincular(datos: &Entrada) -> Result<Vec<Option<usize>>, String> {
    let mut exactas = HashMap::new();
    let mut antiguas = HashMap::new();
    let mut ids = HashSet::new();
    for (i, v) in datos.ventas.iter().enumerate() {
        if v.id.is_empty() || !ids.insert(&v.id) || v.cantidad == 0 {
            return Err("Venta sin identificador único o cantidad válida".into());
        }
        if let Some(id) = &v.solicitud {
            registrar(&mut exactas, id, i);
        } else if !v.telefono.is_empty() && !v.producto.is_empty() {
            registrar(&mut antiguas, (&v.telefono, &v.producto), i);
        }
    }

    ids.clear();
    let mut pendientes = HashMap::new();
    let mut enlaces = vec![None; datos.solicitudes.len()];
    for (i, s) in datos.solicitudes.iter().enumerate() {
        if s.id.is_empty() || !ids.insert(&s.id) || s.cantidad == 0 {
            return Err("Solicitud sin identificador único o cantidad válida".into());
        }
        if let Some(venta) = exactas.get(&s.id) {
            enlaces[i] = *venta;
        } else {
            registrar(&mut pendientes, (&s.telefono, &s.producto), i);
        }
    }

    // Solo se admite el emparejamiento histórico si es unívoco en ambos sentidos.
    for (clave, solicitud) in pendientes {
        if let (Some(i), Some(&Some(j))) = (solicitud, antiguas.get(&clave)) {
            enlaces[i] = Some(j);
        }
    }
    Ok(enlaces)
}

pub fn calcular(datos: Entrada) -> Result<Resumen, String> {
    let enlaces = vincular(&datos)?;
    let mut catalogo = HashMap::new();
    for item in &datos.catalogo {
        catalogo.entry(&item.nombre).or_insert(item);
    }
    let mut grupos = HashMap::new();
    let mut clientes = Vec::new();
    for (i, s) in datos.solicitudes.iter().enumerate() {
        let item = catalogo.get(&s.producto);
        let (cantidad, total, garantia) = if let Some(j) = enlaces[i] {
            let venta = &datos.ventas[j];
            (
                venta.cantidad,
                venta.total,
                datos.garantias.contains(&venta.id),
            )
        } else {
            let precio = s.precio.or_else(|| item.map(|a| a.precio)).unwrap_or(0);
            let total = precio
                .checked_mul(u64::from(s.cantidad))
                .ok_or("Importe fuera de rango")?;
            (s.cantidad, total, false)
        };
        let grupo = *grupos.entry(&s.cliente).or_insert_with(|| {
            clientes.push(Cliente {
                key: s.cliente.clone(),
                ultima: i,
                compras: Vec::new(),
                total: 0,
                puntos_propios: 0.0,
                puntos_total: 0.0,
                compras_total: 0,
                raiz: None,
            });
            clientes.len() - 1
        });
        let cliente = &mut clientes[grupo];
        if s.fecha > datos.solicitudes[cliente.ultima].fecha {
            cliente.ultima = i;
        }
        cliente.compras.push(Compra {
            solicitud: i,
            venta: enlaces[i],
            cantidad,
            total,
            garantia,
        });
        cliente.total = cliente
            .total
            .checked_add(total)
            .filter(|n| *n <= 9_007_199_254_740_991)
            .ok_or("Total fuera del rango exacto del panel")?;
        cliente.puntos_propios += item.map_or(0.0, |a| a.puntos) * f64::from(cantidad);
    }
    clientes.sort_by_key(|c| std::cmp::Reverse(datos.solicitudes[c.ultima].fecha));
    let ranking = clasificar(&mut clientes, datos.referidos);
    Ok(Resumen { clientes, ranking })
}

// Resolver cada cadena una sola vez, sin recursión. Los ciclos y las cadenas
// que terminan fuera del historial no transfieren puntos a otro cliente.
fn clasificar(clientes: &mut [Cliente], referidos: Vec<(String, String)>) -> Vec<usize> {
    let indices: HashMap<_, _> = clientes
        .iter()
        .enumerate()
        .map(|(i, c)| (&c.key, i))
        .collect();
    let mut padres = vec![None; clientes.len()];
    for (hijo, padre) in referidos {
        if let Some(&i) = indices.get(&hijo) {
            padres[i] = indices.get(&padre).copied().or(Some(usize::MAX));
        }
    }
    let mut listos = vec![false; clientes.len()];
    let mut raices = vec![None; clientes.len()];
    for inicio in 0..clientes.len() {
        if listos[inicio] {
            continue;
        }
        let mut camino = Vec::new();
        let mut i = inicio;
        let raiz = loop {
            if i >= clientes.len() {
                break None;
            }
            if listos[i] {
                break raices[i];
            }
            listos[i] = true;
            camino.push(i);
            match padres[i] {
                Some(padre) if padre != i => i = padre,
                _ => break Some(i),
            }
        };
        for nodo in camino {
            raices[nodo] = raiz;
        }
    }

    for c in clientes.iter_mut() {
        c.puntos_total = c.puntos_propios;
        c.compras_total = c.compras.len();
    }
    let mut ranking = Vec::new();
    for (i, raiz) in raices.into_iter().enumerate() {
        if let Some(r) = raiz.filter(|r| *r != i) {
            clientes[i].raiz = Some(r);
            clientes[r].puntos_total += clientes[i].puntos_propios;
            clientes[r].compras_total += clientes[i].compras.len();
        } else {
            ranking.push(i);
        }
    }
    ranking.sort_by(|a, b| {
        clientes[*b]
            .puntos_total
            .total_cmp(&clientes[*a].puntos_total)
    });
    ranking
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn resumen(json: &str) -> Result<String, String> {
    let datos = serde_json::from_str(json).map_err(|_| "Datos de historial inválidos")?;
    serde_json::to_string(&calcular(datos)?).map_err(|_| "Resumen inválido".into())
}

#[cfg(test)]
mod tests;
