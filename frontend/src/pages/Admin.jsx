import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Pencil, X, GitBranch, ScrollText, Landmark } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { ROLE_LABELS, fmtDate } from "../components/shared";

const inputCls = "w-full px-3.5 py-2.5 rounded-xl border border-[#E6EBE6] bg-white text-[13px] outline-none focus:border-[#17936A] transition-colors";
const ROLES = ["HOD", "HR", "GM", "MD", "CHIEF_HR"];

const RATE_LABELS = { ssnit: "SSNIT (employee)", paye: "PAYE (flat placeholder)", pension: "Pension (employee)", nhf: "National Housing Fund" };

function StatutoryRates() {
  const qc = useQueryClient();
  const { data: configs = [] } = useQuery({ queryKey: ["statutory"], queryFn: async () => (await api.get("/admin/statutory")).data });
  const [drafts, setDrafts] = useState({});
  const mut = useMutation({
    mutationFn: async ({ country, rates }) => (await api.put(`/admin/statutory/${country}`, { rates })).data,
    onSuccess: (_, v) => { toast.success(`${v.country === "GH" ? "Ghana" : "Nigeria"} rates saved — applied to future payroll runs`); qc.invalidateQueries({ queryKey: ["statutory"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Save failed"),
  });
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="admin-statutory-rates">
      {configs.map((c) => {
        const country = c.key.replace("statutory_", "");
        const rates = drafts[country] || c.rates;
        return (
          <div key={c.key} className="sg-card p-5" data-testid={`statutory-card-${country}`}>
            <div className="flex items-center gap-2 mb-1 font-extrabold text-[14.5px]">
              <Landmark size={16} className="text-[#17936A]" />
              {country === "GH" ? "🇬🇭 Ghana (GHS)" : "🇳🇬 Nigeria (NGN)"}
            </div>
            <div className="text-[11.5px] text-[#9BA6A0] font-semibold mb-4">Placeholder statutory rates — enter as decimals (0.055 = 5.5%). Applies to the next payroll run.</div>
            <div className="space-y-3">
              {Object.entries(rates).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-[12.5px] font-bold">{RATE_LABELS[k] || k.toUpperCase()}</div>
                    <div className="text-[11px] text-[#9BA6A0]">Currently {(Number(v) * 100).toFixed(2)}%</div>
                  </div>
                  <input data-testid={`rate-input-${country}-${k}`} type="number" step="0.001" min="0" max="1" value={v}
                    onChange={(e) => setDrafts({ ...drafts, [country]: { ...rates, [k]: e.target.value } })}
                    className="w-28 px-3 py-2 rounded-xl border border-[#E6EBE6] text-[13px] font-bold text-right outline-none focus:border-[#17936A] transition-colors" />
                </div>
              ))}
            </div>
            <div className="flex justify-end mt-4">
              <button data-testid={`save-rates-${country}`} onClick={() => mut.mutate({ country, rates })} disabled={mut.isPending || !drafts[country]}
                className="px-5 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
                Save {country === "GH" ? "Ghana" : "Nigeria"} Rates
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Admin() {
  const { user } = useUser();
  const qc = useQueryClient();
  const [tab, setTab] = useState("leave-types");
  const [editLt, setEditLt] = useState(null);
  const [editWf, setEditWf] = useState(null);

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: async () => (await api.get("/meta")).data });
  const { data: workflows = [] } = useQuery({ queryKey: ["workflows", user.id], queryFn: async () => (await api.get("/admin/workflows")).data });
  const { data: logs = [] } = useQuery({ queryKey: ["audit", user.id], queryFn: async () => (await api.get("/admin/audit-logs")).data, enabled: tab === "audit" && ["CHIEF_HR", "MD"].includes(user.role) });

  const ltMut = useMutation({
    mutationFn: async (lt) => lt.id ? (await api.put(`/admin/leave-types/${lt.id}`, lt)).data : (await api.post("/admin/leave-types", lt)).data,
    onSuccess: () => { toast.success("Leave type saved"); setEditLt(null); qc.invalidateQueries({ queryKey: ["meta"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Save failed"),
  });
  const ltDelMut = useMutation({
    mutationFn: async (id) => (await api.delete(`/admin/leave-types/${id}`)).data,
    onSuccess: () => { toast.success("Leave type deleted"); qc.invalidateQueries({ queryKey: ["meta"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Delete failed"),
  });
  const wfMut = useMutation({
    mutationFn: async (wf) => (await api.put(`/admin/workflows/${wf.key}`, { name: wf.name, steps: wf.steps })).data,
    onSuccess: () => { toast.success("Workflow updated"); setEditWf(null); qc.invalidateQueries({ queryKey: ["workflows"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Save failed"),
  });

  if (user.role !== "CHIEF_HR") {
    return (
      <div className="sg-card p-10 text-center" data-testid="admin-no-access">
        <div className="text-[16px] font-extrabold">Admin Configuration is restricted to Chief HR</div>
        <div className="text-[13px] text-[#9BA6A0] mt-1">Switch to the Chief HR demo user to explore org configuration.</div>
      </div>
    );
  }

  const tabs = [["leave-types", "Leave Types"], ["roles", "Roles & Scope"], ["workflows", "Approval Workflows"], ["rates", "Payroll Rates"], ["audit", "Audit Log"]];

  return (
    <div className="space-y-5" data-testid="admin-page">
      <div>
        <h1 className="text-[22px] font-extrabold">Admin Configuration</h1>
        <p className="text-[13px] text-[#9BA6A0] font-medium">Leave types, roles & scopes, approval workflow builder</p>
      </div>

      <div className="flex gap-1 bg-white rounded-full p-1 border border-[#E6EBE6] w-fit flex-wrap">
        {tabs.map(([k, l]) => (
          <button key={k} data-testid={`admin-tab-${k}`} onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-full text-[13px] font-bold transition-colors ${tab === k ? "text-white" : "text-[#5B665F] hover:bg-[#F2F6F2]"}`}
            style={tab === k ? { background: "#17936A" } : {}}>{l}</button>
        ))}
      </div>

      {tab === "leave-types" && (
        <div className="sg-card overflow-hidden" data-testid="admin-leave-types">
          <div className="p-4 flex justify-between items-center border-b border-[#EEF3EE]">
            <div className="font-bold text-[15px]">Leave Types</div>
            <button data-testid="add-leave-type-btn" onClick={() => setEditLt({ name: "", default_days: 10, color: "#17936A", requires_document: false, carry_over: false })}
              className="px-4 py-2 rounded-full text-white text-[12.5px] font-bold flex items-center gap-1.5" style={{ background: "#17936A" }}><Plus size={14} /> New Type</button>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-[#9BA6A0] font-bold border-b border-[#EEF3EE]">
                <th className="px-5 py-3">NAME</th><th className="px-4 py-3">DAYS / YEAR</th><th className="px-4 py-3">DOCUMENT REQUIRED</th><th className="px-4 py-3">CARRY OVER</th><th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {(meta?.leave_types || []).map((lt) => (
                <tr key={lt.id} className="border-b border-[#F5F8F5] last:border-0 hover:bg-[#F7FAF7]" data-testid={`leave-type-row-${lt.name.replace(/ /g, "-").toLowerCase()}`}>
                  <td className="px-5 py-3"><span className="flex items-center gap-2 font-bold"><span className="w-3 h-3 rounded-full" style={{ background: lt.color }} />{lt.name}</span></td>
                  <td className="px-4 py-3 font-bold">{lt.default_days}</td>
                  <td className="px-4 py-3">{lt.requires_document ? "Yes" : "No"}</td>
                  <td className="px-4 py-3">{lt.carry_over ? "Yes" : "No"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button data-testid={`edit-lt-${lt.name.replace(/ /g, "-").toLowerCase()}`} onClick={() => setEditLt(lt)} className="text-[#5B665F] hover:text-[#17936A]"><Pencil size={15} /></button>
                      <button data-testid={`delete-lt-${lt.name.replace(/ /g, "-").toLowerCase()}`} onClick={() => ltDelMut.mutate(lt.id)} className="text-[#5B665F] hover:text-[#D14343]"><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "roles" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="admin-roles">
          {(meta?.roles || []).map((r) => (
            <div key={r.role} className="sg-card p-5">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-[14.5px]">{r.label}</div>
                <span className="sg-pill" style={{ background: "#E3F3EC", color: "#127A56" }}>scope: {r.scope}</span>
              </div>
              <div className="text-[12.5px] text-[#5B665F] mt-2">{r.description}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "workflows" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="admin-workflows">
          {workflows.map((wf) => (
            <div key={wf.key} className="sg-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 font-extrabold text-[14.5px]"><GitBranch size={16} className="text-[#17936A]" />{wf.name}</div>
                <button data-testid={`edit-workflow-${wf.key}`} onClick={() => setEditWf(JSON.parse(JSON.stringify(wf)))} className="text-[12.5px] font-bold text-[#17936A] flex items-center gap-1"><Pencil size={13} /> Edit</button>
              </div>
              {wf.steps.map((s, i) => (
                <div key={i} className="flex items-start gap-3 pb-4 relative">
                  {i < wf.steps.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-[#E6EBE6]" />}
                  <span className="w-[23px] h-[23px] rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0" style={{ background: "#17936A" }}>{i + 1}</span>
                  <div>
                    <div className="text-[13px] font-bold">{s.label || ROLE_LABELS[s.role]}</div>
                    <div className="text-[11px] text-[#9BA6A0]">Resolver: {ROLE_LABELS[s.role]} · SLA {s.sla_hours}h</div>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === "rates" && <StatutoryRates />}

      {tab === "audit" && (
        <div className="sg-card overflow-hidden" data-testid="admin-audit-log">
          <div className="p-4 flex items-center gap-2 border-b border-[#EEF3EE] font-bold text-[15px]"><ScrollText size={16} className="text-[#17936A]" /> Audit Log</div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-[#9BA6A0] font-bold border-b border-[#EEF3EE]">
                <th className="px-5 py-3">WHEN</th><th className="px-4 py-3">ACTOR</th><th className="px-4 py-3">ACTION</th><th className="px-4 py-3">DETAIL</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-[#F5F8F5] last:border-0">
                  <td className="px-5 py-2.5 text-[#9BA6A0] font-semibold whitespace-nowrap">{fmtDate(l.created_at)}</td>
                  <td className="px-4 py-2.5 font-bold">{l.actor_name} <span className="text-[#9BA6A0] font-semibold">({ROLE_LABELS[l.actor_role]})</span></td>
                  <td className="px-4 py-2.5"><span className="sg-pill" style={{ background: "#EEF1EE", color: "#5B665F" }}>{l.action}</span></td>
                  <td className="px-4 py-2.5 text-[#5B665F]">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {logs.length === 0 && <div className="text-center py-8 text-[13px] text-[#9BA6A0]">No audit entries yet.</div>}
        </div>
      )}

      {editLt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/30" onClick={() => setEditLt(null)} />
          <div className="relative w-full max-w-md sg-card p-6 shadow-2xl fade-up" data-testid="leave-type-modal">
            <button onClick={() => setEditLt(null)} className="absolute top-5 right-5 text-[#9BA6A0]"><X size={18} /></button>
            <div className="text-[16px] font-extrabold mb-4">{editLt.id ? "Edit" : "New"} Leave Type</div>
            <div className="space-y-3">
              <input data-testid="lt-name-input" className={inputCls} placeholder="Name" value={editLt.name} onChange={(e) => setEditLt({ ...editLt, name: e.target.value })} />
              <input data-testid="lt-days-input" type="number" className={inputCls} placeholder="Default days" value={editLt.default_days} onChange={(e) => setEditLt({ ...editLt, default_days: Number(e.target.value) })} />
              <input data-testid="lt-color-input" type="color" className="w-full h-10 rounded-xl border border-[#E6EBE6]" value={editLt.color} onChange={(e) => setEditLt({ ...editLt, color: e.target.value })} />
              <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={editLt.requires_document} onChange={(e) => setEditLt({ ...editLt, requires_document: e.target.checked })} /> Requires document</label>
              <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={editLt.carry_over} onChange={(e) => setEditLt({ ...editLt, carry_over: e.target.checked })} /> Carry over</label>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setEditLt(null)} className="px-4 py-2.5 rounded-full border border-[#E6EBE6] text-[13px] font-bold">Cancel</button>
              <button data-testid="save-lt-btn" onClick={() => ltMut.mutate(editLt)} disabled={!editLt.name} className="px-5 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50" style={{ background: "#17936A" }}>Save</button>
            </div>
          </div>
        </div>
      )}

      {editWf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/30" onClick={() => setEditWf(null)} />
          <div className="relative w-full max-w-lg sg-card p-6 shadow-2xl fade-up" data-testid="workflow-modal">
            <button onClick={() => setEditWf(null)} className="absolute top-5 right-5 text-[#9BA6A0]"><X size={18} /></button>
            <div className="text-[16px] font-extrabold mb-1">Workflow Builder</div>
            <input className={`${inputCls} mb-4`} value={editWf.name} onChange={(e) => setEditWf({ ...editWf, name: e.target.value })} data-testid="wf-name-input" />
            {editWf.steps.map((s, i) => (
              <div key={i} className="grid grid-cols-[auto_1fr_1fr_90px_auto] gap-2 items-center mb-2">
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold" style={{ background: "#17936A" }}>{i + 1}</span>
                <select data-testid={`wf-step-role-${i}`} className={inputCls} value={s.role} onChange={(e) => setEditWf({ ...editWf, steps: editWf.steps.map((x, j) => j === i ? { ...x, role: e.target.value } : x) })}>
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
                <input data-testid={`wf-step-label-${i}`} className={inputCls} placeholder="Step label" value={s.label} onChange={(e) => setEditWf({ ...editWf, steps: editWf.steps.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} />
                <input data-testid={`wf-step-sla-${i}`} type="number" className={inputCls} value={s.sla_hours} onChange={(e) => setEditWf({ ...editWf, steps: editWf.steps.map((x, j) => j === i ? { ...x, sla_hours: Number(e.target.value) } : x) })} />
                <button data-testid={`wf-step-remove-${i}`} onClick={() => setEditWf({ ...editWf, steps: editWf.steps.filter((_, j) => j !== i) })} className="text-[#9BA6A0] hover:text-[#D14343]"><Trash2 size={15} /></button>
              </div>
            ))}
            <button data-testid="wf-add-step" onClick={() => setEditWf({ ...editWf, steps: [...editWf.steps, { role: "HR", label: "", sla_hours: 24 }] })} className="flex items-center gap-1 text-[12.5px] font-bold text-[#17936A] mt-1"><Plus size={14} /> Add step</button>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setEditWf(null)} className="px-4 py-2.5 rounded-full border border-[#E6EBE6] text-[13px] font-bold">Cancel</button>
              <button data-testid="save-wf-btn" onClick={() => wfMut.mutate(editWf)} disabled={!editWf.steps.length} className="px-5 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50" style={{ background: "#17936A" }}>Save Workflow</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
