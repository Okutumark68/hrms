import { NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import {
  LayoutDashboard, Users, CalendarDays, Clock3, Banknote, UserRound,
  Settings2, Search, Mail, Bell, ChevronDown, Globe2, MapPin, Check,
} from "lucide-react";
import { useUser } from "../context/UserContext";
import { Avatar, ROLE_LABELS } from "./shared";

const NAV = [
  { section: "MAIN", items: [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, testId: "nav-dashboard" },
  ]},
  { section: "PEOPLE OPS", items: [
    { to: "/employees", label: "Employees", icon: Users, testId: "nav-employees" },
    { to: "/leave", label: "Leave", icon: CalendarDays, testId: "nav-leave" },
    { to: "/attendance", label: "Attendance", icon: Clock3, testId: "nav-attendance" },
    { to: "/payroll", label: "Payroll", icon: Banknote, testId: "nav-payroll", roles: ["HR", "CHIEF_HR", "MD", "GM"] },
  ]},
  { section: "WORKSPACE", items: [
    { to: "/myspace", label: "My Space", icon: UserRound, testId: "nav-myspace" },
    { to: "/admin", label: "Admin Config", icon: Settings2, testId: "nav-admin", roles: ["CHIEF_HR"] },
  ]},
];

function UserSwitcher() {
  const { user, switchUser, switcherUsers } = useUser();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button data-testid="user-switcher-trigger" onClick={() => setOpen(!open)}
        className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white border border-[#E6EBE6] hover:border-[#17936A] transition-colors">
        <Avatar name={user.name} color={user.avatar_color} size={30} />
        <div className="text-left hidden sm:block">
          <div className="text-[13px] font-bold leading-tight">{user.name}</div>
          <div className="text-[11px] text-[#9BA6A0] leading-tight">{ROLE_LABELS[user.role]} · {user.office_name}</div>
        </div>
        <ChevronDown size={15} className="text-[#9BA6A0]" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div data-testid="user-switcher-menu" className="absolute right-0 top-12 z-50 w-80 sg-card shadow-xl p-2 max-h-[70vh] overflow-y-auto sg-scroll">
            <div className="px-3 py-2 text-[11px] font-bold tracking-wider text-[#9BA6A0]">SWITCH DEMO USER — ROLE & OFFICE</div>
            {switcherUsers.map((u) => (
              <button key={u.id} data-testid={`switch-user-${u.role.toLowerCase()}-${u.office_name.split(" ")[0].toLowerCase()}`}
                onClick={() => { switchUser(u.id); setOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-[#F2F6F2] transition-colors ${u.id === user.id ? "bg-[#E3F3EC]" : ""}`}>
                <Avatar name={u.name} color={u.avatar_color} size={32} />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold truncate">{u.name}</div>
                  <div className="text-[11px] text-[#9BA6A0]">{ROLE_LABELS[u.role]} · {u.office_name}</div>
                </div>
                {u.id === user.id && <Check size={15} className="text-[#17936A]" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { user } = useUser();
  const location = useLocation();
  return (
    <div className="flex min-h-screen" style={{ background: "#E7ECE7" }}>
      <aside className="w-[266px] shrink-0 bg-white border-r border-[#E6EBE6] flex flex-col fixed inset-y-0 left-0 z-30" data-testid="sidebar">
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ background: "#17936A" }}>
              <Globe2 size={19} />
            </div>
            <div>
              <div className="font-extrabold text-[15px] leading-tight">Sambus HRMS</div>
              <div className="text-[10.5px] text-[#9BA6A0] font-semibold tracking-wide">GEOSPATIAL · WEST AFRICA</div>
            </div>
          </div>
        </div>
        <div className="px-5 pb-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F2F6F2] border border-[#E6EBE6] text-[12.5px] font-semibold" data-testid="sidebar-office">
            <MapPin size={14} className="text-[#17936A]" />
            {user.office_name}
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto sg-scroll px-3 pb-4">
          {NAV.map((group) => {
            const items = group.items.filter((i) => !i.roles || i.roles.includes(user.role));
            if (!items.length) return null;
            return (
              <div key={group.section} className="mt-4">
                <div className="px-3 mb-1.5 text-[10.5px] font-bold tracking-[0.12em] text-[#9BA6A0]">{group.section}</div>
                {items.map((item) => {
                  const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
                  return (
                    <NavLink key={item.to} to={item.to} data-testid={item.testId}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-semibold mb-0.5 transition-colors ${active ? "text-white" : "text-[#5B665F] hover:bg-[#F2F6F2]"}`}
                      style={active ? { background: "#17936A" } : {}}>
                      <item.icon size={17} />
                      {item.label}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="px-4 py-4 border-t border-[#E6EBE6] flex items-center gap-3" data-testid="sidebar-profile">
          <Avatar name={user.name} color={user.avatar_color} size={36} />
          <div className="min-w-0">
            <div className="text-[13px] font-bold truncate">{user.name}</div>
            <div className="text-[11px] text-[#9BA6A0] truncate">{user.job_title}</div>
          </div>
        </div>
      </aside>
      <div className="flex-1 ml-[266px] flex flex-col min-w-0">
        <header className="h-[66px] bg-white border-b border-[#E6EBE6] flex items-center gap-4 px-6 sticky top-0 z-20" data-testid="top-header">
          <div className="flex items-center gap-2.5 flex-1 max-w-md px-3.5 py-2 rounded-full bg-[#F2F6F2] border border-[#E6EBE6]">
            <Search size={15} className="text-[#9BA6A0]" />
            <input data-testid="header-search" placeholder="Search people, requests, payslips…" className="bg-transparent outline-none text-[13px] w-full placeholder:text-[#9BA6A0]" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button data-testid="header-mail" className="w-9 h-9 rounded-full bg-[#F2F6F2] border border-[#E6EBE6] flex items-center justify-center text-[#5B665F] hover:text-[#17936A] transition-colors"><Mail size={16} /></button>
            <button data-testid="header-bell" className="relative w-9 h-9 rounded-full bg-[#F2F6F2] border border-[#E6EBE6] flex items-center justify-center text-[#5B665F] hover:text-[#17936A] transition-colors">
              <Bell size={16} />
              <span className="absolute top-2 right-2.5 w-1.5 h-1.5 rounded-full bg-[#D14343]" />
            </button>
            <UserSwitcher />
          </div>
        </header>
        <main className="flex-1 p-6 overflow-x-hidden" data-testid="main-content">{children}</main>
      </div>
    </div>
  );
}
