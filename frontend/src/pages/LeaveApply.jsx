import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { ProgressRing } from "../components/shared";

const inputCls = "w-full px-3.5 py-2.5 rounded-xl border border-[#E6EBE6] bg-white text-[13px] outline-none focus:border-[#17936A] transition-colors";

export default function LeaveApply() {
  const { user } = useUser();
  const nav = useNavigate();
  const qc = useQueryClient();

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: async () => (await api.get("/meta")).data });
  const { data: myspace } = useQuery({ queryKey: ["myspace", user.id], queryFn: async () => (await api.get("/myspace")).data });
  const { data: workflows = [] } = useQuery({ queryKey: ["workflows", user.id], queryFn: async () => (await api.get("/admin/workflows")).data });

  const [form, setForm] = useState({ leave_type_id: "", start_date: "", end_date: "", reason: "", contact_during_leave: "" });
  const [handover, setHandover] = useState([{ task: "", assignee_name: "", notes: "" }]);

  const days = useMemo(() => {
    if (!form.start_date || !form.end_date) return 0;
    const d = Math.round((new Date(form.end_date) - new Date(form.start_date)) / 86400000) + 1;
    return d > 0 ? d : 0;
  }, [form.start_date, form.end_date]);

  const selectedType = (meta?.leave_types || []).find((t) => t.id === form.leave_type_id);
  const balance = (myspace?.balances || []).find((b) => b.leave_type_id === form.leave_type_id);
  const remaining = balance ? balance.entitled - balance.used : selectedType?.default_days || 0;

  const wfKey = ["HOD", "GM"].includes(user.role) ? "manager_leave" : "standard_leave";
  const wf = workflows.find((w) => w.key === wfKey);
  const route = (wf?.steps || []).filter((s) => s.role !== user.role);

  const submitMut = useMutation({
    mutationFn: async (is_draft) => (await api.post("/leave/requests", {
      ...form, days, is_draft,
      handover: handover.filter((h) => h.task).map((h) => ({ ...h, assignee_id: "" })),
    })).data,
    onSuccess: (_, is_draft) => {
      toast.success(is_draft ? "Draft saved" : "Leave request submitted");
      qc.invalidateQueries();
      nav(is_draft ? "/myspace" : "/leave");
    },
    onError: (e) => toast.error(e.response?.data?.detail || "Submission failed"),
  });

  const valid = form.leave_type_id && form.start_date && form.end_date && days > 0;

  return (
    <div className="max-w-5xl space-y-5" data-testid="leave-apply-page">
      <button onClick={() => nav(-1)} className="flex items-center gap-1.5 text-[13px] font-bold text-[#5B665F] hover:text-[#17936A] transition-colors" data-testid="back-btn"><ArrowLeft size={15} /> Back</button>
      <div>
        <h1 className="text-[22px] font-extrabold">Leave Application Form</h1>
        <p className="text-[13px] text-[#9BA6A0] font-medium">Sambus Geospatial — Digitized Leave & Handing-Over Form</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <div className="sg-card p-5">
            <div className="font-bold text-[15px] mb-4">Applicant Details</div>
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              {[["Name", user.name], ["Staff ID", user.staff_id], ["Department", user.department_name], ["Office", user.office_name]].map(([k, v]) => (
                <div key={k} className="px-3.5 py-2.5 rounded-xl bg-[#F7FAF7] border border-[#EEF3EE]">
                  <div className="text-[11px] font-bold text-[#9BA6A0]">{k}</div>
                  <div className="font-bold">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="sg-card p-5">
            <div className="font-bold text-[15px] mb-4">Leave Details</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-[12px] font-bold text-[#5B665F] block mb-1">Leave Type</label>
                <select data-testid="leave-type-select" className={inputCls} value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}>
                  <option value="">Select leave type…</option>
                  {(meta?.leave_types || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.default_days}d/yr)</option>)}
                </select>
              </div>
              <div>
                <label className="text-[12px] font-bold text-[#5B665F] block mb-1">Start Date</label>
                <input data-testid="leave-start-date" type="date" className={inputCls} value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </div>
              <div>
                <label className="text-[12px] font-bold text-[#5B665F] block mb-1">End Date</label>
                <input data-testid="leave-end-date" type="date" className={inputCls} value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-[12px] font-bold text-[#5B665F] block mb-1">Reason</label>
                <textarea data-testid="leave-reason" rows={2} className={inputCls} placeholder="Reason for leave…" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-[12px] font-bold text-[#5B665F] block mb-1">Contact During Leave</label>
                <input data-testid="leave-contact" className={inputCls} placeholder="Phone / email while away" value={form.contact_during_leave} onChange={(e) => setForm({ ...form, contact_during_leave: e.target.value })} />
              </div>
            </div>
          </div>

          <div className="sg-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="font-bold text-[15px]">Handing-Over Notes</div>
              <button data-testid="add-handover-row" onClick={() => setHandover([...handover, { task: "", assignee_name: "", notes: "" }])} className="flex items-center gap-1 text-[12.5px] font-bold text-[#17936A]"><Plus size={14} /> Add task</button>
            </div>
            {handover.map((h, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 mb-2 items-center">
                <input data-testid={`handover-task-${i}`} className={inputCls} placeholder="Task / responsibility" value={h.task} onChange={(e) => setHandover(handover.map((x, j) => j === i ? { ...x, task: e.target.value } : x))} />
                <input data-testid={`handover-assignee-${i}`} className={inputCls} placeholder="Hand over to" value={h.assignee_name} onChange={(e) => setHandover(handover.map((x, j) => j === i ? { ...x, assignee_name: e.target.value } : x))} />
                <input data-testid={`handover-notes-${i}`} className={inputCls} placeholder="Notes" value={h.notes} onChange={(e) => setHandover(handover.map((x, j) => j === i ? { ...x, notes: e.target.value } : x))} />
                <button data-testid={`handover-remove-${i}`} onClick={() => setHandover(handover.filter((_, j) => j !== i))} className="text-[#9BA6A0] hover:text-[#D14343] transition-colors p-1"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 justify-end">
            <button data-testid="save-draft-btn" disabled={!valid || submitMut.isPending} onClick={() => submitMut.mutate(true)} className="px-5 py-2.5 rounded-full border border-[#E6EBE6] bg-white text-[13px] font-bold disabled:opacity-50 hover:border-[#17936A] transition-colors">Save Draft</button>
            <button data-testid="submit-leave-btn" disabled={!valid || submitMut.isPending} onClick={() => submitMut.mutate(false)} className="px-6 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
              {submitMut.isPending ? "Submitting…" : "Submit Application"}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="sg-card p-5 flex flex-col items-center" data-testid="balance-ring-card">
            <div className="font-bold text-[14px] self-start mb-3">{selectedType ? selectedType.name : "Annual"} Balance</div>
            <ProgressRing pct={selectedType ? remaining / (balance?.entitled || selectedType.default_days) : (myspace?.balances?.[0] ? (myspace.balances[0].entitled - myspace.balances[0].used) / myspace.balances[0].entitled : 0)} size={120} stroke={11} color={selectedType?.color || "#17936A"}>
              <div className="text-center">
                <div className="text-[24px] font-extrabold leading-none">{selectedType ? remaining : (myspace?.balances?.[0] ? myspace.balances[0].entitled - myspace.balances[0].used : "—")}</div>
                <div className="text-[10px] font-bold text-[#9BA6A0]">DAYS LEFT</div>
              </div>
            </ProgressRing>
            {days > 0 && (
              <div className={`mt-3 text-[12.5px] font-bold ${days > remaining && selectedType ? "text-[#D14343]" : "text-[#17936A]"}`} data-testid="requested-days-label">
                Requesting {days} day{days > 1 ? "s" : ""}{selectedType && days > remaining ? " — exceeds balance!" : ""}
              </div>
            )}
          </div>

          <div className="sg-card p-5" data-testid="approval-route-card">
            <div className="font-bold text-[14px] mb-3">Approval Route</div>
            {route.map((s, i) => (
              <div key={i} className="flex items-start gap-3 pb-4 relative">
                {i < route.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-[#E6EBE6]" />}
                <span className="w-[23px] h-[23px] rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0" style={{ background: "#17936A" }}>{i + 1}</span>
                <div>
                  <div className="text-[13px] font-bold">{s.label}</div>
                  <div className="text-[11px] text-[#9BA6A0]">SLA: {s.sla_hours}h</div>
                </div>
              </div>
            ))}
            <div className="text-[11px] text-[#9BA6A0] font-semibold mt-1">Workflow: {wf?.name || "…"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
