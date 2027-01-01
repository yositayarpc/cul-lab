/**
 * CulinaryLab v4.0 — Dark-First Smokehouse / Lab Runtime
 * Zero-backend state persistence, GA4 / Clarity / AdSense loader,
 * Global Error Boundary, Wake Lock, Unit Conversion, Cook Mode & Bug Reporting.
 */

const CULINARY_CONFIG = {
  version: "4.0.0",
  ga4MeasurementId: "",      // e.g. "G-XXXXXXXXXX"
  clarityProjectId: "",      // e.g. "abcd1234ef"
  adsenseClientId: "",       // e.g. "ca-pub-XXXXXXXXXXXXXXXX"
  supportEmail: "yositayar@gmail.com",
  storageKey: "culinarylab_state_v4"
};

let isImperial = false;
let wakeLock = null;

/* ==================== 1. TELEMETRY & ANALYTICS INJECTOR ==================== */
const CulinaryAnalytics = {
  init() {
    if (CULINARY_CONFIG.ga4MeasurementId) {
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${CULINARY_CONFIG.ga4MeasurementId}`;
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("js", new Date());
      window.gtag("config", CULINARY_CONFIG.ga4MeasurementId, { anonymize_ip: true });
    }
    if (CULINARY_CONFIG.clarityProjectId) {
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, "clarity", "script", CULINARY_CONFIG.clarityProjectId);
    }
    if (CULINARY_CONFIG.adsenseClientId) {
      const adScript = document.createElement("script");
      adScript.async = true;
      adScript.crossOrigin = "anonymous";
      adScript.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CULINARY_CONFIG.adsenseClientId}`;
      document.head.appendChild(adScript);
    }
  },
  track(eventName, params = {}) {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, { page_path: window.location.pathname, ...params });
    }
  }
};

/* ==================== 2. GLOBAL ERROR BOUNDARY ==================== */
window.addEventListener("error", (event) => {
  CulinaryAnalytics.track("js_runtime_error", {
    message: event.message || "Unknown JS Error",
    source: event.filename || window.location.pathname,
    line: event.lineno || 0
  });
});

window.addEventListener("unhandledrejection", (event) => {
  CulinaryAnalytics.track("js_promise_rejection", {
    message: String(event.reason || "Unhandled Promise Rejection"),
    source: window.location.pathname
  });
});

/* ==================== 3. LOCALSTORAGE AUTO-SAVE ENGINE ==================== */
const CulinaryStorage = {
  loadAll() {
    try { return JSON.parse(localStorage.getItem(CULINARY_CONFIG.storageKey) || "{}"); }
    catch (e) { return {}; }
  },
  saveAll(data) {
    try { localStorage.setItem(CULINARY_CONFIG.storageKey, JSON.stringify(data)); }
    catch (e) {}
  },
  persistInputs() {
    const state = this.loadAll();
    const pageKey = window.location.pathname.split("/").pop() || "index.html";
    state.prefs = { isImperial };
    state.pages = state.pages || {};
    state.pages[pageKey] = state.pages[pageKey] || {};
    document.querySelectorAll("input[id], select[id]").forEach((el) => {
      state.pages[pageKey][el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    this.saveAll(state);
  },
  restoreInputs() {
    const state = this.loadAll();
    if (state.prefs && state.prefs.isImperial) {
      isImperial = true;
      const unitBtn = document.getElementById("unitToggle");
      if (unitBtn) unitBtn.textContent = "oz / °F";
    }
    const pageKey = window.location.pathname.split("/").pop() || "index.html";
    const savedPage = (state.pages && state.pages[pageKey]) || {};
    const urlParams = new URLSearchParams(window.location.search);
    document.querySelectorAll("input[id], select[id]").forEach((el) => {
      if (urlParams.has(el.id)) {
        if (el.type === "checkbox") el.checked = urlParams.get(el.id) === "1";
        else el.value = urlParams.get(el.id);
      } else if (Object.prototype.hasOwnProperty.call(savedPage, el.id)) {
        if (el.type === "checkbox") el.checked = Boolean(savedPage[el.id]);
        else el.value = savedPage[el.id];
      }
    });
  },
  resetPage() {
    const state = this.loadAll();
    const pageKey = window.location.pathname.split("/").pop() || "index.html";
    if (state.pages && state.pages[pageKey]) {
      delete state.pages[pageKey];
      this.saveAll(state);
    }
    window.history.replaceState({}, "", window.location.pathname);
    window.location.reload();
  }
};

/* ==================== 4. SHARED KITCHEN UTILITIES ==================== */
function fmtW(grams) {
  if (!Number.isFinite(grams)) return "0 g";
  if (!isImperial) return grams >= 100 ? Math.round(grams).toLocaleString() + " g" : grams.toFixed(1) + " g";
  const oz = grams * 0.035274;
  return oz >= 16 ? (oz / 16).toFixed(2) + " lb" : oz.toFixed(2) + " oz";
}

function fmtT(c) {
  if (!Number.isFinite(c)) return "0°C";
  if (!isImperial) return c + "°C";
  return Math.round((c * 9) / 5 + 32) + "°F";
}

function stepInput(id, delta) {
  const el = document.getElementById(id);
  if (!el) return;
  const min = parseFloat(el.min);
  const max = parseFloat(el.max);
  let val = parseFloat(el.value) + delta;
  val = Math.min(max, Math.max(min, Math.round(val * 100) / 100));
  el.value = val;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function toggleUnits() {
  isImperial = !isImperial;
  const btn = document.getElementById("unitToggle");
  if (btn) btn.textContent = isImperial ? "oz / °F" : "g / °C";
  CulinaryStorage.persistInputs();
  CulinaryAnalytics.track("toggle_units", { unit_system: isImperial ? "imperial" : "metric" });
  if (typeof recalcPage === "function") recalcPage();
}

async function toggleWakeLock(forceOn = false) {
  const dot = document.getElementById("wakeDot");
  if (!("wakeLock" in navigator)) {
    if (!forceOn) alert("Keep Awake works on mobile Chrome and Safari.");
    return;
  }
  if (wakeLock && !forceOn) {
    await wakeLock.release();
    wakeLock = null;
    if (dot) dot.className = "w-2 h-2 rounded-full bg-zinc-500 shrink-0";
  } else if (!wakeLock) {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0";
      CulinaryAnalytics.track("enable_wake_lock");
    } catch (e) {}
  }
}

function buildShareableUrl() {
  const url = new URL(window.location.origin + window.location.pathname);
  document.querySelectorAll("input[id], select[id]").forEach((el) => {
    if (el.type === "checkbox") {
      if (el.checked) url.searchParams.set(el.id, "1");
    } else if (el.value !== "") {
      url.searchParams.set(el.id, el.value);
    }
  });
  return url.toString();
}

function copyShareUrl() {
  const shareUrl = buildShareableUrl();
  window.history.replaceState({}, "", shareUrl);
  navigator.clipboard.writeText(shareUrl);
  CulinaryAnalytics.track("share_formula", { url: shareUrl });
  const btn = document.getElementById("shareBtn");
  if (btn) {
    btn.textContent = "Copied!";
    setTimeout(() => (btn.textContent = "Share"), 1600);
  }
}

/* ==================== 5. COOK MODE OVERLAY (TAP-TO-CROSS-OFF) ==================== */
function openCookMode() {
  if (typeof getCookModeItems !== "function") return;
  const { title, items } = getCookModeItems();
  let overlay = document.getElementById("cookModeOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "cookModeOverlay";
    overlay.className = "fixed inset-0 z-50 bg-[#0D0F12]/95 backdrop-blur-md flex flex-col justify-between p-5 sm:p-8 overflow-y-auto";
    document.body.appendChild(overlay);
  }
  const rows = items.map((it, idx) => `
    <button onclick="this.classList.toggle('opacity-40'); this.classList.toggle('line-through');" class="w-full text-left flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-[#181B20] border border-zinc-800 hover:border-amber-500/60 transition active:scale-[0.99]">
      <span class="flex items-center gap-3.5 text-lg sm:text-xl font-semibold text-zinc-100">
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-full border-2 border-amber-500/60 text-amber-400 text-sm font-mono">${idx + 1}</span>
        ${it.label}
      </span>
      <span class="font-mono text-2xl sm:text-3xl font-bold text-amber-400 tabular-nums shrink-0">${it.value}</span>
    </button>
  `).join("");

  overlay.innerHTML = `
    <div class="max-w-2xl w-full mx-auto space-y-5">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-4">
        <div>
          <span class="text-xs font-mono uppercase tracking-widest text-amber-400">Cook Mode · Screen Awake</span>
          <h2 class="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">${title}</h2>
        </div>
        <button onclick="closeCookMode()" class="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-sm">Exit</button>
      </div>
      <p class="text-xs text-zinc-400">Tap any row to cross it off as you measure.</p>
      <div class="space-y-3">${rows}</div>
    </div>
  `;
  overlay.classList.remove("hidden");
  toggleWakeLock(true);
  CulinaryAnalytics.track("open_cook_mode", { title });
}

function closeCookMode() {
  const o = document.getElementById("cookModeOverlay");
  if (o) o.classList.add("hidden");
}

/* ==================== 6. BUG REPORT / FEEDBACK MODAL ==================== */
function injectBugReportModal() {
  if (document.getElementById("bugReportModal")) return;
  const modal = document.createElement("div");
  modal.id = "bugReportModal";
  modal.className = "hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4";
  modal.innerHTML = `
    <div class="bg-[#16191D] border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-zinc-100">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold">Report a Bug / Suggest a Tool</h3>
        <button onclick="closeBugModal()" class="text-zinc-400 hover:text-white text-xl font-bold">&times;</button>
      </div>
      <p class="text-xs text-zinc-400">Your current calculator URL and viewport info attach automatically.</p>
      <textarea id="bugNotes" rows="4" placeholder="What happened, or which calculator should we build next?" class="w-full p-3 rounded-xl bg-[#0F1115] border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"></textarea>
      <div class="flex items-center justify-end gap-2">
        <button onclick="closeBugModal()" class="px-4 py-2 text-xs font-bold rounded-xl border border-zinc-700 text-zinc-300">Cancel</button>
        <button onclick="submitBugReport()" class="px-4 py-2 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950">Send</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

function openBugModal() {
  injectBugReportModal();
  document.getElementById("bugReportModal").classList.remove("hidden");
}

function closeBugModal() {
  const m = document.getElementById("bugReportModal");
  if (m) m.classList.add("hidden");
}

function submitBugReport() {
  const notes = (document.getElementById("bugNotes")?.value || "").trim();
  const diag = [
    `Page: ${buildShareableUrl()}`,
    `Units: ${isImperial ? "Imperial" : "Metric"}`,
    `Viewport: ${window.innerWidth}x${window.innerHeight}`
  ].join("%0D%0A");
  const subject = encodeURIComponent("[CulinaryLab Feedback] " + (document.title.split("—")[0].trim()));
  const body = encodeURIComponent(notes) + "%0D%0A%0D%0A--- Diagnostics ---%0D%0A" + diag;
  window.location.href = `mailto:${CULINARY_CONFIG.supportEmail}?subject=${subject}&body=${body}`;
  closeBugModal();
}

/* ==================== 7. PRESET CHIP HELPER ==================== */
function setActiveChip(containerId, activeBtn) {
  const c = document.getElementById(containerId);
  if (!c) return;
  c.querySelectorAll("button").forEach(b => {
    b.classList.remove("bg-amber-500", "text-zinc-950", "border-amber-500");
    b.classList.add("bg-[#1C2026]", "text-zinc-300", "border-zinc-700/80");
  });
  activeBtn.classList.add("bg-amber-500", "text-zinc-950", "border-amber-500");
  activeBtn.classList.remove("bg-[#1C2026]", "text-zinc-300", "border-zinc-700/80");
}

/* ==================== 8. BOOTSTRAP ==================== */
window.addEventListener("DOMContentLoaded", () => {
  CulinaryAnalytics.init();
  CulinaryStorage.restoreInputs();
  document.addEventListener("input", () => CulinaryStorage.persistInputs());
  document.addEventListener("change", () => CulinaryStorage.persistInputs());
  if (typeof recalcPage === "function") recalcPage();
});
