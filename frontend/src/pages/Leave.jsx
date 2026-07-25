import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Plus, Check, X, CircleDot, Printer } from "lucide-react";
import { printLeaveForm } from "../lib/printLeaveForm";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { Avatar, StatusPill, ProgressRing, fmtDate } from "../components/shared";

function StatCard({ label, value, color, testId }) {
  return (
    <div className="sg-card p-4" data-testid={testId}>
      <div className="text-[12px] font-semibold text-[#9BA6A0]">{label}</div>
      <div className="text-[24px] font-extrabold mt-0.5" style={{ color }}>{value}</div>
    </div>
  );
}

function ChainViz({ chain, currentStep }) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {chain.map((s, i) => {
        const color = s.status === "approved" ? "#17936A" : s.status === "rejected" ? "#D14343" : i + 1 === currentStep ? "#E9A23B" : "#C6CFC9";
        return (
          <div key={i} className="flex items-center gap-1">
            <span title={`${s.label}: ${s.status}`} className="w-5 h-5 rounded-full flex items-center justify-center text-white" style={{ background: color }}>
              {s.status === "approved" ? <Check size={11} /> : s.status === "rejected" ? <X size={11} /> : <CircleDot size={10} />}
            </span>
            {i < chain.length - 1 && <span className="w-4 h-px" style={{ background: "#C6CFC9" }} />}
          </div>
        );
      })}
    </div>
  );
}

export default function Leave() {
  const { user } = useUser();
  const qc = useQueryClient();
  const [tab, setTab] = useState("requested");
  const [detail, setDetail] = useState(null);

  const { data: stats } = useQuery({ queryKey: ["leave-stats", user.id], queryFn: async () => (await api.get("/leave/stats")).data });
  const { data: requests = [] } = useQuery({ queryKey: ["leave-requests", user.id], queryFn: async () => (await api.get("/leave/requests")).data });
  const { data: approvals = [] } = useQuery({ queryKey: ["leave-approvals", user.id], queryFn: async () => (await api.get("/leave/requests", { params: { tab: "approvals" } })).data });
  const { data: balances = [] } = useQuery({ queryKey: ["leave-balances", user.id], queryFn: async () => (await api.get("/leave/balances")).data, enabled: tab === "balances" });
  const { data: calendar } = useQuery({ queryKey: ["leave-calendar", user.id], queryFn: async () => (await api.get("/leave/calendar")).data, enabled: tab === "calendar" });

  const actMut = useMutation({
    mutationFn: async ({ id, action, comment }) => (await api.post(`/leave/requests/${id}/action`, { action, comment })).data,
    onSuccess: (_, v) => {
      toast.success(v.action === "approve" ? "Request approved" : "Request rejected");
      qc.invalidateQueries();
      setDetail(null);
    },
    onError: (e) => toast.error(e.response?.data?.detail || "Action failed"),
  });

  const approvalIds = new Set(approvals.map((a) => a.id));
  const tabs = [["requested", "Requested"], ["balances", "Balances"], ["calendar", "Calendar"]];

  const byEmployee = {};
  balances.forEach((b) => {
    byEmployee[b.employee_id] = byEmployee[b.employee_id] || { name: b.employee_name, office: b.office_name, dept: b.department_name, rows: [] };
    byEmployee[b.employee_id].rows.push(b);
  });

  return (
    <div className="space-y-5" data-testid="leave-page">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold">Leave Management</h1>
          <p className="text-[13px] text-[#9BA6A0] font-medium">Requests, balances and team calendar</p>
        </div>
        <Link to="/leave/apply" data-testid="leave-apply-btn" className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
          <Plus size={15} /> Apply for Leave
        </Link>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Pending" value={stats?.pending ?? "…"} color="#E9A23B" testId="leave-stat-pending" />
        <StatCard label="Approved" value={stats?.approved ?? "…"} color="#17936A" testId="leave-stat-approved" />
        <StatCard label="Rejected" value={stats?.rejected ?? "…"} color="#D14343" testId="leave-stat-rejected" />
        <StatCard label="On Leave Today" value={stats?.on_leave_today ?? "…"} color="#3B6FD1" testId="leave-stat-today" />
      </div>

      <div className="flex gap-1 bg-white rounded-full p-1 border border-[#E6EBE6] w-fit">
        {tabs.map(([k, l]) => (
          <button key={k} data-testid={`leave-tab-${k}`} onClick={() => setTab(k)}
            className={`px-5 py-2 rounded-full text-[13px] font-bold transition-colors ${tab === k ? "text-white" : "text-[#5B665F] hover:bg-[#F2F6F2]"}`}
            style={tab === k ? { background: "#17936A" } : {}}>{l}</button>
        ))}
      </div>

      {tab === "requested" && (
        <div className="sg-card overflow-hidden" data-testid="leave-requests-table">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-[#9BA6A0] font-bold border-b border-[#EEF3EE]">
                <th className="px-5 py-3">EMPLOYEE</th><th className="px-4 py-3">TYPE</th><th className="px-4 py-3">DATES</th><th className="px-4 py-3">DAYS</th><th className="px-4 py-3">WORKFLOW</th><th className="px-4 py-3">STATUS</th><th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} data-testid={`leave-request-row-${r.id}`} className="border-b border-[#F5F8F5] last:border-0 hover:bg-[#F7FAF7] cursor-pointer transition-colors" onClick={() => setDetail(r)}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.employee_name} size={32} color={r.leave_type_color} />
                      <div><div className="font-bold">{r.employee_name}</div><div className="text-[11.5px] text-[#9BA6A0]">{r.department_name} · {r.office_name}</div></div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><span className="sg-pill" style={{ background: `${r.leave_type_color}18`, color: r.leave_type_color }}>{r.leave_type_name}</span></td>
                  <td className="px-4 py-3 font-semibold">{fmtDate(r.start_date)} → {fmtDate(r.end_date)}</td>
                  <td className="px-4 py-3 font-bold">{r.days}</td>
                  <td className="px-4 py-3"><ChainViz chain={r.chain} currentStep={r.current_step} /></td>
                  <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                  <td className="px-4 py-3">
                    {approvalIds.has(r.id) && (
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button data-testid={`approve-btn-${r.id}`} onClick={() => actMut.mutate({ id: r.id, action: "approve", comment: "Approved" })} className="px-3 py-1.5 rounded-full text-white text-[11.5px] font-bold hover:opacity-90" style={{ background: "#17936A" }}>Approve</button>
                        <button data-testid={`reject-btn-${r.id}`} onClick={() => actMut.mutate({ id: r.id, action: "reject", comment: "Rejected" })} className="px-3 py-1.5 rounded-full text-[11.5px] font-bold border border-[#D14343] text-[#D14343] hover:bg-[#FBEAEA]">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {requests.length === 0 && <div className="text-center py-10 text-[13px] text-[#9BA6A0]" data-testid="leave-requests-empty">No leave requests in your scope.</div>}
        </div>
      )}

      {tab === "balances" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="leave-balances-grid">
          {Object.entries(byEmployee).map(([id, e]) => (
            <div key={id} className="sg-card p-5">
              <div className="font-bold text-[14px]">{e.name}</div>
              <div className="text-[11.5px] text-[#9BA6A0] mb-3">{e.dept} · {e.office}</div>
              <div className="flex gap-5 flex-wrap">
                {e.rows.filter((r) => ["Annual Leave", "Sick Leave", "Casual Leave"].includes(r.leave_type_name)).map((r) => {
                  const rem = r.entitled - r.used;
                  return (
                    <div key={r.id} className="flex flex-col items-center gap-1.5">
                      <ProgressRing pct={rem / r.entitled} size={66} stroke={6} color="#17936A">
                        <span className="text-[13px] font-extrabold">{rem}</span>
                      </ProgressRing>
                      <span className="text-[10.5px] font-bold text-[#5B665F]">{r.leave_type_name.replace(" Leave", "")}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {Object.keys(byEmployee).length === 0 && <div className="text-[13px] text-[#9BA6A0]">No balances visible.</div>}
        </div>
      )}

      {tab === "calendar" && calendar && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4" data-testid="leave-calendar-view">
          <div className="sg-card p-5 xl:col-span-2">
            <div className="font-bold text-[15px] mb-3">Upcoming & Active Leave</div>
            {calendar.leaves.filter((l) => l.status === "approved" || l.status === "pending").sort((a, b) => a.start_date.localeCompare(b.start_date)).map((l) => (
              <div key={l.id} className="flex items-center gap-3 py-2.5 border-b border-[#F2F6F2] last:border-0">
                <span className="w-2 h-8 rounded-full" style={{ background: l.leave_type_color }} />
                <div className="flex-1">
                  <div className="text-[13px] font-bold">{l.employee_name}</div>
                  <div className="text-[11.5px] text-[#9BA6A0]">{l.leave_type_name} · {fmtDate(l.start_date)} → {fmtDate(l.end_date)}</div>
                </div>
                <StatusPill status={l.status} />
              </div>
            ))}
          </div>
          <div className="sg-card p-5">
            <div className="font-bold text-[15px] mb-3">Public Holidays</div>
            {calendar.holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between py-2 border-b border-[#F2F6F2] last:border-0">
                <div>
                  <div className="text-[13px] font-bold">{h.name}</div>
                  <div className="text-[11px] text-[#9BA6A0]">{h.country === "GH" ? "Ghana" : "Nigeria"}</div>
                </div>
                <span className="text-[12px] font-bold text-[#17936A]">{fmtDate(h.date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setDetail(null)} />
          <div className="relative w-[460px] bg-white h-full shadow-2xl p-6 overflow-y-auto sg-scroll fade-up" data-testid="leave-detail-drawer">
            <button onClick={() => setDetail(null)} className="absolute top-5 right-5 text-[#9BA6A0]" data-testid="close-leave-drawer"><X size={18} /></button>
            <div className="text-[17px] font-extrabold">{detail.leave_type_name}</div>
            <div className="text-[13px] text-[#9BA6A0] font-semibold">{detail.employee_name} · {detail.staff_id}</div>
            <div className="mt-2 flex items-center gap-3">
              <StatusPill status={detail.status} />
              <button data-testid="print-leave-form-btn" onClick={() => printLeaveForm(detail)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6EBE6] text-[11.5px] font-bold text-[#5B665F] hover:border-[#17936A] hover:text-[#17936A] transition-colors">
                <Printer size={13} /> Print Form
              </button>
            </div>
            <div className="mt-5 space-y-2.5">
              {[["Period", `${fmtDate(detail.start_date)} → ${fmtDate(detail.end_date)}`], ["Days", detail.days], ["Reason", detail.reason || "—"], ["Contact", detail.contact_during_leave || "—"], ["Workflow", detail.workflow_name]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2 border-b border-[#F2F6F2]">
                  <span className="text-[12.5px] font-semibold text-[#9BA6A0]">{k}</span>
                  <span className="text-[13px] font-bold text-right">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-5">
              <div className="text-[13px] font-extrabold mb-2">Approval Route</div>
              {detail.chain.map((s, i) => (
                <div key={i} className="flex items-start gap-3 pb-4 relative">
                  {i < detail.chain.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-[#E6EBE6]" />}
                  <span className="w-[23px] h-[23px] rounded-full flex items-center justify-center text-white shrink-0 mt-0.5"
                    style={{ background: s.status === "approved" ? "#17936A" : s.status === "rejected" ? "#D14343" : i + 1 === detail.current_step ? "#E9A23B" : "#C6CFC9" }}>
                    {s.status === "approved" ? <Check size={12} /> : s.status === "rejected" ? <X size={12} /> : <span className="text-[10px] font-bold">{s.step}</span>}
                  </span>
                  <div>
                    <div className="text-[13px] font-bold">{s.label}</div>
                    <div className="text-[11.5px] text-[#9BA6A0]">
                      {s.status === "pending" ? (i + 1 === detail.current_step ? `Awaiting action · SLA ${s.sla_hours}h` : "Queued") : `${s.status === "approved" ? "Approved" : "Rejected"} by ${s.actor_name}${s.comment ? ` — "${s.comment}"` : ""}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {detail.handover?.length > 0 && (
              <div className="mt-3">
                <div className="text-[13px] font-extrabold mb-2">Handing-Over Notes</div>
                {detail.handover.map((h, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[#F7FAF7] border border-[#EEF3EE] mb-2">
                    <div className="text-[12.5px] font-bold">{h.task}</div>
                    <div className="text-[11.5px] text-[#5B665F]">To: {h.assignee_name || "—"} · {h.notes || "No notes"}</div>
                  </div>
                ))}
              </div>
            )}
            {approvalIds.has(detail.id) && (
              <div className="flex gap-2 mt-5">
                <button data-testid="drawer-approve-btn" onClick={() => actMut.mutate({ id: detail.id, action: "approve", comment: "Approved" })} className="flex-1 py-2.5 rounded-full text-white text-[13px] font-bold" style={{ background: "#17936A" }}>Approve</button>
                <button data-testid="drawer-reject-btn" onClick={() => actMut.mutate({ id: detail.id, action: "reject", comment: "Rejected" })} className="flex-1 py-2.5 rounded-full text-[13px] font-bold border border-[#D14343] text-[#D14343]">Reject</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
