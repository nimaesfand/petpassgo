// Locked step names on the free trip answer. Service-dog trips lead with the
// gate requirements; airport tips such as relief areas stay later in the list.

const SERVICE_PRIORITY = [
  { test: (n) => /dot form/i.test(n), label: "DOT Service Animal form & deadline" },
  { test: (n) => /send the form|submission|airline steps/i.test(n), label: "Airline submission steps" },
  { test: (n) => /age and vaccines|vaccines|age rule/i.test(n), label: "Vaccine & age requirements" },
  { test: (n) => /harness|foot space|check in|seat/i.test(n), label: "Check-in & seating rules" },
];

function rank(name) {
  const i = SERVICE_PRIORITY.findIndex((p) => p.test(name));
  if (i >= 0) return i;
  if (/relief/i.test(name)) return 90;
  return 20;
}

export function previewStepNames(steps, { service = false, hasAirlineSubmit = false } = {}) {
  const names = [...new Set((steps || []).filter(Boolean))];
  if (!service) return names;
  const labeled = [];
  const used = new Set();
  for (const rule of SERVICE_PRIORITY) {
    const hit = names.find((n) => rule.test(n) && !used.has(n));
    if (hit) {
      used.add(hit);
      labeled.push(rule.label);
    } else if (rule.label === "Airline submission steps" && hasAirlineSubmit && names.some((n) => /dot form/i.test(n))) {
      labeled.push(rule.label);
    } else if (rule.label === "Check-in & seating rules" && names.some((n) => /harness|foot space|security|seat/i.test(n))) {
      labeled.push(rule.label);
    }
  }
  const rest = names.filter((n) => !used.has(n) && !SERVICE_PRIORITY.some((p) => p.test(n))).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return [...new Set([...labeled, ...rest])];
}
