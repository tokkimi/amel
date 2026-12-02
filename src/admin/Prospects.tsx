import { useEffect, useState } from "react";
import { Building2, CalendarDays, Mail, MessageCircle, Phone } from "lucide-react";
import { api } from "../client";
import { useCC } from "./context";
import DataTable, { Column } from "./DataTable";
import { ManualCabinet } from "./Cabinets";
import { ago, Badge, Card, Chips, day, Drawer, Kpi, Loadable, time, useApi } from "./ui";

// Prospects: every contact request from the public site, in one readable commercial file
// (contact, appointment, meeting summary, quote, follow-up, next action). Reuses the existing contact workflow actions.
type Lead = {
  id: string; reference: string; name: string; email: string; phone?: string; reason: string; status?: string; created_at?: string;
  starts_at?: string; host_name?: string; recap?: string; mode?: string; followup_at?: string | null; recap_sent_at?: string;
  email_delivery?: string; email_error?: string; notes?: string; cabinet_id?: string | null;
};
const STEPS: [string, string][] = [
  ["new", "Rendez-vous à valider"], ["confirmed", "Rendez-vous validé"], ["appointment_completed", "Compte rendu à rédiger"], ["recap_prepared", "Compte rendu prêt"],
  ["quote_prepared", "Devis à envoyer"], ["quote_sent", "Devis envoyé"], ["followup_due", "Relance à faire"], ["closed", "Finalisé"],
];
const STEP_LABEL = Object.fromEntries(STEPS);
const stepIndex = (s?: string) => Math.max(0, STEPS.findIndex(([k]) => k === (s || "new")));
const isPast = (iso?: string | null) => !!iso && new Date(iso).getTime() < Date.now();

export function nextAction(l: Lead): { text: string; urgent: boolean } {
  switch (l.status || "new") {
    case "new": return { text: "Valider le rendez-vous", urgent: true };
    case "confirmed": return isPast(l.starts_at) ? { text: "Rédiger le compte rendu", urgent: true } : { text: `Rendez-vous le ${day(l.starts_at)} à ${time(l.starts_at)}`, urgent: false };
    case "appointment_completed": return { text: "Rédiger le compte rendu", urgent: true };
    case "recap_prepared": return { text: l.mode === "recap_quote" ? "Préparer le devis" : "Envoyer le compte rendu", urgent: true };
    case "quote_prepared": return { text: "Envoyer le devis", urgent: true };
    case "quote_sent": return l.followup_at ? { text: `Relancer le ${day(l.followup_at)}`, urgent: isPast(l.followup_at) } : { text: "Attendre la réponse au devis", urgent: false };
    case "followup_due": return { text: "Relancer le prospect", urgent: true };
    case "closed": return { text: l.cabinet_id ? "Cabinet client créé" : "Dossier finalisé", urgent: false };
    default: return { text: "—", urgent: false };
  }
}
const toneFor = (s?: string) => (s === "closed" ? "ok" : s === "followup_due" || s === "new" ? "warn" : "info");
const FILTERS = [
  { key: "open", label: "En cours" }, { key: "todo", label: "Action à faire" }, { key: "meeting", label: "Rendez-vous à venir" },
  { key: "quote", label: "Devis & relances" }, { key: "closed", label: "Finalisés" }, { key: "all", label: "Tous" },
];
const matches = (l: Lead, f: string) => {
  const s = l.status || "new";
  if (f === "open") return s !== "closed";
  if (f === "todo") return nextAction(l).urgent;
  if (f === "meeting") return s === "confirmed" && !isPast(l.starts_at) || s === "new";
  if (f === "quote") return ["quote_prepared", "quote_sent", "followup_due"].includes(s);
  if (f === "closed") return s === "closed";
  return true;
};

export default function Prospects() {
  const cc = useCC();
  const { data, error, loading, reload } = useApi<any>("cc-support", { v: cc.version });
  const [filter, setFilter] = useState("open"), [openId, setOpenId] = useState(new URLSearchParams(location.search).get("prospect") || "");
  const leads: Lead[] = data?.contact_requests || [];
  const rows = leads.filter((l) => matches(l, filter));
  const open = leads.find((l) => l.id === openId) || null;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) reload(); }, 30000); return () => clearInterval(t); }, [reload]);
  const columns: Column<Lead>[] = [
    { key: "name", label: "Prospect", mobile: "title", sort: (l) => l.name.toLowerCase(), render: (l) => <span className="cc-cell-main"><strong>{l.name}</strong><small>{l.email}{l.phone ? " · " + l.phone : ""}</small></span> },
    { key: "meeting", label: "Rendez-vous", sort: (l) => (l.starts_at ? new Date(l.starts_at).getTime() : Infinity), render: (l) => (l.starts_at ? <span className="cc-cell-main"><strong>{day(l.starts_at)} · {time(l.starts_at)}</strong><small>{l.host_name || ""}</small></span> : <span className="cc-muted">À convenir</span>) },
    { key: "step", label: "Avancement", sort: (l) => stepIndex(l.status), render: (l) => <Badge tone={toneFor(l.status)}>{STEP_LABEL[l.status || "new"] || "Rendez-vous à valider"}</Badge> },
    { key: "next", label: "Prochaine action", sort: (l) => (nextAction(l).urgent ? 0 : 1), render: (l) => { const n = nextAction(l); return <span className={n.urgent ? "cc-next-urgent" : "cc-muted"}>{n.text}</span>; } },
    { key: "created", label: "Reçu", mobile: "hide", sort: (l) => (l.created_at ? new Date(l.created_at).getTime() : 0), render: (l) => (l.created_at ? ago(l.created_at) : "—") },
  ];
  const count = (f: string) => leads.filter((l) => matches(l, f)).length;
  return <div className="cc-stack">
    <header className="cc-page-head"><div><h1>Prospects</h1><p>Chaque prise de contact du site, dans une fiche claire : échanges, rendez-vous, compte rendu, devis, relance et prochaine action.</p></div></header>
    <Loadable loading={loading && !data} error={error} retry={reload} rows={6}>
      <div className="cc-kpis">
        <Kpi label="Action à faire" value={count("todo")} tone={count("todo") ? "warn" : "ok"} onClick={() => setFilter("todo")} />
        <Kpi label="Rendez-vous à venir" value={count("meeting")} onClick={() => setFilter("meeting")} />
        <Kpi label="Devis & relances" value={count("quote")} onClick={() => setFilter("quote")} />
        <Kpi label="Finalisés" value={count("closed")} tone="ok" onClick={() => setFilter("closed")} />
      </div>
      <div className="cc-filterbar"><Chips label="Filtrer les prospects" value={filter} onChange={setFilter} items={FILTERS.map((f) => ({ ...f, count: count(f.key) }))} /></div>
      <Card>
        <DataTable label="Prospects" rows={rows} columns={columns} onOpen={(l) => setOpenId(l.id)} search={(l) => [l.name, l.email, l.phone, l.reference, l.reason].join(" ")} initialSort={{ key: "next", dir: 1 }}
          empty={<div className="cc-empty"><span>✓</span><strong>Aucun prospect dans cette vue</strong><p>Les demandes du formulaire de contact du site arrivent ici automatiquement.</p></div>} />
      </Card>
      <MeetingSettings slots={data?.contact_slots || []} settings={data?.followup_settings} reload={reload} />
    </Loadable>
    {open && <ProspectFile key={open.id} lead={open} close={() => setOpenId("")} reload={reload} />}
  </div>;
}

function ProspectFile({ lead: l, close, reload }: { lead: Lead; close: () => void; reload: () => void }) {
  const cc = useCC();
  const canEdit = cc.can("support.reply");
  const [status, setStatus] = useState(l.status || "new"), [mode, setMode] = useState(l.mode || "recap");
  const [recap, setRecap] = useState(l.recap || `Bonjour ${l.name},\n\nMerci pour notre échange.\n\nVos besoins : ${l.reason}\n\nPrestations envisagées : [à compléter]\nDécisions : [à compléter]\nSuites à donner : [à compléter]\n\nL’équipe SmilePec`);
  const [notes, setNotes] = useState(l.notes || ""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [preview, setPreview] = useState(false), [cabinetOpen, setCabinetOpen] = useState(false);
  const dirty = status !== (l.status || "new") || mode !== (l.mode || "recap") || recap !== (l.recap || "") || notes !== (l.notes || "");
  const act = async (action: string, body: Record<string, unknown>, ok: string) => {
    setBusy(true); setErr("");
    try {
      const r = await api(action, body);
      if (r?.status === "blocked") setErr("L’e-mail n’a pas été envoyé : l’expéditeur doit être activé. La demande reste enregistrée.");
      else if (r?.status === "failed") setErr("Échec de l’e-mail. La demande reste enregistrée ; réessayez plus tard.");
      else cc.toast(ok);
      reload(); cc.bump();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const save = (patch: Record<string, unknown> = {}) => act("cc-contact-followup", { id: l.id, status, mode, recap, notes, ...patch }, "Fiche prospect enregistrée.");
  const current = stepIndex(l.status);
  const n = nextAction(l);
  const wa = l.phone ? "https://wa.me/" + l.phone.replace(/\D/g, "").replace(/^0/, "33") : "";
  return <Drawer open onClose={close} wide title={l.name} subtitle={<span className="cc-inline"><Badge tone={toneFor(l.status)}>{STEP_LABEL[l.status || "new"]}</Badge><span>{l.reference}{l.created_at ? " · reçu " + ago(l.created_at) : ""}</span></span>}>
    <div className="cc-stack">
      <div className={"cc-prospect-next" + (n.urgent ? " is-urgent" : "")}><small>Prochaine action</small><strong>{n.text}</strong></div>
      <ol className="cc-prospect-steps" aria-label="Avancement">{STEPS.map(([k, label], i) => <li key={k} className={i < current ? "done" : i === current ? "current" : ""}>{label}</li>)}</ol>
      <Card title="Contact">
        <div className="cc-kv">
          <span>E-mail</span><a href={"mailto:" + l.email}>{l.email}</a>
          <span>Téléphone</span><span>{l.phone ? <a href={"tel:" + l.phone}>{l.phone}</a> : "—"}</span>
          <span>Besoin exprimé</span><span style={{ whiteSpace: "pre-wrap" }}>{l.reason}</span>
        </div>
        <div className="cc-inline">
          <a className="cc-btn" href={"mailto:" + l.email}><Mail size={14} />Écrire</a>
          {l.phone && <a className="cc-btn" href={"tel:" + l.phone}><Phone size={14} />Appeler</a>}
          {wa && <a className="cc-btn" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={14} />WhatsApp</a>}
        </div>
      </Card>
      <Card title="Rendez-vous">
        <p><CalendarDays size={14} aria-hidden /> {l.starts_at ? <><strong>{day(l.starts_at)} à {time(l.starts_at)}</strong> (heure de Paris){l.host_name ? " · avec " + l.host_name : ""}</> : "Créneau à convenir avec le prospect."}</p>
        {canEdit && (l.status || "new") === "new" && <button className="cc-btn is-primary" disabled={busy} onClick={() => { setStatus("confirmed"); save({ status: "confirmed" }); }}>Valider le rendez-vous</button>}
        {canEdit && (l.status || "new") === "confirmed" && <button className="cc-btn" disabled={busy} onClick={() => { setStatus("appointment_completed"); save({ status: "appointment_completed" }); }}>Rendez-vous effectué</button>}
      </Card>
      <Card title="Échanges et notes internes">
        <p className="cc-muted">Visible uniquement par l’équipe SmilePec : appels, messages WhatsApp, points importants.</p>
        <textarea aria-label="Notes internes" rows={5} maxLength={10000} value={notes} disabled={!canEdit} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. 12/12 : appel, intéressée par l’optimisation, rappeler après le devis…" />
      </Card>
      <Card title="Compte rendu du rendez-vous">
        <p className="cc-muted">Besoins, prestations envisagées, décisions et suites à donner. Relisez et complétez avant tout envoi.</p>
        <textarea aria-label="Compte rendu" rows={10} maxLength={10000} value={recap} disabled={!canEdit} onChange={(e) => setRecap(e.target.value)} />
        {canEdit && <div className="cc-form-grid">
          <label>Suite du rendez-vous<select value={mode} onChange={(e) => setMode(e.target.value)}><option value="recap">Compte rendu seul</option><option value="recap_quote">Compte rendu et devis</option></select></label>
          <label>Avancement<select value={status} onChange={(e) => setStatus(e.target.value)}>{STEPS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        </div>}
        {mode === "recap_quote" && <p className="cc-muted">Le devis se prépare et se vérifie dans la facturation avant envoi ; passez ensuite l’avancement à « Devis envoyé » : la relance est programmée automatiquement.</p>}
        {l.followup_at && <p><strong>{isPast(l.followup_at) && l.status !== "closed" ? "Relance à faire depuis le " : "Relance prévue le "}</strong>{day(l.followup_at)} à {time(l.followup_at)}</p>}
        {l.recap_sent_at && <p className="cc-muted">Compte rendu envoyé le {day(l.recap_sent_at)} à {time(l.recap_sent_at)}.</p>}
        {canEdit && <div className="cc-inline">
          <button className="cc-btn is-primary" disabled={busy} onClick={() => save()}>Enregistrer la fiche</button>
          <button className="cc-btn" onClick={() => setPreview(!preview)}>{preview ? "Fermer l’aperçu" : "Aperçu avant envoi"}</button>
        </div>}
        {preview && <section className="cc-recap-preview" aria-label="Aperçu avant envoi"><h4>Suite de notre rendez-vous SmilePec</h4><p>À : {l.email}</p><p style={{ whiteSpace: "pre-wrap" }}>{recap}</p>
          {dirty ? <p className="cc-muted">Enregistrez la fiche avant l’envoi : seule la dernière version enregistrée est envoyée.</p>
            : <button className="cc-btn is-primary" disabled={busy || mode !== "recap"} onClick={() => act("cc-contact-recap-send", { id: l.id }, "Compte rendu envoyé.")}>Envoyer le compte rendu par e-mail</button>}
          {mode !== "recap" && <p className="cc-muted">Avec un devis, envoyez le compte rendu en même temps que le devis depuis la facturation.</p>}
        </section>}
      </Card>
      <Card title="Cabinet client">
        {l.cabinet_id ? <><p>Le cabinet client a été créé à partir de cette fiche.</p><button className="cc-btn is-primary" onClick={() => cc.open("cabinet", l.cabinet_id!)}><Building2 size={14} />Ouvrir la fiche du cabinet</button></>
          : <><p className="cc-muted">Contrat signé ? Créez le cabinet client à partir de cette fiche, sans ressaisir les informations.</p>
            {cc.can("cabinet.update") ? <button className="cc-btn is-primary" onClick={() => setCabinetOpen(true)}><Building2 size={14} />Créer le cabinet client</button> : <p className="cc-muted">Votre rôle ne permet pas de créer un cabinet.</p>}</>}
      </Card>
      {err && <p className="cc-form-error" role="alert">{err}</p>}
      <details className="cc-tech-details"><summary>Détails techniques</summary>
        <div className="cc-kv"><span>Référence</span><span>{l.reference}</span><span>E-mail de confirmation</span><span>{({ sent: "Envoyé", blocked: "Non envoyé — expéditeur à activer", failed: "Échec", pending: "En attente", sending: "Envoi en cours" } as Record<string, string>)[l.email_delivery || ""] || "En attente"}</span></div>
        {canEdit && l.email_delivery !== "sent" && <button className="cc-btn" disabled={busy} onClick={() => act("cc-contact-notice-retry", { id: l.id }, "E-mail envoyé ou déjà envoyé.")}>Réessayer l’e-mail de confirmation</button>}
      </details>
    </div>
    {cabinetOpen && <ManualCabinet open close={() => setCabinetOpen(false)}
      preset={{ clinic_name: l.name, name: l.name, email: l.email, phone: l.phone, lifecycle: "onboarding", reason: "Prospect " + l.reference, internal_summary: [l.reason, l.recap && !l.recap.includes("[à compléter]") ? "\n\nCompte rendu :\n" + l.recap : ""].join("").slice(0, 4000) }}
      onCreated={(cabinetId) => api("cc-contact-followup", { id: l.id, status: "closed", mode, recap, notes, cabinet_id: cabinetId }).then(() => { reload(); cc.bump(); }).catch(() => {})} />}
  </Drawer>;
}

// Booking slots and follow-up rules: useful but technical, so kept folded under the list.
function MeetingSettings({ slots, settings, reload }: { slots: any[]; settings?: { mode: string; delay_hours: number }; reload: () => void }) {
  const cc = useCC();
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const act = async (action: string, body: Record<string, unknown>, ok: string) => { setBusy(true); setErr(""); try { await api(action, body); cc.toast(ok); reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  if (!cc.can("appointment.manage") && !cc.can("settings.update")) return null;
  return <details className="cc-tech-details"><summary>Créneaux de rendez-vous et relances</summary>
    <div className="cc-stack">
      {cc.can("appointment.manage") && <Card title="Créneaux proposés sur le site">
        <p className="cc-muted">Les prospects choisissent un de ces créneaux dans le formulaire de contact. Vos agendas connectés (Paramètres) masquent les horaires déjà occupés.</p>
        <form className="cc-inline" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act("cc-contact-slot", { starts_at: new Date(String(f.get("starts_at"))).toISOString() }, "Créneau ouvert."); }}>
          <label>Ouvrir un créneau de 30 minutes<input type="datetime-local" name="starts_at" required step={1800} /></label><button className="cc-btn" disabled={busy}>Ouvrir le créneau</button>
        </form>
        {slots.length ? <ul className="cc-list">{slots.map((s) => <li key={s.id}><span>{day(s.starts_at)} à {time(s.starts_at)} · {s.host_name}</span> <Badge tone={s.status === "open" ? "ok" : "info"}>{s.status === "open" ? "Disponible" : "Réservé"}</Badge></li>)}</ul> : <p className="cc-muted">Aucun créneau à venir.</p>}
      </Card>}
      {settings && cc.can("settings.update") && <Card title="Relances de devis">
        <form className="cc-form-grid" key={settings.mode + settings.delay_hours} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act("cc-contact-settings", { mode: f.get("mode"), delay_hours: Number(f.get("delay_hours")) }, "Paramètres enregistrés."); }}>
          <label>Mode<select name="mode" defaultValue={settings.mode}><option value="manual">Manuel — validation par SmilePec</option><option value="automatic">Automatique après envoi du devis</option></select></label>
          <label>Relancer après<select name="delay_hours" defaultValue={settings.delay_hours}><option value="24">24 heures</option><option value="48">48 heures</option><option value="72">72 heures</option><option value="168">7 jours</option></select></label>
          <button className="cc-btn" disabled={busy}>Enregistrer</button>
        </form>
      </Card>}
      {err && <p className="cc-form-error" role="alert">{err}</p>}
    </div>
  </details>;
}
