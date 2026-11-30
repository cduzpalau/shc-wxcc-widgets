/**
 * Pure logic for shc-burgerbeeld (no DOM, no SDK) so it can be unit-tested with `node --test`.
 * Contract: BD.md D-FLOW.4 (11 fields). Values coming from the flows are Dutch.
 */

export const VERIFIED = "Geverifieerd";

/** D-FLOW.4 field -> Supabase `contexts` column (fallback for digital contacts). */
export const CONTRACT = {
  Channel: "channel",
  AuthStatus: "auth_status",
  AuthMethod: "auth_method",
  CitizenId: "citizen_id",
  CitizenName: "citizen_name",
  CaseRef: "case_ref",
  Topic: "topic",
  EscalationReason: "escalation_reason",
  VA_Summary: "va_summary",
  PageUrl: "page_url",
  PageTitle: "page_title",
};

/** Flatten callAssociatedData ({name:{value}}) into {name:value} for the contract fields. */
export function readContract(cad) {
  const v = (k) => {
    const e = cad && cad[k];
    if (e == null) return "";
    return String(typeof e === "object" ? e.value ?? "" : e).trim();
  };
  const out = {};
  for (const k of Object.keys(CONTRACT)) out[k] = v(k);
  // W01 reads Global_SHC_Topic first, then Topic (D-FLOW.4)
  const g = v("Global_SHC_Topic");
  if (g) out.Topic = g;
  return out;
}

/** Map a Supabase contexts row onto the contract shape. */
export function fromContextsRow(row) {
  const out = {};
  for (const [k, col] of Object.entries(CONTRACT)) out[k] = row && row[col] != null ? String(row[col]) : "";
  return out;
}

/** True when the contract has none of the identifying fields (digital contact without CAD). */
export function isEmptyContract(c) {
  return !c || (!c.AuthStatus && !c.CitizenId && !c.Channel);
}

/** Merge: CAD wins, fallback fills gaps. */
export function mergeContract(cad, fallback) {
  const out = { ...cad };
  for (const k of Object.keys(CONTRACT)) if (!out[k] && fallback && fallback[k]) out[k] = fallback[k];
  return out;
}

/**
 * Widget state (BD.md D-DESKTOP.1 W01 states). MAND-05: citizen data only when verified AND CitizenId set.
 * @returns "idle" | "unverified" | "verified"
 */
export function deriveState(contract, hasInteraction) {
  if (!hasInteraction) return "idle";
  if (contract && contract.AuthStatus === VERIFIED && contract.CitizenId) return "verified";
  return "unverified";
}

/** Unverified badge variant. */
export function authVariant(authStatus) {
  if (authStatus === VERIFIED) return "ok";
  if (authStatus === "Verificatie mislukt") return "fail";
  return "warn";
}

/** BSN masked: only the last 4 digits visible (BSN never shown in full, MAND-05). */
export function maskBsn(bsn) {
  const s = String(bsn || "").replace(/\D/g, "");
  if (s.length < 4) return s ? "*****" : "";
  return "*".repeat(Math.max(5, s.length - 4)) + s.slice(-4);
}

/** Channel from CAD or SDK mediaType. */
export function channelOf(contract, mediaType) {
  if (contract && contract.Channel) return contract.Channel;
  const m = String(mediaType || "").toLowerCase();
  if (m === "telephony") return "Telefoon";
  if (m === "chat") return "Webchat";
  if (m === "social" || m.includes("whatsapp")) return "WhatsApp";
  return "";
}

/** Zaak type proposed from the topic (Betalen/Bezwaar/Algemeen; Onbekend -> Algemeen). */
export function zaakTypeFromTopic(topic) {
  return ["Betalen", "Bezwaar", "Algemeen"].includes(topic) ? topic : "Algemeen";
}

/** Agent display name: first name only (MAND-08). */
export function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "";
}

/** Sort zaken: deadline asc, nulls last; then id. */
export function sortZaken(rows) {
  return [...(rows || [])].sort((a, b) => {
    if (!a.deadline && !b.deadline) return String(a.id).localeCompare(String(b.id));
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return String(a.deadline).localeCompare(String(b.deadline));
  });
}

/** Format an ISO date/timestamp as dd-mm-yyyy (both languages; BD convention). */
export function fmtDate(iso) {
  if (!iso) return "—";
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso);
}

/** Only http(s) URLs are rendered as links. */
export function safeUrl(u) {
  try {
    const url = new URL(String(u));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Pick the interaction to show: selected one if active, else most recent voice, else first. */
export function pickInteraction(tasks, selectedId) {
  const list = (tasks || []).filter(Boolean);
  if (!list.length) return null;
  return (
    (selectedId && list.find((t) => t.interactionId === selectedId)) ||
    list.find((t) => t.mediaType === "telephony") ||
    list[0]
  );
}

/**
 * Normalise a contact from an SDK event (`evt.data`) or from getTaskMap(): both can nest the interaction
 * (`{ interactionId, interaction: { mediaType, callAssociatedData, ... } }`); events usually pass the interaction itself.
 */
export function normalizeTask(t) {
  if (!t) return null;
  const inner = t.interaction && typeof t.interaction === "object" ? t.interaction : null;
  if (!inner) return t;
  return { ...inner, interactionId: inner.interactionId || t.interactionId };
}
