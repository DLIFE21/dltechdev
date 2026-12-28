use dlife_admin_core::{calcular, Entrada, Resumen};

#[tauri::command]
async fn resumen(datos: Entrada) -> Result<Resumen, String> {
    tauri::async_runtime::spawn_blocking(move || calcular(datos))
        .await
        .map_err(|_| "No se pudo calcular el historial".to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![resumen])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar DLIFE Admin");
}
