import React, { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import Lenis from "lenis";
import { useAuth } from "../../context/AuthContext";
import { ThemeToggleButton } from "../../components/PublicLayout";

const DRAW_LINES = [
  "M5 20.9999C26.7762 16.2245 49.5532 11.5572 71.7979 14.6666C84.9553 16.5057 97.0392 21.8432 109.987 24.3888C116.413 25.6523 123.012 25.5143 129.042 22.6388C135.981 19.3303 142.586 15.1422 150.092 13.3333C156.799 11.7168 161.702 14.6225 167.887 16.8333C181.562 21.7212 194.975 22.6234 209.252 21.3888C224.678 20.0548 239.912 17.991 255.42 18.3055C272.027 18.6422 288.409 18.867 305 17.9999",
  "M4.99805 20.9998C65.6267 17.4649 126.268 13.845 187.208 12.8887C226.483 12.2723 265.751 13.2796 304.998 13.9998",
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);

  const launchDestination = (adminTab?: string) => {
    if (user?.actorType === "USER" && user.role !== "PLATFORM_SUPER_ADMIN") {
      if (adminTab === "pos" && user.role !== "PHARMACY_OWNER" && !user.permissions.includes("POS")) {
        navigate("/app/inventory");
      } else {
        navigate(adminTab ? `/app/${adminTab}` : user.permissions.includes("POS") ? "/app/pos" : "/app/inventory");
      }
    } else if (user?.role === "PLATFORM_SUPER_ADMIN") {
      navigate("/super-admin");
    } else {
      navigate("/login");
    }
  };

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-editorial-root", "true");
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasFineHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    let lenisInstance: Lenis | null = null;
    const ctx = gsap.context(() => {
      try {
        gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin);
      } catch {}

      const revealAll = () => {
        html.setAttribute("data-page-ready", "true");
        document.getElementById("loadWipe")?.setAttribute("data-transition-ready", "true");
      };
      const failsafe = setTimeout(revealAll, 1500);

      // Draw lines on nav hover
      let variantIdx = 0;
      document.querySelectorAll<HTMLElement>("[data-draw-line]").forEach((el) => {
        const box = el.querySelector<HTMLElement>(".draw-line-box");
        if (!box) return;
        const createSvg = () => {
          const d = DRAW_LINES[variantIdx % DRAW_LINES.length];
          variantIdx++;
          box.innerHTML = `<svg viewBox="0 0 310 40" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/></svg>`;
          return box.querySelector("path");
        };
        el.addEventListener("mouseenter", () => {
          const path = createSvg();
          if (path) {
            gsap.set(path, { drawSVG: "0%" });
            gsap.to(path, { drawSVG: "100%", duration: 0.4, ease: "power2.inOut" });
          }
        });
        el.addEventListener("mouseleave", () => {
          const path = box.querySelector("path");
          if (!path) return;
          gsap.to(path, {
            drawSVG: "100% 100%",
            duration: 0.35,
            ease: "power2.inOut",
            onComplete: () => {
              box.innerHTML = "";
            },
          });
        });
      });

      // Lenis smooth scroll
      if (!prefersReduced) {
        lenisInstance = new Lenis({ lerp: 0.14, wheelMultiplier: 1.15 });
        lenisInstance.on("scroll", ScrollTrigger.update);
        gsap.ticker.add((time) => lenisInstance?.raf(time * 1000));
        gsap.ticker.lagSmoothing(0);
      }

      // Hero Cursor Card
      if (hasFineHover && window.innerWidth >= 992) {
        const hero = document.getElementById("hero");
        const card = document.getElementById("heroCursorCard");
        const media = document.getElementById("heroCursorMedia");
        if (hero && card && media) {
          const slots = Array.from(media.querySelectorAll(".photo-slot"));
          let activeIdx = 0;
          let travel = 0;
          let lastX: number | null = null;
          let lastY: number | null = null;
          const qX = gsap.quickTo(card, "x", { duration: 0.85, ease: "power4" });
          const qY = gsap.quickTo(card, "y", { duration: 0.85, ease: "power4" });
          const qRot = gsap.quickTo(card, "rotation", { duration: 0.85, ease: "power4" });

          hero.addEventListener("mousemove", (e) => {
            if ((e.target as HTMLElement)?.closest("a, button")) {
              gsap.to(card, { autoAlpha: 0, duration: 0.2 });
              return;
            }
            const rect = hero.getBoundingClientRect();
            const x = e.clientX - window.innerWidth / 2;
            const y = e.clientY - window.innerHeight / 2 - rect.top;
            if (lastX === null || lastY === null) {
              gsap.set(card, { x, y });
              gsap.to(card, { autoAlpha: 1, duration: 0.25 });
              lastX = x;
              lastY = y;
              return;
            }
            gsap.to(card, { autoAlpha: 1, duration: 0.25, overwrite: "auto" });
            qX(x);
            qY(y);
            qRot((x - lastX) / 4);
            travel += Math.abs((x - lastX) / 2) + Math.abs((y - lastY) / 2);
            if (travel >= 240) {
              travel = 0;
              slots[activeIdx]?.classList.remove("on");
              activeIdx = (activeIdx + 1) % slots.length;
              slots[activeIdx]?.classList.add("on");
            }
            lastX = x;
            lastY = y;
          });
          hero.addEventListener("mouseleave", () => {
            lastX = null;
            lastY = null;
            gsap.to(card, { autoAlpha: 0, duration: 0.25 });
          });
        }
      }

      // Tilted Marquee Band
      const scrollEl = document.getElementById("marqueeScroll");
      const col = document.getElementById("marqueeCollection");
      if (scrollEl && col && !prefersReduced) {
        if (scrollEl.children.length === 1) {
          scrollEl.appendChild(col.cloneNode(true));
          scrollEl.appendChild(col.cloneNode(true));
        }
        const collections = scrollEl.querySelectorAll(".marquee-collection");
        gsap.set(collections, { xPercent: 0 });
        gsap.to(collections, { xPercent: -100, duration: 22, ease: "none", repeat: -1 });
      }

      // Pinned 3D Module Stack
      if (window.innerWidth >= 992) {
        const section = document.getElementById("modules");
        const pin = document.getElementById("modulesPin");
        const stack = document.getElementById("modulesStack");
        const badge = document.getElementById("modulesBadge");
        if (section && pin && stack) {
          const slides = Array.from(stack.querySelectorAll(".module-slide"));
          const count = slides.length;
          slides.forEach((slide, b) => {
            gsap.set(slide, { z: -b * 120, y: -b * 36, zIndex: count - b, autoAlpha: 1 });
          });
          const tl = gsap.timeline({ paused: true });
          for (let b = 0; b < count - 1; b++) {
            tl.to(slides[b], { y: "+=" + window.innerHeight * 0.9, duration: 1, ease: "power2.in" }, b);
            tl.to(slides[b], { autoAlpha: 0, duration: 0.25, ease: "none" }, b + 0.7);
            for (let j = b + 1; j < count; j++) {
              const nextIdx = j - b - 1;
              tl.to(slides[j], { z: -nextIdx * 120, y: -nextIdx * 36, duration: 1, ease: "none" }, b);
            }
          }
          if (badge) tl.to(badge, { rotation: 180, duration: count - 1, ease: "none" }, 0);
          ScrollTrigger.create({
            trigger: section,
            start: "top top",
            end: () => "+=" + window.innerHeight * 1.1 * (count - 1),
            pin,
            pinSpacing: true,
            scrub: 0.3,
            onUpdate: (self) => tl.progress(self.progress),
          });
        }
      }

      // Floor Parallax Cards
      const floorSection = document.getElementById("floor");
      if (floorSection && !prefersReduced) {
        floorSection.querySelectorAll<HTMLElement>(".floor-card").forEach((card) => {
          const speed = parseFloat(card.getAttribute("data-speed") || "1");
          gsap.fromTo(
            card,
            { y: 240 * speed },
            {
              y: -240 * speed,
              ease: "none",
              scrollTrigger: {
                trigger: floorSection,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        });
      }

      clearTimeout(failsafe);
      revealAll();
    }, rootRef);

    return () => {
      ctx.revert();
      lenisInstance?.destroy();
      html.removeAttribute("data-editorial-root");
      html.removeAttribute("data-page-ready");
    };
  }, []);

  return (
    <div ref={rootRef}>
      <div className="load-wipe" id="loadWipe" aria-hidden="true">
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <path
            id="wipePath"
            d="M43 259C296 11.5688 994 -3 922.994 498.259C851.988 999.517 281.229 1004.28 123 767C-35.2287 529.721 179 259 472 259C765 259 792 498.259 659 654C526 809.741 319 755 285 669.001C251 583.001 299 452 496 452C693 452 876.073 639.171 935 937.001"
          />
        </svg>
      </div>

      {/* FLOATING GRAPH-NOTEBOOK NAVIGATION */}
      <nav className="site-nav" aria-label="Primary Navigation">
        <Link to="/" className="nav-logo">
          Sehat Stock
        </Link>

        <div className="nav-center-pill">
          <Link to="/features" className="nav-link" data-draw-line>
            <span>Features</span>
            <span className="draw-line-box" />
          </Link>
          <Link to="/stores" className="nav-link" data-draw-line>
            <span>Storefronts</span>
            <span className="draw-line-box" />
          </Link>
          <Link to="/pricing" className="nav-link" data-draw-line>
            <span>Pricing</span>
            <span className="draw-line-box" />
          </Link>
          <button type="button" className="nav-link" data-draw-line onClick={() => launchDestination("pos")}>
            <span>POS App</span>
            <span className="draw-line-box" />
          </button>
          <button type="button" className="nav-link" data-draw-line onClick={() => launchDestination("dashboard")}>
            <span>Admin</span>
            <span className="draw-line-box" />
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <ThemeToggleButton />
          <Link to="/customer/login" className="nav-launch-btn" style={{ backgroundColor: "var(--hl)", color: "var(--hl-ink)" }}>
            <span>Customer Portal</span>
          </Link>
          <button type="button" className="nav-launch-btn" onClick={() => launchDestination("pos")}>
            <span className="nav-dot" />
            <span>{user ? "Open App" : "Sign In"}</span>
          </button>
        </div>
      </nav>

      <main id="top">
        {/* SECTION 1: GRAPH-NOTEBOOK HERO (100vh) */}
        <section className="hero" id="hero">
          <div className="hero-margin-rule" aria-hidden="true" />

          <div className="hero-cursor-card" id="heroCursorCard" aria-hidden="true">
            <div className="hero-cursor-media" id="heroCursorMedia">
              <div className="photo-slot on">
                <svg className="slot-art" viewBox="0 0 300 300">
                  <rect width="300" height="300" fill="#172a46" />
                  <rect x="28" y="34" width="244" height="176" rx="12" fill="#ffffff" />
                  <rect x="48" y="58" width="110" height="18" rx="4" fill="#f7e64a" />
                  <rect x="48" y="92" width="196" height="12" rx="4" fill="#172a46" />
                  <rect x="48" y="116" width="146" height="12" rx="4" fill="#e04f5f" />
                  <rect x="48" y="140" width="170" height="12" rx="4" fill="#1d7a46" />
                </svg>
              </div>
              <div className="photo-slot">
                <svg className="slot-art" viewBox="0 0 300 300">
                  <rect width="300" height="300" fill="#f7e64a" />
                  <rect x="45" y="45" width="210" height="210" rx="18" fill="#ffffff" stroke="#172a46" strokeWidth="6" />
                  <text x="78" y="145" fontFamily="JetBrains Mono" fontWeight="700" fontSize="54" fill="#172a46">FEFO</text>
                  <line x1="72" y1="175" x2="225" y2="175" stroke="#e04f5f" strokeWidth="8" strokeLinecap="round" />
                </svg>
              </div>
              <div className="photo-slot">
                <svg className="slot-art" viewBox="0 0 300 300">
                  <rect width="300" height="300" fill="#e5effa" />
                  <circle cx="150" cy="150" r="92" fill="#ffffff" stroke="#172a46" strokeWidth="6" />
                  <text x="104" y="170" fontFamily="Familjen Grotesk" fontWeight="700" fontSize="72" fill="#e04f5f">Rx</text>
                </svg>
              </div>
            </div>
          </div>

          <div className="hero-content">
            <div className="hero-eyebrow">
              <span className="nav-dot" />
              <span>FIG. 00 // CLINICAL LEDGER &amp; PHARMACY SAAS</span>
            </div>

            <h1 className="h-hero">
              Stock that
              <br />
              <span className="hl-swipe">never</span> <span className="scribble">stops</span>
            </h1>

            <p className="editorial-p" style={{ maxWidth: "40rem", textAlign: "center" }}>
              Graph-paper precision for Pakistani pharmacies: atomic FEFO counter billing, customer Rx verification, Chatwoot + WAHA WhatsApp support, and n8n AI restocking.
            </p>

            <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="hero-cta-primary" onClick={() => launchDestination("pos")}>
                Open POS Terminal →
              </button>
              <Link to="/store/central-health-pharmacy" className="hero-cta-secondary">
                Order Medicines Online
              </Link>
              <Link to="/register-pharmacy" className="hero-cta-secondary">
                Register Pharmacy
              </Link>
            </div>
          </div>

          <div className="marquee-wrap" id="clientMarquee" aria-hidden="true">
            <div className="marquee-scroll" id="marqueeScroll">
              <div className="marquee-collection" id="marqueeCollection">
                <div className="marquee-item"><span>● 4-SECOND FEFO POS</span></div>
                <div className="marquee-item"><span>● ZERO EXPIRED DISPENSING</span></div>
                <div className="marquee-item"><span>● PHARMACIST RX REVIEW</span></div>
                <div className="marquee-item"><span>● CHATWOOT + WAHA WHATSAPP</span></div>
                <div className="marquee-item"><span>● N8N AI RESTOCK APPROVAL</span></div>
                <div className="marquee-item"><span>● MULTI-TENANT MONGODB SAAS</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PINNED 3D GRAPH-NOTEBOOK STACK */}
        <section className="modules-section" id="modules">
          <div className="modules-pin" id="modulesPin">
            <div className="modules-left margin-line" style={{ paddingLeft: "2.2rem" }}>
              <p className="eyebrow-s">PLATE 01–05 // PHARMACY WORKBENCH</p>
              <h2 className="h-section">
                Core <span className="hl">modules</span>
              </h2>
              <p className="editorial-p">
                Every shift operation bound inside crisp tenant-isolated ledgers—click any card to open its live workspace.
              </p>
            </div>

            <div className="modules-stage" id="modulesStage">
              <div className="modules-stack" id="modulesStack">
                <div className="module-slide" onClick={() => launchDestination("pos")}>
                  <div className="module-card bg-hl">
                    <div className="module-card-inner">
                      <svg className="slot-art" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice">
                        <rect width="700" height="400" fill="#ffffff" />
                        <rect x="44" y="38" width="380" height="290" rx="14" fill="#f2f7fc" stroke="#172a46" strokeWidth="4" />
                        <rect x="448" y="38" width="208" height="290" rx="14" fill="#f7e64a" stroke="#172a46" strokeWidth="4" />
                        <rect x="70" y="68" width="160" height="22" rx="6" fill="#172a46" />
                      </svg>
                    </div>
                    <div className="module-card-grad" />
                    <h3 className="module-card-title">01 · Fast FEFO POS</h3>
                  </div>
                </div>

                <div className="module-slide" onClick={() => launchDestination("inventory")}>
                  <div className="module-card bg-sky">
                    <div className="module-card-inner">
                      <svg className="slot-art" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice">
                        <rect width="700" height="400" fill="#ffffff" />
                        <rect x="44" y="42" width="612" height="64" rx="10" fill="#e1f3e8" stroke="#172a46" strokeWidth="3" />
                        <rect x="44" y="126" width="612" height="54" rx="10" fill="#f7e64a" stroke="#172a46" strokeWidth="3" />
                        <rect x="44" y="196" width="612" height="54" rx="10" fill="#fce7e9" stroke="#e04f5f" strokeWidth="3" />
                      </svg>
                    </div>
                    <div className="module-card-grad" />
                    <h3 className="module-card-title">02 · Batch &amp; Expiry</h3>
                  </div>
                </div>

                <div className="module-slide" onClick={() => navigate("/store/central-health-pharmacy")}>
                  <div className="module-card bg-ok">
                    <div className="module-card-inner">
                      <svg className="slot-art" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice">
                        <rect width="700" height="400" fill="#ffffff" />
                        <rect x="44" y="42" width="290" height="140" rx="12" fill="#f2f7fc" stroke="#172a46" strokeWidth="3" />
                        <rect x="366" y="42" width="290" height="140" rx="12" fill="#e5effa" stroke="#172a46" strokeWidth="3" />
                        <rect x="44" y="206" width="612" height="140" rx="12" fill="#f7e64a" stroke="#172a46" strokeWidth="3" />
                      </svg>
                    </div>
                    <div className="module-card-grad" />
                    <h3 className="module-card-title">03 · Storefront &amp; Rx Portal</h3>
                  </div>
                </div>

                <div className="module-slide" onClick={() => launchDestination("automation")}>
                  <div className="module-card bg-warn">
                    <div className="module-card-inner">
                      <svg className="slot-art" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice">
                        <rect width="700" height="400" fill="#ffffff" />
                        <rect x="64" y="180" width="76" height="150" rx="8" fill="#f7e64a" stroke="#172a46" strokeWidth="3" />
                        <rect x="172" y="110" width="76" height="220" rx="8" fill="#172a46" />
                        <rect x="388" y="70" width="76" height="260" rx="8" fill="#1d7a46" />
                      </svg>
                    </div>
                    <div className="module-card-grad" />
                    <h3 className="module-card-title">04 · n8n AI Restock</h3>
                  </div>
                </div>

                <div className="module-slide" onClick={() => launchDestination("integrations")}>
                  <div className="module-card bg-margin">
                    <div className="module-card-inner">
                      <svg className="slot-art" viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice">
                        <rect width="700" height="400" fill="#ffffff" />
                        <rect x="80" y="46" width="540" height="308" rx="14" fill="#f2f7fc" stroke="#172a46" strokeWidth="4" />
                        <text x="135" y="175" fontFamily="JetBrains Mono" fontWeight="700" fontSize="54" fill="#172a46">
                          WAHA + CW
                        </text>
                      </svg>
                    </div>
                    <div className="module-card-grad" />
                    <h3 className="module-card-title">05 · Chatwoot &amp; WhatsApp</h3>
                  </div>
                </div>
              </div>

              <div className="modules-badge" id="modulesBadge" aria-hidden="true">
                <svg viewBox="0 0 200 200">
                  <defs>
                    <path id="badgeCirclePath" d="M 100, 100 m -70, 0 a 70,70 0 1,1 140,0 a 70,70 0 1,1 -140,0" />
                  </defs>
                  <circle cx="100" cy="100" r="95" fill="#f7e64a" stroke="#172a46" strokeWidth="5" />
                  <text fill="#172a46" fontFamily="JetBrains Mono" fontSize="19" fontWeight="700">
                    <textPath href="#badgeCirclePath" textLength="430" lengthAdjust="spacing">
                      SCAN · BILL · FEFO · RESTOCK ·{" "}
                    </textPath>
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: NIGHT-NOTEBOOK PARALLAX FLOOR */}
        <section className="floor-section" id="floor">
          <div className="floor-sticky">
            <div className="floor-center">
              <div className="floor-stamp">
                <svg viewBox="0 0 220 130">
                  <ellipse cx="110" cy="65" rx="100" ry="56" fill="#f7e64a" stroke="#e8eef7" strokeWidth="6" />
                  <text
                    x="110"
                    y="78"
                    textAnchor="middle"
                    fontFamily="Yellowtail"
                    fontSize="40"
                    fill="#172a46"
                    transform="rotate(-7 110 65)"
                  >
                    Sehat Stock
                  </text>
                </svg>
              </div>

              <p className="eyebrow-m" style={{ color: "#e8d93f" }}>NIGHT NOTEBOOK // FROM COUNTER TO DOORSTEP</p>
              <h2 className="h-team">
                Run the <span className="scribble">floor</span>
              </h2>
              <p className="editorial-p">
                Multi-tenant MongoDB SaaS with atomic FEFO POS, customer prescription portal, Chatwoot inbox, WAHA WhatsApp, and n8n AI workflows.
              </p>

              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
                <button type="button" className="floor-cta-btn" onClick={() => navigate("/register-pharmacy")}>
                  Register Your Pharmacy
                </button>
                <button
                  type="button"
                  className="floor-cta-btn"
                  style={{ backgroundColor: "#15233a", color: "#e8eef7" }}
                  onClick={() => navigate("/stores")}
                >
                  Browse Storefronts
                </button>
              </div>
            </div>
          </div>

          <div className="floor-photos" id="floorPhotos">
            <div className="floor-card side-left" data-speed="1" style={{ left: "3vw", top: "4%", width: "13rem", transform: "rotate(-4deg)" }}>
              <div className="floor-card-frame">
                <svg className="slot-art" viewBox="0 0 240 300">
                  <rect width="240" height="300" fill="#15233a" />
                  <circle cx="120" cy="110" r="46" fill="#f7e64a" />
                  <path d="M52 270 C52 210 188 210 188 270 Z" fill="#e04f5f" />
                </svg>
              </div>
              <span className="floor-sticker">CASHIER POS</span>
            </div>

            <div className="floor-card side-left" data-speed="0.65" style={{ left: "21vw", top: "22%", width: "11rem", transform: "rotate(3deg)" }}>
              <div className="floor-card-frame">
                <svg className="slot-art" viewBox="0 0 240 300">
                  <rect width="240" height="300" fill="#1e3150" />
                  <rect x="44" y="54" width="152" height="184" rx="12" fill="#ffffff" />
                  <text x="72" y="148" fontFamily="Familjen Grotesk" fontWeight="700" fontSize="60" fill="#e04f5f">Rx</text>
                </svg>
                <span className="floor-tag">PHARMACIST</span>
              </div>
            </div>

            <div className="floor-card side-right" data-speed="0.8" style={{ right: "3vw", top: "3%", width: "13rem", transform: "rotate(4deg)" }}>
              <div className="floor-card-frame">
                <svg className="slot-art" viewBox="0 0 240 300">
                  <rect width="240" height="300" fill="#15233a" />
                  <rect x="42" y="160" width="38" height="90" rx="6" fill="#ffffff" />
                  <rect x="100" y="100" width="38" height="150" rx="6" fill="#f7e64a" />
                  <rect x="158" y="64" width="38" height="186" rx="6" fill="#6fd394" />
                </svg>
              </div>
              <span className="floor-sticker">OWNER SAAS</span>
            </div>

            <div className="floor-card side-right" data-speed="1.15" style={{ right: "21vw", top: "36%", width: "12rem", transform: "rotate(-5deg)" }}>
              <div className="floor-card-frame">
                <svg className="slot-art" viewBox="0 0 240 300">
                  <rect width="240" height="300" fill="#1e3150" />
                  <circle cx="120" cy="140" r="64" fill="#ffffff" />
                  <text x="64" y="150" fontFamily="JetBrains Mono" fontWeight="700" fontSize="26" fill="#172a46">WAHA+N8N</text>
                </svg>
                <span className="floor-tag">AUTOMATION</span>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
