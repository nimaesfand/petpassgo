// The person's own calendar day (their browser's time zone), as YYYY-MM-DD.
// new Date().toISOString().slice(0, 10) is the UTC day, which is already "tomorrow"
// for US evenings. Use this for anything that should say "today" to the person.
export function localISODate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
