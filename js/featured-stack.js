/**
 * Featured work — stack cards on scroll (index).
 *
 * Each card moves from below a single sticky pin into a staggered resting
 * position. The pin stays the same for the entire interaction, so the finished
 * deck leaves as one object — no mode switch at the last card.
 *
 * Phones get the same deck in a compact form: the description is clamped to
 * two lines while stacked, the lips and gaps are tighter, and the heading
 * scrolls away instead of pinning, so only the cards hold under the header. A screen that
 * still can't fit the deck (a small phone, a phone held sideways) falls back
 * to the plain list.
 */
(function () {
  "use strict";

  var stack = document.querySelector("[data-featured-stack]");
  if (!stack) return;

  var pin = stack.querySelector(".featured-stack__pin");
  var tail = stack.querySelector(".featured-stack__tail");
  var items = pin
    ? Array.prototype.slice.call(pin.querySelectorAll(":scope > .featured-stack__item"))
    : [];
  if (!pin || !tail || items.length < 2) return;

  var head =
    stack.previousElementSibling &&
    stack.previousElementSibling.classList.contains("featured-stack__head")
      ? stack.previousElementSibling
      : null;

  // 0 so the heading and the deck pin at the same scroll position; any extra
  // gap here makes the space between them grow as the heading sticks.
  var STACK_GAP_REM = 0;
  var STACK_LIP_REM = 2;      // desktop; phones use COMPACT_LIP_REM
  var COMPACT_LIP_REM = 0.875;
  var COMPACT_GAP_REM = 1;
  var compactMq = window.matchMedia("(max-width: 39rem)");
  var lipRem = STACK_LIP_REM;
  var compact = false;        // phones: the heading scrolls away; only the cards pin
  var ENTRY_GAP_REM = 4;
  var SCALE_STEP = 0.028;
  var BURIED_AT = 0.02;
  var BOTTOM_MARGIN = 20;
  var EXIT_HOLD_VH = 0;

  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var rem = 16;               // root font size, read in measure(), not per frame
  var lastW = 0, lastH = 0;   // viewport at the last measure
  // Last value written to each card, so a scroll frame only touches what changed.
  var written = items.map(function () {
    return { t: "", d: "", z: "" };
  });
  var cardHeight = 0;
  var topOffset = 0;
  var entryDistance = 0;
  var startScroll = 0;
  var maxScroll = 0;
  var enabled = false;
  var ticking = false;
  var hoverLiftPx = 0;
  var liftCurrent = items.map(function () {
    return 0;
  });
  var liftAnimFrame = 0;
  var LIFT_EASE = 0.18;
  var HOVER_STEP_MS = 150;
  var hoverLiftIndex = -1;
  var hoverLiftTarget = -1;
  var hoverLiftQueue = [];
  var hoverStepTimer = 0;
  var hoverReleaseTimer = 0;

  var backBtns = items.map(function (item, i) {
    var titleEl = item.querySelector(".title");
    var title = titleEl ? titleEl.textContent.trim() : "card " + (i + 1);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "featured-stack__back";
    btn.tabIndex = -1;
    btn.setAttribute("aria-hidden", "true");
    btn.setAttribute("aria-label", "Scroll back to: " + title);
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      scrollToItem(i);
    });
    btn.addEventListener("pointerenter", function () {
      requestHoverLift(i);
    });
    btn.addEventListener("pointerleave", function () {
      scheduleHoverRelease(i);
    });
    btn.addEventListener("focus", function () {
      requestHoverLift(i);
    });
    btn.addEventListener("blur", function () {
      scheduleHoverRelease(i);
    });
    item.appendChild(btn);
    return btn;
  });

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function scrollToItem(i) {
    if (!enabled) return;
    var restingOffset = i * (entryDistance - lipRem * rem);
    window.scrollTo({
      // Place the selected card at its own resting lip. The former i - 1
      // calculation stopped on the preceding card, so GoPlay landed on GoMart.
      top: Math.max(0, startScroll + restingOffset),
      behavior: reduceMq.matches ? "auto" : "smooth"
    });
  }

  function releaseHover(item) {
    var card = item.querySelector(".liquid");
    if (!card) return;
    // Let liquid-glass ease its active tilt back to neutral. Clearing the
    // inline transform here made a covered card snap and visibly jitter.
    card.dispatchEvent(
      new CustomEvent("featured-stack-covered", {
        bubbles: true,
        detail: { card: card }
      })
    );
  }

  function setActiveHoverLift(i) {
    if (hoverLiftIndex === i) return;
    if (hoverLiftIndex >= 0) {
      items[hoverLiftIndex].classList.remove("is-hover-lift");
    }
    hoverLiftIndex = i;
    if (i >= 0) items[i].classList.add("is-hover-lift");
    scheduleLiftTick();
  }

  function requestHoverLift(i) {
    if (reduceMq.matches || !enabled) return;
    window.clearTimeout(hoverReleaseTimer);
    window.clearTimeout(hoverStepTimer);
    hoverLiftTarget = i;
    hoverLiftQueue = [];

    if (hoverLiftIndex < 0) {
      setActiveHoverLift(i);
      return;
    }

    var direction = i > hoverLiftIndex ? 1 : -1;
    for (var next = hoverLiftIndex + direction; next !== i + direction; next += direction) {
      hoverLiftQueue.push(next);
    }
    advanceHoverLift();
  }

  function advanceHoverLift() {
    if (!hoverLiftQueue.length) return;
    setActiveHoverLift(hoverLiftQueue.shift());
    if (hoverLiftQueue.length) {
      hoverStepTimer = window.setTimeout(advanceHoverLift, HOVER_STEP_MS);
    }
  }

  function scheduleHoverRelease(i) {
    window.clearTimeout(hoverReleaseTimer);
    hoverReleaseTimer = window.setTimeout(function () {
      if (hoverLiftTarget !== i) return;
      window.clearTimeout(hoverStepTimer);
      hoverLiftTarget = -1;
      hoverLiftQueue = [];
      setActiveHoverLift(-1);
    }, 0);
  }

  function scheduleLiftTick() {
    if (liftAnimFrame) return;
    liftAnimFrame = window.requestAnimationFrame(tickLift);
  }

  function tickLift() {
    liftAnimFrame = 0;
    if (!enabled) {
      liftCurrent.forEach(function (_, i) {
        liftCurrent[i] = 0;
      });
      return;
    }

    var dirty = false;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var target =
        item.classList.contains("is-hover-lift") && item.classList.contains("is-buried")
          ? hoverLiftPx
          : 0;
      var cur = liftCurrent[i];
      var next = cur + (target - cur) * LIFT_EASE;
      if (target === 0 && next < 0.6) next = 0;
      if (Math.abs(next - target) > 0.35) dirty = true;
      liftCurrent[i] = next;
    }
    update();
    if (dirty) liftAnimFrame = window.requestAnimationFrame(tickLift);
  }

  function measureHoverLift(rem) {
    var lipPx = lipRem * rem;
    var sample = items[0];
    if (!sample || !cardHeight) return Math.round(5.6 * rem);
    var post = sample.querySelector(".post-item");
    var title = sample.querySelector(".title");
    if (!post || !title) return Math.round(5.6 * rem);
    var lift = post.offsetTop + title.offsetTop + title.offsetHeight + 12;
    return Math.round(Math.min(Math.max(lift, lipPx * 2), cardHeight - lipPx));
  }

  function setBuried(i, buried) {
    var item = items[i];
    if (item.classList.contains("is-buried") === buried) return;
    item.classList.toggle("is-buried", buried);
    if (!buried) {
      item.classList.remove("is-hover-lift");
      liftCurrent[i] = 0;
      if (hoverLiftIndex === i) hoverLiftIndex = -1;
      if (hoverLiftTarget === i) {
        hoverLiftTarget = -1;
        hoverLiftQueue = [];
        window.clearTimeout(hoverStepTimer);
      }
    }
    if (buried) releaseHover(item);
    backBtns[i].tabIndex = buried ? 0 : -1;
    if (buried) backBtns[i].removeAttribute("aria-hidden");
    else backBtns[i].setAttribute("aria-hidden", "true");
  }

  // The viewport with the phone's address bar showing (100svh), so the deck
  // still fits when the bar slides back in.
  var svhProbe = document.createElement("div");
  svhProbe.style.cssText =
    "position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none";
  document.body.appendChild(svhProbe);

  function measure() {
    var vh = Math.min(window.innerHeight, svhProbe.offsetHeight || window.innerHeight);
    var n = items.length;

    compact = compactMq.matches;
    lipRem = compact ? COMPACT_LIP_REM : STACK_LIP_REM;
    var gapRem = compact ? COMPACT_GAP_REM : STACK_GAP_REM;
    stack.style.setProperty("--stack-gap", gapRem + "rem");
    stack.classList.toggle("is-compact", compact); // before measuring: it changes the card height
    stack.classList.add("is-stacked");

    lastW = window.innerWidth;
    lastH = window.innerHeight;
    written.forEach(function (w) { w.t = w.d = w.z = ""; });
    cardHeight = 0;
    items.forEach(function (item) {
      cardHeight = Math.max(cardHeight, item.offsetHeight);
    });
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (head && compact) head.style.removeProperty("transform");
    var headPx = head && !compact ? head.offsetHeight : 0;
    stack.style.setProperty("--stack-head-h", headPx + "px");
    var stackGap =
      parseFloat(getComputedStyle(stack).getPropertyValue("--stack-gap")) ||
      gapRem;
    var headOffset =
      parseFloat(getComputedStyle(stack).getPropertyValue("--stack-head-offset")) || 0;
    topOffset =
      (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--shell-h")) || 64) +
      headOffset * rem +
      headPx +
      stackGap * rem;
    hoverLiftPx = measureHoverLift(rem);
    var pinDeckHeight = cardHeight + (n - 1) * lipRem * rem;
    var pinHeight = pinDeckHeight;
    var fits = pinHeight <= vh - topOffset - BOTTOM_MARGIN;

    enabled = fits && !reduceMq.matches;
    if (!enabled) {
      stack.classList.remove("is-stacked");
      stack.classList.remove("is-compact"); // the plain list shows the full description
      if (head) head.style.removeProperty("transform");
      tail.style.height = "0";
      items.forEach(function (item, i) {
        item.style.transform = "";
        item.style.removeProperty("--stack-depth");
        item.style.removeProperty("z-index");
        item.classList.remove("is-inactive");
        item.classList.remove("is-unseen");
        item.classList.remove("is-hover-lift");
        liftCurrent[i] = 0;
        setBuried(i, false);
      });
      return;
    }

    entryDistance = cardHeight + ENTRY_GAP_REM * rem;
    // The final card is fully at rest once it reaches its own lip. Ending
    // the tail there avoids an extra no-op scroll before the More section.
    maxScroll =
      (n - 1) * (entryDistance - lipRem * rem) +
      Math.round(vh * EXIT_HOLD_VH);
    stack.style.setProperty("--stack-pin-h", pinHeight + "px");
    tail.style.height = maxScroll + "px";
    startScroll = stack.getBoundingClientRect().top + window.pageYOffset - topOffset;
    update();
  }

  function update() {
    ticking = false;
    if (!enabled) return;

    if (head && !compact) {
      var pinRelease = Math.min(0, pin.getBoundingClientRect().top - topOffset);
      head.style.transform =
        "translate3d(0," + pinRelease.toFixed(1) + "px,0)";
    }

    var n = items.length;
    var scrollInto = clamp(window.pageYOffset - startScroll, 0, maxScroll);
    var lipSize = lipRem * rem;
    var positions = new Array(n);
    var overlap = new Array(n);
    overlap[0] = 0;
    for (var p = 0; p < n; p++) {
      var lip = p * lipSize;
      positions[p] = Math.max(lip, p * entryDistance - scrollInto);
      if (p > 0) {
        var previousLip = (p - 1) * lipSize;
        overlap[p] = clamp(
          (previousLip + cardHeight - positions[p]) / cardHeight,
          0,
          1
        );
      }
    }

    var front = 0;
    for (var k = n - 1; k >= 1; k--) {
      if (overlap[k] >= BURIED_AT) {
        front = k;
        break;
      }
    }

    for (var i = 0; i < n; i++) {
      var item = items[i];
      var depth = 0;
      for (var later = i + 1; later < n; later++) depth += overlap[later];
      var lift = liftCurrent[i] || 0;
      var y = positions[i] - lift;
      var scale = 1 - SCALE_STEP * depth;
      // Later cards always render over earlier cards: 1 < 2 < … < 6.
      // Interaction remains exclusive to `front` below.
      var w = written[i];
      var z = String(i + 1);
      if (w.z !== z) item.style.zIndex = w.z = z;
      item.classList.toggle("is-inactive", i !== front);
      var t = depth > 0.001
        ? "translate3d(0," + y.toFixed(1) + "px,0) scale(" + scale.toFixed(4) + ")"
        : "translate3d(0," + y.toFixed(1) + "px,0)";
      if (w.t !== t) item.style.transform = w.t = t;
      // A custom property restyles the whole card, so write it only when it
      // changes visibly (it only tints the buried-card overlay).
      var d = depth.toFixed(2);
      if (w.d !== d) {
        w.d = d;
        item.style.setProperty("--stack-depth", d);
      }
      setBuried(i, i !== front && depth >= BURIED_AT);
    }
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  var resizeTimer = 0;
  function onResize() {
    // Phones fire resize as the address bar slides in and out while scrolling.
    // Re-measuring then would rebuild the deck mid-scroll, so a small height-only
    // change is ignored; measure() sizes the deck for the bar-showing height.
    if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 160) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(measure, 150);
  }

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("load", measure);
  if (reduceMq.addEventListener) reduceMq.addEventListener("change", measure);
  if (compactMq.addEventListener) compactMq.addEventListener("change", measure);

  measure();
})();