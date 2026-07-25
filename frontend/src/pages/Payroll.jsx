import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Play, X } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { StatusPill, fmtMoney, fmtDate } from "../components/shared";

export default function Payroll() {
  const { user } = useUser();
  const qc = useQueryClient();
  const [selectedRun, setSelectedRun] = useState(null);
  const [slipDetail, setSlipDetail] = useState(null);
  const canRun = ["HR", "CHIEF_HR"].includes(user.role);

  const { data: runs = [], error } = useQuery({
    queryKey: ["payroll-runs", user.id],
    queryFn: async () => (await api.get("/payroll/runs")).data,
    retry: false,
  });
  const { data: slips = [] } = useQuery({
    queryKey: ["payslips", user.id, selectedRun?.id],
    queryFn: async () => (await api.get("/payroll/payslips", { params: selectedRun ? { run_id: selectedRun.id } : {} })).data,
  });

  const runMut = useMutation({
    mutationFn: async (country) => (await api.post("/payroll/run", { country, period: new Date().toISOString().slice(0, 7) })).data,
    onSuccess: (r) => { toast.success(`Payroll run completed — ${r.employee_count} payslips`); qc.invalidateQueries(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Run failed"),
  });

  const downloadBankFile = async (runId) => {
    const res = await api.get(`/payroll/bank-file/${runId}`, { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(res.data);
    a.download = `bank_file_${runId.slice(0, 8)}.csv`;
    a.click();
    toast.success("Bank file exported");
  };

  if (error) {
    return (
      <div className="sg-card p-10 text-center" data-testid="payroll-no-access">
        <div className="text-[16px] font-extrabold">Payroll access restricted</div>
        <div className="text-[13px] text-[#9BA6A0] mt-1">Your role doesn't have payroll visibility. Check My Space for your own payslips.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="payroll-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold">Payroll</h1>
          <p className="text-[13px] text-[#9BA6A0] font-medium">Country runs, payslips and bank file exports</p>
        </div>
        {canRun && (
          <div className="flex gap-2">
            <button data-testid="run-payroll-gh-btn" onClick={() => runMut.mutate("GH")} disabled={runMut.isPending} className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-50 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}>
              <Play size={13} /> Run Payroll — Ghana
            </button>
            <button data-testid="run-payroll-ng-btn" onClick={() => runMut.mutate("NG")} disabled={runMut.isPending} className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-50 hover:opacity-90 transition-opacity" style={{ background: "#127A56" }}>
              <Play size={13} /> Run Payroll — Nigeria
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="payroll-runs-grid">
        {runs.map((r) => (
          <div key={r.id} className={`sg-card p-5 cursor-pointer transition-colors ${selectedRun?.id === r.id ? "border-[#17936A]" : "hover:border-[#17936A]"}`}
            onClick={() => setSelectedRun(selectedRun?.id === r.id ? null : r)} data-testid={`payroll-run-card-${r.country}-${r.period}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="font-extrabold text-[15px]">{r.country === "GH" ? "🇬🇭 Ghana" : "🇳🇬 Nigeria"} — {r.period}</div>
                <div className="text-[12px] text-[#9BA6A0] font-semibold mt-0.5">{r.employee_count} employees · Run by {r.run_by} · {fmtDate(r.created_at)}</div>
              </div>
              <StatusPill status={r.status} />
            </div>
            <div className="flex items-end justify-between mt-4">
              <div>
                <div className="text-[11px] font-bold text-[#9BA6A0]">TOTAL NET</div>
                <div className="text-[22px] font-extrabold" style={{ color: "#127A56" }}>{fmtMoney(r.total_net, r.currency)}</div>
              </div>
              {canRun && (
                <button data-testid={`bank-file-btn-${r.country}-${r.period}`} onClick={(e) => { e.stopPropagation(); downloadBankFile(r.id); }}
                  className="px-3.5 py-2 rounded-full border border-[#E6EBE6] text-[12.5px] font-bold flex items-center gap-1.5 hover:border-[#17936A] transition-colors">
                  <Download size={13} /> Bank File
                </button>
              )}
            </div>
          </div>
        ))}
        {runs.length === 0 && <div className="sg-card p-8 text-center text-[13px] text-[#9BA6A0] xl:col-span-2">No payroll runs yet.</div>}
      </div>

      <div className="sg-card overflow-hidden">
        <div className="p-4 border-b border-[#EEF3EE] font-bold text-[15px]">
          Payslips {selectedRun ? `— ${selectedRun.country} ${selectedRun.period}` : "(all visible)"}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 p-4" data-testid="payslips-grid">
          {slips.map((s) => (
            <div key={s.id} className="rounded-2xl border border-[#EEF3EE] bg-[#FBFDFB] p-4 cursor-pointer hover:border-[#17936A] transition-colors" onClick={() => setSlipDetail(s)} data-testid={`payslip-card-${s.staff_id}`}>
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-[13.5px]">{s.employee_name}</div>
                  <div className="text-[11px] text-[#9BA6A0] font-semibold">{s.staff_id} · {s.office_name} · {s.period}</div>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#E3F3EC", color: "#127A56" }}>{s.currency}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div><div className="text-[10px] font-bold text-[#9BA6A0]">GROSS</div><div className="text-[13px] font-extrabold">{fmtMoney(s.gross, s.currency)}</div></div>
                <div><div className="text-[10px] font-bold text-[#9BA6A0]">DEDUCTIONS</div><div className="text-[13px] font-extrabold text-[#D14343]">-{fmtMoney(s.total_deductions, s.currency)}</div></div>
                <div><div className="text-[10px] font-bold text-[#9BA6A0]">NET</div><div className="text-[13px] font-extrabold text-[#127A56]">{fmtMoney(s.net, s.currency)}</div></div>
              </div>
            </div>
          ))}
          {slips.length === 0 && <div className="text-[13px] text-[#9BA6A0] py-6 text-center xl:col-span-3" data-testid="payslips-empty">No payslips visible.</div>}
        </div>
      </div>

      {slipDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/30" onClick={() => setSlipDetail(null)} />
          <div className="relative w-full max-w-md sg-card p-6 shadow-2xl fade-up" data-testid="payslip-detail-modal">
            <button onClick={() => setSlipDetail(null)} className="absolute top-5 right-5 text-[#9BA6A0]" data-testid="close-payslip-modal"><X size={18} /></button>
            <div className="text-[16px] font-extrabold">{slipDetail.employee_name}</div>
            <div className="text-[12px] text-[#9BA6A0] font-semibold">{slipDetail.staff_id} · {slipDetail.period} · {slipDetail.bank_name} {slipDetail.bank_account}</div>
            <div className="mt-4">
              <div className="text-[12px] font-extrabold text-[#127A56] mb-1.5">EARNINGS</div>
              {slipDetail.earnings.map((e) => (
                <div key={e.name} className="flex justify-between py-1.5 border-b border-[#F2F6F2] text-[13px]"><span className="font-semibold text-[#5B665F]">{e.name}</span><span className="font-bold">{fmtMoney(e.amount, slipDetail.currency)}</span></div>
              ))}
              <div className="text-[12px] font-extrabold text-[#D14343] mt-4 mb-1.5">DEDUCTIONS</div>
              {slipDetail.deductions.map((d) => (
                <div key={d.name} className="flex justify-between py-1.5 border-b border-[#F2F6F2] text-[13px]"><span className="font-semibold text-[#5B665F]">{d.name}</span><span className="font-bold text-[#D14343]">-{fmtMoney(d.amount, slipDetail.currency)}</span></div>
              ))}
              <div className="flex justify-between mt-4 p-3.5 rounded-xl" style={{ background: "#E3F3EC" }}>
                <span className="font-extrabold text-[14px]">Net Pay</span>
                <span className="font-extrabold text-[16px]" style={{ color: "#127A56" }}>{fmtMoney(slipDetail.net, slipDetail.currency)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
