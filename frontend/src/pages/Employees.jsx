import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Plus, Download, X } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { useUser } from "../context/UserContext";
import { Avatar, StatusPill, ROLE_LABELS, fmtDate } from "../components/shared";

const inputCls = "w-full px-3.5 py-2.5 rounded-xl border border-[#E6EBE6] bg-white text-[13px] outline-none focus:border-[#17936A] transition-colors";

export default function Employees() {
  const { user } = useUser();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [office, setOffice] = useState("");
  const [dept, setDept] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: async () => (await api.get("/meta")).data });
  const { data } = useQuery({
    queryKey: ["employees", user.id, search, office, dept, status],
    queryFn: async () => (await api.get("/employees", { params: { search, office, department: dept, status } })).data,
  });

  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", office_id: "", department_id: "", job_title: "", salary_basic: 3000 });
  const addMut = useMutation({
    mutationFn: async () => (await api.post("/employees", form)).data,
    onSuccess: () => { toast.success("Employee added"); setShowAdd(false); qc.invalidateQueries({ queryKey: ["employees"] }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed to add employee"),
  });

  const exportCsv = () => {
    const rows = [["Staff ID", "Name", "Email", "Office", "Department", "Job Title", "Status"], ...(data?.items || []).map((e) => [e.staff_id, e.name, e.email, e.office_name, e.department_name, e.job_title, e.status])];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "employees.csv";
    a.click();
  };

  const canAdd = ["HR", "CHIEF_HR"].includes(user.role);
  const depts = (meta?.departments || []).filter((d) => !office || d.office_id === office);

  return (
    <div className="space-y-5" data-testid="employees-page">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold">Employee Directory</h1>
          <p className="text-[13px] text-[#9BA6A0] font-medium">{data?.total ?? "…"} people visible in your scope</p>
        </div>
        <div className="flex gap-2">
          <button data-testid="export-employees-btn" onClick={exportCsv} className="px-4 py-2.5 rounded-full border border-[#E6EBE6] bg-white text-[13px] font-bold flex items-center gap-1.5 hover:border-[#17936A] transition-colors"><Download size={14} /> Export</button>
          {canAdd && <button data-testid="add-employee-btn" onClick={() => setShowAdd(true)} className="px-4 py-2.5 rounded-full text-white text-[13px] font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity" style={{ background: "#17936A" }}><Plus size={15} /> Add Employee</button>}
        </div>
      </div>

      <div className="sg-card p-4 flex flex-wrap gap-3 items-center">
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#F2F6F2] border border-[#E6EBE6] flex-1 min-w-[200px]">
          <Search size={15} className="text-[#9BA6A0]" />
          <input data-testid="employee-search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, staff ID…" className="bg-transparent outline-none text-[13px] w-full" />
        </div>
        <select data-testid="employee-office-filter" value={office} onChange={(e) => { setOffice(e.target.value); setDept(""); }} className="px-3 py-2.5 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white">
          <option value="">All Offices</option>
          {(meta?.offices || []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select data-testid="employee-dept-filter" value={dept} onChange={(e) => setDept(e.target.value)} className="px-3 py-2.5 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white">
          <option value="">All Departments</option>
          {depts.map((d) => <option key={d.id} value={d.id}>{d.name}{!office ? ` — ${d.office_name}` : ""}</option>)}
        </select>
        <select data-testid="employee-status-filter" value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2.5 rounded-xl border border-[#E6EBE6] text-[13px] font-semibold bg-white">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="probation">Probation</option>
          <option value="on_leave">On Leave</option>
        </select>
      </div>

      <div className="sg-card overflow-hidden">
        <table className="w-full text-[13px]" data-testid="employees-table">
          <thead>
            <tr className="text-left text-[11.5px] text-[#9BA6A0] font-bold tracking-wide border-b border-[#EEF3EE]">
              <th className="px-5 py-3">EMPLOYEE</th><th className="px-4 py-3">STAFF ID</th><th className="px-4 py-3">OFFICE</th><th className="px-4 py-3">DEPARTMENT</th><th className="px-4 py-3">ROLE</th><th className="px-4 py-3">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items || []).map((e) => (
              <tr key={e.id} data-testid={`employee-row-${e.staff_id}`} onClick={() => setSelected(e)} className="border-b border-[#F5F8F5] last:border-0 hover:bg-[#F7FAF7] cursor-pointer transition-colors">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={e.name} color={e.avatar_color} size={34} />
                    <div><div className="font-bold">{e.name}</div><div className="text-[11.5px] text-[#9BA6A0]">{e.email}</div></div>
                  </div>
                </td>
                <td className="px-4 py-3 font-semibold text-[#5B665F]">{e.staff_id}</td>
                <td className="px-4 py-3">{e.office_name}</td>
                <td className="px-4 py-3">{e.department_name}</td>
                <td className="px-4 py-3">{ROLE_LABELS[e.role]}</td>
                <td className="px-4 py-3"><StatusPill status={e.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.items?.length === 0 && <div className="text-center py-10 text-[13px] text-[#9BA6A0]" data-testid="employees-empty">No employees match your filters.</div>}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setSelected(null)} />
          <div className="relative w-[420px] bg-white h-full shadow-2xl p-6 overflow-y-auto sg-scroll fade-up" data-testid="employee-detail-drawer">
            <button data-testid="close-drawer-btn" onClick={() => setSelected(null)} className="absolute top-5 right-5 text-[#9BA6A0] hover:text-[#16241F]"><X size={18} /></button>
            <div className="flex items-center gap-4">
              <Avatar name={selected.name} color={selected.avatar_color} size={64} />
              <div>
                <div className="text-[18px] font-extrabold">{selected.name}</div>
                <div className="text-[13px] text-[#9BA6A0] font-semibold">{selected.job_title}</div>
                <div className="mt-1"><StatusPill status={selected.status} /></div>
              </div>
            </div>
            <div className="mt-6 space-y-3">
              {[["Staff ID", selected.staff_id], ["Email", selected.email], ["Phone", selected.phone], ["Office", selected.office_name], ["Department", selected.department_name], ["System Role", ROLE_LABELS[selected.role]], ["Hire Date", fmtDate(selected.hire_date)], ["Bank", `${selected.bank_name} · ${selected.bank_account}`]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2 border-b border-[#F2F6F2]">
                  <span className="text-[12.5px] font-semibold text-[#9BA6A0]">{k}</span>
                  <span className="text-[13px] font-bold text-right">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/30" onClick={() => setShowAdd(false)} />
          <div className="relative w-full max-w-lg sg-card p-6 shadow-2xl fade-up" data-testid="add-employee-modal">
            <div className="text-[17px] font-extrabold mb-4">Add Employee</div>
            <div className="grid grid-cols-2 gap-3">
              <input data-testid="add-emp-first-name" className={inputCls} placeholder="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
              <input data-testid="add-emp-last-name" className={inputCls} placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
              <input data-testid="add-emp-email" className={`${inputCls} col-span-2`} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <input data-testid="add-emp-phone" className={inputCls} placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input data-testid="add-emp-title" className={inputCls} placeholder="Job title" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} />
              <select data-testid="add-emp-office" className={inputCls} value={form.office_id} onChange={(e) => setForm({ ...form, office_id: e.target.value, department_id: "" })}>
                <option value="">Select office</option>
                {(meta?.offices || []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <select data-testid="add-emp-dept" className={inputCls} value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                <option value="">Select department</option>
                {(meta?.departments || []).filter((d) => d.office_id === form.office_id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <input data-testid="add-emp-salary" type="number" className={`${inputCls} col-span-2`} placeholder="Basic salary" value={form.salary_basic} onChange={(e) => setForm({ ...form, salary_basic: Number(e.target.value) })} />
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2.5 rounded-full border border-[#E6EBE6] text-[13px] font-bold">Cancel</button>
              <button data-testid="add-emp-submit" onClick={() => addMut.mutate()} disabled={addMut.isPending || !form.first_name || !form.office_id || !form.department_id}
                className="px-5 py-2.5 rounded-full text-white text-[13px] font-bold disabled:opacity-50" style={{ background: "#17936A" }}>
                {addMut.isPending ? "Saving…" : "Add Employee"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
