"use client";

import { useEffect, useState } from "react";
import EmptyState from "./EmptyState";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";
import { getSignedUrl } from "../lib/storage";
import { VAULT_DOC_TYPES, DOC_ACCEPT, documentFileError, documentStatus } from "../lib/petDocuments";
import { fmtDob } from "../lib/petProfile";

const input = { fontFamily: font.body, fontSize: 16, border: `2px solid ${tokens.line}`, borderRadius: 12, padding: "12px 14px", width: "100%", background: "#fff", color: tokens.ink };
const label = { fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, display: "grid", gap: 6 };

const CHIP = {
  Valid: { background: "#EAF6EE", color: tokens.green },
  "Expiring soon": { background: "#FFF4D6", color: "#8A5A00" },
  Expired: { background: "#FDE8E2", color: tokens.primary },
  "No expiry": { background: tokens.sky, color: tokens.navy },
};

function todayPT() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

function StatusChip({ status }) {
  const tone = CHIP[status] || CHIP["No expiry"];
  return <span className="inline-flex items-center rounded-full px-3 py-1 flex-shrink-0 whitespace-nowrap" style={{ ...tone, fontFamily: font.body, fontSize: 14, fontWeight: 700 }}>{status}</span>;
}

function ConfirmDialog({ title, confirmLabel, onCancel, onConfirm }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="rounded-2xl p-4" style={{ background: "#fff", border: `2px solid ${tokens.navy}` }}>
      <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: tokens.navy }} className="mb-3">{title}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} className="ppg-btn ppg-btn-primary">{confirmLabel}</button>
        <button type="button" onClick={onCancel} className="ppg-btn ppg-btn-secondary">Cancel</button>
      </div>
    </div>
  );
}

export default function PetDocumentsCard({ pet, userId, onChange, title, listOnly = false }) {
  const [docs, setDocs] = useState([]);
  const [form, setForm] = useState({ type: VAULT_DOC_TYPES[0], file: null, issuedOn: "", expiresOn: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);

  async function load() {
    const { data } = await supabase.from("documents").select("*").eq("pet_id", pet.id).order("uploaded_at", { ascending: false });
    setDocs(data || []);
    onChange?.(data || []);
  }

  useEffect(() => { load(); }, [pet.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function uploadFile(file) {
    const path = `${userId}/${pet.id}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await supabase.storage.from("pet-documents").upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (error) throw error;
    return path;
  }

  async function add(e) {
    e.preventDefault();
    const problem = documentFileError(form.file);
    if (problem) { alert(problem); return; }
    setBusy(true);
    try {
      const path = await uploadFile(form.file);
      const row = { user_id: userId, pet_id: pet.id, document_type: form.type, file_url: path, expires_on: form.expiresOn || null, issued_on: form.issuedOn || null, note: form.note.trim() || null };
      let { error } = await supabase.from("documents").insert(row);
      if (error && /issued_on|note|schema cache|PGRST204|column/i.test(error.message || "")) {
        ({ error } = await supabase.from("documents").insert({ user_id: userId, pet_id: pet.id, document_type: form.type, file_url: path, expires_on: form.expiresOn || null }));
      }
      if (error) throw error;
      setForm({ type: VAULT_DOC_TYPES[0], file: null, issuedOn: "", expiresOn: "", note: "" });
      e.target.reset();
      await load();
    } catch {
      alert("Couldn't upload that file. Please try again.");
    }
    setBusy(false);
  }

  function view(doc) {
    const win = window.open("", "_blank");
    getSignedUrl(doc.file_url, 120).then((url) => {
      if (url && win) win.location.href = url;
      else if (url) window.location.href = url;
      else {
        if (win) win.close();
        alert("Couldn't open that file. Please try again.");
      }
    });
  }

  function queueReplace(doc, file) {
    const problem = documentFileError(file);
    if (problem) { alert(problem); return; }
    setAsk({ kind: "replace", doc, file });
  }

  async function replace(doc, file) {
    setBusy(true);
    try {
      const path = await uploadFile(file);
      const { error } = await supabase.from("documents").update({ file_url: path }).eq("id", doc.id).eq("user_id", userId);
      if (error) throw error;
      if (doc.file_url) await supabase.storage.from("pet-documents").remove([doc.file_url]);
      await load();
    } catch {
      alert("Couldn't replace that file. Please try again.");
    }
    setBusy(false);
    setAsk(null);
  }

  async function remove(doc) {
    if (doc.file_url) await supabase.storage.from("pet-documents").remove([doc.file_url]);
    await supabase.from("documents").delete().eq("id", doc.id).eq("user_id", userId);
    setDocs((rows) => rows.filter((d) => d.id !== doc.id));
    setAsk(null);
  }

  const today = todayPT();

  return (
    <section id={`documents-${pet.id}`} data-pet-documents className="rounded-3xl p-4 sm:p-6 min-w-0 max-w-full overflow-x-clip ppg-paper">
      {docs.length ? <h3 style={{ fontFamily: font.display, fontSize: 21, fontWeight: 800, color: tokens.navy }} className="mb-3">{`${docs.length} on file`}</h3> : (
        <div className="mb-4"><EmptyState icon="file" color="#4338CA" soft="#EEF0FF" title={listOnly ? "Documents on file" : "Keep a paper"} text={listOnly ? "When you scan your records, the photo you sent stays here so you can show it or send it." : "Store the PDF or photo itself, so you can show it or send it."} /></div>
      )}
      <div className="grid gap-3 min-w-0">
        {docs.map((doc) => {
          const status = documentStatus(doc.expires_on, today);
          const pending = ask?.doc?.id === doc.id;
          return (
            <article key={doc.id} className="rounded-2xl p-4 ppg-lift" style={{ background: "#fff", border: "1px solid #E6DCC6", borderLeft: "4px solid #4338CA" }}>
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 17, color: tokens.navy, overflowWrap: "anywhere" }}>{doc.document_type}</div>
                <StatusChip status={status} />
              </div>
              <div className="mt-1" style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink }}>
                {[doc.issued_on ? `Issued ${fmtDob(doc.issued_on)}` : "", doc.expires_on ? `Expires ${fmtDob(doc.expires_on)}` : ""].filter(Boolean).join(" · ")}
              </div>
              {doc.note ? <div className="mt-1" style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink }}>{doc.note}</div> : null}
              {pending ? (
                <div className="mt-3">
                  <ConfirmDialog
                    title={ask.kind === "delete" ? "Delete this document?" : "Replace this file?"}
                    confirmLabel={ask.kind === "delete" ? "Delete" : "Replace"}
                    onCancel={() => setAsk(null)}
                    onConfirm={() => (ask.kind === "delete" ? remove(ask.doc) : replace(ask.doc, ask.file))}
                  />
                </div>
              ) : (
                <div className="flex flex-nowrap gap-2 mt-3 min-w-0">
                  <button type="button" onClick={() => view(doc)} className="ppg-btn ppg-btn-secondary ppg-btn-compact">View</button>
                  <label className="ppg-btn ppg-btn-secondary ppg-btn-compact">
                    Replace
                    <input type="file" accept={DOC_ACCEPT} className="ppg-hp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) queueReplace(doc, f); }} />
                  </label>
                  <button type="button" onClick={() => setAsk({ kind: "delete", doc })} className="ppg-btn ppg-btn-secondary ppg-btn-compact">Delete</button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {listOnly ? null : !form.file ? (
        <label className="ppg-lift mt-4 flex items-center gap-4 rounded-2xl p-4 cursor-pointer min-w-0" style={{ border: "2px dashed #4338CA", background: "#EEF0FF" }}>
          <span className="flex items-center justify-center rounded-2xl flex-shrink-0" style={{ width: 48, height: 48, background: "#4338CA", color: "#fff", fontSize: 28, fontWeight: 700, lineHeight: 1 }} aria-hidden="true">+</span>
          <span className="min-w-0">
            <span className="block" style={{ fontFamily: font.body, fontSize: 17, fontWeight: 800, color: tokens.navy }}>Keep a PDF or photo</span>
            <span className="block" style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }}>The original paper stays on file.</span>
          </span>
          <input aria-label="Document file" type="file" accept={DOC_ACCEPT} className="ppg-hp" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} />
        </label>
      ) : (
      <form onSubmit={add} className="grid gap-3 mt-4 min-w-0 rounded-2xl p-4" style={{ background: "#EEF0FF" }}>
        <div className="flex items-center justify-between gap-3 min-w-0">
          <span className="truncate" style={{ fontFamily: font.body, fontSize: 16, fontWeight: 800, color: tokens.navy }}>{form.file.name}</span>
          <button type="button" onClick={() => setForm({ ...form, file: null })} style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: tokens.muted, background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
        </div>
        <label style={label}>What is it?
          <select aria-label="Document type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} style={input}>
            {VAULT_DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3 min-w-0">
          <label style={label}>Issued<input type="date" aria-label="Issue date" value={form.issuedOn} onChange={(e) => setForm({ ...form, issuedOn: e.target.value })} style={input} /></label>
          <label style={label}>Expires<input type="date" aria-label="Expiry date" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} style={input} /></label>
        </div>
        <label style={label}>Note (optional)<input aria-label="Document note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} style={input} /></label>
        <button type="submit" disabled={busy} className="ppg-btn ppg-btn-primary" style={{ justifySelf: "start" }}>{busy ? "Uploading…" : "Save document"}</button>
      </form>
      )}
    </section>
  );
}
