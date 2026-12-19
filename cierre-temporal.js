/* Cierre temporal de compras. No modifica la lógica de la tienda. */
(() => {
  const inicio = Date.parse('2026-12-19T00:00:00-04:00');
  const reapertura = Date.parse('2027-01-12T18:00:00-04:00');
  const ahora = Date.now();
  if (ahora < inicio || ahora >= reapertura) return;

  document.documentElement.classList.add('dlife-en-cierre');

  function mostrarCierre() {
    const capa = document.createElement('div');
    capa.className = 'dlife-cierre-layer';
    capa.innerHTML = `
      <header class="dlife-cierre-header">
        <a class="dlife-cierre-brand" href="index.html" aria-label="DLIFE, ir al inicio">DLIFE<span aria-hidden="true">●</span></a>
        <a class="dlife-cierre-home" href="index.html">Inicio</a>
      </header>
      <main class="dlife-cierre-main" aria-labelledby="dlife-cierre-titulo">
        <div class="dlife-cierre-eyebrow"><span aria-hidden="true"></span> HASTA PRONTO</div>
        <h1 id="dlife-cierre-titulo">Hacemos<br>una pausa.</h1>
        <p class="dlife-cierre-intro">Las compras estarán disponibles nuevamente el</p>
        <div class="dlife-cierre-fecha" aria-label="12 de enero de 2027">
          <strong aria-hidden="true">12</strong>
          <div aria-hidden="true"><b>ENERO</b><span>2027</span></div>
        </div>
        <p class="dlife-cierre-hora">6:00 p. m. · hora de República Dominicana</p>
        <div class="dlife-cierre-contador" aria-hidden="true">
          <div><b data-restante="dias">00</b><span>DÍAS</span></div><i>:</i>
          <div><b data-restante="horas">00</b><span>HORAS</span></div><i>:</i>
          <div><b data-restante="minutos">00</b><span>MIN</span></div><i>:</i>
          <div><b data-restante="segundos">00</b><span>SEG</span></div>
        </div>
        <div class="dlife-cierre-linea"></div>
        <p class="dlife-cierre-ayuda">Durante este período atendemos <strong>garantías activas</strong>. Los titulares del <strong>VIP Priority Pass</strong> pueden coordinar excepciones, sujetas a disponibilidad.</p>
        <div class="dlife-cierre-enlaces">
          <a href="https://wa.me/18292890243?text=Hola%2C%20necesito%20asistencia%20con%20una%20garant%C3%ADa%20activa." target="_blank" rel="noopener noreferrer">Consultar garantía activa</a>
          <a href="https://wa.me/18292890243?text=Hola%2C%20soy%20titular%20de%20un%20VIP%20Priority%20Pass%20y%20deseo%20consultar%20la%20disponibilidad%20durante%20el%20cierre." target="_blank" rel="noopener noreferrer">Atención VIP Priority</a>
        </div>
      </main>
      <footer class="dlife-cierre-footer">DLIFE TECHNOLOGIES <span aria-hidden="true">●</span> REPÚBLICA DOMINICANA</footer>`;
    document.body.appendChild(capa);

    const partes = Object.fromEntries([...capa.querySelectorAll('[data-restante]')].map(el => [el.dataset.restante, el]));
    let temporizador;
    function actualizar() {
      const restante = reapertura - Date.now();
      if (restante <= 0) {
        clearInterval(temporizador);
        document.documentElement.classList.remove('dlife-en-cierre');
        capa.remove();
        window.location.reload();
        return false;
      }
      const totalSegundos = Math.floor(restante / 1000);
      const valores = {
        dias: Math.floor(totalSegundos / 86400),
        horas: Math.floor((totalSegundos % 86400) / 3600),
        minutos: Math.floor((totalSegundos % 3600) / 60),
        segundos: totalSegundos % 60,
      };
      Object.entries(valores).forEach(([nombre, valor]) => { partes[nombre].textContent = String(valor).padStart(2, '0'); });
      return true;
    }
    if (actualizar()) temporizador = setInterval(actualizar, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mostrarCierre, { once: true });
  else mostrarCierre();
})();
