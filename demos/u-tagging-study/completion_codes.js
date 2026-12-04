// Prolific completion codes, shown to participants on the end pages to enter on Prolific:
// paste each code between the quotes (e.g. "C1A2B3C4"). A code left "" shows as "Code missing".
const COMPLETION_CODES={
  // Finished the study normally
  completed:"C17HL0LL",
  // Failed more than one attention check, which ends the study early
  // (app.py: MAX_FAILED_ATTENTION_CHECKS)
  failed_checks:"C1B2MMET",
  // Suspicious behaviour: more than 3 blocked copy attempts, or more than 10 tab switches
  // or 1 minute away from the page, which end the study early, or confidence 100 on more
  // than 95% of the answers (app.py: MAX_COPY_ATTEMPTS, MAX_TAB_SWITCHES, MAX_AWAY_MS,
  // MAX_CERTAIN_SHARE)
  suspicious:"C11F2QG2",
  // Pressed "Abort study" instead of confirming the honesty statement before the first
  // question
  aborted:"C59ZRHYH",
};
