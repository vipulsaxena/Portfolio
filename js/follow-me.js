/* Follow Me — overlay + realtime client. Loaded only during present/follow. */
(function (global) {
  "use strict";

  if (global.__vipulFollowMeStarted) return;
  global.__vipulFollowMeStarted = true;

  var PAGES = {
    index: "index.html",
    about: "about.html",
    olx: "olx.html",
    n26: "n26.html",
    gomart: "gomart.html",
    raisin: "raisin.html",
    goplay: "goplay.html",
    instalively: "instalively.html",
    "silent-ninja": "silent-ninja-redesign.html",
  };

  var PRESENTATION_PAGES = {
    olx: "olx-presentation.html",
    n26: "n26-presentation.html",
    gomart: "gomart-presentation.html",
    raisin: "raisin-presentation.html",
  };

  var DECK_PAGE_IDS = {
    olx: 1,
    n26: 1,
    gomart: 1,
    raisin: 1,
  };

  var FILE_TO_PAGE = {
    "": "index",
    "/": "index",
    "index.html": "index",
    "about.html": "about",
    "olx.html": "olx",
    "olx-presentation.html": "olx",
    "n26.html": "n26",
    "n26-presentation.html": "n26",
    "gomart.html": "gomart",
    "gomart-presentation.html": "gomart",
    "raisin.html": "raisin",
    "raisin-presentation.html": "raisin",
    "goplay.html": "goplay",
    "instalively.html": "instalively",
    "silent-ninja-redesign.html": "silent-ninja",
    "present": "index",
    "present/": "index",
    "present/index.html": "index",
    "presentation": "index",
    "presentation/": "index",
    "presentation/index.html": "index",
  };

  var FOLLOW_KEY = "vipulFollow";
  var PRESENT_KEY = "vipulPresent";
  var PENDING_NAV_KEY = "vipulFmPending";
  var LOG_KEY = "vipulPresentLog";

  var apiBase =
    (global.VIPUL_CHAT_CONFIG && global.VIPUL_CHAT_CONFIG.API_BASE_URL) ||
    "https://portfolio-chat.vipul-saxena01.workers.dev";

  var role = null; /* presenter | audience */
  var sessionId = null;
  var presenterToken = null;
  var participantId = null;
  var following = false;
  var paused = false;
  var ended = false;
  var applyingRemote = false;
  var applyingRemoteTimer = null;
  var gestureDelta = 0;
  var gestureResetTimer = null;
  var touchStart = null;
  var lastRemoteTs = 0;
  var ws = null;
  var reconnectTimer = null;
  var reconnectDelay = 500;
  var pingTimer = null;
  var presenterAwayTimer = null;
  var scrollTimer = null;
  var lastSent = null;
  var counts = { connected: 0, following: 0, presenterConnected: true };
  var chip = null;
  var endedEl = null;
  var lastSection = null;
  var lastHighlight = null;
  var highlightTimer = null;
  var highlightClearTimer = null;

  var CASE_STUDY_PAGES = {
    olx: 1,
    n26: 1,
    gomart: 1,
    raisin: 1,
    goplay: 1,
    instalively: 1,
    "silent-ninja": 1,
  };

  function storageGet(key) {
    try {
      var raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, val) {
    try {
      sessionStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function storageDel(key) {
    try {
      sessionStorage.removeItem(key);
    } catch (e) {}
  }

  /** Asks the server to open the case studies to followers of this session. */
  function ensureAccess() {
    if (/(?:^|;\s*)folio_ui=/.test(document.cookie)) return Promise.resolve();
    return fetch("/auth/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session: sessionId }),
    }).then(
      function () {
        if (global.PortfolioGate) global.PortfolioGate.syncCards();
      },
      function () {}
    );
  }

  function currentPageId() {
    var path = location.pathname.replace(/\/+$/, "");
    var file = path.split("/").pop() || "";
    if (isPresentPage()) return "present";
    if (path.indexOf("/admin") !== -1) return "admin";
    if (FILE_TO_PAGE[file]) return FILE_TO_PAGE[file];
    if (FILE_TO_PAGE[path]) return FILE_TO_PAGE[path];
    return "index";
  }

  function isPresentPage() {
    var path = location.pathname;
    if (/\/admin\/presentation(\/|$)/.test(path)) return true;
    if (/\/present(\/|$|\.html)/.test(path) && path.indexOf("/admin") === -1) return true;
    return false;
  }

  function isAdminPage() {
    return location.pathname.indexOf("/admin") !== -1;
  }

  function isPrivatePage() {
    return isPresentPage() || isAdminPage();
  }

  function isCaseStudyPage() {
    return !!CASE_STUDY_PAGES[currentPageId()];
  }

  function tabValue(el) {
    return (
      el.getAttribute("data-fm-value") ||
      el.getAttribute("data-tab") ||
      el.getAttribute("data-bg") ||
      el.getAttribute("data-audit") ||
      el.getAttribute("data-persona-id") ||
      el.getAttribute("data-persona") ||
      el.getAttribute("data-research-view") ||
      el.getAttribute("data-variant") ||
      el.getAttribute("data-variant-id") ||
      ""
    );
  }

  function widgetTabs(root) {
    return root.querySelectorAll(
      '[role="tab"], [data-tab], [data-bg], [data-audit], [data-persona-id], [data-persona], [data-research-view], [data-variant-id]'
    );
  }

  function readComparePct(root) {
    var handle = root.querySelector(".compare__handle, .handle");
    if (handle && handle.style.left) {
      var n = parseFloat(handle.style.left);
      if (Number.isFinite(n)) return String(Math.round(n));
    }
    return root.getAttribute("data-fm-value") || root.getAttribute("data-fm-pct") || "50";
  }

  function applyCompare(root, want) {
    var p = parseInt(want, 10);
    if (!Number.isFinite(p)) return;
    p = Math.max(0, Math.min(100, p));
    var before = root.querySelector(".compare__before");
    var after = root.querySelector(".after-layer");
    var handle = root.querySelector(".compare__handle, .handle");
    var clip = "inset(0 " + (100 - p) + "% 0 0)";
    if (before) before.style.clipPath = clip;
    if (after) after.style.clipPath = clip;
    if (handle) handle.style.left = p + "%";
    root.setAttribute("data-fm-value", String(p));
  }

  function readCarouselIndex(root) {
    var stored = root.getAttribute("data-fm-value");
    if (stored != null && stored !== "") return stored;
    var dots = root.querySelectorAll(
      "[data-carousel-dots] button, [data-nav-carousel-dots] button, .dot, .nav-carousel__dot, .post-mvp-carousel__dot"
    );
    for (var i = 0; i < dots.length; i++) {
      if (dots[i].getAttribute("aria-current") === "true") return String(i);
    }
    return "0";
  }

  function applyCarousel(root, want) {
    var n = parseInt(want, 10);
    if (!Number.isFinite(n)) return;
    var track = root.querySelector(
      "[data-carousel-track], [data-nav-carousel-track], .post-mvp-carousel__track"
    );
    var slides = track ? track.children.length : 0;
    if (slides > 0) {
      n = ((n % slides) + slides) % slides;
      if (root.hasAttribute("data-post-mvp-carousel")) {
        track.style.transform = "translate3d(-" + n * 100 + "%, 0, 0)";
      } else {
        track.style.transform = "translateX(-" + n * 100 + "%)";
      }
      root.setAttribute("data-fm-value", String(n));
      var dots = root.querySelectorAll(
        "[data-carousel-dots] button, [data-nav-carousel-dots] button, .dot, .nav-carousel__dot, .post-mvp-carousel__dot"
      );
      for (var d = 0; d < dots.length; d++) {
        var on = d === n;
        dots[d].setAttribute("aria-current", on ? "true" : "false");
        dots[d].setAttribute("aria-selected", String(on));
        dots[d].classList.toggle("is-active", on);
      }
      if (root.hasAttribute("data-post-mvp-carousel")) {
        var slideEls = root.querySelectorAll(".post-mvp-carousel__slide");
        for (var s = 0; s < slideEls.length; s++) {
          slideEls[s].classList.toggle("is-active", s === n);
        }
      }
    }
    if (global.PortfolioCarousel && typeof global.PortfolioCarousel.go === "function") {
      global.PortfolioCarousel.go(root, n);
    }
  }

  function readWidgetValue(root) {
    var kind = root.getAttribute("data-fm-kind") || "";
    if (kind === "compare" || root.classList.contains("compare") || root.hasAttribute("data-compare")) {
      return readComparePct(root);
    }
    if (
      kind === "carousel" ||
      root.hasAttribute("data-carousel") ||
      root.hasAttribute("data-nav-carousel") ||
      root.hasAttribute("data-post-mvp-carousel")
    ) {
      return readCarouselIndex(root);
    }
    if (kind === "hero") {
      var hover = root.getAttribute("data-hover-item");
      return hover != null && hover !== "" ? String(hover) : "none";
    }
    if (kind === "why" || kind === "proto" || kind === "tip" || kind === "chips") {
      return root.getAttribute("data-fm-value") || "none";
    }
    if (kind === "phase") {
      return root.getAttribute("data-fm-value") || root.getAttribute("data-default") || "1";
    }
    if (kind === "validation" || kind === "panzoom") {
      return root.getAttribute("data-fm-value") || "";
    }
    if (kind === "variant") {
      return root.getAttribute("data-fm-value") || root.getAttribute("data-default") || "a";
    }
    var stored = root.getAttribute("data-fm-value");
    if (stored) return stored;
    var active =
      root.querySelector('[aria-selected="true"]') ||
      root.querySelector(".is-active") ||
      root.querySelector(".prototype-persona-tab--active") ||
      root.querySelector(".audit-item.active");
    return active ? tabValue(active) : "";
  }

  function readWidgets() {
    var out = {};
    forEachWidget(function (root) {
      var id = root.getAttribute("data-fm-widget");
      if (!id) return;
      var val = readWidgetValue(root);
      if (!val) return;
      out[id] = val;
      if (root.getAttribute("data-fm-kind") === "hero") {
        out[id + "-press"] = root.querySelector(".is-pressed") ? "1" : "0";
      }
    });
    return Object.keys(out).length ? out : null;
  }

  function widgetsKey(w) {
    if (!w) return "";
    return Object.keys(w)
      .sort()
      .map(function (k) {
        return k + "=" + w[k];
      })
      .join("&");
  }

  function applyOlxBg(root, want) {
    root.querySelectorAll("[data-bg]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-bg") === want));
    });
    var scope = root.closest(".slide") || widgetSearchRoot() || document;
    scope.querySelectorAll("[data-bg-shot]").forEach(function (s) {
      s.classList.toggle("active", s.getAttribute("data-bg-shot") === want);
    });
  }

  function applyAudit(root, want) {
    root.querySelectorAll("[data-audit]").forEach(function (it) {
      it.classList.toggle("active", it.getAttribute("data-audit") === want);
    });
    var stage =
      (root.closest(".slide") && root.closest(".slide").querySelector("#auditStage")) ||
      document.getElementById("auditStage");
    if (!stage) return;
    stage.querySelectorAll("[data-audit-shot]").forEach(function (sh) {
      sh.classList.toggle("active", sh.getAttribute("data-audit-shot") === want);
    });
  }

  function applyWhy(want) {
    var scope = widgetSearchRoot();
    var clearRoot = scope || document;
    clearRoot.querySelectorAll(".why-proof__frame.is-remote-hover").forEach(function (el) {
      el.classList.remove("is-remote-hover");
    });
    var wrap = findWidget("raisin-why") || clearRoot.querySelector('[data-fm-kind="why"]');
    if (wrap) wrap.setAttribute("data-fm-value", want || "none");
    if (!want || want === "none") return;
    var frameHost = wrap || clearRoot;
    var frame = frameHost.querySelector('.why-proof__frame[data-fm-why="' + want + '"]');
    if (frame) frame.classList.add("is-remote-hover");
  }

  function applyTip(root, want) {
    root.querySelectorAll(".chip--tip.is-remote-hover").forEach(function (el) {
      el.classList.remove("is-remote-hover");
    });
    root.setAttribute("data-fm-value", want || "none");
    if (!want || want === "none") return;
    var chip = root.querySelector('.chip--tip[data-fm-tip="' + want + '"]');
    if (chip) chip.classList.add("is-remote-hover");
  }

  function applyTradeOff(root, want) {
    var switchRoot = root.hasAttribute("data-trade-off-switcher")
      ? root
      : root.querySelector("[data-trade-off-switcher]");
    if (!switchRoot) return;
    var v = want === "b" || want === "a" ? want : String(want);
    var tab = switchRoot.querySelector('.trade-off-switcher__tab[data-variant="' + v + '"]');
    var option = switchRoot.querySelector('.trade-off__option[data-tradeoff-variant="' + v + '"]');
    if (tab) tab.click();
    else if (option) option.click();
    switchRoot.setAttribute("data-fm-value", v);
  }

  function applyWidgets(widgets) {
    if (!widgets) return;
    holdRemote(400);
    Object.keys(widgets).forEach(function (id) {
      if (id.slice(-6) === "-press") return;
      var root = findWidget(id);
      if (!root) return;
      var want = widgets[id];
      var kind = root.getAttribute("data-fm-kind") || "";
      if (kind === "compare" || root.hasAttribute("data-compare")) {
        applyCompare(root, want);
        return;
      }
      if (
        kind === "carousel" ||
        root.hasAttribute("data-carousel") ||
        root.hasAttribute("data-nav-carousel") ||
        root.hasAttribute("data-post-mvp-carousel")
      ) {
        applyCarousel(root, want);
        return;
      }
      if (kind === "hero") {
        if (global.RaisinHero && typeof global.RaisinHero.set === "function") {
          global.RaisinHero.set(want, widgets[id + "-press"] === "1");
        }
        return;
      }
      if (kind === "why") {
        applyWhy(want);
        root.setAttribute("data-fm-value", want);
        return;
      }
      if (kind === "tip" || kind === "chips") {
        applyTip(root, want);
        return;
      }
      if (kind === "phase") {
        var phaseTab = root.querySelector(
          '.exploration-wizard__stepper .trade-off-switcher__tab[data-step="' +
            want +
            '"], .phase-wizard__stepper .trade-off-switcher__tab[data-step="' +
            want +
            '"]'
        );
        if (phaseTab) phaseTab.click();
        root.setAttribute("data-fm-value", want);
        return;
      }
      if (kind === "validation" || kind === "panzoom") {
        if (global.PortfolioPresentFm && typeof global.PortfolioPresentFm.apply === "function") {
          global.PortfolioPresentFm.apply(id, want);
        } else if (typeof root._fmApply === "function") {
          root._fmApply(want);
        }
        root.setAttribute("data-fm-value", want);
        return;
      }
      if (kind === "variant" || root.hasAttribute("data-trade-off-switcher")) {
        applyTradeOff(root, want);
        return;
      }
      if (kind === "proto") {
        var key = root.getAttribute("data-proto-cycle");
        var n = parseInt(want, 10);
        if (global.PortfolioProto && typeof global.PortfolioProto.go === "function" && key) {
          global.PortfolioProto.go(key, n);
        }
        return;
      }
      if (root.id === "bgSeg" || root.getAttribute("data-fm-widget") === "olx-bg") {
        applyOlxBg(root, want);
        return;
      }
      if (root.id === "auditList" || kind === "audit") {
        applyAudit(root, want);
        return;
      }
      var tabs = widgetTabs(root);
      for (var i = 0; i < tabs.length; i++) {
        if (tabValue(tabs[i]) !== want) continue;
        if (tabs[i].getAttribute("aria-selected") === "true" || tabs[i].classList.contains("is-active")) {
          return;
        }
        tabs[i].click();
        return;
      }
    });
  }

  function stampLightboxKeys() {
    if (!global.PortfolioLightbox || typeof global.PortfolioLightbox.stampSyncKeys !== "function") return;
    var scope = widgetSearchRoot();
    global.PortfolioLightbox.stampSyncKeys(scope || document);
  }

  function stampHighlightIds() {
    if (!isCaseStudyPage() && !isDeckPage()) return;
    var scope = widgetSearchRoot();
    var nodes;
    if (scope) {
      nodes = scope.querySelectorAll(
        "a, button, [data-lightbox], video[data-lightbox], .why-proof__media img, .filmstrip__item img, [data-audit], .why-proof__frame, [role='tab'], .audit-item"
      );
    } else {
      nodes = document.querySelectorAll(
        "a, button, [data-lightbox], video[data-lightbox], .why-proof__media img, .filmstrip__item img, [data-audit], .why-proof__frame, [role='tab'], .audit-item"
      );
    }
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (isHiddenWidgetSource(el)) continue;
      if (el.closest(".follow-chip, .follow-ended, .shell-header, .vipul-chat, .gfq-root, [data-fm-skip]")) {
        continue;
      }
      if (!el.getAttribute("data-fm-id")) {
        el.setAttribute("data-fm-id", "e" + n);
      }
      n++;
    }
    stampLightboxKeys();
  }

  function readLightbox() {
    if (!global.PortfolioLightbox) return null;
    return global.PortfolioLightbox.getState();
  }

  function applyLightbox(id, deferMs) {
    if (!global.PortfolioLightbox) return;
    if (id === undefined) return;
    var attempts = 0;
    var run = function () {
      holdRemote(500);
      stampLightboxKeys();
      if (!id) {
        global.PortfolioLightbox.apply(null);
        return;
      }
      var found =
        global.PortfolioLightbox.findMediaBySyncKey &&
        global.PortfolioLightbox.findMediaBySyncKey(id);
      if (!found && attempts < 6) {
        attempts++;
        setTimeout(run, attempts * 100);
        return;
      }
      global.PortfolioLightbox.apply(id);
    };
    if (deferMs) setTimeout(run, deferMs);
    else run();
  }

  function applyHighlight(id) {
    document.querySelectorAll(".fm-hit").forEach(function (el) {
      el.classList.remove("fm-hit");
    });
    clearTimeout(highlightClearTimer);
    if (!id || !isCaseStudyPage()) return;
    var el = document.querySelector('[data-fm-id="' + id + '"]');
    if (!el) return;
    el.classList.add("fm-hit");
    highlightClearTimer = setTimeout(function () {
      el.classList.remove("fm-hit");
    }, 1400);
  }

  function setPresenterHighlight(id) {
    lastHighlight = id;
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(function () {
      lastHighlight = null;
      broadcastLocal(true);
    }, 1400);
  }

  function isDeckPage() {
    var path = location.pathname.replace(/\/+$/, "");
    var file = path.split("/").pop() || "";
    return /-presentation\.html$/.test(file);
  }

  function presentSourceEl() {
    return document.getElementById("present-source");
  }

  /** Limit widget I/O to the visible slide (deck or Raisin present-stage). */
  function widgetSearchRoot() {
    var stage = document.getElementById("present-stage");
    if (stage && stage.children.length) return stage;
    if (isDeckPage() && global.PortfolioDeck) {
      var slide = document.querySelector(".slide.is-active");
      if (slide) return slide;
    }
    return null;
  }

  function isHiddenWidgetSource(el) {
    var source = presentSourceEl();
    return !!(source && source.contains(el));
  }

  function findWidget(id) {
    var scope = widgetSearchRoot();
    if (scope) return scope.querySelector('[data-fm-widget="' + id + '"]');
    var nodes = document.querySelectorAll('[data-fm-widget="' + id + '"]');
    for (var i = 0; i < nodes.length; i++) {
      if (!isHiddenWidgetSource(nodes[i])) return nodes[i];
    }
    return null;
  }

  function forEachWidget(cb) {
    var scope = widgetSearchRoot();
    if (scope) {
      scope.querySelectorAll("[data-fm-widget]").forEach(cb);
      return;
    }
    document.querySelectorAll("[data-fm-widget]").forEach(function (root) {
      if (!isHiddenWidgetSource(root)) cb(root);
    });
  }

  function deckModeForPage(page) {
    if (!DECK_PAGE_IDS[page]) return null;
    return isDeckPage();
  }

  /** Resolve deck vs web when the relay omits `deck` (older worker build). */
  function wantDeckMode(state) {
    if (!state || !DECK_PAGE_IDS[state.page]) return false;
    if (state.deck === true) return true;
    if (state.deck === false) return false;
    if (state.slide != null && state.slide >= 1) return true;
    if (state.section) return false;
    return false;
  }

  function persistPendingNav(state) {
    if (!state) return;
    try {
      sessionStorage.setItem(PENDING_NAV_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function consumePendingNav() {
    try {
      var raw = sessionStorage.getItem(PENDING_NAV_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(PENDING_NAV_KEY);
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function hrefFor(page, slide, deck) {
    var useDeck = !!deck && PRESENTATION_PAGES[page];
    var file = useDeck ? PRESENTATION_PAGES[page] : PAGES[page] || "index.html";
    var qs = useDeck && page === "olx" ? "?present=1" : "";
    var hash = slide ? "#" + slide : "";
    return "/" + file + qs + hash;
  }

  function activeScroller() {
    var stage = document.getElementById("present-stage");
    if (stage && global.PortfolioDeck) return stage;
    var deck = global.PortfolioDeck;
    if (deck) {
      var active = document.querySelector(".slide.is-active");
      if (active) return active;
      var slides = document.querySelectorAll(".slide");
      var idx = typeof deck.getIndex === "function" ? deck.getIndex() : 0;
      return slides[idx] || null;
    }
    return document.scrollingElement || document.documentElement;
  }

  function readScrollRatio() {
    var el = activeScroller();
    if (!el) return null;
    var max = el.scrollHeight - el.clientHeight;
    if (max <= 4) return 0;
    return Math.max(0, Math.min(1, el.scrollTop / max));
  }

  function holdRemote(ms) {
    applyingRemote = true;
    clearTimeout(applyingRemoteTimer);
    applyingRemoteTimer = setTimeout(function () {
      applyingRemote = false;
    }, ms || 1000);
  }

  function writeScrollRatio(ratio) {
    if (ratio == null || !Number.isFinite(ratio)) return;
    var el = activeScroller();
    if (!el) return;
    var max = el.scrollHeight - el.clientHeight;
    if (max <= 4) return;
    holdRemote(1000);
    el.scrollTo({ top: ratio * max, behavior: "smooth" });
  }

  function raisinSection() {
    if (currentPageId() !== "raisin") return null;
    var ids = [
      "hero",
      "why",
      "journey-intro",
      "period-1",
      "period-2",
      "period-3",
      "period-4",
      "proof",
      "contact",
    ];
    var mid = window.innerHeight * 0.4;
    var best = null;
    var bestDist = Infinity;
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var r = el.getBoundingClientRect();
      var dist = Math.abs(r.top - mid);
      if (r.bottom > 80 && dist < bestDist) {
        bestDist = dist;
        best = id;
      }
    });
    return best;
  }

  function olxSection() {
    if (currentPageId() !== "olx") return null;
    var ids = [
      "hero",
      "context",
      "case-intro",
      "period-1",
      "period-2",
      "period-3",
      "period-4",
      "outcome",
      "highlights",
      "contact",
    ];
    var mid = window.innerHeight * 0.4;
    var best = null;
    var bestDist = Infinity;
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var r = el.getBoundingClientRect();
      var dist = Math.abs(r.top - mid);
      if (r.bottom > 80 && dist < bestDist) {
        bestDist = dist;
        best = id;
      }
    });
    return best;
  }

  function caseStudySection() {
    var page = currentPageId();
    if (page === "raisin") return raisinSection();
    if (page === "olx") return olxSection();
    return null;
  }

  function localState() {
    var page = currentPageId();
    if (page === "present" || page === "admin") return null;
    var slide = null;
    if (global.PortfolioDeck && typeof global.PortfolioDeck.getIndex === "function") {
      slide = global.PortfolioDeck.getIndex() + 1;
    }
    var deck = deckModeForPage(page);
    return {
      page: page,
      deck: deck,
      slide: slide,
      section: deck ? null : caseStudySection(),
      scroll: readScrollRatio(),
      widgets: readWidgets(),
      highlight: isCaseStudyPage() ? lastHighlight : null,
      lightbox: readLightbox(),
      ts: Date.now(),
    };
  }

  function sameView(a, b) {
    if (!a || !b) return false;
    return (
      a.page === b.page &&
      wantDeckMode(a) === wantDeckMode(b) &&
      a.slide === b.slide &&
      a.section === b.section &&
      widgetsKey(a.widgets) === widgetsKey(b.widgets) &&
      (a.highlight || "") === (b.highlight || "") &&
      (a.lightbox || "") === (b.lightbox || "")
    );
  }

  function applyState(state) {
    if (!state || ended) return;
    if (!state.page || state.page === "present" || state.page === "admin") return;
    if (state.ts && state.ts < lastRemoteTs) return;
    lastRemoteTs = state.ts || Date.now();

    var here = currentPageId();
    if (here === "present" || here === "admin") return;

    var wantDeck = wantDeckMode(state);
    var onDeck = isDeckPage();
    if (state.page !== here || wantDeck !== onDeck) {
      applyingRemote = true;
      lastSection = null;
      lastHighlight = null;
      persistPendingNav(state);
      ensureAccess().then(function () {
        location.assign(hrefFor(state.page, state.slide, wantDeck));
      });
      return;
    }

    holdRemote(1000);
    var slideChanged = false;
    if (wantDeck && state.slide && global.PortfolioDeck && typeof global.PortfolioDeck.go === "function") {
      var idx = state.slide - 1;
      if (global.PortfolioDeck.getIndex() !== idx) {
        slideChanged = true;
        global.PortfolioDeck.go(idx);
      }
    }
    if (!wantDeck && state.section && (here === "raisin" || here === "olx")) {
      var el = document.getElementById(state.section);
      if (el && lastSection !== state.section) {
        lastSection = state.section;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (state.scroll != null) {
        setTimeout(function () {
          writeScrollRatio(state.scroll);
        }, slideChanged ? 80 : 0);
      }
    } else if (state.scroll != null) {
      setTimeout(function () {
        writeScrollRatio(state.scroll);
      }, slideChanged ? 120 : 0);
    }
    applyWidgets(state.widgets);
    applyHighlight(state.highlight);
    applyLightbox(state.lightbox, slideChanged ? 160 : 0);
  }

  function wsUrl() {
    var http = apiBase.replace(/\/+$/, "");
    var proto = http.indexOf("https:") === 0 ? "wss:" : "ws:";
    var host = http.replace(/^https?:/, "");
    return proto + host + "/api/present/ws?session=" + encodeURIComponent(sessionId);
  }

  function send(msg) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  }

  function persistAudience() {
    storageSet(FOLLOW_KEY, {
      sessionId: sessionId,
      participantId: participantId,
      following: following,
      paused: paused,
    });
  }

  function persistPresenter() {
    var val = { sessionId: sessionId, presenterToken: presenterToken };
    storageSet(PRESENT_KEY, val);
    try {
      localStorage.setItem(PRESENT_KEY, JSON.stringify(val));
    } catch (e) {}
  }

  function readPresenter() {
    var fromSession = storageGet(PRESENT_KEY);
    if (fromSession && fromSession.sessionId) return fromSession;
    try {
      var raw = localStorage.getItem(PRESENT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearPresenter() {
    storageDel(PRESENT_KEY);
    try {
      localStorage.removeItem(PRESENT_KEY);
    } catch (e) {}
  }

  function readSessionLog() {
    try {
      var raw = localStorage.getItem(LOG_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function writeSessionLog(list) {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(0, 40)));
    } catch (e) {}
  }

  function logEntryKey(item) {
    return String(item.sessionId || "") + ":" + String(item.endedAt || "");
  }

  function deleteSessionLog(key) {
    writeSessionLog(
      readSessionLog().filter(function (item) {
        return logEntryKey(item) !== key;
      })
    );
  }

  function appendSessionLog(entry) {
    var list = readSessionLog();
    list.unshift(entry);
    writeSessionLog(list);
  }

  var LOG_TRASH =
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
    '<path d="M3.5 4.5h9M6.5 4.5V3.2A.7.7 0 0 1 7.2 2.5h1.6a.7.7 0 0 1 .7.7v1.3M5 4.5l.4 8.2a1 1 0 0 0 1 .8h3.2a1 1 0 0 0 1-.8L11 4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</svg>";

  function renderSessionLog() {
    var list = readSessionLog();
    if (!list.length) return "";
    var rows = list
      .map(function (item) {
        var when = item.endedAt ? new Date(item.endedAt).toLocaleString() : "";
        var dur = formatDuration(item.durationMs || 0);
        var peak = item.peakFollowing != null ? item.peakFollowing : item.following || 0;
        var key = logEntryKey(item);
        return (
          "<li>" +
          '<div class="present-log__text">' +
          '<span class="present-log__when">' +
          when +
          "</span>" +
          '<span class="present-log__meta">' +
          dur +
          " · " +
          peak +
          " peak following</span>" +
          "</div>" +
          '<button type="button" class="present-log__delete" data-log-key="' +
          key.replace(/"/g, "") +
          '" aria-label="Delete this session">'+
          LOG_TRASH +
          "</button>" +
          "</li>"
        );
      })
      .join("");
    return (
      '<section class="present-log" aria-label="Past presentations">' +
      "<h2>Session log</h2>" +
      "<ul>" +
      rows +
      "</ul>" +
      "</section>"
    );
  }

  function bindSessionLog(root) {
    if (!root || root.getAttribute("data-fm-log") === "1") return;
    root.setAttribute("data-fm-log", "1");
    root.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-log-key]") : null;
      if (!btn || !root.contains(btn)) return;
      var key = btn.getAttribute("data-log-key");
      if (!key) return;
      if (!confirm("Delete this session from the log?")) return;
      deleteSessionLog(key);
      var log = root.querySelector(".present-log");
      var next = renderSessionLog();
      if (!next) {
        if (log) log.remove();
        return;
      }
      if (log) log.outerHTML = next;
      else root.insertAdjacentHTML("beforeend", next);
    });
  }

  function shareUrl() {
    return location.origin + "/f/" + sessionId;
  }

  function ensureCss() {
    var href = "/css/follow-me.css?v=4";
    var link = document.getElementById("follow-me-css");
    if (!link) {
      link = document.createElement("link");
      link.id = "follow-me-css";
      link.rel = "stylesheet";
      (document.body || document.head).appendChild(link);
    }
    if (link.getAttribute("href") !== href) link.href = href;
  }

  function setChipHtml(html) {
    ensureCss();
    if (!chip) {
      chip = document.createElement("div");
      chip.className = "follow-chip";
      chip.setAttribute("role", "status");
      document.body.appendChild(chip);
    }
    chip.hidden = false;
    chip.innerHTML = html;
    bindChip();
  }

  function hideChip() {
    if (chip) chip.hidden = true;
  }

  function bindChip() {
    var copyBtn = chip.querySelector("[data-fm-copy]");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var url = shareUrl();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () {
            copyBtn.textContent = "Copied";
            setTimeout(function () {
              copyBtn.textContent = "Copy link";
            }, 1400);
          });
        } else {
          prompt("Share this link", url);
        }
      });
    }
    var endBtn = chip.querySelector("[data-fm-end]");
    if (endBtn) endBtn.addEventListener("click", function () { send({ type: "END" }); });
    var followBtn = chip.querySelector("[data-fm-follow]");
    if (followBtn) followBtn.addEventListener("click", startFollowing);
    var stopBtn = chip.querySelector("[data-fm-stop]");
    if (stopBtn) stopBtn.addEventListener("click", stopFollowing);
    var resumeBtn = chip.querySelector("[data-fm-resume]");
    if (resumeBtn) resumeBtn.addEventListener("click", resumeFollowing);
  }

  var USER_ICON =
    '<svg class="follow-nav-badge__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';

  function navBadgeHost() {
    return (
      document.querySelector(".shell-header .shell-actions") ||
      document.querySelector(".shell-actions") ||
      document.querySelector(".shell-header .shell-bar") ||
      document.querySelector(".shell-bar")
    );
  }

  function updateNavBadge() {
    if (role !== "presenter" || ended) {
      var old = document.getElementById("follow-nav-badge");
      if (old) old.remove();
      return;
    }
    ensureCss();
    var el = document.getElementById("follow-nav-badge");
    if (!el) {
      var host = navBadgeHost();
      if (!host) return;
      el = document.createElement("button");
      el.id = "follow-nav-badge";
      el.type = "button";
      el.className = "follow-nav-badge nav-btn";
      host.insertBefore(el, host.firstChild);
    }
    var n = counts.following;
    var c = counts.connected;
    el.innerHTML =
      USER_ICON +
      '<span class="follow-nav-badge__count">' +
      n +
      "</span>";
    el.setAttribute(
      "aria-label",
      "Force everyone to follow. " + n + " following, " + c + " connected"
    );
    el.title = "Force follow · " + n + " following · " + c + " connected";
    el.classList.add("is-action");
    if (!el._fmBound) {
      el._fmBound = true;
      el.addEventListener("click", function () {
        send({ type: "FORCE_FOLLOW" });
      });
    }
  }

  function audienceCtaLabel() {
    if (following) return "Stop following";
    if (paused) return "Resume following";
    return "Follow Vipul";
  }

  function updateAudienceNav() {
    var existing = document.getElementById("follow-nav-cta");
    if (role !== "audience" || ended || isAdminPage()) {
      if (existing) existing.remove();
      return;
    }
    hideChip();
    ensureCss();
    var host = document.querySelector(".shell-actions") || document.querySelector(".shell-bar");
    if (!host) return;
    var el = existing;
    if (!el) {
      el = document.createElement("button");
      el.id = "follow-nav-cta";
      el.type = "button";
      el.className = "follow-nav-cta";
      host.appendChild(el);
      el.addEventListener("click", function () {
        if (following) stopFollowing();
        else if (paused) resumeFollowing();
        else startFollowing();
      });
    }
    el.textContent = audienceCtaLabel();
    el.classList.toggle("is-following", !!following);
    el.classList.toggle("is-paused", !!(paused && !following));
  }

  function updateLobby() {
    var connectedEl = document.getElementById("present-connected");
    var followingEl = document.getElementById("present-following");
    if (connectedEl) connectedEl.textContent = String(counts.connected);
    if (followingEl) followingEl.textContent = String(counts.following);
    var force = document.getElementById("present-force-follow");
    if (force && !force._fmBound) {
      force._fmBound = true;
      force.addEventListener("click", function () {
        send({ type: "FORCE_FOLLOW" });
      });
    }
  }

  function renderChip() {
    updateNavBadge();
    updateAudienceNav();
    updateLobby();
    if (ended) return;
    hideChip();
  }

  function formatDuration(ms) {
    var s = Math.max(0, Math.round((ms || 0) / 1000));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    if (h) return h + "h " + m + "m";
    if (m) return m + "m " + sec + "s";
    return sec + "s";
  }

  function showEnded(stats) {
    ended = true;
    ensureCss();
    hideChip();
    var badge = document.getElementById("follow-nav-badge");
    if (badge) badge.remove();
    var cta = document.getElementById("follow-nav-cta");
    if (cta) cta.remove();
    storageDel(FOLLOW_KEY);
    var wasPresenter = role === "presenter";
    clearPresenter();
    role = wasPresenter ? "presenter-ended" : "audience-ended";

    if (!endedEl) {
      endedEl = document.createElement("div");
      endedEl.className = "follow-ended";
      document.body.appendChild(endedEl);
    }
    if (wasPresenter) {
      appendSessionLog({
        sessionId: sessionId,
        endedAt: Date.now(),
        durationMs: stats && stats.durationMs,
        connected: stats ? stats.connected : counts.connected,
        following: stats ? stats.following : counts.following,
        peakFollowing: stats && stats.peakFollowing != null ? stats.peakFollowing : counts.following,
        peakConnected: stats && stats.peakConnected != null ? stats.peakConnected : counts.connected,
      });
    }
    if (wasPresenter || isPresentPage()) {
      var duration = stats ? formatDuration(stats.durationMs) : "—";
      var followingN = stats ? stats.following : counts.following;
      var connectedN = stats ? stats.connected : counts.connected;
      var peakF = stats && stats.peakFollowing != null ? stats.peakFollowing : followingN;
      endedEl.innerHTML =
        '<div class="follow-ended__card">' +
        '<h1 class="follow-ended__title">Presentation ended</h1>' +
        '<ul class="follow-ended__stats">' +
        "<li><span>Session time</span><strong>" +
        duration +
        "</strong></li>" +
        "<li><span>Connected</span><strong>" +
        connectedN +
        "</strong></li>" +
        "<li><span>Following now</span><strong>" +
        followingN +
        "</strong></li>" +
        "<li><span>Peak following</span><strong>" +
        peakF +
        "</strong></li>" +
        "</ul>" +
        '<a class="follow-chip__btn" href="/admin/presentation/">Back to presentation</a>' +
        "</div>";
    } else {
      endedEl.innerHTML =
        '<div class="follow-ended__card">' +
        '<h1 class="follow-ended__title">The live presentation has ended.</h1>' +
        '<p class="follow-ended__body">Hope you enjoyed the walkthrough — thank you for staying with me.</p>' +
        '<a class="follow-chip__btn follow-ended__cta" href="/index.html">Explore the portfolio</a>' +
        "</div>";
    }
  }

  function startFollowing() {
    following = true;
    paused = false;
    persistAudience();
    send({ type: "FOLLOW" });
    renderChip();
    if (lastSent) applyState(lastSent);
  }

  function stopFollowing() {
    following = false;
    paused = false;
    persistAudience();
    send({ type: "UNFOLLOW" });
    renderChip();
  }

  function resumeFollowing() {
    following = true;
    paused = false;
    persistAudience();
    send({ type: "FOLLOW" });
    renderChip();
    if (lastSent) applyState(lastSent);
  }

  function pauseFollowing() {
    if (role !== "audience" || !following || applyingRemote || ended) return;
    following = false;
    paused = true;
    persistAudience();
    send({ type: "UNFOLLOW" });
    renderChip();
  }

  function onServerMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === "ERROR") {
      if (msg.code === "not_found" || msg.code === "forbidden") showEnded(null);
      return;
    }
    if (msg.type === "ENDED") {
      showEnded(msg.stats || null);
      return;
    }
    if (msg.type === "SNAPSHOT") {
      if (msg.participantId) participantId = msg.participantId;
      counts.connected = msg.connected;
      counts.following = msg.following;
      counts.presenterConnected = msg.presenterConnected;
      if (msg.ended) {
        showEnded(msg.stats || null);
        return;
      }
      if (role === "audience") persistAudience();
      renderChip();
      lastSent = msg.state;
      if (role === "audience" && following && msg.state) applyState(msg.state);
      return;
    }
    if (msg.type === "COUNTS") {
      counts.connected = msg.connected;
      counts.following = msg.following;
      counts.presenterConnected = msg.presenterConnected;
      renderChip();
      clearTimeout(presenterAwayTimer);
      if (role === "audience" && msg.presenterConnected === false) {
        presenterAwayTimer = setTimeout(function () {
          if (chip && role === "audience") {
            var meta = chip.querySelector(".follow-chip__label");
            if (meta && !ended) meta.textContent = "Reconnecting…";
          }
        }, 4000);
      }
      return;
    }
    if (msg.type === "STATE") {
      lastSent = msg.state;
      if (role === "audience" && following) applyState(msg.state);
      return;
    }
    if (msg.type === "FORCE_FOLLOW") {
      if (role !== "audience" || ended) return;
      following = true;
      paused = false;
      persistAudience();
      renderChip();
      lastSent = msg.state || lastSent;
      if (lastSent) applyState(lastSent);
    }
  }

  function connect() {
    if (!sessionId || ended) return;
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    try {
      ws = new WebSocket(wsUrl());
    } catch (e) {
      scheduleReconnect();
      return;
    }
    ws.onopen = function () {
      reconnectDelay = 500;
      if (role === "presenter") {
        send({ type: "HELLO", role: "presenter", presenterToken: presenterToken });
        setTimeout(function () {
          broadcastWhenReady(true);
        }, 0);
      } else {
        send({
          type: "HELLO",
          role: "audience",
          participantId: participantId || undefined,
        });
        if (following) send({ type: "FOLLOW" });
      }
      clearInterval(pingTimer);
      pingTimer = setInterval(function () {
        send({ type: "PING" });
      }, 25000);
    };
    ws.onmessage = function (ev) {
      try {
        onServerMessage(JSON.parse(ev.data));
      } catch (e) {}
    };
    ws.onclose = function (ev) {
      clearInterval(pingTimer);
      ws = null;
      if (ended || ev.code === 1000 || ev.code === 4404 || ev.code === 4403) return;
      scheduleReconnect();
    };
    ws.onerror = function () {
      try {
        ws && ws.close();
      } catch (e) {}
    };
  }

  function scheduleReconnect() {
    if (ended) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(function () {
      reconnectDelay = Math.min(8000, reconnectDelay * 2);
      connect();
    }, reconnectDelay);
  }

  function broadcastWhenReady(immediate) {
    if (role !== "presenter" || ended || isPrivatePage()) return;
    if (isDeckPage() && (!global.PortfolioDeck || typeof global.PortfolioDeck.getIndex !== "function")) {
      setTimeout(function () {
        broadcastWhenReady(immediate);
      }, 60);
      return;
    }
    broadcastLocal(!!immediate);
  }

  function broadcastLocal(immediate) {
    if (role !== "presenter" || ended) return;
    if (isPrivatePage()) return;
    var state = localState();
    if (!state) return;
    if (!immediate && lastSent && sameView(lastSent, state) && lastSent.scroll === state.scroll) {
      return;
    }
    lastSent = state;
    send({ type: "STATE", state: state });
  }

  function onDeckChange() {
    if (role === "presenter") {
      broadcastLocal(true);
      return;
    }
    if (role === "audience" && following && lastSent && !applyingRemote) {
      stampHighlightIds();
      if (
        wantDeckMode(lastSent) &&
        lastSent.slide &&
        global.PortfolioDeck &&
        typeof global.PortfolioDeck.go === "function"
      ) {
        var idx = lastSent.slide - 1;
        if (global.PortfolioDeck.getIndex() !== idx) {
          global.PortfolioDeck.go(idx);
        }
      }
      setTimeout(function () {
        if (lastSent && lastSent.widgets) applyWidgets(lastSent.widgets);
        if (lastSent && lastSent.scroll != null) writeScrollRatio(lastSent.scroll);
        if (lastSent) applyLightbox(lastSent.lightbox, 0);
      }, 120);
    }
  }

  function onScroll() {
    if (applyingRemote) return;
    if (role === "audience") return;
    if (role !== "presenter") return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      broadcastLocal(false);
    }, 50);
  }

  function noteUserGesture(amount) {
    if (applyingRemote || role !== "audience" || !following || ended) return;
    gestureDelta += Math.abs(amount);
    clearTimeout(gestureResetTimer);
    gestureResetTimer = setTimeout(function () {
      gestureDelta = 0;
    }, 400);
    if (gestureDelta >= 80) {
      gestureDelta = 0;
      pauseFollowing();
    }
  }

  function onUserNavigate(e) {
    if (applyingRemote || role !== "audience" || !following) return;
    if (e.target && e.target.closest && e.target.closest(".follow-chip, .follow-ended, #present-app, .follow-nav-cta, .follow-nav-badge")) {
      return;
    }
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#" || href.indexOf("javascript:") === 0) return;
    try {
      var next = new URL(a.href, location.href);
      var herePath = location.pathname.replace(/\/+$/, "") || "/";
      var nextPath = next.pathname.replace(/\/+$/, "") || "/";
      if (next.origin !== location.origin || nextPath !== herePath) {
        pauseFollowing();
      }
    } catch (err) {}
  }

  function onPresenterPointer(e) {
    if (role !== "presenter" || ended || applyingRemote) return;
    if (global.PortfolioLightbox && global.PortfolioLightbox.isApplyingRemote()) return;
    if (!isCaseStudyPage()) return;
    if (e.target && e.target.closest && e.target.closest(".follow-chip, .follow-ended, .shell-header, .vipul-chat")) {
      return;
    }
    var el = e.target && e.target.closest ? e.target.closest("[data-fm-id]") : null;
    if (!el) return;
    setPresenterHighlight(el.getAttribute("data-fm-id"));
    broadcastLocal(true);
  }

  function onPresenterUi(e) {
    if (role !== "presenter" || ended || applyingRemote) return;
    if (!e.target || !e.target.closest) return;
    if (!e.target.closest("[data-fm-widget]")) return;
    setTimeout(function () {
      broadcastLocal(true);
    }, 0);
  }

  function onPresenterHover(e) {
    if (role !== "presenter" || ended || applyingRemote) return;
    if (!e.target || !e.target.closest) return;
    var chip = e.target.closest(".chip--tip");
    var tips = e.target.closest('[data-fm-kind="tip"], [data-fm-kind="chips"]');
    if (chip && tips) {
      var tipVal = chip.getAttribute("data-fm-tip") || "none";
      if (tips.getAttribute("data-fm-value") !== tipVal) {
        tips.setAttribute("data-fm-value", tipVal);
        broadcastLocal(true);
      }
      return;
    }
    var frame = e.target.closest(".why-proof__frame");
    var why = e.target.closest('[data-fm-kind="why"]');
    if (frame && why) {
      var v = frame.getAttribute("data-fm-why") || "none";
      if (why.getAttribute("data-fm-value") !== v) {
        why.setAttribute("data-fm-value", v);
        broadcastLocal(true);
      }
      return;
    }
    if (
      e.target.closest(
        "[data-audit], [data-fm-kind=hero], [data-fm-kind=audit], [data-fm-kind=variant], [data-trade-off-switcher], [data-validation-conflicts], [data-phase-wizard], [data-conflict-tab]"
      )
    ) {
      setTimeout(function () {
        broadcastLocal(true);
      }, 0);
    }
  }

  function onPresenterHoverOut(e) {
    if (role !== "presenter" || ended || applyingRemote) return;
    if (!e.target || !e.target.closest) return;
    var tips = e.target.closest('[data-fm-kind="tip"], [data-fm-kind="chips"]');
    if (tips) {
      var nextTip = e.relatedTarget;
      if (nextTip && tips.contains(nextTip)) return;
      if (tips.getAttribute("data-fm-value") === "none") return;
      tips.setAttribute("data-fm-value", "none");
      broadcastLocal(true);
      return;
    }
    var why = e.target.closest('[data-fm-kind="why"]');
    if (why) {
      var next = e.relatedTarget;
      if (next && why.contains(next)) return;
      if (why.getAttribute("data-fm-value") === "none") return;
      why.setAttribute("data-fm-value", "none");
      broadcastLocal(true);
      return;
    }
    var hero = e.target.closest('[data-fm-kind="hero"]');
    if (hero) {
      var nextHero = e.relatedTarget;
      if (nextHero && hero.contains(nextHero)) return;
      setTimeout(function () {
        broadcastLocal(true);
      }, 0);
    }
  }

  function onPresenterCompare(e) {
    if (role !== "presenter" || ended || applyingRemote) return;
    if (!e.target || !e.target.closest) return;
    if (
      !e.target.closest(
        '[data-fm-kind="compare"], [data-compare], .compare, [data-vs-viewport], [data-wizard-scroll-viewport]'
      )
    )
      return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      broadcastLocal(true);
    }, 40);
  }

  function wirePage() {
    window.addEventListener("portfolio:deck-change", onDeckChange);
    window.addEventListener(
      "scroll",
      onScroll,
      { passive: true, capture: true }
    );
    document.addEventListener(
      "scroll",
      function (e) {
        if (!e.target) return;
        if (e.target.classList && e.target.classList.contains("slide")) onScroll();
        if (e.target.id === "present-stage") onScroll();
      },
      true
    );
    window.addEventListener("portfolio:widget-change", function () {
      if (role === "presenter") broadcastLocal(true);
    });
    document.addEventListener("portfolio:lightbox-change", function () {
      if (role !== "presenter") return;
      if (global.PortfolioLightbox && global.PortfolioLightbox.isApplyingRemote()) return;
      broadcastLocal(true);
    });
    window.addEventListener("portfolio:carousel-ready", function () {
      if (role === "audience" && following && lastSent && lastSent.widgets) {
        applyWidgets(lastSent.widgets);
      }
    });
    window.addEventListener("portfolio:present-slide-ready", function () {
      stampHighlightIds();
      if (role === "audience" && following && lastSent) {
        if (lastSent.widgets) applyWidgets(lastSent.widgets);
        if (lastSent.scroll != null) writeScrollRatio(lastSent.scroll);
        applyLightbox(lastSent.lightbox, 80);
      } else if (role === "presenter") {
        broadcastLocal(true);
      }
    });
    document.addEventListener("click", onUserNavigate, true);
    document.addEventListener("pointerdown", onPresenterPointer, true);
    document.addEventListener("click", onPresenterUi, false);
    document.addEventListener("pointerover", onPresenterHover, true);
    document.addEventListener("pointerout", onPresenterHoverOut, true);
    document.addEventListener("pointermove", onPresenterCompare, { passive: true });
    document.addEventListener("pointerup", function (e) {
      if (role !== "presenter" || ended) return;
      var t = e.target && e.target.closest
        ? e.target.closest(
            '[data-fm-kind="hero"], [data-fm-kind="compare"], [data-fm-kind="carousel"], [data-carousel], [data-compare], .compare, [data-vs-viewport], [data-wizard-scroll-viewport], [data-validation-conflicts]'
          )
        : null;
      if (!t && !document.querySelector('[data-fm-kind="hero"], [data-fm-kind="compare"]')) return;
      setTimeout(function () {
        broadcastLocal(true);
      }, 0);
    });
    document.addEventListener("wheel", function (e) {
      noteUserGesture((e.deltaY || 0) + (e.deltaX || 0));
    }, { passive: true });
    document.addEventListener(
      "touchstart",
      function (e) {
        if (!e.touches || !e.touches[0]) return;
        touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      },
      { passive: true }
    );
    document.addEventListener(
      "touchmove",
      function (e) {
        if (!touchStart || !e.touches || !e.touches[0]) return;
        if (applyingRemote || role !== "audience" || !following || ended) return;
        var dx = e.touches[0].clientX - touchStart.x;
        var dy = e.touches[0].clientY - touchStart.y;
        if (Math.sqrt(dx * dx + dy * dy) >= 80) {
          touchStart = null;
          pauseFollowing();
        }
      },
      { passive: true }
    );
    document.addEventListener("touchend", function () { touchStart = null; }, { passive: true });
    window.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") connect();
    });
    window.addEventListener("pagehide", function () {
      if (ws) {
        try {
          ws.close();
        } catch (e) {}
      }
    });
  }

  function startPresenterSession(id, token) {
    role = "presenter";
    sessionId = id;
    presenterToken = token;
    persistPresenter();
    renderChip();
    connect();
    setInterval(function () {
      if (role === "presenter") broadcastLocal(false);
    }, 2000);
  }

  function startAudienceSession(id, opts) {
    role = "audience";
    sessionId = id;
    opts = opts || {};
    participantId = opts.participantId || null;
    following = !!opts.following;
    paused = !!opts.paused;
    ensureAccess();
    persistAudience();
    renderChip();
    connect();
    var pending = consumePendingNav();
    if (pending && following) {
      setTimeout(function () {
        applyState(pending);
      }, 120);
    }
  }

  function captureQueryFollow() {
    var q = new URLSearchParams(location.search).get("f");
    if (!q) return null;
    return q.toUpperCase();
  }

  function showLobby(root, id) {
    root.innerHTML =
      '<div class="present-form present-lobby">' +
      "<h1>Presenting</h1>" +
      '<p class="present-lead">Share this link. Stay on this tab to watch people join — they will not see this page.</p>' +
      '<p class="present-url" id="present-share-url">' +
      location.origin +
      "/f/" +
      id +
      "</p>" +
      '<p class="present-stats">' +
      '<span><strong id="present-connected">0</strong> connected</span>' +
      '<button type="button" class="present-force" id="present-force-follow" title="Force everyone to follow">' +
      '<strong id="present-following">0</strong> following · tap to force follow' +
      "</button>" +
      "</p>" +
      '<div class="follow-chip__actions">' +
      '<button type="button" class="follow-chip__btn" data-fm-copy>Copy link</button>' +
      '<a class="follow-chip__btn follow-chip__btn--quiet" href="/index.html" target="_blank" rel="noopener">Open portfolio</a>' +
      '<button type="button" class="follow-chip__btn follow-chip__btn--danger" data-fm-end>End</button>' +
      "</div>" +
      "</div>";
    var copyBtn = root.querySelector("[data-fm-copy]");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var url = shareUrl();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () {
            copyBtn.textContent = "Copied";
            setTimeout(function () {
              copyBtn.textContent = "Copy link";
            }, 1400);
          });
        } else {
          prompt("Share this link", url);
        }
      });
    }
    var endBtn = root.querySelector("[data-fm-end]");
    if (endBtn) endBtn.addEventListener("click", function () { send({ type: "END" }); });
    updateLobby();
  }

  function renderPresentPage() {
    var root = document.getElementById("present-app");
    if (!root) return;
    ensureCss();
    var existing = readPresenter();
    if (existing && existing.sessionId && existing.presenterToken) {
      showLobby(root, existing.sessionId);
      startPresenterSession(existing.sessionId, existing.presenterToken);
      return;
    }
    root.innerHTML =
      '<div class="present-form">' +
      "<h1>Follow Me</h1>" +
      "<p>Start a temporary session and share the link. Anyone with the link can follow along. This control page stays private.</p>" +
      '<p class="present-error" id="present-error" hidden></p>' +
      '<button type="button" class="follow-chip__btn" id="present-start">Start presentation</button>' +
      "</div>" +
      renderSessionLog();
    bindSessionLog(root);
    document.getElementById("present-start").addEventListener("click", function () {
      startPresentation(root);
    });
  }

  function startPresentation(root) {
    var btn = document.getElementById("present-start");
    var err = document.getElementById("present-error");
    function fail(message) {
      btn.disabled = false;
      err.textContent = message;
      err.hidden = false;
    }
    err.hidden = true;
    btn.disabled = true;
    fetch("/api/present/start", { method: "POST" })
      .then(function (r) {
        if (r.status === 401) return askPassword(root);
        if (r.status === 429) return fail("Too many sessions from this network. Try again later.");
        if (!r.ok) return fail("Could not start. Try again.");
        return r.json().then(function (session) {
          sessionId = session.sessionId;
          presenterToken = session.presenterToken;
          persistPresenter();
          showLobby(root, sessionId);
          startPresenterSession(sessionId, presenterToken);
        });
      })
      .catch(function () {
        fail("Could not reach the presentation service.");
      });
  }

  /* Followers get into the locked case studies, so only someone with the password may start. */
  function askPassword(root) {
    var form = document.createElement("form");
    form.className = "pw-form";
    form.noValidate = true;
    form.innerHTML =
      '<label for="present-password">Portfolio password</label>' +
      '<input type="password" id="present-password" class="pw-input" autocomplete="current-password">' +
      '<p class="pw-error present-error" id="present-password-error" role="alert" hidden></p>' +
      '<button type="submit" class="follow-chip__btn">Unlock</button>' +
      "<p>People who follow you can open the locked case studies, so starting needs the password.</p>";
    document.getElementById("present-start").replaceWith(form);
    form.querySelector(".pw-input").focus();
    global.PortfolioGate.handleForm(form, function () {
      renderPresentPage();
      startPresentation(root);
    });
  }

  /* boot */
  function boot() {
    stampHighlightIds();
    stampLightboxKeys();
    wirePage();

    if (isPresentPage()) {
      renderPresentPage();
      return;
    }

    if (isAdminPage()) {
      var adminPresent = readPresenter();
      if (adminPresent && adminPresent.sessionId && adminPresent.presenterToken) {
        startPresenterSession(adminPresent.sessionId, adminPresent.presenterToken);
      }
      return;
    }

    var present = readPresenter();
    var follow = storageGet(FOLLOW_KEY);
    var qid = captureQueryFollow();
    if (qid) {
      follow = follow || { sessionId: qid, participantId: null, following: false, paused: false };
      follow.sessionId = qid;
      storageSet(FOLLOW_KEY, follow);
    }

    if (present && present.sessionId && present.presenterToken) {
      startPresenterSession(present.sessionId, present.presenterToken);
      return;
    }
    if (follow && follow.sessionId) {
      startAudienceSession(follow.sessionId, follow);
    }
  }

  function bootFollow() {
    boot();
    window.addEventListener("pageshow", function () {
      if (role === "presenter") broadcastWhenReady(true);
      else if (role === "audience" && following && lastSent) {
        setTimeout(function () {
          applyState(lastSent);
        }, 120);
      }
    });
    window.addEventListener("load", function () {
      if (role === "presenter") broadcastWhenReady(false);
      else if (role === "audience" && following) renderChip();
    });
    window.addEventListener("portfolio:deck-change", function () {
      if (role === "presenter") renderChip();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootFollow);
  } else {
    bootFollow();
  }
})(window);
