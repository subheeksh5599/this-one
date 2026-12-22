// Moves both framings together, from the bare part out to its surroundings.
const pair = document.getElementById('pair');
const slider = document.getElementById('step-back');
const views = [...pair.querySelectorAll('svg')].map((svg) => ({
  svg,
  near: svg.dataset.near.split(' ').map(Number),
  far: svg.dataset.far.split(' ').map(Number),
  marks: svg.querySelector('.marks'),
}));

function set(amount) {
  for (const { svg, near, far, marks } of views) {
    // Even steps in scale look steady; even steps in width rush the close end.
    const width = near[2] * (far[2] / near[2]) ** amount;
    const t = (width - near[2]) / (far[2] - near[2]);
    svg.setAttribute('viewBox', near.map((v, i) => (v + (far[i] - v) * t).toFixed(1)).join(' '));
    marks.style.opacity = Math.min(1, Math.max(0, (amount - 0.7) / 0.2));
  }
}

let frame;
slider.addEventListener('input', () => {
  cancelAnimationFrame(frame);
  set(slider.value / 100);
});

function play() {
  const started = performance.now();
  const hold = 900;
  const long = 1900;
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - started - hold) / long));
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    slider.value = eased * 100;
    set(eased);
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new IntersectionObserver((entries, observer) => {
    if (!entries[0].isIntersecting) return;
    observer.disconnect();
    slider.value = 0;
    set(0);
    play();
  }, { threshold: 0.45 }).observe(pair);
}
