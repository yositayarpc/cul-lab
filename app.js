/**
 * CulinaryLab Central Runtime & Telemetry Engine (app.js)
 * Zero-backend state persistence, GA4 / Microsoft Clarity / AdSense loader,
 * Global Error Boundary, Wake Lock, Unit Conversion, and Bug Reporting.
 */

const CULINARY_CONFIG = {
  ga4MeasurementId: "",      // e.g. "G-XXXXXXXXXX"
  clarityProjectId: "",      // e.g. "abcd1234ef"
  adsenseClientId: "",       // e.g. "ca-pub-XXXXXXXXXXXXXXXX"
  supportEmail: "yositayar@gmail.com",
  version: "3.0.0",
  storageKey: "culinarylab_state_v3"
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
      window.gtag("event", eventName, {
        page_path: window.location.pathname,
        ...params
      });
    }
  }
};

/* ==================== 2. GLOBAL ERROR BOUNDARY ==================== */
window.addEventListener("error", (event) => {
  const payload = {
    message: event.message || "Unknown JS Error",
    source: event.filename || window.location.pathname,
    line: event.lineno || 0,
    col: event.colno || 0
  };
  console.error("[CulinaryLab Error]", payload);
  CulinaryAnalytics.track("js_runtime_error", payload);
});

window.addEventListener("unhandledrejection", (event) => {
  const payload = {
    message: String(event.reason || "Unhandled Promise Rejection"),
    source: window.location.pathname
  };
  console.error("[CulinaryLab Promise Rejection]", payload);
  CulinaryAnalytics.track("js_promise_rejection", payload);
});

/* ==================== 3. LOCALSTORAGE AUTO-SAVE ENGINE ==================== */
const CulinaryStorage = {
  loadAll() {
    try {
      return JSON.parse(localStorage.getItem(CULINARY_CONFIG.storageKey) || "{}");
    } catch (e) {
      return {};
    }
  },

  saveAll(data) {
    try {
      localStorage.setItem(CULINARY_CONFIG.storageKey, JSON.stringify(data));
    } catch (e) {
      // Ignore quota or private-mode restrictions
    }
  },

  persistInputs() {
    const state = this.loadAll();
    const pageKey = window.location.pathname.split("/").pop() || "index.html";
    state.prefs = {
      isImperial,
      dark: document.documentElement.classList.contains("dark")
    };
    state.pages = state.pages || {};
    state.pages[pageKey] = state.pages[pageKey] || {};

    document.querySelectorAll("input[id], select[id]").forEach((el) => {
      if (el.type === "checkbox") {
        state.pages[pageKey][el.id] = el.checked;
      } else {
        state.pages[pageKey][el.id] = el.value;
      }
    });
    this.saveAll(state);
  },

  restoreInputs() {
    const state = this.loadAll();
    if (state.prefs) {
      if (state.prefs.dark) document.documentElement.classList.add("dark");
      if (state.prefs.isImperial) {
        isImperial = true;
        const unitBtn = document.getElementById("unitToggle");
        if (unitBtn) unitBtn.textContent = "oz / °F";
      }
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

async function toggleWakeLock() {
  const dot = document.getElementById("wakeDot");
  if (!("wakeLock" in navigator)) {
    alert("Keep Awake is supported on mobile Chrome and Safari.");
    return;
  }
  if (wakeLock) {
    await wakeLock.release();
    wakeLock = null;
    if (dot) dot.className = "w-2 h-2 rounded-full bg-stone-400";
  } else {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-500 animate-pulse";
      CulinaryAnalytics.track("enable_wake_lock");
    } catch (e) {}
  }
}

function toggleTheme() {
  document.documentElement.classList.toggle("dark");
  CulinaryStorage.persistInputs();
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
    setTimeout(() => (btn.textContent = "Share"), 1800);
  }
}

/* ==================== 5. BUG REPORT / FEEDBACK MODAL ==================== */
function injectBugReportModal() {
  if (document.getElementById("bugReportModal")) return;
  const modal = document.createElement("div");
  modal.id = "bugReportModal";
  modal.className = "hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4";
  modal.innerHTML = `
    <div class="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-extrabold">Report a Bug or Suggest a Tool</h3>
        <button onclick="closeBugModal()" class="text-stone-400 hover:text-stone-700 dark:hover:text-white text-xl font-bold">&times;</button>
      </div>
      <p class="text-xs text-stone-500 dark:text-stone-400">Your current calculator URL and browser diagnostics are attached automatically so we can reproduce any issue.</p>
      <textarea id="bugNotes" rows="4" placeholder="Describe what happened or which calculator formula you'd like added..." class="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-sm focus:outline-none focus:border-orange-500"></textarea>
      <div class="flex items-center justify-end gap-2">
        <button onclick="closeBugModal()" class="px-4 py-2 text-xs font-bold rounded-xl border border-stone-300 dark:border-stone-700">Cancel</button>
        <button onclick="submitBugReport()" class="px-4 py-2 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-700 text-white">Send Report</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

function openBugModal() {
  injectBugReportModal();
  document.getElementById("bugReportModal").classList.remove("hidden");
  CulinaryAnalytics.track("open_bug_modal");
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
    `Viewport: ${window.innerWidth}x${window.innerHeight}`,
    `UA: ${navigator.userAgent}`
  ].join("%0D%0A");
  const subject = encodeURIComponent("[CulinaryLab Feedback] " + (document.title.split("—")[0].trim()));
  const body = encodeURIComponent(notes) + "%0D%0A%0D%0A--- Diagnostics ---%0D%0A" + diag;
  CulinaryAnalytics.track("submit_bug_report");
  window.location.href = `mailto:${CULINARY_CONFIG.supportEmail}?subject=${subject}&body=${body}`;
  closeBugModal();
}

/* ==================== 6. BOOTSTRAP ON PAGE LOAD ==================== */
window.addEventListener("DOMContentLoaded", () => {
  CulinaryAnalytics.init();
  CulinaryStorage.restoreInputs();

  document.addEventListener("input", () => CulinaryStorage.persistInputs());
  document.addEventListener("change", () => CulinaryStorage.persistInputs());

  if (typeof recalcPage === "function") {
    recalcPage();
  }
});
