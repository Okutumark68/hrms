import asyncio
import os
import random
import uuid
from datetime import datetime, timezone, date, timedelta
from pathlib import Path
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(Path(__file__).parent / '.env')
client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]

def uid():
    return str(uuid.uuid4())

def now_iso():
    return datetime.now(timezone.utc).isoformat()

random.seed(42)

OFFICES = [
    {"id": uid(), "name": "Accra HQ", "city": "Accra", "country": "GH", "currency": "GHS", "code": "ACC"},
    {"id": uid(), "name": "Abuja Office", "city": "Abuja", "country": "NG", "currency": "NGN", "code": "ABJ"},
    {"id": uid(), "name": "Lagos Office", "city": "Lagos", "country": "NG", "currency": "NGN", "code": "LOS"},
]

DEPT_NAMES = ["Geospatial Engineering", "Sales & Business Dev", "Finance", "Human Resources", "IT & Support", "Corporate"]

LEAVE_TYPES = [
    {"id": uid(), "name": "Annual Leave", "default_days": 20, "color": "#17936A", "requires_document": False, "carry_over": True},
    {"id": uid(), "name": "Sick Leave", "default_days": 12, "color": "#D14343", "requires_document": True, "carry_over": False},
    {"id": uid(), "name": "Casual Leave", "default_days": 5, "color": "#3B6FD1", "requires_document": False, "carry_over": False},
    {"id": uid(), "name": "Maternity Leave", "default_days": 90, "color": "#E9A23B", "requires_document": True, "carry_over": False},
    {"id": uid(), "name": "Compassionate Leave", "default_days": 5, "color": "#8B5CF6", "requires_document": False, "carry_over": False},
    {"id": uid(), "name": "Study Leave", "default_days": 10, "color": "#0EA5E9", "requires_document": True, "carry_over": False},
]

GH_NAMES = [("Kwame", "Mensah"), ("Ama", "Owusu"), ("Kofi", "Asante"), ("Akosua", "Boateng"), ("Yaw", "Darko"), ("Efua", "Addo"), ("Kojo", "Appiah"), ("Abena", "Osei"), ("Nana", "Agyemang"), ("Adwoa", "Frimpong"), ("Kweku", "Ansah"), ("Esi", "Quartey")]
NG_NAMES = [("Chinedu", "Okafor"), ("Ngozi", "Adeyemi"), ("Emeka", "Eze"), ("Funke", "Balogun"), ("Tunde", "Adebayo"), ("Amina", "Bello"), ("Ifeanyi", "Nwosu"), ("Zainab", "Mohammed"), ("Segun", "Olawale"), ("Chiamaka", "Obi"), ("Yusuf", "Abubakar"), ("Bisi", "Ogunleye"), ("Obinna", "Chukwu"), ("Halima", "Suleiman"), ("Femi", "Ajayi"), ("Uche", "Nnamdi")]

COLORS = ["#17936A", "#3B6FD1", "#E9A23B", "#D14343", "#8B5CF6", "#0EA5E9", "#127A56"]

async def main():
    for c in ["offices", "departments", "employees", "leave_types", "leave_entitlements", "leave_requests", "approval_workflows", "attendance_records", "payroll_runs", "payslips", "announcements", "audit_logs", "holidays", "configs"]:
        await db[c].delete_many({})

    await db.offices.insert_many([dict(o) for o in OFFICES])
    await db.leave_types.insert_many([dict(l) for l in LEAVE_TYPES])

    departments = []
    for o in OFFICES:
        for dn in DEPT_NAMES:
            if dn == "Corporate" and o["code"] != "ACC":
                continue
            departments.append({"id": uid(), "name": dn, "office_id": o["id"], "office_name": o["name"]})
    await db.departments.insert_many([dict(d) for d in departments])

    def dept(office, name):
        return next(d for d in departments if d["office_id"] == office["id"] and d["name"] == name)

    employees = []
    counter = [0]

    def add_emp(first, last, office, dept_name, job_title, role, salary, switcher=False, status="active"):
        counter[0] += 1
        d = dept(office, dept_name)
        e = {
            "id": uid(), "staff_id": f"SG-{counter[0]:03d}", "first_name": first, "last_name": last,
            "name": f"{first} {last}", "email": f"{first.lower()}.{last.lower()}@sambusgeospatial.com",
            "phone": f"+233 24 {random.randint(1000000, 9999999)}" if office["country"] == "GH" else f"+234 80 {random.randint(10000000, 99999999)}",
            "office_id": office["id"], "office_name": office["name"], "department_id": d["id"], "department_name": d["name"],
            "job_title": job_title, "role": role, "status": status,
            "hire_date": (date(2018, 1, 1) + timedelta(days=random.randint(0, 2500))).isoformat(),
            "salary_basic": salary,
            "bank_name": "GCB Bank" if office["country"] == "GH" else "GTBank",
            "bank_account": f"00{random.randint(10, 99)}445{random.randint(100, 999)}",
            "avatar_color": random.choice(COLORS), "switcher": switcher,
        }
        employees.append(e)
        return e

    acc, abj, los = OFFICES

    md = add_emp("Samuel", "Ambrose", acc, "Corporate", "Managing Director", "MD", 25000, switcher=True)
    chief_hr = add_emp("Gifty", "Amankwah", acc, "Corporate", "Chief HR Officer", "CHIEF_HR", 15000, switcher=True)
    add_emp("Daniel", "Tetteh", acc, "Corporate", "Chief Finance Officer", "EMPLOYEE", 15000)

    add_emp("Kwabena", "Sarpong", acc, "Geospatial Engineering", "General Manager, Accra", "GM", 12000, switcher=True)
    add_emp("Ngozi", "Adeyemi", abj, "Sales & Business Dev", "General Manager, Abuja", "GM", 11000, switcher=True)
    add_emp("Tunde", "Adebayo", los, "Geospatial Engineering", "General Manager, Lagos", "GM", 11000, switcher=True)

    add_emp("Ama", "Owusu", acc, "Human Resources", "HR Manager, Accra", "HR", 7000, switcher=True)
    add_emp("Amina", "Bello", abj, "Human Resources", "HR Manager, Abuja", "HR", 6500, switcher=True)
    add_emp("Bisi", "Ogunleye", los, "Human Resources", "HR Manager, Lagos", "HR", 6500, switcher=True)

    add_emp("Kofi", "Asante", acc, "Geospatial Engineering", "Head, Geospatial Engineering", "HOD", 9000, switcher=True)
    add_emp("Yaw", "Darko", acc, "Sales & Business Dev", "Head, Sales", "HOD", 8500)
    add_emp("Emeka", "Eze", abj, "Geospatial Engineering", "Head, Geospatial Engineering", "HOD", 8500, switcher=True)
    add_emp("Funke", "Balogun", los, "Sales & Business Dev", "Head, Sales", "HOD", 8500)

    emp_titles = ["GIS Analyst", "Survey Engineer", "Remote Sensing Specialist", "Sales Executive", "Accountant", "IT Support Officer", "Drone Pilot", "Data Engineer"]
    emp_depts = ["Geospatial Engineering", "Sales & Business Dev", "Finance", "IT & Support"]

    gh_pool = [n for n in GH_NAMES if n not in [("Kofi", "Asante"), ("Ama", "Owusu"), ("Yaw", "Darko")]]
    ng_pool = [n for n in NG_NAMES if n not in [("Ngozi", "Adeyemi"), ("Tunde", "Adebayo"), ("Amina", "Bello"), ("Bisi", "Ogunleye"), ("Emeka", "Eze"), ("Funke", "Balogun")]]

    first_emp = None
    for i in range(8):
        f, l = gh_pool[i]
        e = add_emp(f, l, acc, emp_depts[i % 4], emp_titles[i % 8], "EMPLOYEE", random.randint(3000, 6000), switcher=(i == 0), status="active" if i < 7 else "probation")
        if i == 0:
            first_emp = e
    for i in range(5):
        f, l = ng_pool[i]
        add_emp(f, l, abj, emp_depts[i % 4], emp_titles[i % 8], "EMPLOYEE", random.randint(2800, 5500), switcher=(i == 0))
    for i in range(5, 10):
        f, l = ng_pool[i]
        add_emp(f, l, los, emp_depts[i % 4], emp_titles[i % 8], "EMPLOYEE", random.randint(2800, 5500), switcher=(i == 5), status="active" if i < 9 else "on_leave")

    await db.employees.insert_many([dict(e) for e in employees])

    year = date.today().year
    ents = []
    for e in employees:
        for lt in LEAVE_TYPES:
            used = random.randint(0, min(8, lt["default_days"] // 2)) if lt["name"] in ("Annual Leave", "Sick Leave", "Casual Leave") else 0
            ents.append({"id": uid(), "employee_id": e["id"], "leave_type_id": lt["id"], "leave_type_name": lt["name"], "year": year, "entitled": lt["default_days"], "used": used})
    await db.leave_entitlements.insert_many(ents)

    workflows = [
        {"id": uid(), "key": "standard_leave", "name": "Standard Leave Approval", "steps": [
            {"role": "HOD", "label": "Line Manager (HOD)", "sla_hours": 24},
            {"role": "HR", "label": "HR Manager", "sla_hours": 24},
            {"role": "GM", "label": "General Manager", "sla_hours": 48},
        ]},
        {"id": uid(), "key": "manager_leave", "name": "Manager / HOD Leave Approval", "steps": [
            {"role": "HR", "label": "HR Manager", "sla_hours": 24},
            {"role": "MD", "label": "Managing Director", "sla_hours": 48},
        ]},
    ]
    await db.approval_workflows.insert_many([dict(w) for w in workflows])

    lt_map = {l["name"]: l for l in LEAVE_TYPES}
    regular = [e for e in employees if e["role"] == "EMPLOYEE"]
    statuses = ["pending", "pending", "pending", "approved", "approved", "rejected", "pending", "approved", "pending", "draft"]
    reqs = []
    hr_by_office = {e["office_id"]: e for e in employees if e["role"] == "HR"}
    hod_by = {(e["office_id"], e["department_id"]): e for e in employees if e["role"] == "HOD"}
    gm_by = {e["office_id"]: e for e in employees if e["role"] == "GM"}

    for i, st in enumerate(statuses):
        e = regular[i % len(regular)]
        lt = lt_map[["Annual Leave", "Sick Leave", "Casual Leave"][i % 3]]
        start = date.today() + timedelta(days=random.randint(-10, 20))
        days = random.randint(2, 7)
        chain = [
            {"step": 1, "role": "HOD", "label": "Line Manager (HOD)", "sla_hours": 24, "status": "pending", "actor_id": None, "actor_name": None, "acted_at": None, "comment": None},
            {"step": 2, "role": "HR", "label": "HR Manager", "sla_hours": 24, "status": "pending", "actor_id": None, "actor_name": None, "acted_at": None, "comment": None},
            {"step": 3, "role": "GM", "label": "General Manager", "sla_hours": 48, "status": "pending", "actor_id": None, "actor_name": None, "acted_at": None, "comment": None},
        ]
        current = 1
        if st == "approved":
            hod = hod_by.get((e["office_id"], e["department_id"]))
            hr = hr_by_office.get(e["office_id"])
            gm = gm_by.get(e["office_id"])
            for idx, actor in enumerate([hod, hr, gm]):
                chain[idx].update({"status": "approved", "actor_id": actor["id"] if actor else None, "actor_name": actor["name"] if actor else "System", "acted_at": now_iso(), "comment": "Approved"})
            current = 3
        elif st == "rejected":
            hod = hod_by.get((e["office_id"], e["department_id"]))
            chain[0].update({"status": "rejected", "actor_id": hod["id"] if hod else None, "actor_name": hod["name"] if hod else "System", "acted_at": now_iso(), "comment": "Team capacity constraints this period"})
            current = 1
        elif st == "pending" and i % 3 == 1:
            hod = hod_by.get((e["office_id"], e["department_id"]))
            chain[0].update({"status": "approved", "actor_id": hod["id"] if hod else None, "actor_name": hod["name"] if hod else "System", "acted_at": now_iso(), "comment": "OK"})
            current = 2
        reqs.append({
            "id": uid(), "employee_id": e["id"], "employee_name": e["name"], "staff_id": e["staff_id"],
            "office_id": e["office_id"], "office_name": e["office_name"], "department_id": e["department_id"], "department_name": e["department_name"],
            "leave_type_id": lt["id"], "leave_type_name": lt["name"], "leave_type_color": lt["color"],
            "start_date": start.isoformat(), "end_date": (start + timedelta(days=days - 1)).isoformat(), "days": days,
            "reason": ["Family event", "Medical appointment", "Personal errands", "Rest and recuperation"][i % 4],
            "contact_during_leave": e["phone"],
            "handover": [{"task": "Client project handover", "assignee_id": "", "assignee_name": regular[(i + 1) % len(regular)]["name"], "notes": "Weekly status report due Fridays"}],
            "workflow_name": "Standard Leave Approval", "chain": chain, "current_step": 0 if st == "draft" else current,
            "status": st, "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(0, 12))).isoformat(),
        })
    await db.leave_requests.insert_many(reqs)

    att = []
    for d_off in range(21):
        d = date.today() - timedelta(days=d_off)
        if d.weekday() >= 5:
            continue
        for e in employees:
            r = random.random()
            if r < 0.75:
                status, ci = "present", f"08:{random.randint(10, 59):02d}"
            elif r < 0.87:
                status, ci = "late", f"09:{random.randint(5, 55):02d}"
            elif r < 0.94:
                status, ci = "remote", f"08:{random.randint(30, 59):02d}"
            else:
                status, ci = "absent", None
            co = f"17:{random.randint(0, 45):02d}" if ci else None
            hours = round(random.uniform(7.5, 9.2), 1) if ci else 0
            att.append({"id": uid(), "employee_id": e["id"], "employee_name": e["name"], "office_id": e["office_id"], "office_name": e["office_name"], "department_name": e["department_name"], "date": d.isoformat(), "check_in": ci, "check_out": co if d_off > 0 else None, "hours": hours if d_off > 0 else 0, "status": status})
    await db.attendance_records.insert_many(att)

    await db.configs.insert_many([
        {"id": uid(), "key": "statutory_GH", "rates": {"ssnit": 0.055, "paye": 0.12}},
        {"id": uid(), "key": "statutory_NG", "rates": {"pension": 0.08, "paye": 0.10, "nhf": 0.025}},
    ])

    holidays = [
        ("GH", "New Year's Day", f"{year}-01-01"), ("GH", "Independence Day", f"{year}-03-06"),
        ("GH", "May Day", f"{year}-05-01"), ("GH", "Founders' Day", f"{year}-08-04"),
        ("GH", "Christmas Day", f"{year}-12-25"),
        ("NG", "New Year's Day", f"{year}-01-01"), ("NG", "Workers' Day", f"{year}-05-01"),
        ("NG", "Democracy Day", f"{year}-06-12"), ("NG", "Independence Day", f"{year}-10-01"),
        ("NG", "Christmas Day", f"{year}-12-25"),
    ]
    await db.holidays.insert_many([{"id": uid(), "country": c, "name": n, "date": d} for c, n, d in holidays])

    last_month = (date.today().replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
    for country, currency in [("GH", "GHS"), ("NG", "NGN")]:
        office_ids = [o["id"] for o in OFFICES if o["country"] == country]
        emps = [e for e in employees if e["office_id"] in office_ids]
        run_id = uid()
        total = 0
        slips = []
        for e in emps:
            basic = e["salary_basic"]
            housing = round(basic * 0.2, 2)
            transport = round(basic * 0.1, 2)
            gross = basic + housing + transport
            if country == "GH":
                deds = [{"name": "SSNIT (5.5%)", "amount": round(basic * 0.055, 2)}, {"name": "PAYE", "amount": round(gross * 0.12, 2)}]
            else:
                deds = [{"name": "Pension (8%)", "amount": round(basic * 0.08, 2)}, {"name": "PAYE", "amount": round(gross * 0.10, 2)}, {"name": "NHF (2.5%)", "amount": round(basic * 0.025, 2)}]
            td = round(sum(x["amount"] for x in deds), 2)
            net = round(gross - td, 2)
            total += net
            slips.append({"id": uid(), "run_id": run_id, "employee_id": e["id"], "employee_name": e["name"], "staff_id": e["staff_id"], "office_name": e["office_name"], "department_name": e["department_name"], "period": last_month, "currency": currency, "bank_name": e["bank_name"], "bank_account": e["bank_account"], "earnings": [{"name": "Basic Salary", "amount": basic}, {"name": "Housing Allowance", "amount": housing}, {"name": "Transport Allowance", "amount": transport}], "deductions": deds, "gross": gross, "total_deductions": td, "net": net})
        await db.payroll_runs.insert_one({"id": run_id, "country": country, "currency": currency, "period": last_month, "status": "completed", "employee_count": len(emps), "total_net": round(total, 2), "created_at": now_iso(), "run_by": "Gifty Amankwah"})
        await db.payslips.insert_many(slips)

    await db.announcements.insert_many([
        {"id": uid(), "title": "Q3 All-Hands Meeting", "body": "Company-wide all-hands on the last Friday of the month. Agenda: H1 results, geospatial project pipeline, and awards.", "office_id": None, "author_name": "Samuel Ambrose", "author_role": "MD", "created_at": now_iso()},
        {"id": uid(), "title": "New Health Insurance Provider", "body": "We have migrated to Acacia Health effective next month. HR will share enrollment links this week.", "office_id": None, "author_name": "Gifty Amankwah", "author_role": "CHIEF_HR", "created_at": (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()},
        {"id": uid(), "title": "Accra Office Renovation", "body": "The 2nd floor of Accra HQ will be under renovation next week. Affected teams should work remotely on Tuesday.", "office_id": OFFICES[0]["id"], "author_name": "Ama Owusu", "author_role": "HR", "created_at": (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()},
        {"id": uid(), "title": "Drone Survey Training — Lagos", "body": "3-day certification training for drone pilots and survey engineers at the Lagos office. Register with your HOD.", "office_id": OFFICES[2]["id"], "author_name": "Bisi Ogunleye", "author_role": "HR", "created_at": (datetime.now(timezone.utc) - timedelta(days=6)).isoformat()},
    ])

    print(f"Seeded: {len(employees)} employees, {len(reqs)} leave requests, {len(att)} attendance records")
    print(f"Default Chief HR: {chief_hr['name']} ({chief_hr['id']})")
    print(f"Default Employee: {first_emp['name']} ({first_emp['id']})")

asyncio.run(main())
