import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Users, CalendarClock, Activity, Gauge, Megaphone, ArrowUpRight, Plus, X } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { Avatar, StatusPill, fmtDate } from "../components/shared";

const inputCls = "w-full px-3.5 py-2.5 rounded-xl border border-[#E6EBE6] bg-white text-[13px] outline-none focus:border-[#17936A] transition-colors";

function AnnouncementComposer({ onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: "", body: "", office_id: "" });
  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: async () => (await api.get("/meta")).data });
  const mut = useMutation({
    mutationFn: async () => (await api.post("/announcements", { ...form, office_id: form.office_id || null })).data,
    onSuccess: () => { toast.success("Announcement posted"); qc.invalidateQueries({ queryKey: ["dashboard"] }); onClose(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed to post"),
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-md sg-card p-6 shadow-2xl fade-up" data-testid="announcement-composer-modal">
        <button onClick={onClose} className="absolute top-5 right-5 text-[#9BA6A0]" data-testid="close-composer-btn"><X size={18} /></button>
        <div className="text-[16px] font-extrabold mb-4">New Announcement</div>
        <div className="space-y-3">
          <input data-testid="ann-title-input" className={inputCls} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea data-testid="ann-body-input" rows={4} className={inputCls} placeholder="Write your announcement…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <select data-testid="ann-office-select" className={inputCls} value={form.office_id} onChange={(e) => setForm({ ...form, office_id: e.target.value })}>
            <option value="">All offices (company-wide)</option>
            {(meta?.offices || []).map((o) => <option key={o.id} value={o.id}>{o.name} only</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className="px-4 py-2.5 rounded-full border border-[#E6EBE6] text-[13px] font-bold">Cancel</button>
          <button data-testid="post-announcement-btn" onClick={() => mut.mutate()} disabled={mut.isPending || !form.title || !form.body}
            className="px-5 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50" style={{ background: "#17936A" }}>
            {mut.isPending ? "Posting…" : "Post"}
          </button>
        </div>
      </div>
    </div>
  );
}

const DONUT_COLORS = ["#17936A", "#3B6FD1", "#E9A23B"];

function Kpi({ icon: Icon, label, value, sub, color, testId }) {
  return (
    <div className="sg-card p-5 fade-up" data-testid={testId}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[12.5px] font-semibold text-[#9BA6A0]">{label}</div>
          <div className="text-[28px] font-extrabold mt-1 leading-none">{value}</div>
          <div className="text-[11.5px] text-[#9BA6A0] mt-2">{sub}</div>
        </div>
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${color}18`, color }}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useUser();
  const [showComposer, setShowComposer] = useState(false);
  const { data } = useQuery({ queryKey: ["dashboard", user.id], queryFn: async () => (await api.get("/dashboard")).data });
  const { data: trend = [] } = useQuery({ queryKey: ["trend", user.id], queryFn: async () => (await api.get("/attendance/trend")).data });
  if (!data) return <div className="text-[#9BA6A0] font-semibold" data-testid="dashboard-loading">Loading dashboard…</div>;
  const k = data.kpis;
  return (
    <div className="space-y-6" data-testid="dashboard-page">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold">Good day, {user.first_name} 👋</h1>
          <p className="text-[13px] text-[#9BA6A0] font-medium">Here's what's happening across your scope today.</p>
        </div>
        <Link to="/leave/apply" data-testid="dashboard-apply-leave-btn" className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 transition-opacity hover:opacity-90" style={{ background: "#17936A" }}>
          Apply for Leave <ArrowUpRight size={15} />
        </Link>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi icon={Users} label="Total Workforce" value={k.workforce} sub="Employees in your scope" color="#17936A" testId="kpi-workforce" />
        <Kpi icon={CalendarClock} label="Pending Leave" value={k.pending_leave} sub="Awaiting approval" color="#E9A23B" testId="kpi-pending-leave" />
        <Kpi icon={Activity} label="Presence Rate" value={`${k.presence_rate}%`} sub="Checked in today" color="#3B6FD1" testId="kpi-presence" />
        <Kpi icon={Gauge} label="Aggregate KPI" value={`${k.aggregate_kpi}%`} sub="Org performance index" color="#127A56" testId="kpi-aggregate" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="sg-card p-5 xl:col-span-2" data-testid="attendance-chart-card">
          <div className="font-bold text-[15px] mb-1">Attendance Trend</div>
          <div className="text-[12px] text-[#9BA6A0] mb-4">On-time vs presence over the last 14 days</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#9BA6A0" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#9BA6A0" }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E6EBE6", fontSize: 12 }} />
                <Line type="monotone" dataKey="presence" stroke="#17936A" strokeWidth={2.5} dot={false} name="Presence %" />
                <Line type="monotone" dataKey="on_time" stroke="#3B6FD1" strokeWidth={2} dot={false} strokeDasharray="5 4" name="On-time %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="sg-card p-5" data-testid="workforce-donut-card">
          <div className="font-bold text-[15px] mb-1">Workforce by Office</div>
          <div className="text-[12px] text-[#9BA6A0] mb-2">Distribution across locations</div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.workforce_by_office} dataKey="value" nameKey="name" innerRadius={52} outerRadius={75} paddingAngle={3}>
                  {data.workforce_by_office.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i % 3]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E6EBE6", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-1">
            {data.workforce_by_office.map((o, i) => (
              <div key={o.name} className="flex items-center gap-2 text-[12.5px] font-semibold">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: DONUT_COLORS[i % 3] }} />
                {o.name}
                <span className="ml-auto text-[#9BA6A0]">{o.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="sg-card p-5 xl:col-span-2" data-testid="approvals-queue-card">
          <div className="flex items-center justify-between mb-3">
            <div className="font-bold text-[15px]">Approvals Queue</div>
            <Link to="/leave" className="text-[12.5px] font-bold text-[#17936A]" data-testid="approvals-view-all">View all</Link>
          </div>
          {data.approvals_queue.length === 0 ? (
            <div className="text-[13px] text-[#9BA6A0] py-8 text-center" data-testid="approvals-empty">Nothing waiting on you. All clear ✨</div>
          ) : data.approvals_queue.map((r) => (
            <div key={r.id} className="flex items-center gap-3 py-2.5 border-b border-[#F2F6F2] last:border-0">
              <Avatar name={r.employee_name} size={34} color={r.leave_type_color} />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold truncate">{r.employee_name}</div>
                <div className="text-[11.5px] text-[#9BA6A0]">{r.leave_type_name} · {r.days}d · {fmtDate(r.start_date)}</div>
              </div>
              <StatusPill status={r.status} />
            </div>
          ))}
        </div>
        <div className="sg-card p-5" data-testid="announcements-card">
          <div className="flex items-center gap-2 mb-3">
            <Megaphone size={16} className="text-[#17936A]" />
            <div className="font-bold text-[15px]">Announcements</div>
            {["HR", "GM", "CHIEF_HR", "MD"].includes(user.role) && (
              <button data-testid="compose-announcement-btn" onClick={() => setShowComposer(true)}
                className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-bold text-white hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
                <Plus size={12} /> New
              </button>
            )}
          </div>
          <div className="space-y-3">
            {data.announcements.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-[#F7FAF7] border border-[#EEF3EE]">
                <div className="text-[13px] font-bold">{a.title}</div>
                <div className="text-[11.5px] text-[#5B665F] mt-0.5 line-clamp-2">{a.body}</div>
                <div className="text-[10.5px] text-[#9BA6A0] mt-1.5 font-semibold">{a.author_name} · {fmtDate(a.created_at)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {showComposer && <AnnouncementComposer onClose={() => setShowComposer(false)} />}
    </div>
  );
}
