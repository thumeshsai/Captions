/** Height of the sticky header area; matches scroll-margin-top in Landing.module.css. */
const OFFSET = 124;

/** Keeps one active section id in step with scrolling, clicks and browser history. */
export function createSectionNav(onActive: (id: string) => void) {
  let target: string | null = null; // set while a click or history scroll is in flight
  let retries = 0;
  let idle = 0;

  const sections = () => Array.from(document.querySelectorAll<HTMLElement>("[data-nav]"));
  const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

  const pickFromScroll = () => {
    const all = sections();
    if (all.length === 0) return;
    let current = all[0];
    for (const el of all) if (el.getBoundingClientRect().top <= OFFSET + 24) current = el;
    if (atBottom()) current = all[all.length - 1];
    onActive(current.dataset.nav!);
  };

  const io = new IntersectionObserver(
    () => {
      if (target) return;
      pickFromScroll();
    },
    { root: null, rootMargin: "-20% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
  );

  const observeAll = () => {
    io.disconnect();
    sections().forEach((el) => io.observe(el));
  };

  const scrollTo = (el: HTMLElement, smooth: boolean) => {
    const top = el.getBoundingClientRect().top + window.scrollY - OFFSET;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth && !reduce ? "smooth" : "instant" });
  };

  const settle = () => {
    const el = target ? document.getElementById(target) : null;
    // Lazy sections can change height during the scroll, so correct the landing position.
    if (el && !atBottom() && Math.abs(el.getBoundingClientRect().top - OFFSET) > 4 && retries < 3) {
      retries += 1;
      scrollTo(el, false);
      arm();
      return;
    }
    const reached = target;
    target = null;
    if (reached) onActive(reached);
  };
  function arm() {
    window.clearTimeout(idle);
    idle = window.setTimeout(settle, 200);
  }

  const go = (id: string, { push = true, smooth = true } = {}) => {
    const el = document.getElementById(id);
    if (!el) return false;
    target = id;
    retries = 0;
    onActive(id);
    if (push && window.location.hash !== `#${id}`) window.history.pushState(null, "", `#${id}`);
    scrollTo(el, smooth);
    arm();
    return true;
  };

  const onScroll = () => { if (target) arm(); else pickFromScroll(); };
  const release = () => { if (target) { target = null; window.clearTimeout(idle); pickFromScroll(); } };
  const fromUrl = () => {
    const id = window.location.hash.slice(1) || sections()[0]?.dataset.nav;
    if (!id || !go(id, { push: false, smooth: false })) pickFromScroll();
  };

  const inputs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  inputs.forEach((type) => window.addEventListener(type, release, { passive: true }));
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", pickFromScroll);
  window.addEventListener("popstate", fromUrl);

  observeAll();
  const start = window.requestAnimationFrame(() => {
    if (window.location.hash) fromUrl();
    else pickFromScroll();
  });

  return {
    go,
    destroy() {
      inputs.forEach((type) => window.removeEventListener(type, release));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", pickFromScroll);
      window.removeEventListener("popstate", fromUrl);
      io.disconnect();
      window.clearTimeout(idle);
      window.cancelAnimationFrame(start);
    },
  };
}
