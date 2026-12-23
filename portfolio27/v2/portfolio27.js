/* portfolio27 build. Edit src/js. */
(function (w, d) {
"use strict";
var P = (w.P27 = w.P27 || {});
var mods = [];
var started = false;
P.params = new URLSearchParams(w.location.search);
P.audit = P.params.get("audit") === "1";
P.unlocked = false;
P.emit = function (name, detail, cancelable) {
var ev = new CustomEvent(name, { detail: detail, cancelable: !!cancelable });
d.dispatchEvent(ev);
return ev;
};
P.on = function (name, fn) {
d.addEventListener(name, fn);
return fn;
};
P.$ = function (sel, root) {
return (root || d).querySelector(sel);
};
P.$$ = function (sel, root) {
return Array.prototype.slice.call((root || d).querySelectorAll(sel));
};
P.int = function (v, dflt) {
v = parseInt(v, 10);
return isNaN(v) ? dflt : v;
};
P.pad = function (n) {
return n < 10 ? "0" + n : "" + n;
};
P.h = function (tag, attrs, kids) {
var el = d.createElement(tag);
var k;
for (k in attrs || {}) {
if (k === "text") el.textContent = attrs[k];
else if (attrs[k] != null) el.setAttribute(k, attrs[k]);
}
(kids || []).forEach(function (c) {
if (c) el.appendChild(typeof c === "string" ? d.createTextNode(c) : c);
});
return el;
};
P.store = function (key, val) {
try {
if (val === undefined) return w.sessionStorage.getItem(key);
w.sessionStorage.setItem(key, val);
} catch (e) {}
return null;
};
P.reduceMotion = function () {
return w.matchMedia("(prefers-reduced-motion: reduce)").matches;
};
P.idle = function (fn) {
if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1200 });
else w.setTimeout(fn, 200);
};
P.register = function (name, init) {
var m = { name: name, init: init };
mods.push(m);
if (started) run(m);
};
function run(m) {
try {
m.init(P);
} catch (e) {
if (w.console) console.error("[P27] module failed: " + m.name, e);
}
}
P.start = function () {
if (started) return;
started = true;
P.unlocked = true;
if (P.nav) P.nav.init();
mods.forEach(run);
P.emit("p27:unlocked", {});
try {
w.dispatchEvent(new Event("portfolio-unlocked"));
} catch (e) {}
if (P.nav) P.nav.start();
};
function boot() {
if (P.facts) P.facts.apply();
if (P.initGate) P.initGate();
}
if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", boot);
else w.setTimeout(boot, 0);
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var KEY = "portfolio27AccessGranted";
var LOCKED = "portfolio27-locked";
var DECK_SHA256 = "ce8212b4bfccd1461b4ecf4d87957a5c69b3e9691aef3e86b533b32f48405f07";
function deckKey(value) {
var subtle = w.isSecureContext !== false && w.crypto && w.crypto.subtle;
if (!subtle || !value || !w.TextEncoder) return Promise.resolve(false);
return subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buf) {
var hex = Array.prototype.map
.call(new Uint8Array(buf), function (b) {
return ("0" + b.toString(16)).slice(-2);
})
.join("");
return hex === DECK_SHA256;
}, function () {
return false;
});
}
function check(Gate, value) {
return deckKey(value).then(function (ok) {
return ok || siteCheck(Gate, value);
});
}
function siteCheck(Gate, value) {
var subtle = w.isSecureContext !== false && w.crypto && w.crypto.subtle;
if (subtle && typeof Gate.verify === "function") {
return Gate.verify(value).catch(function () {
return Gate.verifySync(value);
});
}
return Promise.resolve(Gate.verifySync(value));
}
function init() {
var gate = d.getElementById("gate");
var form = d.getElementById("gateForm");
var input = d.getElementById("gateInput");
var error = d.getElementById("gateError");
var submit = d.getElementById("gateSubmit");
var deck = d.getElementById("deck");
function unlock(moveFocus) {
d.documentElement.classList.remove(LOCKED);
if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
if (deck) {
deck.setAttribute("tabindex", "-1");
if (moveFocus) deck.focus({ preventScroll: true });
}
P.start();
}
if (w.__gateAllow) {
unlock();
return;
}
if (!gate || !form || !input || !error) return;
var linkKey = w.__p27Key;
w.__p27Key = null;
if (linkKey) {
d.documentElement.classList.add("p27-checking");
deckKey(linkKey).then(function (ok) {
d.documentElement.classList.remove("p27-checking");
if (ok && w.PortfolioGate) {
w.PortfolioGate.grant(KEY);
unlock();
} else {
input.focus();
}
});
}
input.focus();
w.requestAnimationFrame(function () {
input.focus();
});
function fail(msg) {
error.textContent = msg;
input.setAttribute("aria-invalid", "true");
input.focus();
input.select();
}
input.addEventListener("input", function () {
if (error.textContent) error.textContent = "";
input.removeAttribute("aria-invalid");
});
var busy = false;
form.addEventListener("submit", function (event) {
event.preventDefault();
if (busy) return;
var Gate = w.PortfolioGate;
if (!Gate || typeof Gate.verifySync !== "function") {
fail("The password check could not run in this browser.");
return;
}
var raw = input.value;
if (!raw) {
fail("Enter the password.");
return;
}
busy = true;
if (submit) submit.disabled = true;
error.textContent = "";
var tries = raw.trim() !== raw && raw.trim() ? [raw, raw.trim()] : [raw];
tries
.reduce(function (p, v) {
return p.then(function (ok) {
return ok || check(Gate, v);
});
}, Promise.resolve(false))
.then(function (ok) {
if (ok) {
Gate.grant(KEY);
input.value = "";
unlock(true);
} else {
fail("That password did not match.");
}
})
.catch(function () {
fail("The password check could not run in this browser.");
})
.then(function () {
busy = false;
if (submit) submit.disabled = false;
});
});
}
P.initGate = init;
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
P.hydrate = function (root) {
if (!root || !root.querySelectorAll) return;
P.$$("img[data-src]", root).forEach(function (im) {
im.setAttribute("src", im.getAttribute("data-src"));
im.removeAttribute("data-src");
});
P.$$("video[data-poster]", root).forEach(function (v) {
v.setAttribute("poster", v.getAttribute("data-poster"));
v.removeAttribute("data-poster");
});
};
P.armVideo = function (v) {
var s = v.getAttribute("data-src");
if (s) {
v.setAttribute("src", s);
v.removeAttribute("data-src");
}
};
P.playVideo = function (v) {
if (P.reduceMotion()) return false;
P.armVideo(v);
var p = v.play();
if (p && p.catch) p.catch(function () {});
return true;
};
P.resetVideos = function (root) {
P.$$("video", root).forEach(function (v) {
v.pause();
if (v.readyState) {
try {
v.currentTime = 0;
} catch (e) {}
}
});
};
var entryTimer = 0;
function stepPlay(s, entry) {
w.clearTimeout(entryTimer);
var go = function () {
P.$$("video[data-play-step]", s.el).forEach(function (v) {
if (P.int(v.getAttribute("data-play-step"), -1) === s.step) P.playVideo(v);
});
};
if (entry) entryTimer = w.setTimeout(go, 1000);
else go();
}
function warm(el) {
P.hydrate(el);
P.$$("img", el).forEach(function (im) {
if (im.decode) im.decode().catch(function () {});
});
P.$$("video", el).forEach(function (v) {
P.armVideo(v);
v.preload = "auto";
});
}
P.register("media", function () {
P.on("p27:slidechange", function (e) {
var s = e.detail;
if (s.fromEl) P.resetVideos(s.fromEl);
P.hydrate(s.el);
P.$$("video", s.el).forEach(P.armVideo);
stepPlay(s, true);
P.idle(function () {
var flow = P.getFlow();
var n = flow[s.index + 1];
var b = flow[s.index - 1];
if (n) warm(n.el);
if (b) P.hydrate(b.el);
});
});
P.on("p27:stepchange", function (e) {
stepPlay(e.detail, false);
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var slides = [];
var cur = -1;
var step = 0;
var stage, deck, live, bar, counter;
var modal = null;
function read() {
slides = P.$$("#deck > .slide").map(function (el, i) {
var steps = 0;
P.$$("[data-step]", el).forEach(function (s) {
steps = Math.max(steps, P.int(s.getAttribute("data-step"), 0));
});
var h = P.$("h1, h2, h3", el);
var n = P.$(".notes", el);
return {
el: el,
index: i,
id: el.id,
steps: steps,
budget: P.int(el.getAttribute("data-budget"), 60),
tone: el.getAttribute("data-tone") || "lav",
title: el.getAttribute("data-title") || (h ? h.textContent.replace(/\s+/g, " ").trim() : el.id),
notes: n ? n.textContent.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim() : "",
};
});
}
function fit() {
var vv = w.visualViewport;
var W = vv ? vv.width : w.innerWidth;
var H = vv ? vv.height : w.innerHeight;
var sf = d.getElementById("p27-safe");
if (sf) {
var cs = w.getComputedStyle(sf);
W -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
H -= (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
}
var k = Math.min(W / 1280, H / 720);
deck.style.setProperty("--k", k.toFixed(4));
}
function detail(fromEl) {
var s = slides[cur];
return { el: s.el, fromEl: fromEl || null, index: cur, id: s.id, step: step, steps: s.steps, total: slides.length };
}
function paintSteps() {
var s = slides[cur];
P.$$("[data-step]", s.el).forEach(function (e) {
e.classList.toggle("is-on", P.int(e.getAttribute("data-step"), 0) <= step);
});
for (var i = 1; i <= Math.max(s.steps, 1); i++) s.el.classList.toggle("st-" + i, step >= i);
}
function hash() {
var s = slides[cur];
var h = "#/" + s.id + (step ? "/" + step : "");
if (w.location.hash !== h) w.history.replaceState(w.history.state, "", h);
}
function chrome() {
if (bar) bar.style.transform = "scaleX(" + ((cur + 1) / slides.length).toFixed(4) + ")";
if (counter) counter.textContent = P.pad(cur + 1) + " / " + P.pad(slides.length);
}
function play(el) {
el.classList.remove("is-play");
void el.offsetWidth;
el.classList.add("is-play");
}
function go(i, st, opts) {
opts = opts || {};
if (!slides.length) return;
i = Math.max(0, Math.min(slides.length - 1, i));
var s = slides[i];
st = Math.max(0, Math.min(s.steps, st == null ? 0 : st));
var fromEl = cur >= 0 && cur !== i ? slides[cur].el : null;
if (i === cur && !opts.force) {
if (st !== step) {
step = st;
paintSteps();
hash();
P.emit("p27:stepchange", detail());
P.announce("Step " + step + " of " + s.steps);
}
return;
}
if (fromEl) fromEl.classList.remove("is-active", "is-play");
cur = i;
step = st;
slides.forEach(function (x) {
x.el.setAttribute("aria-hidden", x.index === i ? "false" : "true");
if (x.index !== i) x.el.setAttribute("inert", "");
else x.el.removeAttribute("inert");
});
stage.setAttribute("data-tone", s.tone);
s.el.classList.add("is-active");
paintSteps();
play(s.el);
hash();
chrome();
P.emit("p27:slidechange", detail(fromEl));
P.announce("Slide " + (i + 1) + " of " + slides.length + ": " + s.title);
}
function next() {
var s = slides[cur];
if (step < s.steps) go(cur, step + 1);
else if (cur < slides.length - 1) go(cur + 1, 0);
}
function prev() {
if (step > 0) go(cur, step - 1);
else if (cur > 0) go(cur - 1, slides[cur - 1].steps);
}
function fromHash() {
var h = w.location.hash;
var m = h.match(/^#\/([a-z][a-z0-9-]*)(?:\/(\d+))?$/);
if (m) {
for (var i = 0; i < slides.length; i++) if (slides[i].id === m[1]) return [i, P.int(m[2], 0)];
}
m = h.match(/^#(\d+)$/);
if (m) return [P.int(m[1], 1) - 1, 0];
return null;
}
function onKey(e) {
if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
var t = e.target;
if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
var ev = P.emit("p27:key", { key: e.key, event: e }, true);
if (ev.defaultPrevented) {
e.preventDefault();
return;
}
if (modal) return;
var k = e.key;
if (k === "ArrowRight" || k === " " || k === "PageDown" || k === "Enter") next();
else if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace") prev();
else if (k === "Home") go(0, 0);
else if (k === "End") go(slides.length - 1, 0);
else if (k === "r" || k === "R") replay();
else return;
e.preventDefault();
}
function replay() {
go(cur, 0, { force: true });
}
var touch = null;
function onTouchStart(e) {
if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}
function onTouchEnd(e) {
if (!touch || modal) return;
var dx = e.changedTouches[0].clientX - touch.x;
var dy = e.changedTouches[0].clientY - touch.y;
touch = null;
if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
if (dx < 0) next();
else prev();
}
}
function onClick(e) {
if (modal) return;
if (e.target.closest("a, button, input, [data-noclick]")) return;
if (w.getSelection && String(w.getSelection())) return;
if (e.clientX < w.innerWidth * 0.2) prev();
else next();
}
P.announce = function (msg) {
if (!live) return;
live.textContent = "";
w.setTimeout(function () {
live.textContent = msg;
}, 30);
};
P.nav = {
init: function () {
stage = d.getElementById("stage");
deck = d.getElementById("deck");
live = d.getElementById("p27-live");
bar = d.getElementById("p27-bar");
counter = d.getElementById("p27-counter");
read();
fit();
w.addEventListener("resize", fit);
if (w.visualViewport) w.visualViewport.addEventListener("resize", fit);
d.addEventListener("keydown", onKey);
stage.addEventListener("click", onClick);
stage.addEventListener("touchstart", onTouchStart, { passive: true });
stage.addEventListener("touchend", onTouchEnd);
w.addEventListener("hashchange", function () {
var t = fromHash();
if (t) go(t[0], t[1]);
});
},
start: function () {
var t = fromHash() || [0, 0];
go(t[0], t[1], { force: true });
},
};
P.go = function (i, st) {
go(i, st);
};
P.next = next;
P.prev = prev;
P.replay = replay;
P.getSlides = function () {
return slides.slice();
};
P.getFlow = P.getSlides;
P.setModal = function (el) {
modal = el || null;
};
P.state = function () {
var s = slides[cur];
if (!s) return {};
return { id: s.id, index: cur, total: slides.length, step: step, steps: s.steps, notes: s.notes, budget: s.budget, title: s.title };
};
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var timers = [];
var rafs = [];
function spring(k, c) {
var x = 0;
var v = 0;
var pts = [];
var dt = 1 / 240;
for (var i = 0; i < 300; i++) {
var a = -k * (x - 1) - c * v;
v += a * dt;
x += v * dt;
if (i % 4 === 0) pts.push(+x.toFixed(4));
}
pts.push(1);
return "linear(" + pts.join(",") + ")";
}
try {
if (w.CSS && CSS.supports("animation-timing-function", "linear(0, 1)")) {
d.documentElement.style.setProperty("--spring", spring(160, 18));
}
} catch (e) {}
var reduce = function () {
return P.reduceMotion();
};
var eo = function (t) {
return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
};
function at(ms, fn) {
if (reduce() || !ms) fn();
else timers.push(w.setTimeout(fn, ms));
}
function tween(dur, fn, delay) {
at(delay || 0, function () {
if (reduce()) {
fn(1);
return;
}
var t0 = w.performance.now();
(function tick() {
var t = Math.min(1, (w.performance.now() - t0) / dur);
fn(eo(t));
if (t < 1) rafs.push(w.requestAnimationFrame(tick));
})();
});
}
function stop() {
timers.forEach(w.clearTimeout);
rafs.forEach(w.cancelAnimationFrame);
timers = [];
rafs = [];
}
var fmt = function (v, dec) {
return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
var num = function (el, k, dflt) {
var v = parseFloat(el.getAttribute(k));
return isNaN(v) ? dflt : v;
};
function ring(svg, parts, p) {
var C = 2 * Math.PI * 56;
var sw = 15;
var gap = parts.length > 1 ? 7 : 0;
var start = 0;
P.$$(".sg", svg).forEach(function (el, i) {
var len = (parts[i] || 0) * C;
var vis = Math.min(Math.max(p * C - start, 0), len) - gap;
var v = Math.max(0, vis - sw);
el.style.opacity = vis > 1 ? 1 : 0;
el.style.strokeDasharray = Math.max(v, 0.01) + " " + C;
el.style.strokeDashoffset = String(-(start + sw / 2));
start += len;
});
}
var FX = {
count: {
reset: function (el) {
el.textContent = fmt(0, num(el, "data-dec", 0));
},
run: function (el) {
var to = num(el, "data-to", 0);
var dec = num(el, "data-dec", 0);
tween(
num(el, "data-dur", 1800),
function (e) {
el.textContent = fmt(e * to, dec);
},
num(el, "data-t", 0)
);
},
},
ring: {
parts: function (el) {
return (el.getAttribute("data-parts") || "1").split(",").map(parseFloat);
},
reset: function (el) {
ring(el, FX.ring.parts(el), 0);
},
run: function (el) {
var parts = FX.ring.parts(el);
tween(
num(el, "data-dur", 2100),
function (e) {
ring(el, parts, e);
},
num(el, "data-t", 0)
);
},
},
ruler: {
reset: function (el) {
P.$$(":scope > i", el).forEach(function (t) {
t.classList.remove("is-on", "is-head");
});
},
run: function (el) {
var ticks = P.$$(":scope > i", el);
var to = num(el, "data-to", 1);
var last = Math.round(to * (ticks.length - 1));
tween(
num(el, "data-dur", 1800),
function (e) {
var on = Math.round(e * last);
ticks.forEach(function (t, j) {
t.classList.toggle("is-on", j <= on);
t.classList.toggle("is-head", j === on);
});
},
num(el, "data-t", 0)
);
},
},
coins: {
reset: function (el) {
P.$$(":scope > *", el).forEach(function (c) {
c.classList.remove("is-on");
});
},
run: function (el) {
var gap = num(el, "data-gap", 110);
var t = num(el, "data-t", 0);
P.$$(":scope > *", el).forEach(function (c, i) {
at(t + i * gap, function () {
c.classList.add("is-on");
});
});
},
},
bar: {
reset: function (el) {
el.style.transform = "scaleX(0)";
},
run: function (el) {
var to = num(el, "data-to", 1);
tween(
num(el, "data-dur", 1200),
function (e) {
el.style.transform = "scaleX(" + (e * to).toFixed(4) + ")";
},
num(el, "data-t", 0)
);
},
},
regroup: {
rows: function (el) {
return P.$$(".row", el);
},
reset: function (el) {
el.classList.remove("is-grouped");
FX.regroup.rows(el).forEach(function (r, i) {
r.style.transform = "translateY(" + i * 74 + "px)";
});
P.$$(".grp", el).forEach(function (g) {
g.style.transform = "translateY(0)";
});
P.$(".end", el).style.transform = "translateY(" + 5 * 74 + "px)";
},
run: function (el) {
var rows = FX.regroup.rows(el);
at(num(el, "data-t", 0), function () {
el.classList.add("is-grouped");
var y = 0;
["sav", "inv", "ret"].forEach(function (c) {
P.$('.grp[data-g="' + c + '"]', el).style.transform = "translateY(" + (y + 8) + "px)";
y += 44;
rows
.filter(function (r) {
return r.getAttribute("data-c") === c;
})
.sort(function (a, b) {
return a.getAttribute("data-k") - b.getAttribute("data-k");
})
.forEach(function (r) {
r.style.transform = "translateY(" + y + "px)";
y += 74;
});
y += 20;
});
P.$(".end", el).style.transform = "translateY(" + (y - 20) + "px)";
});
},
},
cycle: {
parts: function (el) {
var s = el.closest(".slide");
return { fr: P.$$(":scope > .fr", el), lb: P.$$(".cyc-l > li", s) };
},
show: function (el, i) {
var p = FX.cycle.parts(el);
p.fr.forEach(function (f, j) {
f.classList.toggle("is-cur", j === i);
});
p.lb.forEach(function (l, j) {
l.classList.toggle("is-cur", j === i);
});
},
reset: function (el) {
FX.cycle.show(el, 0);
},
run: function (el) {
if (reduce()) return;
var n = FX.cycle.parts(el).fr.length;
var gap = num(el, "data-gap", 2600);
var i = 0;
function next() {
i = (i + 1) % n;
FX.cycle.show(el, i);
timers.push(w.setTimeout(next, gap));
}
timers.push(w.setTimeout(next, num(el, "data-t", 0) + gap));
},
},
swipe: {
reset: function (el) {
el.style.setProperty("--x", el.getAttribute("data-from") || "50");
},
run: function (el) {
var from = num(el, "data-from", 50);
var to = num(el, "data-to", 0);
tween(
num(el, "data-dur", 1400),
function (e) {
el.style.setProperty("--x", (from + (to - from) * e).toFixed(2));
},
num(el, "data-t", 0)
);
},
},
};
function stepOf(el) {
if (el.hasAttribute("data-fx-step")) return P.int(el.getAttribute("data-fx-step"), 0);
var s = el.closest("[data-step]");
return s ? P.int(s.getAttribute("data-step"), 0) : 0;
}
function each(root, fn) {
P.$$("[data-fx]", root).forEach(function (el) {
var f = FX[el.getAttribute("data-fx")];
if (f) fn(el, f, stepOf(el));
});
}
function bindSwipe() {
P.$$('[data-fx="swipe"]').forEach(function (el) {
var on = false;
function set(e) {
var r = el.getBoundingClientRect();
var x = ((e.clientX - r.left) / r.width) * 100;
el.style.setProperty("--x", Math.max(0, Math.min(100, x)).toFixed(2));
}
el.addEventListener("pointerdown", function (e) {
on = true;
stop();
el.setPointerCapture(e.pointerId);
set(e);
});
el.addEventListener("pointermove", function (e) {
if (on) set(e);
});
el.addEventListener("pointerup", function () {
on = false;
});
el.addEventListener("click", function (e) {
e.stopPropagation();
});
});
}
P.register("motion", function () {
bindSwipe();
P.on("p27:slidechange", function (e) {
var s = e.detail;
stop();
if (s.fromEl) each(s.fromEl, function (el, f) {
f.reset(el);
});
each(s.el, function (el, f, st) {
f.reset(el);
if (st <= s.step) f.run(el);
});
});
P.on("p27:stepchange", function (e) {
var s = e.detail;
each(s.el, function (el, f, st) {
if (st > s.step) f.reset(el);
else if (st === s.step) {
f.reset(el);
f.run(el);
}
});
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var TARGET = 39 * 60;
var el = {};
var running = false;
var startedAt = 0;
var elapsed = 0;
var tick = 0;
var toastT = 0;
var modalEl = null;
var returnFocus = null;
var pop = null;
P.toast = function (msg) {
el.toast.textContent = msg;
el.toast.hidden = false;
w.clearTimeout(toastT);
toastT = w.setTimeout(function () {
el.toast.hidden = true;
}, 1800);
};
function noteHead(s) {
return "Slide " + (s.index + 1) + " of " + s.total + (s.steps ? " · click " + s.step + " of " + s.steps : "") + " · " + fmt(s.budget);
}
function renderNotes() {
var s = P.state();
if (!el.notes.hidden) {
el.notesHead.textContent = noteHead(s);
el.notesBody.textContent = s.notes || "No notes on this slide.";
}
renderPop();
}
function renderPop() {
if (!pop || pop.closed) return;
var s = P.state();
var nx = P.getSlides()[s.index + 1];
var doc = pop.document;
doc.getElementById("h").textContent = noteHead(s);
doc.getElementById("t").textContent = s.title;
doc.getElementById("n").textContent = s.notes || "No notes on this slide.";
doc.getElementById("x").textContent = nx ? "Next: " + nx.title : "Last slide";
doc.getElementById("c").textContent = fmt(seconds()) + " of " + fmt(TARGET);
}
function openPop() {
if (pop && !pop.closed) {
pop.focus();
return;
}
pop = w.open("", "p27-presenter", "width=760,height=560");
if (!pop) {
P.toast("Allow pop-ups to open the notes window");
return;
}
var doc = pop.document;
doc.title = "Presenter notes";
doc.body.style.cssText = "margin:0;padding:28px 32px;font:17px/1.5 system-ui,sans-serif;background:#1c1a27;color:#f4f2f7";
[
["h", "color:#a9a3b5;font-size:14px"],
["t", "font-size:26px;font-weight:600;margin:6px 0 14px"],
["n", "white-space:pre-wrap;font-size:20px;line-height:1.55"],
["x", "margin-top:22px;color:#a9a3b5"],
["c", "position:fixed;right:24px;top:20px;font:600 22px system-ui;font-variant-numeric:tabular-nums"],
].forEach(function (a) {
var e = doc.createElement("div");
e.id = a[0];
e.style.cssText = a[1];
doc.body.appendChild(e);
});
doc.addEventListener("keydown", function (e) {
var k = e.key;
if (k === "ArrowRight" || k === " " || k === "PageDown") P.next();
else if (k === "ArrowLeft" || k === "PageUp") P.prev();
else if (k === "t" || k === "T") toggleRun();
else return;
e.preventDefault();
});
renderPop();
}
function fmt(sec) {
sec = Math.max(0, Math.round(sec));
return P.pad(Math.floor(sec / 60)) + ":" + P.pad(sec % 60);
}
function seconds() {
return (elapsed + (running ? w.performance.now() - startedAt : 0)) / 1000;
}
function planned() {
var s = P.state();
var sum = 0;
P.getSlides().forEach(function (x) {
if (x.index <= s.index) sum += x.budget;
});
return sum;
}
function renderTimer() {
renderPop();
if (el.timer.hidden) return;
var t = seconds();
var diff = Math.round(t - planned());
el.timerT.textContent = fmt(t);
el.timerOf.textContent = "of " + fmt(TARGET);
el.timerPace.textContent = Math.abs(diff) < 20 ? "On pace" : diff > 0 ? fmt(diff) + " behind" : fmt(-diff) + " ahead";
el.timerBtn.textContent = running ? "Pause" : "Start";
el.timerBtn.setAttribute("aria-pressed", String(running));
}
function toggleRun() {
if (running) {
elapsed += w.performance.now() - startedAt;
running = false;
w.clearInterval(tick);
} else {
startedAt = w.performance.now();
running = true;
tick = w.setInterval(renderTimer, 500);
}
renderTimer();
}
function openModal(m) {
closeModal();
returnFocus = d.activeElement;
modalEl = m;
m.hidden = false;
P.setModal(m);
var f = P.$("button, [tabindex]", m);
if (f) f.focus();
}
function closeModal() {
if (!modalEl) return false;
modalEl.hidden = true;
modalEl = null;
P.setModal(null);
if (returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
return true;
}
function buildJump() {
var list = P.h("ol", { class: "jump__list" });
var cur = P.state().index;
P.getSlides().forEach(function (s) {
var b = P.h("button", { type: "button", class: "jump__item", "aria-current": s.index === cur ? "true" : null }, [
P.h("span", { class: "jump__no", text: P.pad(s.index + 1) }),
P.h("span", { class: "jump__t", text: s.title }),
]);
b.addEventListener("click", function () {
closeModal();
P.go(s.index, 0);
});
list.appendChild(P.h("li", {}, [b]));
});
el.jump.textContent = "";
el.jump.appendChild(P.h("p", { class: "p27-ui__h", text: "Jump to slide" }));
el.jump.appendChild(list);
}
function buildHelp() {
var rows = [
["→ / Space / click", "Next step or slide"],
["← / Backspace", "Back"],
["R", "Replay this slide"],
["N", "Speaker notes"],
["P", "Notes in a separate window"],
["T", "Timer"],
["G", "Jump to slide"],
["F", "Fullscreen"],
["Esc", "Close"],
];
el.help.textContent = "";
el.help.appendChild(P.h("p", { class: "p27-ui__h", text: "Keys" }));
var dl = P.h("dl", { class: "help__list" });
rows.forEach(function (r) {
dl.appendChild(P.h("dt", { text: r[0] }));
dl.appendChild(P.h("dd", { text: r[1] }));
});
el.help.appendChild(dl);
el.help.appendChild(P.h("button", { type: "button", class: "p27-ui__x", text: "Close" }));
P.$(".p27-ui__x", el.help).addEventListener("click", closeModal);
}
function fullscreen() {
var r = d.documentElement;
if (d.fullscreenElement) d.exitFullscreen();
else if (r.requestFullscreen) r.requestFullscreen().catch(function () {});
}
P.register("presenter", function () {
["notes", "jump", "help", "timer", "toast"].forEach(function (k) {
el[k] = d.getElementById("p27-" + k);
});
el.notesHead = P.h("p", { class: "notes__head" });
el.notesBody = P.h("p", { class: "notes__body" });
el.notes.appendChild(el.notesHead);
el.notes.appendChild(el.notesBody);
el.timerT = P.h("span", { class: "timer__t" });
el.timerOf = P.h("span", { class: "timer__of" });
el.timerPace = P.h("span", { class: "timer__pace" });
el.timerBtn = P.h("button", { type: "button", class: "timer__btn", "aria-pressed": "false" });
el.timerBtn.addEventListener("click", toggleRun);
[el.timerT, el.timerOf, el.timerPace, el.timerBtn].forEach(function (x) {
el.timer.appendChild(x);
});
P.on("p27:slidechange", function () {
renderNotes();
renderTimer();
if (modalEl === el.jump) buildJump();
});
P.on("p27:stepchange", renderNotes);
P.on("p27:key", function (e) {
var k = e.detail.key;
var ev = e.detail.event;
if (k === "Escape") {
if (closeModal()) e.preventDefault();
return;
}
if (modalEl) {
if (k === "Tab") {
var f = P.$$("button", modalEl);
if (f.length) {
var i = f.indexOf(d.activeElement);
var n = ev.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length;
f[n].focus();
e.preventDefault();
}
}
return;
}
var lk = k.length === 1 ? k.toLowerCase() : k;
if (lk === "n") {
el.notes.hidden = !el.notes.hidden;
renderNotes();
} else if (lk === "p") openPop();
else if (lk === "t") {
if (el.timer.hidden) {
el.timer.hidden = false;
if (!running) toggleRun();
} else el.timer.hidden = true;
renderTimer();
} else if (lk === "g") {
buildJump();
openModal(el.jump);
} else if (k === "?") {
buildHelp();
openModal(el.help);
} else if (lk === "f") fullscreen();
else return;
e.preventDefault();
});
w.addEventListener("beforeunload", function () {
if (pop && !pop.closed) pop.close();
});
});
})(window, document);
;
(function (d) {
"use strict";
var C = { hello: "Portfolio", "cold-open": "Portfolio", index: "Portfolio · Index", raisin: "01 · Raisin", "the-problem": "01 · Raisin", "key-jobs": "01 · Raisin",
"saying-no": "03 · Mobile", "mobile-concepts": "03 · Mobile", "the-test": "03 · Mobile", home: "03 · Mobile", shipped: "03 · Mobile",
"the-outcome": "04 · Proof", adoption: "04 · Proof", orders: "04 · Proof", "parity-intro": "05 · Parity", "built-not-drawn": "05 · Parity", "a-miss": "05 · Parity",
"how-i-build": "06 · How I build", orchestrate: "06 · How I build", annotate: "06 · How I build", "ai-rule": "06 · How I build", "the-team": "06 · How I build", thanks: "Portfolio · End" };
var s = d.querySelectorAll("#deck .slide"), n = s.length;
for (var i = 0; i < n; i++) {
var f = d.createElement("footer");
f.className = "ft";
f.setAttribute("aria-hidden", "true");
f.innerHTML = "<span>" + (C[s[i].id] || "02 · Structure") + "</span><span>" + (i < 9 ? "0" : "") + (i + 1) + " / " + n + "</span>";
s[i].appendChild(f);
}
})(document);
;
(function (w, d) {
"use strict";
var reduce = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reduce) return;
var n = 0;
function split(node) {
Array.prototype.slice.call(node.childNodes).forEach(function (c) {
if (c.nodeType === 3) {
var parts = c.textContent.split(/(\s+)/), f = d.createDocumentFragment();
parts.forEach(function (p) {
if (!p) return;
if (/^\s+$/.test(p)) { f.appendChild(d.createTextNode(p)); return; }
var o = d.createElement("span"), i = d.createElement("span");
o.className = "w"; i.className = "wi"; i.style.setProperty("--i", n++); i.textContent = p;
o.appendChild(i); f.appendChild(o);
});
node.replaceChild(f, c);
} else if (c.nodeType === 1 && c.tagName !== "BR" && !c.classList.contains("ph")) split(c);
});
}
d.querySelectorAll("#deck .hl").forEach(function (h) {
if (h.querySelector(".ph")) return;
n = 0; split(h); h.classList.add("split");
});
function fmt(v, p) { return (p == null ? "\u20ac" : p) + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
d.addEventListener("p27:slidechange", function (e) {
var el = e.detail && e.detail.el; if (!el) return;
el.querySelectorAll(".ct").forEach(function (c) {
var to = parseFloat(c.getAttribute("data-v")), t0 = 0, dur = 1800, delay = 700;
var pre = c.getAttribute("data-p"), d0 = parseFloat(c.getAttribute("data-d") || delay);
c.textContent = fmt(0, pre);
function f(t) { if (!t0) t0 = t; var k = Math.min(1, Math.max(0, (t - t0 - d0) / dur)); k = 1 - Math.pow(1 - k, 4); c.textContent = fmt(to * k, pre); if (k < 1) w.requestAnimationFrame(f); }
w.requestAnimationFrame(f);
});
el.querySelectorAll(".ctn").forEach(function (c) {
var to = parseFloat(c.getAttribute("data-v")), t0 = 0, dur = 1600, d0 = 900;
c.textContent = "0";
function f(t) { if (!t0) t0 = t; var k = Math.min(1, Math.max(0, (t - t0 - d0) / dur)); k = 1 - Math.pow(1 - k, 4); c.textContent = String(Math.round(to * k)); if (k < 1) w.requestAnimationFrame(f); }
w.requestAnimationFrame(f);
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var K = "p27-theme", root = d.documentElement;
function sync() {
var on = root.classList.contains("p27-light");
d.querySelectorAll(".thm").forEach(function (b) { b.setAttribute("aria-checked", on ? "true" : "false"); });
}
function flip() {
var on = !root.classList.contains("p27-light");
var go = function () { root.classList.toggle("p27-light", on); sync(); };
var calm = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (d.startViewTransition && !calm) d.startViewTransition(go); else go();
try { w.localStorage.setItem(K, on ? "light" : "dark"); } catch (e) {}
}
d.addEventListener("click", function (e) {
var b = e.target.closest && e.target.closest(".thm");
if (!b) return;
e.preventDefault(); e.stopPropagation(); flip();
}, true);
d.addEventListener("keydown", function (e) {
if (!(e.target.closest && e.target.closest(".thm"))) return;
if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); flip(); }
}, true);
var btn = d.querySelector(".thm"), home = btn && btn.closest(".slide"), stage = d.querySelector(".stage");
function place() {
if (!btn || !home || !stage) return;
var k = stage.getBoundingClientRect().width / 1280, small = k > 0 && k < 0.75;
if (small && btn.parentNode !== d.body) { d.body.appendChild(btn); btn.classList.add("thm-fx"); }
if (!small && btn.parentNode !== home) { home.insertBefore(btn, home.querySelector(".notes")); btn.classList.remove("thm-fx"); }
btn.hidden = btn.classList.contains("thm-fx") && !home.classList.contains("is-active");
}
d.addEventListener("p27:slidechange", function () { w.requestAnimationFrame(place); });
w.addEventListener("resize", place);
w.addEventListener("orientationchange", place);
place();
sync();
})(window, document);
