// Per-airline service-dog differences for the trip check. Built from the
// airline's own requirement rows so the comparison stays tied to checked data.

function blobOf(row) {
  return `${row?.title || ""} ${row?.description || ""} ${row?.deadline_description || ""}`;
}

function submissionRow(rows, airline) {
  const own = (rows || []).filter((r) => r && (r.airline === airline || r.airline === "Any"));
  return own.find((r) => r.airline === airline && /SUBMISSION/i.test(r.category || ""))
    || own.find((r) => r.airline !== "Any" && /SUBMISSION/i.test(r.category || ""))
    || own.find((r) => r.airline === airline && /SERVICE ANIMAL/i.test(r.category || ""))
    || own.find((r) => /SUBMISSION/i.test(r.category || ""))
    || null;
}

function dueLine(row) {
  const blob = blobOf(row);
  const deadline = String(row?.deadline_description || "");
  if (/ideally 48 hours/i.test(blob)) return "DOT form ideally 48 hours ahead";
  if (/48 hours/i.test(deadline) || (/48 hours/i.test(blob) && !/at check-in or the gate|no online upload/i.test(blob))) {
    return "DOT form 48 hours ahead";
  }
  if (/at check-in or the gate|counter or gate|no online upload/i.test(blob)) return "DOT form at check-in";
  if (/before travel/i.test(blob) || /before travel/i.test(deadline)) return "DOT form before travel";
  if (/check-in|the gate/i.test(blob)) return "DOT form at check-in";
  return "DOT form required";
}

function howLine(row) {
  const blob = blobOf(row);
  if (/no online upload/i.test(blob) || (/counter or gate/i.test(blob) && !row?.submission_link && !/Open Doors/i.test(blob))) {
    return "Show it at the counter or gate";
  }
  if (/Open Doors/i.test(blob)) return /mail/i.test(blob) ? "Open Doors portal or mail" : "Open Doors portal";
  if (/Trip details/i.test(blob)) return "Add it in Trip details";
  if (/Special Assistance|submit(?:ting)? .{0,40}online/i.test(blob)) return "Submit online or at the airport";
  if (/upload|Submit Completed Forms|directly to/i.test(blob)) return "Upload it to the airline";
  if (row?.submission_link) return "Submit online";
  return "";
}

function ageLine(rows, airline) {
  const own = (rows || []).filter((r) => r && (r.airline === airline || r.airline === "Any"));
  const blob = own.map(blobOf).join(" ");
  if (/at least 6 months old|must be at least 6 months/i.test(blob) && own.some((r) => r.airline === airline && /6 months/i.test(blobOf(r)))) {
    return "Dogs 6 months+";
  }
  if (own.some((r) => r.airline === airline && /(?:at least|over) 4 months/i.test(blobOf(r)))) {
    return "Dogs 4 months+";
  }
  return "";
}

export function serviceDogCompareFacts(rows, airline) {
  const row = submissionRow(rows, airline);
  const due = dueLine(row);
  const how = howLine(row);
  const age = ageLine(rows, airline);
  const detail = [due, how, age].filter(Boolean).join(" · ");
  return {
    fee: "No airline fee",
    carrier: "No carrier needed — flies at your feet on a harness or leash.",
    detail: detail || "DOT form required",
    due,
    how,
  };
}

export function isServiceRole(role) {
  return /service/i.test(role || "");
}
