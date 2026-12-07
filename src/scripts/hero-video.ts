const video = document.querySelector<HTMLVideoElement>('.hero-video');
const videoSource = video?.dataset.src;

if (video && videoSource) {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  let inView = false;
  let failed = false;

  const syncPlayback = () => {
    const usePoster = motionPreference.matches || document.documentElement.dataset.motion === 'off' || connection?.saveData;

    if (usePoster) video.removeAttribute('data-visible');
    if (!inView || document.hidden || usePoster || failed) {
      video.pause();
      return;
    }

    if (!video.hasAttribute('src')) video.src = videoSource;
    if (video.paused) void video.play().catch(() => {});
  };

  video.muted = true;
  video.addEventListener('playing', () => video.setAttribute('data-visible', ''));
  video.addEventListener('error', () => {
    failed = true;
    video.removeAttribute('data-visible');
  });
  motionPreference.addEventListener('change', syncPlayback);
  window.addEventListener('propelup:motion', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .12;
      syncPlayback();
    }, { threshold: .12 });
    observer.observe(video);
  } else {
    inView = true;
    syncPlayback();
  }
}
