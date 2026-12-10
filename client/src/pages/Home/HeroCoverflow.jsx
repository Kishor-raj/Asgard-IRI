import { useState, useEffect, useRef, useCallback, useMemo } from 'react';

const DURATION = 5600;

const DEFAULT_SLIDES = [
  {
    kicker: 'Pillar 01 · Research',
    title: 'Frontier Research Labs',
    img: 'https://picsum.photos/seed/asgard-lab/1200/800',
    alt: 'Researchers working in an ASGARD frontier science laboratory',
    g1: 'rgba(64,140,201,.28)',
    g2: '#0e2438',
    priority: 'high',
  },
  {
    kicker: 'Pillar 02 · Community',
    title: 'Global Academic Summits',
    img: 'https://picsum.photos/seed/asgard-summit/1200/800',
    alt: 'Keynote stage at a global academic summit',
    g1: 'rgba(224,176,84,.22)',
    g2: '#231a0a',
  },
  {
    kicker: 'Pillar 03 · Publishing',
    title: 'Open-Access Journals & Monographs',
    img: 'https://picsum.photos/seed/asgard-journal/1200/800',
    alt: 'Open-access journals and monographs published by ASGARD',
    g1: 'rgba(120,88,201,.24)',
    g2: '#161028',
  },
  {
    kicker: 'Pillar 04 · Technology',
    title: 'AI & Emerging Tech Lab',
    img: 'https://picsum.photos/seed/asgard-ai/1200/800',
    alt: 'Robotics and AI prototypes at the AI and Emerging Tech Lab',
    g1: 'rgba(64,201,178,.22)',
    g2: '#0a2320',
  },
  {
    kicker: 'Pillar 05 · Education',
    title: 'ASGARD Academy & Fellowships',
    img: 'https://picsum.photos/seed/asgard-academy/1200/800',
    alt: 'Scholars and fellows of the ASGARD Academy cohort',
    g1: 'rgba(201,64,110,.2)',
    g2: '#2a0e1a',
  },
];

function getCfClass(d) {
  if (d === 0) return 'cf-0';
  if (d === -1) return 'cf-m1';
  if (d === 1) return 'cf-p1';
  if (d <= -2) return 'cf-m2';
  return 'cf-p2';
}

function pad(x) {
  return String(x).padStart(2, '0');
}

export default function HeroCoverflow({ slides: customSlides = [] }) {
  const activeSlides = useMemo(() => {
    if (Array.isArray(customSlides) && customSlides.length > 0) {
      return customSlides.map((s, idx) => ({
        id: s.id,
        kicker: s.kicker || '',
        title: s.title,
        img: s.image_url || s.img,
        alt: s.alt_text || s.alt || s.title,
        g1: s.gradient_g1 || 'rgba(64,140,201,.28)',
        g2: s.gradient_g2 || '#0e2438',
        priority: idx === 0 ? 'high' : undefined,
      }));
    }
    return DEFAULT_SLIDES;
  }, [customSlides]);

  const n = activeSlides.length;
  const [cur, setCur] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [deadSlides, setDeadSlides] = useState({});
  const [reducedMotion, setReducedMotion] = useState(false);

  const barRef = useRef(null);
  const elapsedRef = useRef(0);
  const lastTsRef = useRef(null);
  const hoverPauseRef = useRef(false);
  const focusPauseRef = useRef(false);
  const userPausedRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0, swiping: false });

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  useEffect(() => {
    setDeadSlides({});
    setCur((prev) => (prev >= n ? 0 : prev));
  }, [activeSlides, n]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const posOf = useCallback(
    (i) => {
      if (n <= 1) return 0;
      let d = (((i - cur) % n) + n) % n;
      if (d > n / 2) d -= n;
      return d;
    },
    [cur, n]
  );

  const goTo = useCallback(
    (idx) => {
      if (n <= 1) return;
      const normalized = ((idx % n) + n) % n;
      setCur((prev) => {
        if (prev === normalized) return prev;
        elapsedRef.current = 0;
        if (barRef.current) barRef.current.style.width = '0%';
        return normalized;
      });
    },
    [n]
  );

  const next = useCallback(() => {
    if (n <= 1) return;
    setCur((prev) => {
      elapsedRef.current = 0;
      if (barRef.current) barRef.current.style.width = '0%';
      return (prev + 1) % n;
    });
  }, [n]);

  const prev = useCallback(() => {
    if (n <= 1) return;
    setCur((prevIdx) => {
      elapsedRef.current = 0;
      if (barRef.current) barRef.current.style.width = '0%';
      return (prevIdx - 1 + n) % n;
    });
  }, [n]);

  useEffect(() => {
    if (reducedMotion || n <= 1) return undefined;
    let rafId;

    const tick = (ts) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = ts - lastTsRef.current;
      lastTsRef.current = ts;

      const paused =
        userPausedRef.current ||
        hoverPauseRef.current ||
        focusPauseRef.current ||
        document.hidden;

      if (!paused) {
        elapsedRef.current += Math.min(dt, 100);
        if (elapsedRef.current >= DURATION) {
          elapsedRef.current = 0;
          setCur((c) => (c + 1) % n);
        }
        if (barRef.current) {
          barRef.current.style.width = `${Math.min((elapsedRef.current / DURATION) * 100, 100)}%`;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion, n]);

  const handleSliderKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      next();
      e.preventDefault();
    } else if (e.key === 'ArrowLeft') {
      prev();
      e.preventDefault();
    }
  };

  const handlePointerDown = (e) => {
    pointerRef.current = { x: e.clientX, y: e.clientY, swiping: true };
  };

  const handlePointerUp = (e) => {
    if (!pointerRef.current.swiping) return;
    pointerRef.current.swiping = false;
    const dx = e.clientX - pointerRef.current.x;
    const dy = e.clientY - pointerRef.current.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
    }
  };

  return (
    <div
      className="asgard-hero-media"
      onPointerEnter={() => {
        hoverPauseRef.current = true;
      }}
      onPointerLeave={() => {
        hoverPauseRef.current = false;
      }}
      onFocus={() => {
        focusPauseRef.current = true;
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          focusPauseRef.current = false;
        }
      }}
    >
      <div className="asgard-slider-wrap">
        <div
          className="asgard-slider"
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Highlights of ASGARD programmes"
          onKeyDown={handleSliderKeyDown}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        >
          {!reducedMotion && n > 1 && (
            <div className="asgard-progress" aria-hidden="true">
              <span ref={barRef} />
            </div>
          )}
          <div className="asgard-badge">Fellowships · 30 Research Areas</div>

          {activeSlides.map((slide, i) => {
            const d = posOf(i);
            const cfCls = getCfClass(d);
            const slideKey = slide.id ? `slide-${slide.id}` : `default-${i}-${slide.title}`;
            return (
              <figure
                key={slideKey}
                className={`asgard-slide ${cfCls}`}
                style={{ '--g1': slide.g1, '--g2': slide.g2 }}
                aria-hidden={d !== 0}
                onClick={() => {
                  if (d !== 0) goTo(i);
                }}
              >
                <img
                  src={slide.img}
                  alt={slide.alt}
                  width={1200}
                  height={800}
                  loading={slide.priority ? undefined : 'lazy'}
                  decoding="async"
                  className={deadSlides[slideKey] ? 'dead' : undefined}
                  onError={() =>
                    setDeadSlides((prevDead) => ({ ...prevDead, [slideKey]: true }))
                  }
                />
                <figcaption className="asgard-caption">
                  {slide.kicker && <span className="asgard-cap-kicker">{slide.kicker}</span>}
                  <span className="asgard-cap-title">{slide.title}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>

      {/* Controls under the frame */}
      <div className="asgard-controls">
        <div className="asgard-dots" role="tablist" aria-label="Choose slide">
          {activeSlides.map((slide, i) => (
            <button
              key={slide.id || slide.title}
              type="button"
              role="tab"
              aria-selected={cur === i}
              aria-label={`Go to slide ${i + 1}: ${slide.title}`}
              className={`asgard-dot ${cur === i ? 'active' : ''}`}
              onClick={() => goTo(i)}
            />
          ))}
        </div>

        <span className="asgard-counter">
          {pad(cur + 1)} / {pad(n)}
        </span>

        <button
          type="button"
          className="asgard-ctl"
          aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
          aria-pressed={userPaused}
          onClick={() => setUserPaused((p) => !p)}
        >
          {userPaused ? (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M8 5l11 7-11 7z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className="asgard-ctl"
          aria-label="Previous slide"
          onClick={prev}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M15 5l-7 7 7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <button
          type="button"
          className="asgard-ctl"
          aria-label="Next slide"
          onClick={next}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
