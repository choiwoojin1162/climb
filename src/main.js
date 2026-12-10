import "./style.css";
import gsap from "gsap";
import Lenis from "lenis";
import manifest from "./manifest.json";

const root = document.documentElement;
const BASE = import.meta.env.BASE_URL; // 사이트가 놓인 폴더 주소
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
  // 동작 줄이기: 장면 그림과 글만 차례로 보여 준다.
  root.classList.add("is-static", "is-ready");
} else {
  boot();
}

function boot() {
  /* ── 1. 시간표: 스크롤 한 화면 = 1 ─────────────────────────────── */
  const HOLD = [1.0, 0.7, 1.25, 0.9, 1.1]; // 장면 1~5에서 머무는 길이
  const FLY = { c1: 2.6, c2: 2.4, c3: 2.4, c4: 2.6 }; // 장면 사이 비행 길이
  const clips = manifest.clips.filter((c) => FLY[c.id]);
  const narrow = innerWidth < 760 && innerHeight > innerWidth;
  const dir = narrow ? "frames-m" : "frames";

  // 낱장 이미지 목록(전체). 둘째 구간부터는 첫 장이 앞 구간 끝과 같은 그림이라 뺀다.
  const frames = [];
  const segs = []; // { kind, t0, t1, f0, f1, scene }
  let t = 0;
  segs.push({ kind: "hold", t0: t, t1: (t += HOLD[0]), f0: 0, f1: 0, scene: 1 });
  clips.forEach((c, ci) => {
    const f0 = Math.max(0, frames.length - 1);
    for (let i = ci === 0 ? 1 : 2; i <= c.n; i++) frames.push({ src: `${BASE}${dir}/${c.id}/${String(i).padStart(3, "0")}.webp`, img: null, ok: false });
    const f1 = frames.length - 1;
    segs.push({ kind: "fly", t0: t, t1: (t += FLY[c.id]), f0, f1 });
    segs.push({ kind: "hold", t0: t, t1: (t += HOLD[ci + 1]), f0: f1, f1, scene: ci + 2 });
  });
  const TOTAL = t;
  const lastScene = clips.length + 1;
  const anchor = [0]; // anchor[k] = 장면 k+1 그림에 도착하는 시각
  segs.filter((s) => s.kind === "hold").forEach((s, i) => (anchor[i] = s.t0));
  const holdEnd = segs.filter((s) => s.kind === "hold").map((s) => s.t1);

  $("#track").style.height = `calc(${(TOTAL + 1).toFixed(2)} * 100lvh)`;

  /* ── 2. 캔버스 ─────────────────────────────────────────────────── */
  const canvas = $("#film");
  const ctx = canvas.getContext("2d", { alpha: false });
  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, narrow ? 2 : 1.5);
    W = canvas.width = Math.round(innerWidth * dpr);
    H = canvas.height = Math.round(innerHeight * dpr);
    dirty = true;
  }
  addEventListener("resize", resize);

  function nearest(i) {
    if (frames[i]?.ok) return i;
    for (let d = 1; d < frames.length; d++) {
      if (frames[i - d]?.ok) return i - d;
      if (frames[i + d]?.ok) return i + d;
    }
    return -1;
  }
  function cover(img, zoom, ox, oy, alpha) {
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h);
  }
  function draw(f, zoom, ox, oy) {
    const i0 = Math.floor(f), a = f - i0;
    const n0 = nearest(i0);
    if (n0 < 0) return;
    cover(frames[n0].img, zoom, ox, oy, 1);
    // 두 장 사이는 섞어서 그려 느린 스크롤에서도 끊기지 않게 한다.
    if (a > 0.02 && frames[i0 + 1]?.ok && n0 === i0) cover(frames[i0 + 1].img, zoom, ox, oy, a);
    ctx.globalAlpha = 1;
  }

  /* ── 3. 불러오기 ───────────────────────────────────────────────── */
  // 점검용: 주소 뒤에 ?t=3.4 를 붙이면 그 시각의 화면으로 바로 간다.
  const jumpRaw = new URLSearchParams(location.search).get("t");
  const jump = jumpRaw == null ? null : +jumpRaw;
  const need = jump != null ? frames.length : Math.min(48, frames.length);
  if (jump != null) gsap.ticker.lagSmoothing(0); // 점검 화면은 뒤에 있는 탭에서도 제 속도로
  let loaded = 0, next = 0, ready = false;
  const bar = $(".loader__bar i"), pct = $(".loader__pct span");
  function pump() {
    while (next < frames.length && next - loaded < 8) {
      const fr = frames[next++];
      const img = new Image();
      img.decoding = "async";
      img.onload = img.onerror = () => {
        fr.ok = img.naturalWidth > 0;
        fr.img = img;
        loaded++;
        dirty = true;
        if (!ready) {
          const p = clamp(loaded / need);
          bar.style.transform = `scaleX(${p})`;
          pct.textContent = Math.round(p * 100);
          if (loaded >= need) start();
        }
        pump();
      };
      img.src = fr.src;
    }
  }

  /* ── 4. 스크롤 ─────────────────────────────────────────────────── */
  history.scrollRestoration = "manual";
  scrollTo(0, 0);
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
  lenis.stop();
  $("[data-top]").addEventListener("click", (e) => { e.preventDefault(); lenis.scrollTo(0, { duration: 2.4 }); });

  let mx = 0, my = 0, px = 0, py = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });

  /* ── 5. 글 ─────────────────────────────────────────────────────── */
  const scenes = $$(".scene").map((el) => ({
    el, id: +el.dataset.scene,
    parts: $$(".num, .line > i, .signs li, .big, .cta, .credit", el),
    count: $("[data-count]", el), live: false,
  }));
  const chapter = $(".chapter"), chNum = $("b", chapter), chName = $("span", chapter);
  const NAMES = ["방", "안개", "순서", "정상", "지금"];
  const alt = $(".alt"), altNow = $(".alt__now b"), ticks = $$(".alt__rail span");
  let lastGrade = 4, lastCh = 1;

  function cue(id, T) {
    // 돌려주는 값: [들어오는 정도, 나가는 정도]
    if (id === 0) return [1, span(T, 0.16, 0.42)];
    if (id > lastScene) return [0, 0];
    const a = anchor[id - 1];
    if (id === 1) return [span(T, 0.4, 0.82), span(T, holdEnd[0] + 0.08, holdEnd[0] + 0.4)];
    const lead = id === 3 ? 0.55 : 0.45;
    const tin = id === 3 ? span(T, a - lead, a + 0.75) : span(T, a - lead, a + 0.02);
    const tout = id === lastScene ? 0 : span(T, holdEnd[id - 1] + 0.06, holdEnd[id - 1] + 0.38);
    return [tin, tout];
  }

  const shade = $(".shade");
  function paintText(T) {
    for (const sc of scenes) {
      const [tin, tout] = cue(sc.id, T);
      const live = tin > 0.001 && tout < 0.999;
      if (sc.id === 0 && !live) shade.style.setProperty("--shade", 0);
      if (live !== sc.live) { sc.live = live; sc.el.classList.toggle("is-live", live); }
      if (!live) continue;
      if (sc.id === 0) { shade.style.setProperty("--shade", (1 - easeInOut(tout)).toFixed(3)); sc.el.style.opacity = 1 - tout; sc.el.style.transform = `translate3d(0,${-tout * 40}px,0) scale(${1 + tout * 0.04})`; continue; }
      const n = sc.parts.length, lag = 0.42;
      sc.parts.forEach((p, j) => {
        const e = easeOut(clamp(tin * (1 + lag * (n - 1)) - lag * j)) * (1 - easeInOut(tout));
        if (j === 0) sc.el.style.setProperty("--s", e.toFixed(3)); // 글 뒤 어두운 받침
        if (p.classList.contains("num")) p.style.setProperty("--o", e.toFixed(3));
        else p.style.setProperty("--e", e.toFixed(3));
      });
      if (sc.count) sc.count.textContent = Math.round(+sc.count.dataset.count * easeOut(span(tin, 0.15, 0.95)));
      sc.el.style.transform = `translate3d(0,${-easeInOut(tout) * 24}px,0)`;
    }
  }

  function paintHud(T) {
    root.classList.toggle("is-moving", T > 0.3);
    // 고도: 장면 2까지는 4등급, 장면 3으로 가며 오르고, 정상에서 1등급.
    let h = 0;
    if (anchor[2] != null) h = 0.42 * easeInOut(span(T, holdEnd[1], anchor[2]));
    if (anchor[3] != null) h += 0.58 * easeInOut(span(T, holdEnd[2], anchor[3]));
    alt.style.setProperty("--p", h.toFixed(4));
    const g = h >= 0.985 ? 1 : h >= 0.66 ? 2 : h >= 0.33 ? 3 : 4;
    if (g !== lastGrade) {
      lastGrade = g;
      gsap.fromTo(altNow, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: "power3.out", onStart: () => (altNow.textContent = g) });
    }
    ticks.forEach((s) => s.classList.toggle("is-on", +s.dataset.g >= g));
    let ch = 1;
    for (let k = 1; k < anchor.length; k++) if (T > anchor[k] - 0.7) ch = k + 1;
    if (ch !== lastCh) { lastCh = ch; chNum.textContent = String(ch).padStart(2, "0"); chName.textContent = NAMES[ch - 1]; }
    chapter.style.setProperty("--p", clamp(T / TOTAL).toFixed(4));
  }

  /* ── 5.5 살아 있는 장면: 스크롤을 멈추면 그 장면의 반복 영상이 겹쳐 재생된다 ── */
  const live = $("#live");
  const LOOPS = manifest.loops || [];
  let liveScene = 0, liveOn = false, calmAt = 0, offTimer = 0;
  function loadLoop(scene) {
    if (liveScene === scene || liveOn) return;
    liveScene = scene;
    live.src = `${BASE}loops/l${scene}.mp4`;
    live.preload = "auto";
    live.load();
  }
  function paintLive(T, time, settled, zoom, ox, oy) {
    if (!LOOPS.length || !ready) return;
    const seg = segs.find((s) => T <= s.t1) || segs[segs.length - 1];
    const here = seg.kind === "hold" && LOOPS.includes(seg.scene) ? seg.scene : 0;
    // 곧 도착할 장면의 영상을 미리 받아 둔다
    const ahead = segs.find((s) => s.kind === "hold" && LOOPS.includes(s.scene) && s.t1 >= T && s.t0 - T < 1.4);
    if (ahead) loadLoop(ahead.scene);
    const calm = here && settled && Math.abs(lenis.velocity) < 0.04;
    if (!calm) calmAt = time;
    const want = Boolean(calm && time - calmAt > 420 && liveScene === here && live.readyState >= 3);
    if (jump != null) window.__dbg = { T, here, settled, vel: lenis.velocity, calmFor: Math.round(time - calmAt), liveScene, rs: live.readyState, liveOn };
    if (want && !liveOn) {
      liveOn = true;
      clearTimeout(offTimer);
      live.currentTime = 0;
      live.play().catch(() => {});
      live.classList.add("is-on");
    } else if (!want && liveOn && !calm) {
      liveOn = false;
      live.classList.remove("is-on");
      offTimer = setTimeout(() => live.pause(), 450);
    }
    if (liveOn || live.classList.contains("is-on")) live.style.transform = `translate3d(${(ox / (W / innerWidth)).toFixed(2)}px,${(oy / (H / innerHeight)).toFixed(2)}px,0) scale(${zoom.toFixed(5)})`;
  }

  /* ── 6. 한 프레임 그리기 ───────────────────────────────────────── */
  let dirty = true, fShown = 0, zShown = 1, lastT = -1, lastTime = 0;
  function frameAt(T) {
    for (const s of segs) {
      if (T <= s.t1 || s === segs[segs.length - 1]) {
        const k = clamp((T - s.t0) / (s.t1 - s.t0));
        if (s.kind === "fly") return { f: s.f0 + (s.f1 - s.f0) * k, zoom: 1 + 0.035 * (1 - easeInOut(clamp(k / 0.16))) * (s.t0 > 0 ? 1 : 1) };
        return { f: s.f0, zoom: 1 + 0.035 * k }; // 머무는 동안은 아주 천천히 다가간다
      }
    }
    return { f: 0, zoom: 1 };
  }
  function tick(time) {
    lenis.raf(time);
    const p = lenis.limit > 0 ? clamp(lenis.animatedScroll / lenis.limit) : 0;
    const T = p * TOTAL;
    const tgt = frameAt(T);
    // 화면 주사율과 상관없이 같은 속도로 따라가게 한다(60Hz 기준 0.22 / 0.12 / 0.05).
    const dt = Math.min(250, time - (lastTime || time)); lastTime = time;
    const follow = (tau) => 1 - Math.exp(-dt / tau);
    fShown += (tgt.f - fShown) * follow(67);
    if (Math.abs(tgt.f - fShown) < 0.004) fShown = tgt.f;
    zShown += (tgt.zoom - zShown) * follow(130);
    const kp = follow(325); px += (mx - px) * kp; py += (my - py) * kp;
    const moving = Math.abs(tgt.f - fShown) > 0 || Math.abs(tgt.zoom - zShown) > 0.0002 || Math.abs(mx - px) > 0.001 || Math.abs(my - py) > 0.001;
    const zoom = zShown * 1.025, ox = -px * W * 0.012, oy = -py * H * 0.012;
    if (moving || dirty) {
      draw(fShown, zoom, ox, oy);
      dirty = false;
    }
    paintLive(T, time, fShown === tgt.f && Math.abs(tgt.zoom - zShown) < 0.0015, zoom, ox, oy);
    if (T !== lastT) { paintText(T); paintHud(T); lastT = T; }
    requestAnimationFrame(tick);
  }

  /* ── 7. 시작 ───────────────────────────────────────────────────── */
  function start() {
    ready = true;
    root.classList.add("is-ready");
    lenis.start();
    if (jump != null) { lenis.resize(); lenis.scrollTo((lenis.limit * clamp(jump / TOTAL)) | 0, { immediate: true, force: true }); }
    const title = $(".scene--title");
    gsap.from($$(".title span", title), { yPercent: 28, opacity: 0, filter: "blur(18px)", duration: 1.9, ease: "power3.out", stagger: 0.16, delay: 0.55 });
    gsap.from([$(".eyebrow", title), $(".sub", title)], { opacity: 0, y: 14, duration: 1.3, ease: "power2.out", stagger: 0.25, delay: 1.25 });
    sound();
  }

  /* ── 8. 소리(파일이 있을 때만 버튼이 보인다) ───────────────────── */
  async function sound() {
    const btn = $(".sound");
    try {
      const r = await fetch(BASE + "audio/ambient.mp3", { method: "HEAD" });
      if (!r.ok || !/audio/.test(r.headers.get("content-type") || "")) return;
    } catch { return; }
    const audio = new Audio(BASE + "audio/ambient.mp3");
    audio.loop = true; audio.volume = 0; audio.preload = "none";
    btn.hidden = false;
    btn.addEventListener("click", () => {
      const on = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(on));
      $("span", btn).textContent = on ? "소리 끄기" : "소리 켜기";
      if (on) audio.play().catch(() => {});
      gsap.to(audio, { volume: on ? 0.55 : 0, duration: 1.4, ease: "power1.out", onComplete: () => { if (!on) audio.pause(); } });
    });
  }

  resize();
  pump();
  requestAnimationFrame(tick);
}
