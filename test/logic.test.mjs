import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readContract, fromContextsRow, isEmptyContract, mergeContract, deriveState, authVariant, maskBsn,
  channelOf, normalizeTask, zaakTypeFromTopic, firstName, sortZaken, fmtDate, safeUrl, esc, pickInteraction,
} from "../src/logic.js";
import { STRINGS, tv } from "../src/i18n.js";

const cad = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

test("readContract flattens CAD and prefers Global_SHC_Topic", () => {
  const c = readContract(cad({ AuthStatus: "Geverifieerd", CitizenId: "C-1001", Topic: "Algemeen", Global_SHC_Topic: "Betalen", Pin: "1234" }));
  assert.equal(c.AuthStatus, "Geverifieerd");
  assert.equal(c.Topic, "Betalen");
  assert.equal(c.PageUrl, "");
  assert.equal(c.Pin, undefined, "non-contract fields are ignored");
});

test("readContract falls back to Topic and handles missing CAD", () => {
  assert.equal(readContract(cad({ Topic: "Bezwaar" })).Topic, "Bezwaar");
  assert.equal(readContract(null).AuthStatus, "");
});

test("state: idle / unverified / verified (MAND-05)", () => {
  assert.equal(deriveState({}, false), "idle");
  assert.equal(deriveState(readContract(cad({ AuthStatus: "Niet geverifieerd" })), true), "unverified");
  assert.equal(deriveState(readContract(cad({ AuthStatus: "Verificatie mislukt", CitizenId: "C-1001" })), true), "unverified");
  assert.equal(deriveState(readContract(cad({ AuthStatus: "Geverifieerd" })), true), "unverified", "no CitizenId -> no data");
  assert.equal(deriveState(readContract(cad({ AuthStatus: "Verified", CitizenId: "C-1001" })), true), "unverified", "English value is not accepted");
  assert.equal(deriveState(readContract(cad({ AuthStatus: "Geverifieerd", CitizenId: "C-1001" })), true), "verified");
});

test("badge variants", () => {
  assert.equal(authVariant("Geverifieerd"), "ok");
  assert.equal(authVariant("Verificatie mislukt"), "fail");
  assert.equal(authVariant(""), "warn");
});

test("contexts fallback mapping and merge (CAD wins)", () => {
  const fb = fromContextsRow({ channel: "WhatsApp", auth_status: "Geverifieerd", citizen_id: "C-1004", va_summary: "x", topic: "Bezwaar" });
  assert.equal(fb.CitizenId, "C-1004");
  assert.ok(isEmptyContract(readContract({})));
  assert.ok(!isEmptyContract(fb));
  const m = mergeContract(readContract(cad({ Topic: "Algemeen" })), fb);
  assert.equal(m.Topic, "Algemeen");
  assert.equal(m.AuthStatus, "Geverifieerd");
});

test("BSN masked, never full", () => {
  assert.equal(maskBsn("999990019"), "*****0019");
  assert.equal(maskBsn(""), "");
  assert.ok(!maskBsn("999990019").includes("99999"));
});

test("channel from CAD or mediaType", () => {
  assert.equal(channelOf({ Channel: "Webchat" }, "telephony"), "Webchat");
  assert.equal(channelOf({}, "telephony"), "Telefoon");
  assert.equal(channelOf({}, "social"), "WhatsApp");
});

test("zaak type, first name, sorting, dates, urls, escaping", () => {
  assert.equal(zaakTypeFromTopic("Onbekend"), "Algemeen");
  assert.equal(zaakTypeFromTopic("Bezwaar"), "Bezwaar");
  assert.equal(firstName("Lisa van Dam"), "Lisa");
  const s = sortZaken([{ id: "b", deadline: null }, { id: "a", deadline: "2026-12-01" }, { id: "c", deadline: "2026-11-01" }]);
  assert.deepEqual(s.map((z) => z.id), ["c", "a", "b"]);
  assert.equal(fmtDate("2026-11-30"), "30-11-2026");
  assert.equal(fmtDate(null), "—");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("https://x.org/a"), "https://x.org/a");
  assert.equal(esc('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
});

test("pickInteraction: selected, else voice, else first", () => {
  const ts = [{ interactionId: "c1", mediaType: "chat" }, { interactionId: "v1", mediaType: "telephony" }];
  assert.equal(pickInteraction(ts, "c1").interactionId, "c1");
  assert.equal(pickInteraction(ts, "gone").interactionId, "v1");
  assert.equal(pickInteraction([], "x"), null);
});

test("i18n: nl and en have the same keys; values translate", () => {
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.nl).sort());
  assert.equal(tv("Geverifieerd", "en"), "Verified");
  assert.equal(tv("agent_requested", "nl"), "Burger vroeg om een medewerker");
  assert.equal(tv("", "nl"), "—");
  assert.equal(tv("Onbekende waarde", "en"), "Onbekende waarde");
});

test("normalizeTask: taskMap entries nest the interaction (desktop test 30-11-2026)", () => {
  const n = normalizeTask({ interactionId: "i1", interaction: { mediaType: "telephony", callAssociatedData: cad({ AuthStatus: "Geverifieerd" }) } });
  assert.equal(n.interactionId, "i1");
  assert.equal(n.mediaType, "telephony");
  assert.equal(readContract(n.callAssociatedData).AuthStatus, "Geverifieerd");
  const flat = { interactionId: "i2", mediaType: "chat" };
  assert.equal(normalizeTask(flat), flat);
  assert.equal(normalizeTask(null), null);
});
