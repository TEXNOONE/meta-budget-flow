/** Normalize a phone to "+<digits>"; 9-digit Uzbek numbers get the 998 country code. */
export function normalizePhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.length === 9) d = "998" + d;
  return d.length >= 9 && d.length <= 15 ? `+${d}` : null;
}
