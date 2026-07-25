export const ROLE_LABELS = {
  EMPLOYEE: "Employee", HOD: "HOD / Manager", GM: "General Manager",
  HR: "HR", CHIEF_HR: "Chief HR", MD: "Managing Director",
};

export const STATUS_STYLES = {
  pending: { bg: "#FDF3E3", fg: "#B97A1C", label: "Pending" },
  approved: { bg: "#E3F3EC", fg: "#127A56", label: "Approved" },
  rejected: { bg: "#FBEAEA", fg: "#D14343", label: "Rejected" },
  draft: { bg: "#EEF1EE", fg: "#6B756F", label: "Draft" },
  present: { bg: "#E3F3EC", fg: "#127A56", label: "Present" },
  late: { bg: "#FDF3E3", fg: "#B97A1C", label: "Late" },
  absent: { bg: "#FBEAEA", fg: "#D14343", label: "Absent" },
  remote: { bg: "#E8EEFA", fg: "#3B6FD1", label: "Remote" },
  active: { bg: "#E3F3EC", fg: "#127A56", label: "Active" },
  probation: { bg: "#FDF3E3", fg: "#B97A1C", label: "Probation" },
  on_leave: { bg: "#E8EEFA", fg: "#3B6FD1", label: "On Leave" },
  completed: { bg: "#E3F3EC", fg: "#127A56", label: "Completed" },
};

export function StatusPill({ status, testId }) {
  const s = STATUS_STYLES[status] || { bg: "#EEF1EE", fg: "#6B756F", label: status };
  return (
    <span data-testid={testId || `status-pill-${status}`} className="sg-pill" style={{ background: s.bg, color: s.fg }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.fg }} />
      {s.label}
    </span>
  );
}

export function Avatar({ name, color, size = 36 }) {
  const initials = (name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <div className="rounded-full flex items-center justify-center text-white font-bold shrink-0"
      style={{ width: size, height: size, background: color || "#17936A", fontSize: size * 0.36 }}>
      {initials}
    </div>
  );
}

export function ProgressRing({ pct, size = 74, stroke = 7, color = "#17936A", children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF1EE" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, pct)))} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.6s ease" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function fmtMoney(n, currency) {
  return `${currency === "GHS" ? "GH₵" : currency === "NGN" ? "₦" : ""}${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
