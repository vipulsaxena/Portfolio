/* Facts engine. Reads window.P27_FACTS (facts.js). Markup contract:
     <span data-fact="F01" data-fact-slot="hero">safe fallback text</span>
   - data-fact may list several ids ("F12 F01"); the first id that yields richer text wins.
   - A null / incomplete fact keeps the fallback already in the HTML.
   - Richer text is always set with textContent. Put data-fact on the innermost element (it may be the .mk span).
   - Per-fact renderer table R below = documented in review/portfolio27/05b-shell-api.md.
   - ?audit=1: every element still on its fallback is outlined and listed in #p27-audit. */
(function (w, d) {
  "use strict";

  var P = w.P27;

  /* "{key}" templates. Returns null when any field is missing, so partial facts never leak half sentences. */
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

  /* Splits "Lead: claim" at the first colon. The hero is a lead plus a marked claim so the accent mark survives. */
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

  /* Questions are shown in the audit panel only. */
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
    /* A row marked data-fact-optional stays hidden (and out of the step count) until a fact inside it is filled. */
    P.$$("[data-fact-optional]").forEach(function (row) {
      row.hidden = !P.$('[data-fact-state="filled"]', row) && !P.audit;
    });
  }

  P.facts = { apply: apply, questions: Q, render: R };

  /* ---------------- audit panel ---------------- */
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
