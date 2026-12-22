// Replays the marker strokes when a marked photo first comes into view.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      target.classList.add('draw');
    }
  }, { threshold: 0.5 });
  document.querySelectorAll('.steps .photo').forEach((photo) => seen.observe(photo));
}
