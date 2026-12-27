/**
 * The site's only script. Everything here is an enhancement: every page is
 * complete and readable without it.
 *   - scroll reveals: [data-reveal] rises 24px and fades in once (60ms stagger)
 *   - slideshows: [data-slideshow] crossfades with pause/play (Slideshow.astro)
 *   - header compacts after 40px of scroll
 *   - light parallax on [data-parallax] photos
 *   - the phone menu: a panel under the header (Esc, tap outside, scroll lock)
 *   - the header dropdowns: About Us, Events, Contact ([data-dropdown])
 *   - same-page anchors in the header and menu scroll smoothly below the header
 *   - hides events that have ended ([data-ends]) and keeps "Next meeting" current
 *   - copy-to-clipboard buttons ([data-copy])
 * Under prefers-reduced-motion: reduce, nothing moves and nothing is hidden.
 */

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionOK = () => !reduced.matches;
root.classList.add('motion-ready');

/* ── invisible virtual sun (perpetual daylight clock) ───────────────── */
/* Maps local time into a calm perpetual daylight arc (morning -> midday ->
   golden afternoon, wrapping evening/night gently back through golden/morning
   so the site is always warmly lit). Every shadow, paper sheen, glass rim,
   and water reflection reads from these shared :root coordinates. */

function computeDaylightPhase(): number {
  const d = new Date();
  const hours = d.getHours() + d.getMinutes() / 60;
  // 07:00..19:00 maps 0..1 across daylight; 19:00..07:00 folds smoothly back 1..0
  // so night visitors still get flattering golden-hour/morning light.
  if (hours >= 7 && hours <= 19) return (hours - 7) / 12;
  const nightHours = hours > 19 ? hours - 19 : hours + 5; // 0..12
  return 1 - nightHours / 12;
}

function applySun(phase: number) {
  const t = Math.min(1, Math.max(0, phase));
  // Horizontal sun position across the upper sky: 18% (morning left) -> 82% (afternoon right)
  const sunX = 18 + t * 64;
  // Elevation arc: lower at morning/golden hour, higher at midday
  const elev = Math.sin(t * Math.PI); // 0 at edges, 1 at noon
  const sunY = 20 - elev * 28; // +20% down to -8%
  // Light direction angle (deg): ~125deg morning -> 180deg noon -> ~235deg afternoon
  const angle = 124 + t * 112;
  // Shadow offset cast AWAY from the sun
  const sx = (0.5 - t) * 20; // +10px right in morning, -10px left in afternoon
  const sy = 14 + (1 - elev) * 10; // longer shadows in morning/afternoon
  // Warmth: higher at morning/golden hour, cleaner neutral at noon
  const warmth = 0.25 + (1 - elev) * 0.75;

  root.style.setProperty('--sun-x', `${sunX.toFixed(1)}%`);
  root.style.setProperty('--sun-y', `${sunY.toFixed(1)}%`);
  root.style.setProperty('--sun-angle', `${angle.toFixed(1)}deg`);
  root.style.setProperty('--sun-sx', `${sx.toFixed(1)}px`);
  root.style.setProperty('--sun-sy', `${sy.toFixed(1)}px`);
  root.style.setProperty('--sun-warmth', warmth.toFixed(3));
}

applySun(computeDaylightPhase());
window.setInterval(() => applySun(computeDaylightPhase()), 30000);

// Subtle viewing-angle refraction shift on desktop (like walking past the fountain
// while the sun stays steady in the sky).
if (motionOK() && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let viewTarget = 0;
  let viewCurrent = 0;
  let viewRaf = 0;
  const stepView = () => {
    viewCurrent += (viewTarget - viewCurrent) * 0.08;
    root.style.setProperty('--sun-view-shift', `${viewCurrent.toFixed(2)}deg`);
    if (Math.abs(viewTarget - viewCurrent) > 0.03) {
      viewRaf = requestAnimationFrame(stepView);
    } else {
      viewRaf = 0;
    }
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5; // -0.5..0.5
      viewTarget = nx * 18; // gentle ±9deg viewing-angle prism shift
      if (!viewRaf) viewRaf = requestAnimationFrame(stepView);
    },
    { passive: true },
  );
}

/* ── damped-harmonic spring physics ─────────────────────────────────── */

interface Spring {
  value: number;
  velocity: number;
  target: number;
  stiffness: number;
  damping: number;
  step(dt: number): boolean;
}

function createSpring(initial = 0, stiffness = 170, damping = 22): Spring {
  return {
    value: initial,
    velocity: 0,
    target: initial,
    stiffness,
    damping,
    step(dt: number) {
      const clamped = Math.min(dt, 0.05);
      const force = -this.stiffness * (this.value - this.target);
      const damp = -this.damping * this.velocity;
      this.velocity += (force + damp) * clamped;
      this.value += this.velocity * clamped;
      if (Math.abs(this.velocity) < 0.0008 && Math.abs(this.target - this.value) < 0.0008) {
        this.value = this.target;
        this.velocity = 0;
        return false;
      }
      return true;
    },
  };
}

/* ── scroll reveals ─────────────────────────────────────────────────── */

const STAGGER = 75;

function settle(el: HTMLElement, delay: number) {
  window.setTimeout(() => {
    el.classList.add('is-done');
    el.style.removeProperty('--d');
  }, 920 + delay);
}

function reveal(el: HTMLElement, delay = 0) {
  el.style.setProperty('--d', `${delay}ms`);
  el.classList.add('is-in');
  settle(el, delay);
}

const revealables = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));

if (!motionOK() || !('IntersectionObserver' in window)) {
  revealables.forEach((el) => el.classList.add('is-in', 'is-done'));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      const entering = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
      // Stagger only elements that enter together, in document order.
      entering.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      entering.forEach((el, i) => {
        io.unobserve(el);
        reveal(el, Math.min(i, 8) * STAGGER);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  revealables.forEach((el) => io.observe(el));
}

/* ── header compaction + spring scroll progress + spring parallax ───── */

const header = document.querySelector<HTMLElement>('[data-header]');
const parallax = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]')).map((el) => ({
  el,
  range: Number(el.dataset.parallax) || 36,
  spring: createSpring(0, 120, 20),
}));
const heroRecedeSection = document.querySelector<HTMLElement>('[data-hero-recede]');
const heroRecedeInner = document.querySelector<HTMLElement>('[data-hero-recede-inner]');
const heroRecedeSpring = createSpring(0, 150, 24);

const stories = Array.from(document.querySelectorAll<HTMLElement>('[data-story]')).map((root) => {
  const track = root.querySelector<HTMLElement>('[data-story-track]')!;
  const medias = Array.from(root.querySelectorAll<HTMLElement>('[data-story-media]'));
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-story-card]'));
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-story-dot]'));
  const progressBar = root.querySelector<HTMLElement>('[data-story-progress]');
  const spring = createSpring(0, 145, 23);

  dots.forEach((dot, idx) => {
    dot.addEventListener('click', () => {
      if (medias.length < 2) return;
      const top = track.getBoundingClientRect().top + window.scrollY;
      const headerH = 56;
      const scrollable = Math.max(1, track.offsetHeight - (window.innerHeight - headerH));
      const targetY = top - headerH + (idx / (medias.length - 1)) * scrollable;
      window.scrollTo({ top: targetY, behavior: motionOK() ? 'smooth' : 'auto' });
    });
  });

  return { root, track, medias, cards, dots, progressBar, spring, lastActive: 0 };
});

const stackCards = Array.from(document.querySelectorAll<HTMLElement>('[data-stack-card]')).map((el) => ({
  el,
  spring: createSpring(0, 170, 24),
}));

const scrollProgressSpring = createSpring(0, 160, 24);
let springRaf = 0;
let lastFrame = 0;

function updateScrollTargets() {
  const y = window.scrollY;
  header?.classList.toggle('is-compact', y > 40);
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  scrollProgressSpring.target = Math.min(1, Math.max(0, y / maxScroll));

  if (motionOK()) {
    const vh = window.innerHeight;
    for (const item of parallax) {
      const box = item.el.parentElement!.getBoundingClientRect();
      if (box.bottom < -vh * 0.25 || box.top > vh * 1.25) continue;
      const progress = (vh / 2 - (box.top + box.height / 2)) / vh;
      item.spring.target = progress * item.range;
    }

    if (heroRecedeSection) {
      const h = Math.max(1, heroRecedeSection.offsetHeight);
      heroRecedeSpring.target = Math.min(1, Math.max(0, y / (h * 0.95)));
    }

    const headerH = 56;
    for (const st of stories) {
      const rect = st.track.getBoundingClientRect();
      const scrollable = Math.max(1, st.track.offsetHeight - (vh - headerH));
      st.spring.target = Math.min(1, Math.max(0, (-rect.top + headerH) / scrollable));
    }

    // Mobile sticky card deck: gently tuck cards back as the next card overlaps them
    const isPhone = window.innerWidth < 640;
    for (let i = 0; i < stackCards.length; i++) {
      const cur = stackCards[i];
      const next = stackCards[i + 1];
      if (!isPhone || !next) {
        cur.spring.target = 0;
        continue;
      }
      const curTop = cur.el.getBoundingClientRect().top;
      const nextTop = next.el.getBoundingClientRect().top;
      const overlap = Math.min(1, Math.max(0, 1 - (nextTop - curTop) / Math.max(1, cur.el.offsetHeight * 0.72)));
      cur.spring.target = overlap;
    }

    if (!springRaf) {
      lastFrame = performance.now();
      springRaf = requestAnimationFrame(tickSprings);
    }
  } else {
    header?.style.setProperty('--scroll-p', scrollProgressSpring.target.toFixed(4));
  }
}

function tickSprings(now: number) {
  const dt = Math.max(0.001, (now - lastFrame) / 1000);
  lastFrame = now;
  let active = false;

  if (scrollProgressSpring.step(dt)) active = true;
  header?.style.setProperty('--scroll-p', scrollProgressSpring.value.toFixed(4));

  for (const item of parallax) {
    if (item.spring.step(dt)) active = true;
    item.el.style.transform = `translate3d(0, ${item.spring.value.toFixed(2)}px, 0) scale(1.1)`;
  }

  if (heroRecedeInner) {
    if (heroRecedeSpring.step(dt)) active = true;
    const p = heroRecedeSpring.value;
    const scale = 1 - p * 0.04;
    const ty = p * 22;
    const op = 1 - p * 0.55;
    heroRecedeInner.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    heroRecedeInner.style.opacity = op.toFixed(3);
  }

  for (const st of stories) {
    if (st.spring.step(dt)) active = true;
    const p = st.spring.value;
    const n = st.medias.length;
    if (n < 2) continue;
    const f = p * (n - 1);
    const activeIdx = Math.round(f);

    if (st.progressBar) {
      st.progressBar.style.transform = `scaleX(${p.toFixed(4)})`;
    }

    for (let i = 0; i < n; i++) {
      const d = f - i;
      const absD = Math.abs(d);
      const clampedD = Math.max(-1, Math.min(1, -d));

      const m = st.medias[i];
      const mOp = Math.max(0, Math.min(1, 1 - absD * 1.12));
      const mScale = 1 + clampedD * 0.055;
      m.style.opacity = mOp.toFixed(3);
      m.style.transform = `scale(${mScale.toFixed(4)})`;
      m.style.zIndex = String(Math.round(mOp * 10));

      const c = st.cards[i];
      const cOp = Math.max(0, Math.min(1, 1 - absD * 1.65));
      const cY = clampedD * 26;
      const cBlur = absD > 0.1 ? Math.min(4, (absD - 0.1) * 5) : 0;
      c.style.opacity = cOp.toFixed(3);
      c.style.transform = `translate3d(0, ${cY.toFixed(2)}px, 0)`;
      c.style.filter = cBlur > 0.05 ? `blur(${cBlur.toFixed(2)}px)` : 'none';
      c.style.visibility = cOp > 0.01 ? 'visible' : 'hidden';
      c.style.pointerEvents = absD < 0.4 ? 'auto' : 'none';
      if (i === activeIdx) c.removeAttribute('aria-hidden');
      else c.setAttribute('aria-hidden', 'true');
    }

    if (activeIdx !== st.lastActive) {
      st.lastActive = activeIdx;
      st.dots.forEach((dot, j) => {
        const isCurrent = j === activeIdx;
        dot.classList.toggle('is-active', isCurrent);
        dot.setAttribute('aria-selected', String(isCurrent));
      });
    }
  }

  for (const sc of stackCards) {
    if (sc.spring.step(dt)) active = true;
    if (sc.el.classList.contains('is-done')) {
      const p = sc.spring.value;
      if (p > 0.002) {
        const scale = 1 - p * 0.055;
        const dim = 1 - p * 0.14;
        sc.el.style.transform = `scale(${scale.toFixed(4)})`;
        sc.el.style.filter = `brightness(${dim.toFixed(3)})`;
      } else if (sc.el.style.transform || sc.el.style.filter) {
        sc.el.style.removeProperty('transform');
        sc.el.style.removeProperty('filter');
      }
    }
  }

  if (active && motionOK()) {
    springRaf = requestAnimationFrame(tickSprings);
  } else {
    springRaf = 0;
  }
}

window.addEventListener('scroll', updateScrollTargets, { passive: true });
window.addEventListener('resize', updateScrollTargets, { passive: true });
updateScrollTargets();
reduced.addEventListener('change', () => {
  if (!motionOK()) {
    parallax.forEach((item) => item.el.style.removeProperty('transform'));
    heroRecedeInner?.style.removeProperty('transform');
    heroRecedeInner?.style.removeProperty('opacity');
    stackCards.forEach((sc) => {
      sc.el.style.removeProperty('transform');
      sc.el.style.removeProperty('filter');
    });
    stories.forEach((st) => {
      st.medias.forEach((m) => {
        m.style.removeProperty('opacity');
        m.style.removeProperty('transform');
        m.style.removeProperty('z-index');
      });
      st.cards.forEach((c) => {
        c.style.removeProperty('opacity');
        c.style.removeProperty('transform');
        c.style.removeProperty('filter');
        c.style.removeProperty('visibility');
        c.style.removeProperty('pointer-events');
        c.removeAttribute('aria-hidden');
      });
    });
  }
  revealables.forEach((el) => el.classList.add('is-in', 'is-done'));
});

/* ── tactile press-spring for touch & mouse + subtle magnetic hover ─── */

if (motionOK()) {
  const pressSelector = '.btn, .show__btn, .menu-btn, .card:has(.stretch)';
  document.addEventListener(
    'pointerdown',
    (e) => {
      const target = (e.target as Element | null)?.closest<HTMLElement>(pressSelector);
      if (!target) return;
      target.classList.add('is-pressed');
      const release = () => {
        window.setTimeout(() => target.classList.remove('is-pressed'), 75);
      };
      window.addEventListener('pointerup', release, { once: true });
      window.addEventListener('pointercancel', release, { once: true });
    },
    { passive: true },
  );

  // Subtle magnetic pull on desktop primary buttons (skipped on touch devices).
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll<HTMLElement>('.btn--primary').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        if (btn.classList.contains('is-pressed')) return;
        const rect = btn.getBoundingClientRect();
        const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 4;
        const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 3;
        btn.style.transform = `translate3d(${dx.toFixed(2)}px, ${(dy - 2).toFixed(2)}px, 0)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.removeProperty('transform');
      });
    });

    // Interactive optical sheen, localized prismatic rim, and subtle 3D physical
    // tilt on non-photo cards (photo cards keep a gentler sheen and stay planted).
    document.querySelectorAll<HTMLElement>('.card').forEach((card) => {
      const hasPhoto = Boolean(card.querySelector('.card__media, .hack__flyer, .event__flyer, .meet__media, [data-slideshow]'));
      let rxTarget = 0;
      let ryTarget = 0;
      let rxCur = 0;
      let ryCur = 0;
      let tiltRaf = 0;
      let activeHover = false;

      const stepTilt = () => {
        if (card.classList.contains('is-pressed')) {
          card.style.removeProperty('transform');
          tiltRaf = 0;
          return;
        }
        rxCur += (rxTarget - rxCur) * 0.14;
        ryCur += (ryTarget - ryCur) * 0.14;
        if (activeHover || Math.abs(rxCur) > 0.02 || Math.abs(ryCur) > 0.02) {
          const lift = activeHover ? -4.5 : 0;
          card.style.transform = `perspective(920px) translate3d(0, ${lift}px, 0) rotateX(${rxCur.toFixed(2)}deg) rotateY(${ryCur.toFixed(2)}deg)`;
          tiltRaf = requestAnimationFrame(stepTilt);
        } else {
          card.classList.remove('is-tilting');
          card.style.removeProperty('transform');
          tiltRaf = 0;
        }
      };

      card.addEventListener(
        'pointerdown',
        () => {
          if (!hasPhoto) {
            card.classList.remove('is-tilting');
            card.style.removeProperty('transform');
          }
        },
        { passive: true },
      );

      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mx', `${x.toFixed(1)}px`);
        card.style.setProperty('--my', `${y.toFixed(1)}px`);
        if (!hasPhoto && !card.classList.contains('is-pressed')) {
          activeHover = true;
          card.classList.add('is-tilting');
          // Subtle physical tilt toward the glide direction (±3.6deg max)
          const nx = (x / Math.max(1, rect.width) - 0.5) * 2; // -1..1
          const ny = (y / Math.max(1, rect.height) - 0.5) * 2; // -1..1
          ryTarget = nx * 3.6;
          rxTarget = -ny * 3.6;
          if (!tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
        }
      });
      card.addEventListener('pointerleave', () => {
        card.style.removeProperty('--mx');
        card.style.removeProperty('--my');
        if (!hasPhoto) {
          activeHover = false;
          rxTarget = 0;
          ryTarget = 0;
          card.classList.remove('is-tilting');
          if (!tiltRaf) card.style.removeProperty('transform');
        }
      });
    });
  }
}

/* ── clear liquid-gallium / sunlit lake-top surface ([data-liquid-surface]) ── */
/* Real wave-heightfield normal calculation + specular sun reflection +
   subtle chromatic dispersion on wave crests. Seamless full-bleed, zero fog,
   pauses automatically when scrolled offscreen. */

function initLiquidSurface(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  const W = 192;
  const H = 96;
  canvas.width = W;
  canvas.height = H;
  const img = ctx.createImageData(W, H);
  const data = img.data;

  let visible = false;
  let raf = 0;
  let t = 0;
  let last = performance.now();
  // Single, organic ease-out swell (fast soft entry, gentle wide melt — no bullseye rings)
  let dropX = -100;
  let dropY = -100;
  let dropAge = 99;
  let dropAmp = 0;
  let smoothX = -100;
  let smoothY = -100;

  const section = canvas.closest('section');
  if (section) {
    const triggerSwell = (clientX: number, clientY: number, amp: number) => {
      const r = section.getBoundingClientRect();
      const nx = ((clientX - r.left) / Math.max(1, r.width)) * W;
      const ny = ((clientY - r.top) / Math.max(1, r.height)) * H;
      if (dropAge > 2.2) {
        smoothX = nx;
        smoothY = ny;
      }
      dropX = nx;
      dropY = ny;
      dropAge = 0;
      dropAmp = Math.min(1, Math.max(dropAmp, amp));
    };
    section.addEventListener('pointerdown', (e) => triggerSwell(e.clientX, e.clientY, 0.9), { passive: true });
    section.addEventListener('pointermove', (e) => triggerSwell(e.clientX, e.clientY, 0.55), { passive: true });
  }

  // Smooth liquid surface heightfield (clear liquid gallium / top of calm sunlit lake)
  function height(x: number, y: number, time: number, swRadius: number, swAmp: number): number {
    const nx = x * 0.055;
    const ny = y * 0.095;
    let h =
      Math.sin(nx * 1.15 + time * 0.62 + Math.cos(ny * 0.7 - time * 0.34)) * 0.42 +
      Math.cos(ny * 1.35 - time * 0.54 + Math.sin(nx * 0.85 + time * 0.28)) * 0.34 +
      Math.sin((nx * 0.9 - ny * 0.8) * 1.45 + time * 0.82) * 0.22 +
      Math.cos(nx * 1.6 + ny * 1.1 - time * 0.48) * 0.14;
    if (swAmp > 0.004) {
      const dx = x - smoothX;
      const dy = (y - smoothY) * 1.65;
      const dist = Math.hypot(dx, dy);
      // Single broad Gaussian ring crest (no repetitive concentric circles)
      const delta = dist - swRadius;
      const width = 10 + swRadius * 0.28;
      h += Math.exp(-(delta * delta) / (2 * width * width)) * 0.42 * swAmp;
    }
    return h;
  }

  function drawFrame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (motionOK()) {
      t += dt;
      dropAge += dt;
      smoothX += (dropX - smoothX) * Math.min(1, dt * 7);
      smoothY += (dropY - smoothY) * Math.min(1, dt * 7);
    }

    // Expo ease-out expansion: fast gentle response, lands softly & melts into the lake
    const life = Math.min(1, dropAge / 2.2);
    const easedExpand = 1 - Math.pow(1 - life, 3);
    const swRadius = 4 + easedExpand * 38;
    // Smooth attack (first 120ms) + long gentle decay
    const attack = Math.min(1, dropAge / 0.12);
    const decay = Math.pow(1 - life, 2.2);
    const swAmp = dropAge < 2.2 ? dropAmp * attack * decay : 0;

    // Read current invisible sun position (0..1)
    const phase = computeDaylightPhase();
    // Light vector from the upper sky across the liquid surface
    const lx = (phase - 0.5) * 1.4;
    const ly = -0.72;
    const lz = 1.05;
    const lLen = Math.hypot(lx, ly, lz);
    const Lx = lx / lLen;
    const Ly = ly / lLen;
    const Lz = lz / lLen;

    // Half-vector (view from directly above: V = (0, 0, 1))
    const hx = Lx;
    const hy = Ly;
    const hz = Lz + 1;
    const hLen = Math.hypot(hx, hy, hz);
    const Hx = hx / hLen;
    const Hy = hy / hLen;
    const Hz = hz / hLen;

    let p = 0;
    for (let y = 0; y < H; y++) {
      // Gentle vignette at very bottom so it melts effortlessly into the footer
      const yNorm = y / H;
      const bottomFade = yNorm > 0.72 ? Math.max(0, 1 - (yNorm - 0.72) / 0.28) : 1;
      for (let x = 0; x < W; x++) {
        const h0 = height(x, y, t, swRadius, swAmp);
        const hx1 = height(x + 1, y, t, swRadius, swAmp);
        const hy1 = height(x, y + 1, t, swRadius, swAmp);

        // Surface normal (liquid gallium smoothness)
        const sx = (h0 - hx1) * 1.65;
        const sy = (h0 - hy1) * 1.65;
        const inv = 1 / Math.hypot(sx, sy, 1);
        const nx = sx * inv;
        const ny = sy * inv;
        const nz = inv;

        // Diffuse + crisp liquid-metal specular + Fresnel grazing sheen
        const ndotl = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
        const ndoth = Math.max(0, nx * Hx + ny * Hy + nz * Hz);
        const broadSpec = Math.pow(ndoth, 5);
        const tightSpec = Math.pow(ndoth, 22);
        const fresnel = Math.pow(1 - nz, 2.2);

        // Chromatic dispersion along the wave slope (subtle fountain-mist prism on liquid crests)
        const disp = (nx * 0.7 - ny * 0.5) * 0.45;
        const prismR = Math.max(0, Math.min(1, broadSpec * (0.9 + disp * 0.9)));
        const prismG = Math.max(0, Math.min(1, broadSpec * (0.92 + Math.abs(disp) * 0.35)));
        const prismB = Math.max(0, Math.min(1, broadSpec * (0.96 - disp * 0.95)));

        // Deep obsidian-mercury base (#0b0c0f) + liquid silver-champagne ridges + delicate prism
        const base = 11 + ndotl * 12;
        const silver = tightSpec * 108 + fresnel * 34;

        const r = Math.min(255, base + (prismR * 52 + silver * 0.98) * bottomFade);
        const g = Math.min(255, base + 1 + (prismG * 56 + silver * 0.99) * bottomFade);
        const b = Math.min(255, base + 3 + (prismB * 64 + silver * 1.04) * bottomFade);

        data[p++] = r;
        data[p++] = g;
        data[p++] = b;
        data[p++] = 255;
      }
    }

    ctx!.putImageData(img, 0, 0);
    if (visible && !document.hidden && motionOK()) {
      raf = requestAnimationFrame(drawFrame);
    } else {
      raf = 0;
    }
  }

  // Draw one initial calm frame immediately
  drawFrame(performance.now());

  const syncLoop = () => {
    if (visible && !document.hidden && motionOK() && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(drawFrame);
    }
  };
  document.addEventListener('visibilitychange', syncLoop);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        syncLoop();
      },
      { threshold: 0.01 },
    ).observe(canvas);
  }
}

document.querySelectorAll<HTMLCanvasElement>('[data-liquid-surface]').forEach(initLiquidSurface);

/* ── phone menu (a panel under the header) ──────────────────────────── */
/* The menu button toggles the panel; the page stays in view, dimmed and
   still. Esc closes it and returns focus to the button; a tap outside, a
   link, tabbing out or a resize up to desktop also close it. */

const menu = document.querySelector<HTMLElement>('[data-menu]');
const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const scrim = document.querySelector<HTMLElement>('[data-menu-scrim]');
const menuIsOpen = () => root.classList.contains('menu-open');

function openMenu() {
  if (!menu || menuIsOpen()) return;
  root.classList.add('menu-open');
  root.style.overflow = 'hidden';
  menuBtn?.setAttribute('aria-expanded', 'true');
}

function closeMenu(returnFocus = false) {
  if (!menuIsOpen()) return;
  root.classList.remove('menu-open');
  root.style.removeProperty('overflow');
  menuBtn?.setAttribute('aria-expanded', 'false');
  if (returnFocus) menuBtn?.focus();
}

menuBtn?.addEventListener('click', () => (menuIsOpen() ? closeMenu() : openMenu()));
scrim?.addEventListener('click', () => closeMenu());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuIsOpen()) {
    e.preventDefault();
    closeMenu(true);
  }
});
menu?.addEventListener('focusout', (e) => {
  const next = e.relatedTarget as Node | null;
  if (next && next !== menuBtn && !menu.contains(next)) closeMenu();
});
menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => closeMenu()));
window.matchMedia('(min-width: 900px)').addEventListener('change', (e) => e.matches && closeMenu());
// Going back to a cached page: start closed.
window.addEventListener('pageshow', () => closeMenu());

/* ── events that have ended disappear, "Next meeting" stays current ── */

const now = Date.now();
document.querySelectorAll<HTMLElement>('[data-ends]').forEach((el) => {
  if (Date.parse(el.dataset.ends!) < now) el.hidden = true;
});
document.querySelectorAll<HTMLElement>('[data-event-list]').forEach((list) => {
  const left = list.querySelectorAll('[data-ends]:not([hidden])').length;
  const empty = list.parentElement?.querySelector<HTMLElement>('[data-event-empty]');
  if (!left) {
    list.hidden = true;
    if (empty) empty.hidden = false;
  }
});

type NextEvent = { title: string; date: string; time: string; place: string; link?: string; endsAt: string };

document.querySelectorAll<HTMLElement>('[data-next-meeting]').forEach((strip) => {
  let list: NextEvent[] = [];
  try {
    list = JSON.parse(strip.dataset.nextMeeting || '[]');
  } catch {
    return;
  }
  const current = list.find((e) => Date.parse(e.endsAt) >= now);
  const set = (key: string, value: string) => {
    const el = strip.querySelector<HTMLElement>(`[data-field="${key}"]`);
    if (el) el.textContent = value;
  };
  if (!current) {
    strip.querySelector<HTMLElement>('[data-next-filled]')?.setAttribute('hidden', '');
    strip.querySelector<HTMLElement>('[data-next-empty]')?.removeAttribute('hidden');
    return;
  }
  if (current === list[0]) return;
  set('title', current.title);
  set('date', current.date);
  set('time', current.time);
  set('place', current.place);
  const a = strip.querySelector<HTMLAnchorElement>('[data-field="link"]');
  if (a && current.link) a.href = current.link;
});

/* ── copy to clipboard ──────────────────────────────────────────────── */

document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
  if (!navigator.clipboard) return;
  btn.hidden = false;
  const label = btn.querySelector<HTMLElement>('[data-copy-label]');
  const original = label?.textContent ?? '';
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy!);
      if (label) label.textContent = btn.dataset.copied || original;
      window.setTimeout(() => label && (label.textContent = original), 2000);
    } catch {
      /* clipboard blocked: the mailto link next to the button still works */
    }
  });
});

/* ── slideshows ([data-slideshow], see Slideshow.astro) ─────────────── */

const pad2 = (n: number) => String(n).padStart(2, '0');

function initSlideshow(root: HTMLElement) {
  const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-slide]'));
  const toggle = root.querySelector<HTMLButtonElement>('[data-show-toggle]');
  const counter = root.querySelector<HTMLElement>('[data-show-current]');
  const frame = root.querySelector<HTMLElement>('[data-show-frame]');
  const progressBar = root.querySelector<HTMLElement>('[data-show-progress]');
  if (slides.length < 2 || !toggle) return;
  const interval = Number(root.dataset.interval) || 4000;
  let index = 0;
  let seq = 0;
  let userPaused = !motionOK(); // reduced motion: never auto-advance on its own
  let hovering = false;
  let focused = false;
  let onscreen = false;
  let timer = 0;

  const load = (i: number) => slides[i].classList.add('is-loaded');
  const restartProgress = (run: boolean) => {
    if (!progressBar) return;
    progressBar.style.transition = 'none';
    progressBar.style.transform = 'scaleX(0)';
    if (!run || !motionOK()) return;
    void progressBar.offsetWidth;
    progressBar.style.transition = `transform ${interval}ms cubic-bezier(0.35, 0, 0.25, 1)`;
    progressBar.style.transform = 'scaleX(1)';
  };
  const render = () => {
    root.toggleAttribute('data-paused', userPaused);
    toggle.setAttribute('aria-label', (userPaused ? toggle.dataset.labelPlay : toggle.dataset.labelPause) || '');
    // Announce slide changes only while the user is in control.
    frame?.setAttribute('aria-live', userPaused ? 'polite' : 'off');
  };

  function go(target: number, dir?: 'next' | 'prev') {
    const i = (target + slides.length) % slides.length;
    if (i === index) return;
    root.dataset.dir = dir ?? (target > index ? 'next' : 'prev');
    const mine = ++seq;
    load(i);
    const img = slides[i].querySelector('img');
    const ready = img && !img.complete ? Promise.race([img.decode().catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    ready.then(() =>
      requestAnimationFrame(() => {
        if (mine !== seq) return;
        slides.forEach((s, j) => {
          s.classList.toggle('is-active', j === i);
          if (j === i) s.removeAttribute('aria-hidden');
          else s.setAttribute('aria-hidden', 'true');
        });
        index = i;
        if (counter) counter.textContent = pad2(i + 1);
        load((i + 1) % slides.length); // fetch the next photo before it is needed
      }),
    );
  }

  const playing = () => !userPaused && !hovering && !focused && onscreen && !document.hidden;
  function schedule() {
    window.clearTimeout(timer);
    const run = playing();
    restartProgress(run);
    if (run) timer = window.setTimeout(() => (go(index + 1, 'next'), schedule()), interval);
  }

  toggle.addEventListener('click', () => {
    userPaused = !userPaused;
    render();
    schedule();
  });
  root.querySelector('[data-show-prev]')?.addEventListener('click', () => (go(index - 1, 'prev'), schedule()));
  root.querySelector('[data-show-next]')?.addEventListener('click', () => (go(index + 1, 'next'), schedule()));

  // Touch swipe with real-time rubber-band drag + spring snap-back.
  if (frame && motionOK()) {
    let startX = 0;
    let startY = 0;
    let dragging = false;
    let dx = 0;

    frame.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        dx = 0;
        dragging = true;
        frame.style.transition = 'none';
      },
      { passive: true },
    );
    frame.addEventListener(
      'touchmove',
      (e) => {
        if (!dragging || e.touches.length !== 1) return;
        const mx = e.touches[0].clientX - startX;
        const my = e.touches[0].clientY - startY;
        if (Math.abs(my) > Math.abs(mx) && Math.abs(dx) < 8) {
          dragging = false;
          return;
        }
        dx = mx;
        // Soft rubber-band resistance
        const damped = Math.sign(dx) * Math.min(48, Math.pow(Math.abs(dx), 0.82));
        frame.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
      },
      { passive: true },
    );
    const finishSwipe = () => {
      if (!dragging) return;
      dragging = false;
      frame.style.transition = 'transform 0.56s var(--spring-snappy)';
      frame.style.transform = 'translate3d(0, 0, 0)';
      if (Math.abs(dx) > 42) {
        go(index + (dx < 0 ? 1 : -1), dx < 0 ? 'next' : 'prev');
        schedule();
      }
      dx = 0;
    };
    frame.addEventListener('touchend', finishSwipe, { passive: true });
    frame.addEventListener('touchcancel', finishSwipe, { passive: true });
  }
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      go(index + (e.key === 'ArrowRight' ? 1 : -1));
      schedule();
    }
  });
  root.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') (hovering = true), schedule();
  });
  root.addEventListener('pointerleave', () => ((hovering = false), schedule()));
  root.addEventListener('focusin', () => ((focused = true), schedule()));
  root.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget as Node)) (focused = false), schedule();
  });
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', () => {
    if (reduced.matches) (userPaused = true), render(), schedule();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        onscreen = entry.isIntersecting;
        if (onscreen) load(1); // the second photo loads once the slideshow is in view
        schedule();
      },
      { threshold: 0.25 },
    ).observe(root);
  } else {
    onscreen = true;
    load(1);
  }
  render();
  schedule();
}

document.querySelectorAll<HTMLElement>('[data-slideshow]').forEach(initSlideshow);

/* ── header dropdowns ([data-dropdown], the About Us menu) ──────────── */
/* Opens on hover (mouse only, 100 ms in, 250 ms out), on click or tap, and
   by keyboard. Enter, Space or ArrowDown open it and focus the first item;
   arrows move between items; Esc closes and returns focus to the trigger;
   Tab out or a click outside closes it. */

/** Every dropdown's close function: opening one closes the others. */
const dropdownClosers = new Set<() => void>();

function initDropdown(root: HTMLElement) {
  const trigger = root.querySelector<HTMLButtonElement>('[data-dropdown-trigger]');
  const items = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-dropdown-item]'));
  if (!trigger || !items.length) return;
  let open = false;
  let pinned = false; // opened by click, tap or keyboard: stays open when the pointer leaves
  let openTimer = 0;
  let closeTimer = 0;
  let skipClick = false;

  const setOpen = (next: boolean) => {
    if (next) dropdownClosers.forEach((close) => close !== closeThis && close());
    open = next;
    if (!next) pinned = false;
    root.classList.toggle('is-open', next);
    trigger.setAttribute('aria-expanded', String(next));
  };
  const clearTimers = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
  };
  const closeThis = () => {
    clearTimers();
    if (open) setOpen(false);
  };
  dropdownClosers.add(closeThis);
  const focusItem = (i: number) => items[(i + items.length) % items.length].focus();

  root.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimers();
    if (!open) openTimer = window.setTimeout(() => setOpen(true), 100);
  });
  root.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimers();
    if (open && !pinned) closeTimer = window.setTimeout(() => setOpen(false), 250);
  });

  trigger.addEventListener('click', () => {
    if (skipClick) {
      skipClick = false;
      return;
    }
    clearTimers();
    if (open && !pinned) pinned = true; // hover opened it; a click keeps it open
    else if (open) setOpen(false);
    else {
      setOpen(true);
      pinned = true;
    }
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      skipClick = e.key === ' ' || e.key === 'Enter';
      clearTimers();
      setOpen(true);
      pinned = true;
      focusItem(e.key === 'ArrowUp' ? -1 : 0);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  });
  trigger.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') window.setTimeout(() => (skipClick = false), 0);
  });

  root.addEventListener('keydown', (e) => {
    if (e.target === trigger) return; // the trigger's own keys are handled above
    const i = items.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    if (e.key === 'ArrowDown') (e.preventDefault(), focusItem(i + 1));
    else if (e.key === 'ArrowUp') (e.preventDefault(), focusItem(i - 1));
    else if (e.key === 'Home') (e.preventDefault(), focusItem(0));
    else if (e.key === 'End') (e.preventDefault(), focusItem(-1));
    else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      trigger.focus();
    }
  });

  // Tab out of the menu, or click anywhere else: close.
  root.addEventListener('focusout', (e) => {
    if (open && !root.contains(e.relatedTarget as Node)) setOpen(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (open && !root.contains(e.target as Node)) setOpen(false);
  });
  // Going back to a cached page: start closed.
  window.addEventListener('pageshow', () => setOpen(false));
}

document.querySelectorAll<HTMLElement>('[data-dropdown]').forEach(initDropdown);

/* ── same-page anchors in the header and the phone menu ─────────────── */
/* A link to a section of the page you are on closes the open menu and
   scrolls there smoothly (instantly under reduced motion). The target lands
   below the fixed header (scroll-padding-top + scroll-margin-top in CSS),
   and focus moves to it so keyboard users continue from there. */

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href*="#"]');
  if (!link || !link.closest('[data-header], [data-menu]')) return;
  const url = new URL(link.href, location.href);
  if (url.pathname !== location.pathname || url.hash.length < 2) return;
  const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
  if (!target) return;
  e.preventDefault();
  dropdownClosers.forEach((close) => close());
  closeMenu();
  if (location.hash !== url.hash) history.pushState(null, '', url.hash);
  requestAnimationFrame(() => {
    target.scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: 'start' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
});
