/* P27 facts. null = keep the safe fallback in the slide. Fill one fact at a time; no rebuild of copy needed.
   Object slots (field names from review/portfolio27/02-facts-register.md). A string value overrides every slot of that fact.
   F01 {actual_pct, denominator, action, window, window_short, markets, source}   F02 {meaning:"target"|"result", actual_pct, target_pct, markets_live}
   F03 {dissenter_role, dissent_reason, risk_class_evidence, risk_class_source, what_moved_them, decider, flat_build_saving}
   F04 {token_choice, rejected_option, reason, visible_effect, craft_regret}
   F05 {baseline_n, baseline_markets, archetype_counts, concept_n, concept_markets, concept_per_market, maze_n_a, maze_n_b, maze_tasks}
   F06 {formal_title, level, reports_to, lead_since, team_size}   F07 {final_say_role_web, final_say_role_mobile, what_resolved_it}
   F08 {weekly_users, team_size, tool_name, usage_source, ticket_before, ticket_after, ticket_scope, ticket_period, ticket_measurer, coachee_role, before_behaviour, after_behaviour}
   F09 {cura_status, cura_customer_evidence, cura_decision_influenced, cura_decider}
   F10 {web_markets_live, mobile_markets_live, mobile_markets_list, twelve_markets_list, rollout_end}
   F11 {c1..c6: {regret_text, regret_next}} plus optional strings: c1_short..c6_short (ledger regret column), misses (closing regret line)
   F12 {hero_confirmed: true|false, hero_text}. hero_text must contain ": " (lead before, claim after) and hero_confirmed must be true, otherwise the safe hero stays.
   Calls 4 and 6 have no regret row until F11 c4 / c6 are filled; the row then appears by itself.
   Never put a password in this file. */
window.P27_FACTS = {
  F01: null,
  F02: null,
  F03: null,
  F04: null,
  F05: null,
  F06: null,
  F07: null,
  F08: null,
  F09: null,
  F10: null,
  F11: null,
  F12: null,
};
