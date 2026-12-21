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
function t(s, o) {
var miss = false;
var out = s.replace(/\{(\w+)\}/g, function (_, k) {
var v = o && o[k];
if (v == null || v === "") miss = true;
return v == null ? "" : v;
});
return miss ? null : out;
}
function strip(s) {
return typeof s === "string" ? s.replace(/[.\s]+$/, "") : s;
}
function halves(s) {
var i = typeof s === "string" ? s.indexOf(": ") : -1;
return i > 0 ? [s.slice(0, i + 1), s.slice(i + 2)] : null;
}
var R = {
F01: {
lead: function (o) {
return o.actual_pct != null && o.window_short ? "Led Wealth Hub design for 12 B2C markets:" : null;
},
claim: function (o) {
return t("{actual_pct}% adoption in {window_short}.", o);
},
hero: function (o) {
return t("Led Wealth Hub design across 12 markets: {actual_pct}% adoption in {window_short}.", o);
},
pct: function (o) {
return t("{actual_pct}%", o);
},
result: function (o) {
return t("{actual_pct}% of {denominator} had {action} within {window} of launch.", o);
},
tile: function (o) {
return t(
"of {denominator} had {action} within {window} of launch. Target: 80%, set before design. Source: {source}.",
o
);
},
evidence: function (o) {
return t(
"{actual_pct}% of {denominator} had {action} within {window} of launch, against a target of 80% set before design. Measured in {markets}; source: {source}.",
o
);
},
},
F02: {
mobile: function (o) {
if (o.meaning === "result")
return t(
"Mobile adoption reached {actual_pct}% four months after launch, against a target of {target_pct}%, in {markets_live} of 12 markets.",
o
);
if (o.meaning === "target")
return t("Mobile adoption target at four months: 74%. Measured so far: {actual_pct}% in {markets_live} markets.", o);
return null;
},
},
F03: {
because: function (o) {
return t(", because {risk_class_evidence} ({risk_class_source}).", o);
},
dissent: function (o) {
return t("{dissenter_role} argued for the flat list because {dissent_reason}. {what_moved_them} moved the room. {decider} made the call.", o);
},
cost: function (o) {
return t("What B cost: {flat_build_saving} of build time we gave up by not shipping the flat list.", o);
},
story: function (o) {
return t(
"{dissenter_role} argued for the flat list because {dissent_reason}. I argued for structured hierarchy because {risk_class_evidence} ({risk_class_source}). {what_moved_them} moved the room. {decider} made the call. Flat would have saved {flat_build_saving} of build time.",
o
);
},
},
F04: {
craft: function (o) {
return t(
"I chose {token_choice} over {rejected_option} because {reason}. On screen it changed {visible_effect}. What is still not right: {craft_regret}.",
o
);
},
},
F05: {
baseline: function (o) {
return t("We interviewed {baseline_n} customers in {baseline_markets} ({archetype_counts}).", o);
},
concept: function (o) {
return t("The concept test had {concept_n} participants across {concept_markets} ({concept_per_market} per market).", o);
},
maze: function (o) {
return t("Maze: {maze_n_a} responses on A and {maze_n_b} on B, {maze_tasks} tasks.", o);
},
},
F06: {
sub: function (o) {
return t("{formal_title} ({level}). Design lead on Wealth Hub since {lead_since}.", o);
},
title: function (o) {
return t("{formal_title} ({level}), reporting to {reports_to}. Design lead on Wealth Hub since {lead_since}, {team_size} designers.", o);
},
},
F07: {
web: function (o) {
return t("{final_say_role_web} had final say on the web hierarchy.", o);
},
mobile: function (o) {
return t("{final_say_role_mobile} had final say on the mobile tabbed IA.", o);
},
resolved: function (o) {
return t("{what_resolved_it}", o);
},
},
F08: {
usage: function (o) {
return t("{weekly_users} of {team_size} designers use {tool_name} every week ({usage_source}).", o);
},
tickets: function (o) {
return t(
"Ticket closure dropped from {ticket_before} to {ticket_after} days for {ticket_scope} over {ticket_period} (measured by {ticket_measurer}).",
o
);
},
coaching: function (o) {
return t("One designer, {coachee_role}, went from {before_behaviour} to {after_behaviour}.", o);
},
},
F09: {
cura: function (o) {
return t("Cura status: {cura_status}. {cura_customer_evidence}. It changed {cura_decision_influenced}, decided by {cura_decider}.", o);
},
},
F10: {
live: function (o) {
return t("Web live in {web_markets_live} of 12 markets. Mobile live in {mobile_markets_live}.", o);
},
rollout: function (o) {
return t(
"Web is live in {web_markets_live} of 12 markets and mobile in {mobile_markets_live} ({mobile_markets_list}). The remaining markets follow by {rollout_end}.",
o
);
},
},
F11: {},
F12: {
hero: function (o) {
return o.hero_confirmed === true && o.hero_text ? o.hero_text : null;
},
lead: function (o) {
var h = o.hero_confirmed === true && halves(o.hero_text);
return h ? h[0] : null;
},
claim: function (o) {
var h = o.hero_confirmed === true && halves(o.hero_text);
return h ? h[1] : null;
},
},
};
["c1", "c2", "c3", "c4", "c5", "c6"].forEach(function (c) {
R.F11[c] = function (o) {
var x = o[c];
return x && x.regret_text
? t("{regret_text}. What I would do now: {regret_next}.", { regret_text: strip(x.regret_text), regret_next: strip(x.regret_next) })
: null;
};
});
var Q = {
F01: "What exactly was counted for 80% adoption (numerator and denominator), over which window, in which markets, and what was the actual value?",
F02: "Is 74% the mobile adoption target, the measured result at four months, or the result against a different target?",
F03: "On the flat-vs-hierarchy call: who argued for the flat list and why, what moved them, and who made the decision?",
F04: "Which one design-system decision should carry the craft: what was chosen, what was almost chosen, what visibly changed?",
F05: "How many people were in the baseline sprint, the concept test and Maze, and is the concept test 12 in total or across two rounds?",
F06: "What is the formal job title and level, and is 'Senior Product Designer, design lead on Wealth Hub' right?",
F07: "Who had the final say on the web hierarchy and on the mobile tabbed IA, by role?",
F08: "Which one enablement number or name survives a challenge (weekly users of a tool, or tickets 10 to 7 days)?",
F09: "Is any part of Cura live, in build or approved, or purely a concept, and did it change a roadmap decision?",
F10: "How many of the 12 markets are live today on web and on mobile, and which are the 12?",
F11: "For each of the six calls, what is the one thing you would do differently or still think is not right?",
F12: "Is the hero line confirmed, and is 'led' the word you want?",
};
function render(id, slot, val) {
if (val == null) return null;
if (typeof val === "string") return val;
if (typeof val[slot] === "string" && val[slot]) return val[slot];
var fn = R[id] && R[id][slot];
if (!fn) return null;
try {
return fn(val) || null;
} catch (e) {
return null;
}
}
function apply() {
var F = w.P27_FACTS || {};
P.$$("[data-fact]").forEach(function (el) {
if (el.__fb === undefined) el.__fb = el.innerHTML;
var slot = el.getAttribute("data-fact-slot") || "";
var ids = el.getAttribute("data-fact").split(/\s+/);
var out = null;
for (var i = 0; i < ids.length && out == null; i++) out = render(ids[i], slot, F[ids[i]]);
if (out != null) el.textContent = out;
else if (el.getAttribute("data-fact-state") === "filled") el.innerHTML = el.__fb;
el.setAttribute("data-fact-state", out != null ? "filled" : "fallback");
});
P.$$("[data-fact-optional]").forEach(function (row) {
row.hidden = !P.$('[data-fact-state="filled"]', row) && !P.audit;
});
}
P.facts = { apply: apply, questions: Q, render: R };
var sections = [];
P.auditSection = function (title, fn) {
sections.push({ title: title, fn: fn });
};
function slideOf(el) {
var s = el.closest(".slide");
return s ? s.id : "";
}
function factsSection() {
var by = {};
P.$$("[data-fact]").forEach(function (el) {
el.getAttribute("data-fact")
.split(/\s+/)
.forEach(function (id) {
var b = (by[id] = by[id] || { fb: 0, ok: 0, slides: {} });
if (el.getAttribute("data-fact-state") === "filled") b.ok++;
else b.fb++;
b.slides[slideOf(el)] = 1;
});
});
var items = Object.keys(by)
.sort()
.map(function (id) {
var b = by[id];
var links = Object.keys(b.slides).map(function (s, i) {
return [i ? ", " : "", P.h("a", { href: "#/" + s, text: s })];
});
var li = P.h("li", {}, [
P.h("span", { class: "a-id", text: id }),
" " + (b.fb ? "fallback x" + b.fb : "filled") + (b.ok && b.fb ? ", filled x" + b.ok : "") + " on ",
]);
links.forEach(function (p) {
li.appendChild(d.createTextNode(p[0]));
li.appendChild(p[1]);
});
li.appendChild(P.h("span", { class: "a-q", text: Q[id] || "Unknown fact id" }));
if (!Q[id]) li.firstChild.className += " a-bad";
return li;
});
return items.length ? items : ["No data-fact elements in the deck."];
}
function checksSection() {
var out = [];
P.getSlides().forEach(function (s) {
var n = P.$$(".mk, .mk--full", s.el).length;
if (s.appendix ? n > 1 : n !== 1) out.push(s.id + ": " + n + " accent marks");
P.$$("img", s.el).forEach(function (im) {
if (!im.hasAttribute("alt")) out.push(s.id + ": image without alt");
});
P.$$("video", s.el).forEach(function (v) {
if (!v.getAttribute("poster") && !v.getAttribute("data-poster")) out.push(s.id + ": video without poster");
});
if (!P.$("h1, h2, h3, [data-headline]", s.el)) out.push(s.id + ": no headline element");
});
return out.length ? out : ["None"];
}
function paint(panel) {
panel.textContent = "";
var x = P.h("button", { type: "button", class: "a-x", text: "Hide" });
x.addEventListener("click", function () {
panel.hidden = true;
});
panel.appendChild(x);
panel.appendChild(P.h("h2", { text: "Audit" }));
var all = [{ title: "Facts", fn: factsSection }, { title: "Checks", fn: checksSection }].concat(sections);
all.forEach(function (s) {
panel.appendChild(P.h("h3", { text: s.title }));
var ul = P.h("ul");
s.fn().forEach(function (it) {
ul.appendChild(typeof it === "string" ? P.h("li", { text: it }) : it);
});
panel.appendChild(ul);
});
}
P.register("audit", function () {
if (!P.audit) return;
d.body.classList.add("p27-audit");
var panel = P.$("#p27-audit");
if (!panel) return;
panel.hidden = false;
paint(panel);
P.on("p27:depthchange", function () {
paint(panel);
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var KEY = "portfolio27AccessGranted";
var LOCKED = "portfolio27-locked";
function check(Gate, value) {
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
function stepPlay(s) {
P.$$("video[data-play-step]", s.el).forEach(function (v) {
if (P.int(v.getAttribute("data-play-step"), -1) === s.step) P.playVideo(v);
});
}
P.register("media", function () {
P.on("p27:slidechange", function (e) {
var s = e.detail;
if (s.fromEl) P.resetVideos(s.fromEl);
P.hydrate(s.el);
P.$$("video", s.el).forEach(P.armVideo);
stepPlay(s);
P.idle(function () {
var flow = P.getFlow();
var n = flow[s.index + 1];
if (n) P.hydrate(n.el);
});
});
P.on("p27:stepchange", function (e) {
stepPlay(e.detail);
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var DEPTHS = [30, 45, 60];
var mq = w.matchMedia("(min-width:56rem) and (min-aspect-ratio:1/1)");
var body, deck, stage, live, ledgerEl, segs, curEl, totEl, counterEl;
var all = [];
var byId = {};
var flow = [];
var cur = null;
var step = 0;
var depth = 45;
var stepsAll = false;
var returnTo = null;
var modal = 0;
var liveT = 0;
var started = false;
function inFlow(m) {
return m.depth <= depth && (!m.appendix || m.promoted);
}
function hiddenByDepth(el, root) {
for (var n = el; n && n !== root; n = n.parentElement) {
var v = P.int(n.getAttribute("data-d"), 0);
if (v > depth || n.hidden) return true;
}
return false;
}
function calcSteps(m) {
var last = 0;
var map = {};
P.$$("[data-step]", m.el).forEach(function (el) {
if (hiddenByDepth(el, m.el)) return;
var v = parseFloat(el.getAttribute("data-step"));
if (isNaN(v)) v = last + 1;
last = Math.max(last, v);
(map[v] = map[v] || []).push(el);
});
m.steps = Object.keys(map)
.map(Number)
.sort(function (a, b) {
return a - b;
})
.map(function (k) {
map[k].forEach(function (el, i) {
el.style.setProperty("--i", i);
});
return map[k];
});
}
function calcFlow() {
flow = all.filter(inFlow);
var apx = all.filter(function (m) {
return m.appendix;
});
all.forEach(function (m) {
var f = flow.indexOf(m);
if (f >= 0) m.el.setAttribute("aria-label", f + 1 + " of " + flow.length);
else if (m.appendix) m.el.setAttribute("aria-label", "Appendix " + (apx.indexOf(m) + 1) + " of " + apx.length);
else m.el.removeAttribute("aria-label");
calcSteps(m);
});
}
function N(m) {
return m.steps.length;
}
function headline(m) {
var h = P.$("[data-headline], h1, h2, h3", m.el);
return h ? h.textContent.replace(/\s+/g, " ").trim() : m.id;
}
function notes(m) {
var n = P.$(".notes", m.el);
return n ? n.textContent.trim() : "";
}
function pub(m) {
var f = flow.indexOf(m);
return {
el: m.el,
id: m.id,
index: f,
domIndex: m.i,
call: m.call,
depth: m.depth,
budget: m.budget,
appendix: m.appendix,
inFlow: f >= 0,
steps: N(m),
headline: headline(m),
notes: notes(m),
};
}
function state() {
var m = cur;
var s = m ? pub(m) : {};
s.step = step;
s.total = flow.length;
s.depth = depth;
return s;
}
function showAllSteps() {
return stepsAll || !mq.matches;
}
function paint(m, n, instant) {
var shown = showAllSteps() ? N(m) : n;
if (instant) m.el.classList.add("is-instant");
m.steps.forEach(function (g, k) {
g.forEach(function (el) {
el.classList.toggle("is-in", k < shown);
});
});
if (instant) {
w.requestAnimationFrame(function () {
w.requestAnimationFrame(function () {
m.el.classList.remove("is-instant");
});
});
}
}
function ledgerState(m, k) {
if (m.appendix) return "future";
var c = m.cs;
if (c === "done" || c === "future") return c;
return k < c ? "done" : k === c ? "cur" : "future";
}
function chrome(m) {
var f = flow.indexOf(m);
segs.forEach(function (a, i) {
var s = ledgerState(m, i + 1);
a.setAttribute("data-s", s);
if (s === "cur") a.setAttribute("aria-current", "location");
else a.removeAttribute("aria-current");
});
ledgerEl.setAttribute("data-mode", m.appendix ? "appendix" : "main");
stage.classList.toggle("is-ink", m.el.classList.contains("slide--ink"));
if (f >= 0 || !m.appendix) {
curEl.textContent = P.pad(f + 1);
totEl.textContent = P.pad(flow.length);
} else {
var apx = all.filter(function (x) {
return x.appendix;
});
curEl.textContent = "A" + (apx.indexOf(m) + 1);
totEl.textContent = "A" + apx.length;
}
body.setAttribute("data-slide", m.id);
if (m.call != null) body.setAttribute("data-call", m.call);
else body.removeAttribute("data-call");
}
function announce(msg) {
w.clearTimeout(liveT);
liveT = w.setTimeout(function () {
live.textContent = msg;
}, 250);
}
P.announce = announce;
function hashFor(m, st) {
return "#/" + m.id + (st > 0 ? "/" + st : "");
}
function writeHash() {
var h = hashFor(cur, step);
if (w.location.hash === h) return;
try {
w.history.replaceState(w.history.state, "", w.location.pathname + w.location.search + h);
} catch (e) {}
}
function commit(changed, from) {
var m = cur;
chrome(m);
writeHash();
var s = state();
var hl = s.headline;
if (changed) {
d.title = s.index >= 0 ? s.index + 1 + " · " + hl + " — Six calls" : hl + " — Six calls";
announce(
(m.appendix && s.index < 0 ? "Appendix slide" : "Slide " + (s.index + 1) + " of " + flow.length) +
": " +
hl +
(m.call ? ". Call " + m.call + " of 6." : "")
);
s.from = from ? from.id : null;
s.fromEl = from ? from.el : null;
P.emit("p27:slidechange", s);
} else {
var g = m.steps[step - 1];
var lbl = g && g[0].getAttribute("data-step-label");
announce("Step " + step + " of " + N(m) + (lbl ? ": " + lbl : ""));
P.emit("p27:stepchange", s);
}
}
function show(m, st, instant) {
var prev = cur;
var changed = prev !== m;
if (changed) {
if (prev) prev.el.classList.remove("is-active");
cur = m;
if (inFlow(m)) returnTo = null;
else if (prev && inFlow(prev)) returnTo = prev;
}
step = st;
paint(m, st, changed || instant);
if (changed) {
m.el.classList.add("is-active");
if (!mq.matches && started && m.el.scrollIntoView) m.el.scrollIntoView({ block: "start" });
}
commit(changed, changed ? prev : null);
}
function setStep(k) {
paint(cur, k, false);
step = k;
commit(false);
return true;
}
function listFor(m) {
return inFlow(m)
? flow
: all.filter(function (x) {
return x.appendix;
});
}
function advance(dir, full) {
var list = listFor(cur);
var t = list[list.indexOf(cur) + dir];
if (!t) {
if (dir < 0 && returnTo && !inFlow(cur)) {
show(returnTo, N(returnTo));
return true;
}
return false;
}
show(t, dir < 0 || full ? N(t) : 0);
return true;
}
function next(full) {
if (!cur) return false;
if (!full && step < N(cur)) return setStep(step + 1);
return advance(1, full);
}
function prev(full) {
if (!cur) return false;
if (!full && step > 0) return setStep(step - 1);
return advance(-1, true);
}
function setDepth(v, o) {
v = P.int(v, 0);
if (DEPTHS.indexOf(v) < 0) return false;
var changed = v !== depth;
depth = v;
P.store("p27.depth", String(v));
body.setAttribute("data-p27-depth", v);
calcFlow();
P.$$("[data-set-depth]").forEach(function (b) {
var on = P.int(b.getAttribute("data-set-depth"), 0) === v;
b.setAttribute(b.getAttribute("role") === "radio" ? "aria-checked" : "aria-pressed", String(on));
});
if (cur && !(o && o.noShow)) {
var t = cur;
if (!inFlow(cur) && !cur.appendix) {
t = null;
for (var i = 0; i < flow.length && flow[i].i < cur.i; i++) t = flow[i];
t = t || flow[0];
}
if (t) show(t, t === cur ? Math.min(step, N(t)) : N(t), true);
}
if (changed) P.emit("p27:depthchange", { depth: v, total: flow.length });
return true;
}
function parse(h) {
h = String(h || "").replace(/^#\/?/, "");
if (!h) return null;
var p = h.split("/");
var m = /^\d+$/.test(p[0]) ? flow[P.int(p[0], 0) - 1] : byId[p[0]];
return m ? { m: m, st: P.int(p[1], 0) } : null;
}
function jump(r, o) {
if (!r || !r.m) return false;
var m = r.m;
if (!inFlow(m) && !m.appendix) setDepth(m.depth, { noShow: true });
var st = o && o.step === "all" ? N(m) : Math.max(0, Math.min(N(m), o && o.step != null ? o.step : r.st));
show(m, st, o && o.instant);
return true;
}
function go(t, o) {
if (typeof t === "number") return jump({ m: flow[t], st: 0 }, o);
if (t && t.id) t = t.id;
return jump(byId[t] ? { m: byId[t], st: 0 } : parse(t), o);
}
function onKey(e) {
if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
var t = e.target;
var tag = t && t.tagName;
if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
var ev = P.emit("p27:key", { key: e.key, shift: e.shiftKey, event: e }, true);
if (ev.defaultPrevented || modal > 0) return;
var k = e.key;
var inGroup = t && t.closest && t.closest('[role="radiogroup"],[role="listbox"],[role="tablist"],[role="slider"]');
var inCtl = t && t.closest && t.closest("a[href],button,summary,[role=button],video[controls]");
var f = e.shiftKey;
var ok = false;
if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown") {
if (inGroup && k !== "PageDown") return;
ok = next(f);
} else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") {
if (inGroup && k !== "PageUp") return;
ok = prev(f);
} else if (k === " " || k === "Enter") {
if (inCtl) return;
ok = f && k === " " ? prev() : next();
} else if (k === "Backspace") {
ok = prev();
} else if (k === "Home") {
ok = go(0);
} else if (k === "End") {
ok = go(flow.length - 1, { step: "all" });
} else return;
e.preventDefault();
return ok;
}
function init() {
body = d.body;
deck = d.getElementById("deck");
stage = d.getElementById("stage");
live = d.getElementById("p27-live");
ledgerEl = d.getElementById("ledger");
segs = P.$$("[data-call-link]", ledgerEl);
curEl = d.getElementById("p27-cur");
totEl = d.getElementById("p27-tot");
counterEl = d.getElementById("p27-counter");
stepsAll = P.params.get("steps") === "all";
if (stepsAll) body.classList.add("steps-all");
var seen = false;
all = P.$$(".slide", deck).map(function (el, i) {
var apx = el.hasAttribute("data-appendix") || el.classList.contains("slide--appendix");
var m = {
el: el,
id: el.id,
i: i,
call: el.hasAttribute("data-call") ? P.int(el.getAttribute("data-call"), null) : null,
depth: P.int(el.getAttribute("data-depth"), 30),
budget: P.int(el.getAttribute("data-budget"), 0),
appendix: apx,
promoted: el.getAttribute("data-appendix") === "promoted",
steps: [],
};
var lg = el.getAttribute("data-ledger");
if (lg === "done" || lg === "future") m.cs = lg;
else if (P.int(lg, 0)) m.cs = P.int(lg, 0);
else if (m.call >= 1 && m.call <= 6 && !apx) {
m.cs = m.call;
seen = true;
} else m.cs = seen && !apx ? "done" : "future";
P.$$(".mk, .mk--full", el).forEach(function (x) {
if (!x.closest("[data-step]")) x.classList.add("mk-free");
});
byId[el.id] = m;
return m;
});
segs.forEach(function (a, i) {
for (var j = 0; j < all.length; j++) {
if (all[j].call === i + 1 && !all[j].appendix) {
a.setAttribute("href", "#/" + all[j].id);
return;
}
}
});
var qd = P.int(P.params.get("d"), 0);
var sd = P.int(P.store("p27.depth"), 0);
depth = DEPTHS.indexOf(qd) >= 0 ? qd : DEPTHS.indexOf(sd) >= 0 ? sd : 45;
body.setAttribute("data-p27-depth", depth);
calcFlow();
setDepth(depth, { noShow: true });
d.addEventListener("keydown", onKey);
d.addEventListener("click", function (e) {
var b = e.target.closest && e.target.closest("[data-set-depth]");
if (b) setDepth(b.getAttribute("data-set-depth"));
});
w.addEventListener("hashchange", function () {
var r = parse(w.location.hash);
if (!r || (r.m === cur && r.st === step)) return;
jump(r);
var a = d.activeElement;
if (a && a !== body && a !== deck && deck) deck.focus({ preventScroll: true });
});
mq.addEventListener("change", function () {
if (cur) paint(cur, step, true);
});
w.addEventListener("beforeprint", function () {
all.forEach(function (m) {
paint(m, N(m), true);
});
});
w.addEventListener("afterprint", function () {
if (cur) paint(cur, step, true);
});
var tx = 0;
var ty = 0;
deck.addEventListener(
"touchstart",
function (e) {
tx = e.changedTouches[0].clientX;
ty = e.changedTouches[0].clientY;
},
{ passive: true }
);
deck.addEventListener(
"touchend",
function (e) {
var dx = e.changedTouches[0].clientX - tx;
var dy = e.changedTouches[0].clientY - ty;
if (mq.matches && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? next : prev)();
},
{ passive: true }
);
}
function start() {
started = true;
if (!flow.length) return;
var r = parse(w.location.hash);
if (r) jump(r, { instant: true });
else go(0);
if (!cur) go(0);
}
P.nav = { init: init, start: start };
P.go = go;
P.next = function () {
return next();
};
P.prev = function () {
return prev();
};
P.state = state;
P.getSlides = function () {
return all.map(pub);
};
P.getFlow = function () {
return flow.map(pub);
};
P.getDepth = function () {
return depth;
};
P.setDepth = function (v) {
return setDepth(v);
};
P.setModal = function (on) {
modal = Math.max(0, modal + (on ? 1 : -1));
return modal;
};
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var box, img, cap, closeBtn;
var opener = null;
P.lightboxOpen = false;
function visible(el) {
return w.getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden]");
}
function topmost() {
var s = P.state();
if (!s || !s.el) return null;
var list = P.$$("img[data-lightbox]", s.el).filter(visible);
return list.length ? list[list.length - 1] : null;
}
function openFull(el, from) {
if (!el || P.lightboxOpen) return;
opener = from || el;
P.hydrate(el.parentElement);
img.src = el.currentSrc || el.getAttribute("src") || el.getAttribute("data-src") || "";
img.alt = el.getAttribute("alt") || "";
cap.textContent = el.getAttribute("alt") || "";
box.hidden = false;
P.lightboxOpen = true;
P.setModal(true);
closeBtn.focus();
}
function close() {
if (!P.lightboxOpen) return;
box.hidden = true;
img.removeAttribute("src");
P.lightboxOpen = false;
P.setModal(false);
if (opener && opener.focus && d.contains(opener)) opener.focus({ preventScroll: true });
opener = null;
}
P.closeLightbox = close;
function replay() {
var s = P.state();
if (!s || !s.el) return false;
var n = 0;
P.$$("video[data-play-step]", s.el).forEach(function (v) {
if (P.int(v.getAttribute("data-play-step"), 99) <= s.step && visible(v)) {
P.resetVideos(v.parentElement);
P.playVideo(v);
n++;
}
});
return n > 0;
}
P.register("interactions", function () {
box = P.h("div", { id: "p27-lightbox", class: "p27-ui lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Full-size image", hidden: "" });
closeBtn = P.h("button", { type: "button", class: "lightbox__close", text: "Close (Esc)" });
img = P.h("img", { alt: "" });
cap = P.h("p", { class: "lightbox__cap" });
box.appendChild(closeBtn);
box.appendChild(img);
box.appendChild(cap);
d.body.appendChild(box);
box.addEventListener("click", close);
closeBtn.addEventListener("click", close);
box.addEventListener("keydown", function (e) {
if (e.key === "Tab") {
e.preventDefault();
closeBtn.focus();
}
});
P.$$("img[data-lightbox]").forEach(function (el) {
var host = el.closest(".media") || el.parentElement;
var b = P.h("button", { type: "button", class: "zoom", "aria-label": "Open full size: " + (el.getAttribute("alt") || "image"), text: "Full size" });
b.addEventListener("click", function (e) {
e.stopPropagation();
openFull(el, b);
});
host.appendChild(b);
});
P.on("p27:key", function (e) {
var k = (e.detail.key || "").toLowerCase();
if (P.lightboxOpen) {
if (k === "escape") close();
e.preventDefault();
if (e.detail.event && k !== "tab") e.detail.event.preventDefault();
return;
}
if (k === "z") {
var t = topmost();
if (t) {
openFull(t);
e.preventDefault();
} else if (P.toast) P.toast("No full-size image on this step");
} else if (k === "v") {
if (replay()) e.preventDefault();
}
});
});
})(window, document);
;
(function (w, d) {
"use strict";
var P = w.P27;
var TARGET = { 30: 25, 45: 37, 60: 50 };
var CALLS = { 0: "cold-open", 1: "call-1", 2: "call-2", 3: "call-3", 4: "call-4", 5: "call-5", 6: "call-6", 7: "misses", 8: "cura", 9: "close" };
var el = {};
var notesBody, notesHead, timerT, timerOf, timerPace, timerSlide, timerToggle;
var running = false;
var startedAt = 0;
var elapsed = 0;
var tick = 0;
var toastT = 0;
var armed = 0;
var modalEl = null;
var returnFocus = null;
P.toast = function (msg) {
el.toast.textContent = msg;
el.toast.hidden = false;
P.announce(msg);
w.clearTimeout(toastT);
toastT = w.setTimeout(function () {
el.toast.hidden = true;
}, 2200);
};
function renderNotes() {
if (el.notes.hidden) return;
var s = P.state();
var pos = s.index >= 0 ? "Slide " + (s.index + 1) + " of " + s.total : "Appendix";
notesHead.textContent = pos + (s.call ? " · Call " + s.call + " of 6" : "") + (s.steps ? " · Step " + s.step + " of " + s.steps : "");
notesBody.textContent = s.notes || "No notes on this slide.";
}
function toggle(panel, on) {
panel.hidden = on == null ? !panel.hidden : !on;
return !panel.hidden;
}
function fmt(sec) {
sec = Math.max(0, Math.round(sec));
return P.pad(Math.floor(sec / 60)) + ":" + P.pad(sec % 60);
}
function seconds() {
return (elapsed + (running ? w.performance.now() - startedAt : 0)) / 1000;
}
function plan() {
var flow = P.getFlow();
var s = P.state();
var depth = P.getDepth();
var total = TARGET[depth] * 60;
var sum = 0;
var before = 0;
flow.forEach(function (f) {
sum += f.budget || 0;
if (f.index < s.index) before += f.budget || 0;
});
var k = sum ? total / sum : 1;
return { total: total, end: s.index >= 0 ? (before + (s.budget || 0)) * k : null, slide: (s.budget || 0) * k };
}
function renderTimer() {
if (el.timer.hidden) return;
var t = seconds();
var p = plan();
timerT.textContent = fmt(t);
timerOf.textContent = "of " + fmt(p.total);
timerToggle.textContent = running ? "Pause" : "Start";
timerToggle.setAttribute("aria-pressed", String(running));
if (p.end == null) {
timerPace.textContent = "Appendix: off the clock plan";
timerSlide.textContent = "";
} else {
var diff = t - p.end;
timerPace.textContent = diff > 20 ? "Behind by " + fmt(diff) : diff < -40 ? "Ahead by " + fmt(-diff) : "On pace";
timerPace.setAttribute("data-pace", diff > 20 ? "behind" : diff < -40 ? "ahead" : "on");
timerSlide.textContent = "This slide: about " + fmt(p.slide);
}
}
function loop() {
w.clearTimeout(tick);
renderTimer();
if (running && !el.timer.hidden) tick = w.setTimeout(loop, 500);
}
function setRunning(on) {
if (on === running) return;
if (on) startedAt = w.performance.now();
else elapsed += w.performance.now() - startedAt;
running = on;
loop();
}
function openModal(panel) {
closeModal();
returnFocus = d.activeElement;
modalEl = panel;
panel.hidden = false;
P.setModal(true);
var f = P.$("button, a[href]", panel);
if (f) f.focus();
}
function closeModal() {
if (!modalEl) return false;
modalEl.hidden = true;
modalEl = null;
P.setModal(false);
if (returnFocus && returnFocus.focus && d.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
returnFocus = null;
return true;
}
function buildJump() {
el.jump.textContent = "";
var head = P.h("div", { class: "pnl__head" }, [P.h("h2", { class: "h3", text: "Jump to a slide" }), P.h("button", { type: "button", class: "pnl__x", text: "Close (Esc)" })]);
head.lastChild.addEventListener("click", closeModal);
el.jump.appendChild(head);
el.jump.appendChild(P.h("p", { class: "cap", text: "0 opens, 1 to 6 jump to a call, 7 misses, 8 next steps, 9 close. A then 1 to 4 for the appendix." }));
function list(title, items) {
if (!items.length) return;
el.jump.appendChild(P.h("h3", { class: "kicker pnl__h", text: title }));
var ol = P.h("ol", { class: "pnl__list" });
items.forEach(function (s) {
var label = (s.index >= 0 ? P.pad(s.index + 1) : "A") + (s.call ? " · Call " + s.call : "");
var b = P.h("button", { type: "button" }, [P.h("span", { class: "meta", text: label }), P.h("span", { text: s.headline })]);
b.addEventListener("click", function () {
closeModal();
P.go(s.id);
});
ol.appendChild(P.h("li", {}, [b]));
});
el.jump.appendChild(ol);
}
var all = P.getSlides();
list("In this cut (" + P.getDepth() + " min)", P.getFlow());
list(
"Held back in this cut",
all.filter(function (s) {
return !s.inFlow && !s.appendix;
})
);
list(
"Appendix",
all.filter(function (s) {
return s.appendix && !s.inFlow;
})
);
}
function buildHelp() {
var rows = [
["→ ↓ Space Enter", "Next step, then next slide"],
["← ↑ Backspace", "Previous step, then previous slide"],
["Shift + arrow", "Whole slide at a time"],
["Home / End", "First slide / last slide, fully shown"],
["0 to 9", "Jump: 0 opens, 1 to 6 calls, 7 misses, 8 next steps, 9 close"],
["A, then 1 to 4", "Appendix slide"],
["G", "Jump index"],
["N", "Speaker notes"],
["T", "Timer, with pace against the plan"],
["D", "Talk length: 30, 45 or 60 minute cut"],
["Z", "Open the visible image full size"],
["V", "Replay the videos on this slide"],
["F", "Fullscreen"],
["?", "This help"],
["Esc", "Close whatever is open"],
];
el.help.textContent = "";
var head = P.h("div", { class: "pnl__head" }, [P.h("h2", { class: "h3", text: "Keyboard" }), P.h("button", { type: "button", class: "pnl__x", text: "Close (Esc)" })]);
head.lastChild.addEventListener("click", closeModal);
el.help.appendChild(head);
var dl = P.h("dl", { class: "pnl__keys" });
rows.forEach(function (r) {
dl.appendChild(P.h("div", {}, [P.h("dt", { text: r[0] }), P.h("dd", { text: r[1] })]));
});
el.help.appendChild(dl);
}
function buildDepth() {
el.depth.textContent = "";
el.depth.appendChild(P.h("span", { class: "meta", text: "Talk length" }));
[30, 45, 60].forEach(function (n) {
var b = P.h("button", { type: "button", role: "radio", "aria-checked": String(n === P.getDepth()), "data-set-depth": String(n), text: n + " min" });
el.depth.appendChild(b);
});
}
function buildTimer() {
el.timer.textContent = "";
timerT = P.h("span", { class: "timer__t", text: "00:00" });
timerOf = P.h("span", { class: "meta" });
timerPace = P.h("span", { class: "timer__pace" });
timerSlide = P.h("span", { class: "meta" });
timerToggle = P.h("button", { type: "button", "aria-pressed": "false", text: "Start" });
var reset = P.h("button", { type: "button", text: "Reset" });
timerToggle.addEventListener("click", function () {
setRunning(!running);
});
reset.addEventListener("click", function () {
elapsed = 0;
startedAt = w.performance.now();
loop();
});
el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerT, timerOf]));
el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerPace, timerSlide]));
el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerToggle, reset]));
}
function buildNotes() {
el.notes.textContent = "";
notesHead = P.h("p", { class: "kicker" });
notesBody = P.h("p", { class: "notes__body" });
var x = P.h("button", { type: "button", class: "pnl__x", text: "Hide (N)" });
x.addEventListener("click", function () {
el.notes.hidden = true;
});
el.notes.appendChild(P.h("div", { class: "pnl__head" }, [notesHead, x]));
el.notes.appendChild(notesBody);
}
function go(id) {
if (!P.go(id)) return;
return true;
}
function onKey(e) {
var k = e.detail.key || "";
var low = k.toLowerCase();
var ev = e.detail.event;
if (P.lightboxOpen) return;
var handled = true;
if (modalEl) {
if (k === "Escape" || low === "g" || k === "?") closeModal();
else handled = false;
if (handled) {
e.preventDefault();
if (ev) ev.preventDefault();
}
return;
}
if (armed) {
w.clearTimeout(armed);
armed = 0;
var n = P.int(k, 0);
var apx = P.getSlides().filter(function (s) {
return s.appendix;
});
if (n >= 1 && n <= apx.length) {
P.go(apx[n - 1].id);
P.toast("Appendix " + n + " of " + apx.length);
} else P.toast("Appendix cancelled");
e.preventDefault();
if (ev) ev.preventDefault();
return;
}
if (k === "Escape") {
var any = !el.notes.hidden || !el.timer.hidden || !el.depth.hidden;
el.notes.hidden = el.timer.hidden = el.depth.hidden = true;
if (!any) handled = false;
} else if (low === "n") toggle(el.notes) && renderNotes();
else if (low === "t") {
if (toggle(el.timer)) {
if (!running && seconds() === 0) setRunning(true);
loop();
}
} else if (low === "d") {
if (toggle(el.depth)) buildDepth();
} else if (low === "g") {
buildJump();
openModal(el.jump);
} else if (k === "?" || low === "h") {
openModal(el.help);
} else if (low === "f") {
var de = d.documentElement;
if (d.fullscreenElement) d.exitFullscreen();
else if (de.requestFullscreen) de.requestFullscreen();
} else if (low === "a") {
armed = w.setTimeout(function () {
armed = 0;
}, 3000);
P.toast("Appendix: press 1 to 4");
} else if (/^[0-9]$/.test(k) && !e.detail.shift) {
var id = CALLS[k];
var before = P.getDepth();
go(id);
if (P.getDepth() !== before) P.toast("Switched to the " + P.getDepth() + " minute cut to show this slide");
} else handled = false;
if (handled) {
e.preventDefault();
if (ev) ev.preventDefault();
}
}
P.register("presenter", function () {
el.notes = P.$("#p27-notes");
el.jump = P.$("#p27-jump");
el.help = P.$("#p27-help");
el.timer = P.$("#p27-timer");
el.depth = P.$("#p27-depth");
el.toast = P.$("#p27-toast");
if (!el.notes || !el.jump || !el.help || !el.timer || !el.depth || !el.toast) return;
buildNotes();
buildTimer();
buildHelp();
buildDepth();
P.on("p27:key", onKey);
P.on("p27:slidechange", function () {
renderNotes();
renderTimer();
});
P.on("p27:stepchange", function () {
renderNotes();
});
P.on("p27:depthchange", function (e) {
buildDepth();
renderTimer();
P.toast(e.detail.depth + " minute cut: " + e.detail.total + " slides");
});
});
})(window, document);
