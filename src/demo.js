/** Local preview only (attribute `demo`, no supabase-url): mock contacts and an in-memory Supabase. Synthetic data. */
const cad = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

export function demoTasks() {
  return [
    {
      interactionId: "demo-voice-1", mediaType: "telephony",
      callAssociatedData: cad({
        Channel: "Telefoon", AuthStatus: "Geverifieerd", AuthMethod: "PIN", CitizenId: "C-1001", CitizenName: "Jan de Vries",
        CaseRef: "Z-2026-0412", Global_SHC_Topic: "Betalen", EscalationReason: "agent_requested",
        VA_Summary: "Burger vraagt naar de status van zijn verzoek om uitstel van betaling voor de IB 2025.",
      }),
    },
    {
      interactionId: "demo-chat-1", mediaType: "chat",
      callAssociatedData: cad({
        Channel: "Webchat", AuthStatus: "Niet geverifieerd", AuthMethod: "Geen", Topic: "Bezwaar",
        EscalationReason: "auth_required", VA_Summary: "Burger wil weten hoe lang de bezwaartermijn is.",
        PageUrl: "https://example.github.io/shc-demo-site/bezwaar", PageTitle: "Bezwaar maken",
      }),
    },
  ];
}

const db = {
  citizens: [{ id: "C-1001", first_name: "Jan", last_name: "de Vries", bsn: "999990019", city: "Utrecht",
    preferred_channel: "Telefoon", notes: "Synthetische testburger.", open_case_ref: "Z-2026-0412" }],
  zaken: [
    { id: "Z-2026-0412", citizen_id: "C-1001", type: "Betalen", status: "Open", subject: "Uitstel van betaling IB 2025",
      deadline: "2026-11-30", last_contact_channel: "Telefoon", last_contact_at: "2026-11-20T10:00:00Z" },
    { id: "Z-2026-0388", citizen_id: "C-1001", type: "Algemeen", status: "Afgerond", subject: "Adreswijziging",
      deadline: null, last_contact_channel: "Webchat", last_contact_at: "2026-10-02T09:00:00Z" },
  ],
};
let seq = 1000;

export async function demoFetch(path, { method, body, one }) {
  await new Promise((r) => setTimeout(r, 300));
  const [table, qs] = path.split("?");
  const p = new URLSearchParams(qs || "");
  const eq = (k) => (p.get(k) || "").replace(/^eq\./, "");
  if (method === "GET") {
    const rows = db[table]?.filter((r) => [...p.keys()].filter((k) => !["select", "order"].includes(k)).every((k) => r[k] === eq(k))) || [];
    return one ? rows[0] || null : rows;
  }
  if (method === "POST") {
    const row = { id: `Z-2026-${seq++}`, last_contact_at: new Date().toISOString(), deadline: null, ...body };
    db.zaken.push(row);
    return [row];
  }
  if (method === "PATCH") {
    const r = db.zaken.find((z) => z.id === eq("id"));
    Object.assign(r || {}, body);
    return r ? [r] : [];
  }
  return null;
}
