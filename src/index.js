/**
 * W01 shc-burgerbeeld — single citizen view per active interaction (BD.md D-DESKTOP.1).
 *
 * Data: CAD variables of the D-FLOW.4 desktop contract (11 fields) from Desktop.agentContact events;
 * digital contacts without CAD fall back to Supabase `contexts?id=eq.{interactionId}`.
 * Citizen + zaken from Supabase REST with the publishable key passed as a layout property.
 * MAND-05: no citizen data and no Supabase citizen call unless AuthStatus = Geverifieerd and CitizenId set.
 * MAND-10: no sentiment. MAND-08: agent first name only. BSN masked.
 *
 * Layout attributes: supabase-url, supabase-key, darkmode (or dark-mode), selected-interaction, default-lang (nl|en, default nl).
 * Attribute `demo` (local preview only): skips the SDK and shows mock contacts.
 */
import { Desktop } from "@wxcc-desktop/sdk";
import {
  readContract, fromContextsRow, isEmptyContract, mergeContract, deriveState, authVariant, maskBsn,
  channelOf, normalizeTask, zaakTypeFromTopic, firstName, sortZaken, fmtDate, safeUrl, esc, pickInteraction,
} from "./logic.js";
import { STRINGS, tv, ZAAK_STATUSES } from "./i18n.js";
import { STYLES } from "./styles.js";
import { demoTasks, demoFetch } from "./demo.js";

const VERSION = __VERSION__; // injected from package.json by webpack
const TAG = "shc-burgerbeeld";
const LOG = `[${TAG}_v${VERSION}]`;
const LANG_KEY = `${TAG}.lang`;
const TIMEOUT_MS = 5000;

class ShcBurgerbeeld extends HTMLElement {
  static get observedAttributes() {
    return ["supabase-url", "supabase-key", "darkmode", "dark-mode", "selected-interaction", "default-lang"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.items = new Map(); // interactionId -> { task, contract, citizen, zaken, load, wrap }
    this.selectedId = "";
    this.agentName = "";
    this.form = null; // { mode: "create"|"update", ... }
    this.toast = "";
    // NB: never `this.lang` (native HTMLElement property -> sets an attribute -> constructor throws under createElement)
    this.uiLang = this.initialLang();
    this.sdkReady = false;
  }

  // ---------- lifecycle ----------
  connectedCallback() {
    this.shadowRoot.addEventListener("click", (e) => this.onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this.onChange(e));
    this.onResize = () => this.fitHeight();
    window.addEventListener("resize", this.onResize);
    this.render();
    console.log(`${LOG} connected`, {
      supabaseUrl: this.sbUrl || "(missing)", supabaseKey: this.sbKey ? (this.sbKey.startsWith("$") ? "(unresolved)" : "set") : "(missing)",
      selectedInteraction: this.getAttribute("selected-interaction") || "(none)", darkmode: this.getAttribute("darkmode"), lang: this.uiLang,
    });
    // console helper: shcBurgerbeeldDebug() dumps the widget state (contract fields only, never secrets)
    window.shcBurgerbeeldDebug = () => this.debugDump();
    if (this.hasAttribute("demo")) this.initDemo();
    else this.initSDK();
  }

  disconnectedCallback() {
    window.removeEventListener("resize", this.onResize);
    try { Desktop.agentContact.removeAllEventListeners(); } catch (e) { /* not initialised */ }
    try { Desktop.agentStateInfo.removeAllEventListeners(); } catch (e) { /* not initialised */ }
  }

  attributeChangedCallback(name, oldV, newV) {
    if (oldV === newV) return;
    if (name !== "supabase-key") console.log(`${LOG} attr ${name}:`, newV);
    if (name === "selected-interaction" && newV && !newV.startsWith("$STORE")) {
      this.selectedId = newV;
      if (this.sdkReady && !this.items.has(newV)) this.loadExistingTasks(); // selected before any event reached us
      else this.ensureLoaded(this.current());
    }
    if (name === "default-lang" && (newV === "nl" || newV === "en") && !this.storedLang()) this.uiLang = newV;
    this.render();
  }

  // ---------- config ----------
  get sbUrl() { return (this.getAttribute("supabase-url") || "").replace(/\/+$/, ""); }
  get sbKey() { return this.getAttribute("supabase-key") || ""; }
  get configured() {
    return this.hasAttribute("demo") || (/^https:\/\//.test(this.sbUrl) && this.sbKey && !this.sbKey.startsWith("$"));
  }
  get dark() { return [this.getAttribute("darkmode"), this.getAttribute("dark-mode")].some((v) => String(v) === "true"); }
  get t() { return STRINGS[this.uiLang]; }

  storedLang() { try { return localStorage.getItem(LANG_KEY); } catch { return null; } }
  initialLang() {
    const s = this.storedLang();
    return s === "en" || s === "nl" ? s : "nl";
  }
  setLang(l) {
    this.uiLang = l;
    try { localStorage.setItem(LANG_KEY, l); } catch { /* UI pref only */ }
    this.render();
  }

  // ---------- SDK ----------
  async initSDK() {
    this.diag = "SDK init…";
    try {
      console.log(`${LOG} SDK init start`);
      await Desktop.config.init(TAG, "shc-showcase");
      this.sdkReady = true;
      this.diag = "SDK ok";
      this.agentName = firstName(Desktop.agentStateInfo?.latestData?.agentName);
      Desktop.agentStateInfo.addEventListener("updated", () => {
        this.agentName = firstName(Desktop.agentStateInfo?.latestData?.agentName) || this.agentName;
      });
      ["eAgentContact", "eAgentContactAssigned", "eAgentOfferContact"].forEach((e) =>
        Desktop.agentContact.addEventListener(e, (evt) => { this.logEvent(e, evt); this.upsertTask(evt?.data?.interaction || evt?.data); }));
      Desktop.agentContact.addEventListener("eAgentWrapup", (evt) => {
        this.logEvent("eAgentWrapup", evt);
        const t = evt?.data?.interaction || evt?.data;
        this.upsertTask(t);
        const it = this.items.get(t?.interactionId);
        if (it) { it.wrap = true; this.render(); }
      });
      ["eAgentContactEnded", "eAgentContactWrappedUp", "eAgentOfferContactRona"].forEach((e) =>
        Desktop.agentContact.addEventListener(e, (evt) => { this.logEvent(e, evt); this.removeTask(evt, e); }));
      await this.loadExistingTasks();
      console.log(`${LOG} ready (agent ${this.agentName || "?"})`);
    } catch (error) {
      console.error(`${LOG} SDK init failed`, error?.data || error);
      this.diag = "SDK failed";
      this.fatal = error?.message || String(error);
      this.render();
    }
  }

  async loadExistingTasks() {
    try {
      const map = (await Desktop.actions.getTaskMap?.()) || Desktop.agentContact.taskMap;
      const list = map instanceof Map ? [...map.values()] : Object.values(map || {});
      console.log(`${LOG} existing tasks: ${list.length}`, list.map((t) => `${t?.interactionId} (${t?.mediaType})`));
      list.forEach((t) => this.upsertTask(t, false));
      this.render();
    } catch (e) {
      console.warn(`${LOG} getTaskMap failed`, e?.data || e);
    }
  }

  initDemo() {
    console.log(`${LOG} demo mode`);
    this.agentName = "Lisa";
    demoTasks().forEach((t) => this.upsertTask(t, false));
    this.render();
  }

  upsertTask(raw, render = true) {
    const task = normalizeTask(raw);
    if (!task || !task.interactionId) { console.warn(`${LOG} event without interactionId - ignored`, task); return; }
    const id = task.interactionId;
    const prev = this.items.get(id);
    const contract = readContract(task.callAssociatedData);
    console.log(`${LOG} contact ${id} (${task.mediaType}) CAD keys:`, Object.keys(task.callAssociatedData || {}),
      "contract:", contract, "-> state:", deriveState(contract, true));
    const item = prev || { citizen: null, zaken: null, load: "none", wrap: false, fallback: null };
    item.task = task;
    item.contract = item.fallback ? mergeContract(contract, item.fallback) : contract;
    this.items.set(id, item);
    // selection comes from the layout (taskSelected) or a chip click; current() falls back to voice / first
    // contract changed to verified with another citizen -> reload
    if (prev && prev.contract?.CitizenId !== item.contract.CitizenId) { item.citizen = null; item.zaken = null; item.load = "none"; }
    if (id === this.current()?.task.interactionId) this.ensureLoaded(item);
    if (render) this.render();
  }

  removeTask(evt, name) {
    const id = evt?.data?.interactionId || evt?.data?.interaction?.interactionId;
    if (!id) return;
    // keep the item through wrap-up; drop it when wrapped up / RONA
    if (name === "eAgentContactEnded") {
      const it = this.items.get(id);
      if (it) it.ended = true;
    } else {
      this.items.delete(id);
    }
    this.render();
  }

  /** Scroll fallback: if the tab panel gives no definite height, cap the widget at the visible window height. */
  fitHeight() {
    const root = this.shadowRoot.querySelector(".root");
    if (!root) return;
    const top = root.getBoundingClientRect().top;
    if (top > 0 && top < window.innerHeight) root.style.maxHeight = `${Math.max(200, window.innerHeight - top - 4)}px`;
  }

  logEvent(name, evt) {
    const t = evt?.data?.interaction || evt?.data || {};
    console.log(`${LOG} event ${name}`, { interactionId: t.interactionId || evt?.data?.interactionId, mediaType: t.mediaType, state: t.state, hasCAD: !!t.callAssociatedData });
  }

  debugDump() {
    const out = {
      version: VERSION, diag: this.diag, configured: this.configured, supabaseUrl: this.sbUrl, keySet: !!this.sbKey,
      selectedId: this.selectedId, current: this.current()?.task?.interactionId || null,
      items: [...this.items.values()].map((i) => ({ id: i.task.interactionId, mediaType: i.task.mediaType, contract: i.contract,
        state: deriveState(i.contract, true), load: i.load, zaken: i.zaken?.length ?? null })),
    };
    console.log(`${LOG} debug`, out);
    return out;
  }

  current() {
    const list = [...this.items.values()].map((i) => i.task);
    const task = pickInteraction(list, this.selectedId);
    return task ? this.items.get(task.interactionId) : null;
  }

  // ---------- Supabase ----------
  async sb(path, { method = "GET", body, one = false, prefer } = {}) {
    if (this.hasAttribute("demo") && !this.sbUrl) return demoFetch(path, { method, body, one });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    const headers = { apikey: this.sbKey, Authorization: `Bearer ${this.sbKey}` };
    if (one) headers.Accept = "application/vnd.pgrst.object+json";
    if (body) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    try {
      const res = await fetch(`${this.sbUrl}/rest/v1/${path}`, {
        method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal,
      });
      console.log(`${LOG} Supabase ${method} ${path.split("?")[0]} -> ${res.status}`);
      if (res.status === 406 && one) return null; // PGRST116: no row
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (res.status === 204) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async ensureLoaded(item) {
    if (!item || !this.configured) return;
    const id = item.task.interactionId;
    // digital contact without CAD -> contexts fallback (D-FLOW.4)
    if (isEmptyContract(item.contract) && item.task.mediaType !== "telephony" && !item.fallbackTried) {
      item.fallbackTried = true;
      try {
        const row = await this.sb(`contexts?id=eq.${encodeURIComponent(id)}`, { one: true });
        if (row) {
          item.fallback = fromContextsRow(row);
          item.contract = mergeContract(item.contract, item.fallback);
          console.log(`${LOG} contexts fallback used for ${id}`);
        }
      } catch (e) {
        console.warn(`${LOG} contexts fallback failed`, e);
      }
    }
    if (deriveState(item.contract, true) !== "verified") { this.render(); return; }
    if (item.load === "loading" || item.load === "ok") return;
    item.load = "loading";
    this.render();
    const cid = encodeURIComponent(item.contract.CitizenId);
    try {
      const [citizen, zaken] = await Promise.all([
        this.sb(`citizens?id=eq.${cid}&select=id,first_name,last_name,bsn,city,preferred_channel,notes,open_case_ref`, { one: true }),
        this.sb(`zaken?citizen_id=eq.${cid}&order=deadline.asc.nullslast`),
      ]);
      item.citizen = citizen;
      item.zaken = sortZaken(zaken);
      item.load = "ok";
    } catch (e) {
      console.error(`${LOG} Supabase load failed`, e);
      item.load = "error";
    }
    this.render();
  }

  async reloadZaken(item) {
    const cid = encodeURIComponent(item.contract.CitizenId);
    item.zaken = sortZaken(await this.sb(`zaken?citizen_id=eq.${cid}&order=deadline.asc.nullslast`));
  }

  async createZaak(item, { type, subject, notes }) {
    const row = await this.sb("zaken", {
      method: "POST",
      prefer: "return=representation",
      body: {
        citizen_id: item.contract.CitizenId,
        type, status: "Open", subject, notes: notes || null,
        last_contact_channel: channelOf(item.contract, item.task.mediaType),
        created_by: this.agentName || null,
      },
    });
    const created = Array.isArray(row) ? row[0] : row;
    await this.reloadZaken(item);
    return created?.id;
  }

  async updateZaak(item, { id, status, notes }) {
    const body = {
      status,
      last_contact_channel: channelOf(item.contract, item.task.mediaType),
      last_contact_at: new Date().toISOString(),
    };
    if (notes) body.notes = notes;
    await this.sb(`zaken?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", prefer: "return=representation", body });
    await this.reloadZaken(item);
    return id;
  }

  // ---------- events ----------
  async onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    const item = this.current();
    try {
      if (act === "lang") return this.setLang(el.dataset.lang);
      if (act === "select") { this.selectedId = el.dataset.id; this.form = null; this.ensureLoaded(this.current()); return this.render(); }
      if (act === "retry" || act === "refresh") { if (item) { item.load = "none"; item.fallbackTried = false; this.ensureLoaded(item); } return; }
      if (act === "copy") {
        try { await navigator.clipboard.writeText(el.dataset.ref); } catch (err) { console.warn(`${LOG} copy failed`, err); }
        return this.flash(this.t.copied);
      }
      if (act === "new") {
        const c = item.contract;
        this.form = { mode: "create", type: zaakTypeFromTopic(c.Topic), subject: (c.VA_Summary || "").slice(0, 200), notes: "" };
        return this.render();
      }
      if (act === "edit") {
        const z = (item.zaken || []).find((r) => r.id === item.contract.CaseRef) || (item.zaken || [])[0];
        if (!z) return;
        this.form = { mode: "update", id: z.id, status: z.status || "Open", notes: z.notes || "" };
        return this.render();
      }
      if (act === "cancel") { this.form = null; return this.render(); }
      if (act === "save") return this.saveForm(item);
      if (act === "wrapsave") {
        const c = item.contract;
        const z = (item.zaken || []).find((r) => r.id === c.CaseRef);
        const id = z
          ? await this.updateZaak(item, { id: z.id, status: z.status || "Open" })
          : await this.createZaak(item, { type: zaakTypeFromTopic(c.Topic), subject: (c.VA_Summary || tv(c.Topic, "nl")).slice(0, 200) });
        item.wrap = false;
        return this.flash(this.t.saved(id));
      }
    } catch (err) {
      console.error(`${LOG} action ${act} failed`, err);
      this.flash(this.t.saveFailed, true);
    }
  }

  onChange(e) {
    const f = e.target.dataset.field;
    if (f && this.form) {
      this.form[f] = e.target.value;
      if (f === "id" && this.form.mode === "update") {
        const z = (this.current()?.zaken || []).find((r) => r.id === e.target.value);
        if (z) { this.form.status = z.status || "Open"; this.form.notes = z.notes || ""; this.render(); }
      }
    }
  }

  async saveForm(item) {
    // read inputs (textareas fire change only on blur)
    this.shadowRoot.querySelectorAll("[data-field]").forEach((el) => { this.form[el.dataset.field] = el.value; });
    const f = this.form;
    const id = f.mode === "create"
      ? await this.createZaak(item, { type: f.type, subject: f.subject.trim(), notes: f.notes.trim() })
      : await this.updateZaak(item, { id: f.id, status: f.status, notes: f.notes.trim() });
    this.form = null;
    item.wrap = false;
    this.flash(this.t.saved(id));
  }

  flash(msg, isErr = false) {
    this.toast = { msg, isErr };
    this.render();
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toast = ""; this.render(); }, 3000);
  }

  // ---------- render ----------
  render() {
    const t = this.t;
    const item = this.current();
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <div class="root ${this.dark ? "dark" : ""}">
        <header>
          <h1>${t.title}</h1>
          <div class="lang" role="group" aria-label="Language">
            <button data-act="lang" data-lang="nl" class="${this.uiLang === "nl" ? "on" : ""}">NL</button>
            <button data-act="lang" data-lang="en" class="${this.uiLang === "en" ? "on" : ""}">EN</button>
          </div>
        </header>
        ${this.items.size > 1 ? this.renderSwitcher() : ""}
        <main>${this.fatal ? `<p class="error">SDK: ${esc(this.fatal)}</p>` : this.renderBody(item)}</main>
        ${this.toast ? `<div class="toast ${this.toast.isErr ? "err" : ""}">${esc(this.toast.msg)}</div>` : ""}
        <footer>${esc(this.diag || "")}${this.diag ? " · " : ""}${this.items.size} contact(en) · shc-burgerbeeld v${VERSION}</footer>
      </div>`;
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => this.fitHeight());
  }

  renderSwitcher() {
    const chips = [...this.items.values()].map((i) => {
      const c = i.contract;
      const label = `${tv(channelOf(c, i.task.mediaType), this.uiLang)}${c.CitizenName && deriveState(c, true) === "verified" ? " · " + esc(c.CitizenName) : ""}`;
      return `<button data-act="select" data-id="${esc(i.task.interactionId)}" class="chip ${i === this.current() ? "on" : ""}">${label}</button>`;
    }).join("");
    return `<nav class="switch" aria-label="${this.t.otherContacts(this.items.size)}">${chips}</nav>`;
  }

  renderBody(item) {
    const t = this.t;
    if (!item) return `<div class="idle">${t.idle}</div>`;
    const c = item.contract;
    const state = deriveState(c, true);
    const L = this.uiLang;
    const variant = authVariant(c.AuthStatus);
    const badge = state === "verified"
      ? `<span class="badge ok">✔ ${esc(t.verifiedVia(tv(c.AuthMethod, L)))}</span>`
      : `<span class="badge ${variant}">${esc(tv(c.AuthStatus || "Niet geverifieerd", L))}</span>`;
    const chan = channelOf(c, item.task.mediaType);
    const wrap = item.wrap && state === "verified"
      ? `<div class="banner">${t.wrapBanner} <button data-act="wrapsave" class="primary sm">${t.wrapSave}</button></div>` : "";

    let citizenHtml = "";
    if (state === "verified") {
      if (!this.configured) citizenHtml = `<p class="error">${t.notConfigured}</p>`;
      else if (item.load === "loading" || item.load === "none") citizenHtml = `<p class="muted">${t.loading}</p>`;
      else if (item.load === "error") citizenHtml = `<div class="errorbox">${t.errorData} <button data-act="retry" class="sm">${t.retry}</button></div>`;
      else citizenHtml = this.renderCitizen(item);
    } else {
      citizenHtml = `<p class="hint">${t.unverifiedHint}</p>`;
    }

    // Voice + verified: two columns (citizen left, zaken right) when the pane is wide enough (container query);
    // digital channels and narrow panes: one column.
    const twoCol = state === "verified" && chan === "Telefoon";
    return `
      ${wrap}
      <div class="cols ${twoCol ? "two" : ""}">
        <div class="col">
          <div class="top">${badge}<span class="chip static">${esc(tv(chan, L))}</span>
            ${state === "verified" ? `<button data-act="refresh" class="icon" title="${t.refresh}" aria-label="${t.refresh}">↻</button>` : ""}</div>
          ${state === "verified" ? this.renderHead(item) : ""}
          ${this.renderContact(c, L)}
          ${chan === "Webchat" && (c.PageTitle || c.PageUrl) ? this.renderWeb(c) : ""}
        </div>
        <div class="col">${citizenHtml}</div>
      </div>`;
  }

  renderHead(item) {
    const t = this.t;
    const c = item.contract;
    const z = item.citizen;
    const name = z ? `${z.first_name || ""} ${z.last_name || ""}`.trim() : c.CitizenName;
    return `<section class="head">
      <h2>${esc(name || c.CitizenName)}</h2>
      <dl class="grid">
        <dt>${t.citizenId}</dt><dd>${esc(c.CitizenId)}</dd>
        ${z ? `<dt>${t.bsn}</dt><dd class="mono">${esc(maskBsn(z.bsn))}</dd>
        <dt>${t.city}</dt><dd>${esc(z.city || "—")}</dd>
        <dt>${t.prefChannel}</dt><dd>${esc(tv(z.preferred_channel, this.uiLang))}</dd>` : ""}
      </dl></section>`;
  }

  renderContact(c, L) {
    const t = this.t;
    return `<section><h3>${t.thisContact}</h3>
      <dl class="grid">
        <dt>${t.topic}</dt><dd>${esc(tv(c.Topic, L))}</dd>
        ${c.EscalationReason ? `<dt>${t.reason}</dt><dd>${esc(tv(c.EscalationReason, L))}</dd>` : ""}
      </dl>
      ${c.VA_Summary ? `<div class="summary"><div class="lbl">${t.summary} <span class="ai">${t.aiNote}</span></div><p>${esc(c.VA_Summary)}</p></div>` : ""}
    </section>`;
  }

  renderWeb(c) {
    const t = this.t;
    const url = safeUrl(c.PageUrl);
    return `<section><h3>${t.webContext}</h3>
      <p>${t.startedFrom} <strong>${esc(c.PageTitle || url)}</strong></p>
      ${url ? `<p class="muted small"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a></p>` : ""}
    </section>`;
  }

  renderCitizen(item) {
    const t = this.t;
    const L = this.uiLang;
    const c = item.contract;
    const rows = (item.zaken || []).map((z) => `
      <tr class="${z.id === c.CaseRef ? "hl" : ""}" ${z.id === c.CaseRef ? `title="${t.caseHighlight}"` : ""}>
        <td class="mono">${esc(z.id)} <button data-act="copy" data-ref="${esc(z.id)}" class="icon xs" title="${t.copyRef}" aria-label="${t.copyRef}">⧉</button></td>
        <td>${esc(tv(z.type, L))}</td><td><span class="st st-${esc(String(z.status || "").replace(/\s/g, ""))}">${esc(tv(z.status, L))}</span></td>
        <td>${fmtDate(z.deadline)}</td><td>${esc(tv(z.last_contact_channel, L))} · ${fmtDate(z.last_contact_at)}</td>
      </tr>`).join("");
    const zaken = rows
      ? `<div class="tablewrap"><table><thead><tr><th>${t.zaakNr}</th><th>${t.type}</th><th>${t.status}</th><th>${t.deadline}</th><th>${t.lastContact}</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="muted">${t.noZaken}</p>`;
    const notes = item.citizen?.notes ? `<section><h3>${t.notes}</h3><p class="notes">${esc(item.citizen.notes)}</p></section>` : "";
    return `<section><h3>${t.zaken}</h3>${zaken}</section>${notes}
      <section><h3>${t.actions}</h3>
        ${this.form ? this.renderForm(item) : `<div class="actions">
          <button data-act="new" class="primary">${t.createZaak}</button>
          ${(item.zaken || []).length ? `<button data-act="edit">${t.updateZaak}</button>` : ""}
        </div>`}
      </section>`;
  }

  renderForm(item) {
    const t = this.t;
    const L = this.uiLang;
    const f = this.form;
    if (f.mode === "create") {
      return `<div class="form">
        <label>${t.type}<select data-field="type">${["Betalen", "Bezwaar", "Algemeen"].map((v) => `<option value="${v}" ${v === f.type ? "selected" : ""}>${tv(v, L)}</option>`).join("")}</select></label>
        <label>${t.subject}<textarea data-field="subject" rows="3" maxlength="300">${esc(f.subject)}</textarea></label>
        <label>${t.note}<textarea data-field="notes" rows="2" maxlength="500">${esc(f.notes)}</textarea></label>
        <div class="actions"><button data-act="save" class="primary">${t.save}</button><button data-act="cancel">${t.cancel}</button></div>
      </div>`;
    }
    return `<div class="form">
      <label>${t.zaakNr}<select data-field="id">${(item.zaken || []).map((z) => `<option value="${esc(z.id)}" ${z.id === f.id ? "selected" : ""}>${esc(z.id)} · ${esc(tv(z.type, L))}</option>`).join("")}</select></label>
      <label>${t.status}<select data-field="status">${ZAAK_STATUSES.map((v) => `<option value="${v}" ${v === f.status ? "selected" : ""}>${tv(v, L)}</option>`).join("")}</select></label>
      <label>${t.note}<textarea data-field="notes" rows="3" maxlength="500">${esc(f.notes)}</textarea></label>
      <div class="actions"><button data-act="save" class="primary">${t.save}</button><button data-act="cancel">${t.cancel}</button></div>
    </div>`;
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, ShcBurgerbeeld);
console.log(`${LOG} loaded`);
