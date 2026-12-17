(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smoothstep = (t) => t * t * (3 - 2 * t);

  /* ---------- 1. Cover load sequence ---------- */
  const loaded = () => root.classList.add("is-loaded");
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(loaded);
  setTimeout(loaded, 1200); // never wait longer than this for fonts

  /* ---------- 2. Ticker: duplicate the list for a seamless loop ---------- */
  const track = document.querySelector(".ticker-track");
  if (track) {
    const copy = track.firstElementChild.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    track.appendChild(copy);
  }

  /* ---------- 3. Scroll scene: nav bar, curtain, spotlight, theatre lights ----------
     Scroll only sets *targets*. One animation loop moves the current values towards
     their targets with inertia, so mouse-wheel steps never make anything jump. */
  const bar = document.getElementById("bar");
  const cover = document.querySelector(".cover");
  const stage = document.getElementById("stage");
  const curtainWrap = document.getElementById("curtain");
  const sticky = curtainWrap && curtainWrap.querySelector(".curtain-sticky");
  const curtL = sticky && sticky.querySelector(".curtain-l");
  const curtR = sticky && sticky.querySelector(".curtain-r");
  const title = sticky && sticky.querySelector(".stage-open");
  const beam = sticky && sticky.querySelector(".spot-beam");
  const dims = Array.from(document.querySelectorAll(".dim"));

  const val = () => ({ c: 0, t: 0 });
  const open = val(), bx = val(), by = val();
  dims.forEach((d) => { d._v = val(); });
  const all = [open, bx, by, ...dims.map((d) => d._v)];

  function readScroll() {
    const vh = window.innerHeight;

    if (bar && cover) {
      bar.classList.toggle("show", cover.getBoundingClientRect().bottom < 80);
      if (stage) {
        const r = stage.getBoundingClientRect();
        bar.classList.toggle("on-dark", r.top < 60 && r.bottom > 60);
      }
    }
    if (reduce) return;

    if (curtainWrap) {
      const r = curtainWrap.getBoundingClientRect();
      const p = clamp(-r.top / (r.height - vh), 0, 1);
      open.t = clamp((p - 0.04) / 0.74, 0, 1); // the curtain opens over 74% of this block
    }

    dims.forEach((d) => {
      if (d.dataset.dim === "before" && stage) {
        // house lights go down while the stage rises from 60% of the screen to the top
        const top = stage.getBoundingClientRect().top;
        d._v.t = clamp((0.6 * vh - top) / (0.6 * vh), 0, 1);
      } else {
        // house lights come back up while this section enters after the stage
        const top = d.parentElement.getBoundingClientRect().top;
        d._v.t = clamp((top - 0.35 * vh) / (0.65 * vh), 0, 1);
      }
    });
  }

  function render() {
    if (curtL && curtR) {
      const e = smoothstep(open.c);
      const shift = (30 * e).toFixed(3);
      const squeeze = (1 - 0.62 * e).toFixed(4);
      curtL.style.transform = `translate3d(-${shift}%,0,0) scaleX(${squeeze})`;
      curtR.style.transform = `translate3d(${shift}%,0,0) scaleX(${squeeze})`;

      const t = smoothstep(clamp(open.c * 1.3 - 0.1, 0, 1));
      title.style.opacity = t.toFixed(3);
      title.style.transform = `translate3d(0,${((1 - t) * 28).toFixed(2)}px,0) scale(${(0.95 + 0.05 * t).toFixed(4)})`;

      beam.style.opacity = (0.2 + 0.8 * e).toFixed(3);
      beam.style.transform = `translate3d(${bx.c.toFixed(1)}px,${by.c.toFixed(1)}px,0)`;
    }
    dims.forEach((d) => { d.style.opacity = (d._v.c * 0.94).toFixed(3); });
  }

  let running = false;
  let last = 0;
  function frame(now) {
    const dt = Math.min(64, now - last);
    last = now;
    const k = 1 - Math.pow(1 - 0.085, dt / 16.67);      // scroll-linked values
    const kBeam = 1 - Math.pow(1 - 0.05, dt / 16.67);   // the light trails the pointer slowly
    let moving = false;
    all.forEach((o) => {
      const diff = o.t - o.c;
      const isBeam = o === bx || o === by;
      if (Math.abs(diff) < (isBeam ? 0.3 : 0.0005)) { o.c = o.t; return; }
      o.c += diff * (isBeam ? kBeam : k);
      moving = true;
    });
    render();
    if (moving) requestAnimationFrame(frame);
    else running = false;
  }
  function kick() {
    if (running || reduce) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  let queued = false;
  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; readScroll(); kick(); });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  // first paint: jump straight to the right state (e.g. after a reload in the middle of the page)
  readScroll();
  all.forEach((o) => { o.c = o.t; });
  if (!reduce) render();

  if (sticky && !reduce) {
    sticky.addEventListener("pointermove", (e) => {
      const r = sticky.getBoundingClientRect();
      bx.t = e.clientX - (r.left + r.width / 2);
      by.t = e.clientY - (r.top + r.height * 0.46);
      kick();
    });
    sticky.addEventListener("pointerleave", () => { bx.t = 0; by.t = 0; kick(); });
  }

  /* ---------- 4. Headlines rise from a mask once, like the cover masthead ---------- */
  if (!reduce && "IntersectionObserver" in window) {
    const heads = document.querySelectorAll(".h-sec, .h-stage");
    heads.forEach((h) => {
      h.classList.add("rv");
      h.innerHTML = `<span class="rv-in">${h.innerHTML}</span>`;
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add("in");
        io.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    heads.forEach((h) => io.observe(h));
  }

  /* ---------- 5. Only one video plays at a time ---------- */
  const videos = document.querySelectorAll("video");
  videos.forEach((v) => v.addEventListener("play", () => {
    videos.forEach((other) => { if (other !== v) other.pause(); });
  }));

  /* Balapan episodes: swap the poster for the YouTube player on click.
     Nothing is requested from YouTube until then. */
  document.querySelectorAll(".ep-play").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    videos.forEach((v) => v.pause());
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&rel=0`;
    f.title = a.getAttribute("aria-label").replace(/^Play /, "");
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    a.replaceWith(f);
    f.focus();
  }));

  /* ---------- 6. Awards archive ---------- */
  const grid = document.getElementById("award-grid");
  const awards = (window.AWARDS || []).slice().sort((a, b) => (b.year || 0) - (a.year || 0));
  const src = (name, small) => {
    const folder = name.startsWith("p") ? "photos" : "awards";
    return `assets/img/${folder}/${name}${small ? "-sm" : ""}.webp`;
  };
  const esc = (s) => String(s).replace(/"/g, "&quot;");

  function renderAwards(filter) {
    if (!grid) return;
    grid.innerHTML = "";
    awards
      .filter((a) => filter === "all" || a.cat === filter)
      .forEach((a, i) => {
        const li = document.createElement("li");
        li.className = "enter";
        li.style.animationDelay = Math.min(i * 25, 400) + "ms";
        const caption = `${a.title}. ${a.detail}${a.year ? ", " + a.year : ""}`;
        li.innerHTML = `
          <a class="lb" href="${src(a.img)}" data-group="awards" data-caption="${esc(caption)}">
            <span class="award-thumb"><img src="${src(a.thumb || a.img, true)}" alt="${esc(a.title)}" loading="lazy"></span>
            ${a.year ? `<span class="award-year">${a.year}</span>` : ""}
            <h3>${a.title}</h3>
            <p>${a.detail}</p>
          </a>`;
        grid.appendChild(li);
      });
  }

  const filterButtons = document.querySelectorAll(".filters button");
  filterButtons.forEach((btn) => {
    const f = btn.dataset.filter;
    const count = f === "all" ? awards.length : awards.filter((a) => a.cat === f).length;
    btn.querySelector("span").textContent = count;
    btn.addEventListener("click", () => {
      filterButtons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      renderAwards(f);
    });
  });
  renderAwards("all");

  /* ---------- 7. Lightbox ---------- */
  const box = document.getElementById("lightbox");
  if (box && typeof box.showModal === "function") {
    const img = box.querySelector("img");
    const cap = box.querySelector("figcaption");
    let items = [];
    let index = 0;

    const show = (i) => {
      index = (i + items.length) % items.length;
      const a = items[index];
      img.src = a.getAttribute("href");
      img.alt = a.querySelector("img") ? a.querySelector("img").alt : "";
      cap.textContent = a.dataset.caption || "";
      const multi = items.length > 1;
      box.querySelector(".lb-prev").hidden = !multi;
      box.querySelector(".lb-next").hidden = !multi;
    };

    document.addEventListener("click", (e) => {
      const a = e.target.closest("a.lb");
      if (!a) return;
      e.preventDefault();
      items = Array.from(document.querySelectorAll(`a.lb[data-group="${a.dataset.group}"]`));
      show(items.indexOf(a));
      box.showModal();
    });

    box.querySelector(".lb-close").addEventListener("click", () => box.close());
    box.querySelector(".lb-prev").addEventListener("click", () => show(index - 1));
    box.querySelector(".lb-next").addEventListener("click", () => show(index + 1));
    box.addEventListener("click", (e) => { if (e.target === box || e.target.tagName === "FIGURE") box.close(); });
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") show(index - 1);
      if (e.key === "ArrowRight") show(index + 1);
    });
    box.addEventListener("close", () => { img.removeAttribute("src"); });
  }
})();
