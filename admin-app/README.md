# DLIFE Admin para Windows y Android

Esta primera migración conserva la interfaz del panel y sus conexiones a Supabase. El comando local `resumen` procesa en memoria el historial, las ventas y los referidos con `admin-core`. La confirmación de ventas, los cambios de stock, las facturas y la autenticación siguen en el panel existente. Para utilizar el panel con datos de la tienda se necesita conexión. No se ha creado una copia local de la base de datos.

El panel web carga el mismo cálculo desde `admin/wasm` al iniciar sesión. Se incluyen los dos archivos generados para que GitHub Pages pueda servirlos directamente. Hay que abrir el sitio por HTTP o HTTPS. Las aplicaciones instalables solo empaquetan el panel y sus dependencias locales. La interfaz no necesita acceder a los CDN dentro de la aplicación.

## Reglas del historial

- Solo se procesan solicitudes completadas. La clave de agrupación conserva la prioridad de teléfono, correo y nombre.
- Una venta con `solicitud_id` queda reservada para esa solicitud. Si hay varias ventas para el mismo identificador, se deja sin asignar. Una venta antigua sin vínculo requiere un único par de producto y teléfono coincidente en ambas direcciones.
- La cantidad y el total históricos prevalecen. En una compra sin vínculo se muestra una estimación con la cantidad de la solicitud y su precio, o el del catálogo si falta. Si faltan ambos, se contabiliza cero. La garantía se identifica por `venta_id`. Al eliminar una venta solo se reabre una solicitud con vínculo explícito.
- Los puntos se calculan con las unidades de cada compra completada y los puntos vigentes del catálogo, incluidas las cantidades estimadas. Las cadenas de referidos suman cada compra una vez. Un ciclo o una cadena sin destinatario válido conserva los saldos individuales.
- El resultado se renueva al recargar ventas, solicitudes, garantías, productos, accesorios o referidos. Los buscadores filtran ese resultado, sin recalcular el historial. Si una consulta falla, el panel indica que el resumen no está disponible. Sigue sujeto al límite de filas de las consultas actuales de Supabase.

## Preparación en Windows

Usa Node.js 24, Rust estable y los [requisitos de Tauri para Windows y Android](https://v2.tauri.app/start/prerequisites/). Desde esta carpeta instala las dependencias y verifica el panel con datos ficticios.

```powershell
npm ci
npm run build
cargo test --locked --manifest-path ../admin-core/Cargo.toml
npx playwright-core install chromium --only-shell
npm test
```

Las pruebas de Chromium interceptan las solicitudes, ejecutan el WebAssembly real y simulan el puente nativo. Para usar un Chromium ya instalado se puede indicar la ruta mediante la variable `CHROMIUM_PATH`. Verifica también en equipo físico el inicio de sesión, la navegación, los adjuntos, la descarga de facturas y el cierre de sesión antes de distribuir una versión. Las operaciones realizadas en la aplicación fuera de las pruebas usan el proyecto Supabase configurado en el panel.

### Windows x64

```powershell
npm run tauri -- build --bundles nsis
```

El instalador queda en `src-tauri/target/release/bundle/nsis/`. Para desarrollo usa `npm run tauri -- dev`.

### Android ARM64

Con JDK, SDK y NDK configurados, genera el proyecto local de Android una vez. El árbol de Gradle en `src-tauri/gen` es generado y se excluye de Git.

```powershell
rustup target add aarch64-linux-android
npm run tauri -- android init --ci --skip-targets-install
npm run tauri -- android build --debug --apk --target aarch64
```

El APK de depuración queda en `src-tauri/gen/android/app/build/outputs/apk/`. La distribución oficial requiere firma de lanzamiento.

### Regenerar la versión web

Desde `admin-core`, tras modificar el motor, actualiza juntos el módulo binario y el adaptador generado. La versión de la herramienta debe coincidir con la fijada en Cargo.toml.

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
cargo build --locked --release --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/dlife_admin_core.wasm --target web --no-typescript --out-dir ../admin/wasm --out-name motor
```

## Medición de desarrollo

Se comparó la lógica anterior de `d0ca466` con el adaptador y WebAssembly en Node.js 24. Se usaron 5,000 solicitudes completadas con ventas vinculadas, 1,250 clientes, 70 artículos y 250 referidos activos. Se comprobó que el ranking coincidiera. Cada fila muestra la mediana de 11 repeticiones tras cuatro de calentamiento.

| Operación | JavaScript anterior | Rust en WebAssembly e interfaz JS |
| --- | ---: | ---: |
| Calcular una vez | 20.20 ms | 33.22 ms |
| Buscar diez caracteres, incluido el cálculo | 215.14 ms | 28.43 ms |
| Filtrar diez veces con el resultado disponible | — | 0.48 ms |

La ventaja en la búsqueda proviene de reutilizar el resumen. El primer cálculo incluye la preparación y conversión de datos y fue más lento. Las mediciones excluyen red, carga del binario, dibujado de las tablas y el puente nativo. Los tiempos pueden variar según el equipo.
