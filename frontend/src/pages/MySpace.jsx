import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarPlus, ReceiptText, Clock3 } from "lucide-react";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { Avatar, StatusPill, ProgressRing, fmtDate, fmtMoney, ROLE_LABELS } from "../components/shared";

export default function MySpace() {
  const { user } = useUser();
  const { data } = useQuery({ queryKey: ["myspace", user.id], queryFn: async () => (await api.get("/myspace")).data });
  if (!data) return <div className="text-[#9BA6A0] font-semibold" data-testid="myspace-loading">Loading…</div>;
  const p = data.profile;
  const mainBalances = data.balances.filter((b) => ["Annual Leave", "Sick Leave", "Casual Leave", "Study Leave"].includes(b.leave_type_name));

  return (
    <div className="space-y-5" data-testid="myspace-page">
      <div>
        <h1 className="text-[22px] font-extrabold">My Space</h1>
        <p className="text-[13px] text-[#9BA6A0] font-medium">Your profile, balances and requests</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="sg-card p-6" data-testid="myspace-profile-card">
          <div className="flex items-center gap-4">
            <Avatar name={p.name} color={p.avatar_color} size={68} />
            <div>
              <div className="text-[18px] font-extrabold">{p.name}</div>
              <div className="text-[13px] text-[#9BA6A0] font-semibold">{p.job_title}</div>
              <div className="mt-1.5"><StatusPill status={p.status} /></div>
            </div>
          </div>
          <div className="mt-5 space-y-2">
            {[["Staff ID", p.staff_id], ["Email", p.email], ["Phone", p.phone], ["Office", p.office_name], ["Department", p.department_name], ["System Role", ROLE_LABELS[p.role]], ["Hire Date", fmtDate(p.hire_date)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-1.5 border-b border-[#F2F6F2] last:border-0">
                <span className="text-[12px] font-semibold text-[#9BA6A0]">{k}</span>
                <span className="text-[12.5px] font-bold text-right truncate">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-2 space-y-4">
          <div className="sg-card p-5" data-testid="myspace-balances-card">
            <div className="font-bold text-[15px] mb-4">Leave Balances — {new Date().getFullYear()}</div>
            <div className="flex gap-8 flex-wrap">
              {mainBalances.map((b) => {
                const rem = b.entitled - b.used;
                return (
                  <div key={b.id} className="flex flex-col items-center gap-2" data-testid={`balance-ring-${b.leave_type_name.replace(/ /g, "-").toLowerCase()}`}>
                    <ProgressRing pct={rem / b.entitled} size={86} stroke={8} color="#17936A">
                      <div className="text-center"><div className="text-[17px] font-extrabold leading-none">{rem}</div><div className="text-[9px] font-bold text-[#9BA6A0]">of {b.entitled}</div></div>
                    </ProgressRing>
                    <span className="text-[11.5px] font-bold text-[#5B665F]">{b.leave_type_name.replace(" Leave", "")}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="myspace-quick-actions">
            <Link to="/leave/apply" data-testid="quick-apply-leave" className="sg-card p-4 flex items-center gap-3 hover:border-[#17936A] transition-colors">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#E3F3EC", color: "#127A56" }}><CalendarPlus size={18} /></div>
              <div><div className="text-[13px] font-extrabold">Apply for Leave</div><div className="text-[11px] text-[#9BA6A0]">Digitized Sambus form</div></div>
            </Link>
            <Link to="/payroll" data-testid="quick-view-payslip" className="sg-card p-4 flex items-center gap-3 hover:border-[#17936A] transition-colors">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#E8EEFA", color: "#3B6FD1" }}><ReceiptText size={18} /></div>
              <div><div className="text-[13px] font-extrabold">View Payslip</div><div className="text-[11px] text-[#9BA6A0]">{data.payslips[0] ? `${data.payslips[0].period} · ${fmtMoney(data.payslips[0].net, data.payslips[0].currency)}` : "No payslips yet"}</div></div>
            </Link>
            <Link to="/attendance" data-testid="quick-attendance" className="sg-card p-4 flex items-center gap-3 hover:border-[#17936A] transition-colors">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#FDF3E3", color: "#B97A1C" }}><Clock3 size={18} /></div>
              <div><div className="text-[13px] font-extrabold">Attendance</div><div className="text-[11px] text-[#9BA6A0]">{data.today_attendance?.check_in ? `In at ${data.today_attendance.check_in}` : "Not checked in today"}</div></div>
            </Link>
          </div>

          <div className="sg-card p-5" data-testid="myspace-recent-requests">
            <div className="font-bold text-[15px] mb-3">Recent Requests</div>
            {data.recent_requests.length === 0 ? (
              <div className="text-[13px] text-[#9BA6A0] py-6 text-center">No requests yet. Apply for leave to get started.</div>
            ) : data.recent_requests.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-2.5 border-b border-[#F2F6F2] last:border-0">
                <span className="w-2 h-8 rounded-full" style={{ background: r.leave_type_color }} />
                <div className="flex-1">
                  <div className="text-[13px] font-bold">{r.leave_type_name} · {r.days}d</div>
                  <div className="text-[11.5px] text-[#9BA6A0]">{fmtDate(r.start_date)} → {fmtDate(r.end_date)}</div>
                </div>
                <StatusPill status={r.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
