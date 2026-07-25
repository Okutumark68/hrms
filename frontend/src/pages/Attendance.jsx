import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { LogIn, LogOut } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { Avatar, StatusPill } from "../components/shared";

export default function Attendance() {
  const { user } = useUser();
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const lastWorkday = (() => { const d = new Date(); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
  const [day, setDay] = useState(lastWorkday);
  const [office, setOffice] = useState("");
  const [status, setStatus] = useState("");

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: async () => (await api.get("/meta")).data });
  const { data: records = [] } = useQuery({
    queryKey: ["attendance", user.id, day, office, status],
    queryFn: async () => (await api.get("/attendance", { params: { day, office, status } })).data,
  });
  const { data: trend = [] } = useQuery({ queryKey: ["trend", user.id], queryFn: async () => (await api.get("/attendance/trend")).data });

  const myToday = records.find((r) => r.employee_id === user.id && r.date === today);

  const checkMut = useMutation({
    mutationFn: async (type) => (await api.post(`/attendance/${type}`)).data,
    onSuccess: (_, type) => { toast.success(type === "check-in" ? "Checked in" : "Checked out"); qc.invalidateQueries({ queryKey: ["attendance"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const counts = { present: 0, late: 0, remote: 0, absent: 0 };
  records.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });

  return (
    <div className="space-y-5" data-testid="attendance-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold">Attendance</h1>
          <p className="text-[13px] text-[#9BA6A0] font-medium">Daily logs and punctuality across your scope</p>
        </div>
        <div className="flex gap-2">
          <button data-testid="check-in-btn" onClick={() => checkMut.mutate("check-in")} disabled={!!myToday?.check_in && day === today}
            className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-50 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
            <LogIn size={14} /> {myToday?.check_in ? `In at ${myToday.check_in}` : "Check In"}
          </button>
          <button data-testid="check-out-btn" onClick={() => checkMut.mutate("check-out")} disabled={!myToday?.check_in || !!myToday?.check_out}
            className="px-4 py-2.5 rounded-full border border-[#E6EBE6] bg-white text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-50 hover:border-[#17936A] transition-colors">
            <LogOut size={14} /> {myToday?.check_out ? `Out at ${myToday.check_out}` : "Check Out"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[["Present", counts.present, "#17936A"], ["Late", counts.late, "#E9A23B"], ["Remote", counts.remote, "#3B6FD1"], ["Absent", counts.absent, "#D14343"]].map(([l, v, c]) => (
          <div key={l} className="sg-card p-4" data-testid={`attendance-stat-${l.toLowerCase()}`}>
            <div className="text-[12px] font-semibold text-[#9BA6A0]">{l}</div>
            <div className="text-[24px] font-extrabold mt-0.5" style={{ color: c }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="sg-card p-5" data-testid="ontime-chart-card">
        <div className="font-bold text-[15px] mb-1">On-time %</div>
        <div className="text-[12px] text-[#9BA6A0] mb-4">Last 14 days</div>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="onTimeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#17936A" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#17936A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#9BA6A0" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9BA6A0" }} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E6EBE6", fontSize: 12 }} />
              <Area type="monotone" dataKey="on_time" stroke="#17936A" strokeWidth={2.5} fill="url(#onTimeGrad)" name="On-time %" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="sg-card overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 items-center border-b border-[#EEF3EE]">
          <div className="font-bold text-[15px] mr-auto">Daily Log</div>
          <input data-testid="attendance-date-filter" type="date" value={day} onChange={(e) => setDay(e.target.value)} className="px-3 py-2 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white" />
          <select data-testid="attendance-office-filter" value={office} onChange={(e) => setOffice(e.target.value)} className="px-3 py-2 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white">
            <option value="">All Offices</option>
            {(meta?.offices || []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <select data-testid="attendance-status-filter" value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white">
            <option value="">All Statuses</option>
            {["present", "late", "remote", "absent"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </select>
        </div>
        <table className="w-full text-[13px]" data-testid="attendance-table">
          <thead>
            <tr className="text-left text-[11.5px] text-[#9BA6A0] font-bold border-b border-[#EEF3EE]">
              <th className="px-5 py-3">EMPLOYEE</th><th className="px-4 py-3">OFFICE</th><th className="px-4 py-3">CHECK IN</th><th className="px-4 py-3">CHECK OUT</th><th className="px-4 py-3">HOURS</th><th className="px-4 py-3">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} className="border-b border-[#F5F8F5] last:border-0 hover:bg-[#F7FAF7] transition-colors">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.employee_name} size={32} />
                    <div><div className="font-bold">{r.employee_name}</div><div className="text-[11.5px] text-[#9BA6A0]">{r.department_name}</div></div>
                  </div>
                </td>
                <td className="px-4 py-3">{r.office_name}</td>
                <td className="px-4 py-3 font-semibold">{r.check_in || "—"}</td>
                <td className="px-4 py-3 font-semibold">{r.check_out || "—"}</td>
                <td className="px-4 py-3 font-bold">{r.hours ? `${r.hours}h` : "—"}</td>
                <td className="px-4 py-3"><StatusPill status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {records.length === 0 && <div className="text-center py-10 text-[13px] text-[#9BA6A0]" data-testid="attendance-empty">No records for this day.</div>}
      </div>
    </div>
  );
}
