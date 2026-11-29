(() => {
  const loader = document.getElementById('startup-loader');
  if (typeof loader.showModal !== 'function') return;

  const track = loader.querySelector('.startup-track');
  const fill = loader.querySelector('.startup-fill');
  const percent = loader.querySelector('.startup-percent');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  loader.addEventListener('cancel', event => event.preventDefault());
  loader.showModal();

  const start = performance.now();
  let lastValue = 0;
  function update(now) {
    const elapsed = now - start;
    const fraction = Math.min(1, elapsed / 3100);
    const value = Math.floor(100 * (1 - (1 - fraction) ** 1.35));
    if (value !== lastValue) {
      fill.style.transform = 'scaleX(' + value / 100 + ')';
      track.setAttribute('aria-valuenow', String(value));
      percent.textContent = value + '%';
      lastValue = value;
    }

    if (elapsed >= 3280) {
      loader.classList.add('is-leaving');
      if (reducedMotion.matches || elapsed >= 3750) {
        loader.close();
        loader.remove();
        return;
      }
    }
    requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
})();
