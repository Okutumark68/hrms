from fastapi import FastAPI, APIRouter, Depends, HTTPException, Header, Query
from fastapi.responses import PlainTextResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import io
import csv
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, date, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Sambus HRMS API")
api_router = APIRouter(prefix="/api")

NO_ID = {"_id": 0}
CORPORATE_DEPT = "Corporate"

ROLE_DEFS = [
    {"role": "EMPLOYEE", "label": "Employee", "scope": "self", "description": "Own profile, leave, payslips, attendance, tasks"},
    {"role": "HOD", "label": "HOD / Manager", "scope": "department", "description": "Team-level approvals within department + office"},
    {"role": "GM", "label": "General Manager", "scope": "office", "description": "Office-scoped oversight (corporate-team privacy applied)"},
    {"role": "HR", "label": "HR", "scope": "office", "description": "Office-scoped HR ops (corporate-team privacy applied)"},
    {"role": "CHIEF_HR", "label": "Chief HR", "scope": "global", "description": "Global admin: org structure, roles, workflows, config"},
    {"role": "MD", "label": "Managing Director", "scope": "global", "description": "Global visibility + final approver for HOD/manager leave"},
]

def now_iso():
    return datetime.now(timezone.utc).isoformat()

def uid():
    return str(uuid.uuid4())


async def get_current_user(x_user_id: Optional[str] = Header(None)):
    if not x_user_id:
        raise HTTPException(401, "Missing X-User-Id header")
    user = await db.employees.find_one({"id": x_user_id}, NO_ID)
    if not user:
        raise HTTPException(401, "Unknown user")
    return user


def employee_scope_filter(user):
    role = user["role"]
    if role in ("CHIEF_HR", "MD"):
        return {}
    if role == "EMPLOYEE":
        return {"id": user["id"]}
    if role == "HOD":
        return {"$or": [{"id": user["id"]}, {"office_id": user["office_id"], "department_id": user["department_id"]}]}
    # GM / HR: office scoped, corporate privacy
    return {"$or": [{"id": user["id"]}, {"office_id": user["office_id"], "department_name": {"$ne": CORPORATE_DEPT}}]}


async def visible_employee_ids(user):
    f = employee_scope_filter(user)
    if f == {}:
        return None
    docs = await db.employees.find(f, {"id": 1}).to_list(2000)
    return [d["id"] for d in docs]


def scoped_filter_for_ids(ids, field="employee_id"):
    return {} if ids is None else {field: {"$in": ids}}


async def audit(user, action, entity, entity_id, detail=""):
    await db.audit_logs.insert_one({
        "id": uid(), "actor_id": user["id"], "actor_name": user["name"], "actor_role": user["role"],
        "action": action, "entity": entity, "entity_id": entity_id, "detail": detail, "created_at": now_iso(),
    })


# ---------- Users / Switcher ----------
@api_router.get("/users/switcher")
async def switcher_users():
    users = await db.employees.find({"switcher": True}, NO_ID).to_list(50)
    order = {r["role"]: i for i, r in enumerate(ROLE_DEFS)}
    users.sort(key=lambda u: (order.get(u["role"], 9), u["office_name"]))
    return users

@api_router.get("/me")
async def me(user=Depends(get_current_user)):
    return user

@api_router.get("/meta")
async def meta():
    offices = await db.offices.find({}, NO_ID).to_list(10)
    departments = await db.departments.find({}, NO_ID).to_list(50)
    leave_types = await db.leave_types.find({}, NO_ID).to_list(20)
    return {"offices": offices, "departments": departments, "leave_types": leave_types, "roles": ROLE_DEFS}


# ---------- Employees ----------
class EmployeeCreate(BaseModel):
    first_name: str
    last_name: str
    email: str
    phone: str = ""
    office_id: str
    department_id: str
    job_title: str
    role: str = "EMPLOYEE"
    salary_basic: float = 3000
    hire_date: str = ""

@api_router.get("/employees")
async def list_employees(user=Depends(get_current_user), search: str = "", office: str = "", department: str = "", status: str = "", page: int = 1, limit: int = 50):
    f = employee_scope_filter(user)
    conds = [f] if f else []
    if search:
        conds.append({"$or": [{"name": {"$regex": search, "$options": "i"}}, {"email": {"$regex": search, "$options": "i"}}, {"staff_id": {"$regex": search, "$options": "i"}}]})
    if office:
        conds.append({"office_id": office})
    if department:
        conds.append({"department_id": department})
    if status:
        conds.append({"status": status})
    q = {"$and": conds} if conds else {}
    total = await db.employees.count_documents(q)
    items = await db.employees.find(q, NO_ID).sort("name", 1).skip((page - 1) * limit).limit(limit).to_list(limit)
    return {"items": items, "total": total, "page": page}

@api_router.post("/employees")
async def create_employee(body: EmployeeCreate, user=Depends(get_current_user)):
    if user["role"] not in ("HR", "CHIEF_HR"):
        raise HTTPException(403, "Only HR can add employees")
    office = await db.offices.find_one({"id": body.office_id}, NO_ID)
    dept = await db.departments.find_one({"id": body.department_id}, NO_ID)
    if not office or not dept:
        raise HTTPException(400, "Invalid office or department")
    count = await db.employees.count_documents({})
    emp = {
        "id": uid(), "staff_id": f"SG-{count + 1:03d}", "first_name": body.first_name, "last_name": body.last_name,
        "name": f"{body.first_name} {body.last_name}", "email": body.email, "phone": body.phone,
        "office_id": office["id"], "office_name": office["name"], "department_id": dept["id"], "department_name": dept["name"],
        "job_title": body.job_title, "role": body.role, "status": "probation",
        "hire_date": body.hire_date or date.today().isoformat(), "salary_basic": body.salary_basic,
        "bank_name": "GCB Bank" if office["country"] == "GH" else "GTBank", "bank_account": f"00{count + 10}445{count + 100}",
        "avatar_color": "#17936A", "switcher": False,
    }
    await db.employees.insert_one({**emp})
    year = date.today().year
    lts = await db.leave_types.find({}, NO_ID).to_list(20)
    for lt in lts:
        await db.leave_entitlements.insert_one({"id": uid(), "employee_id": emp["id"], "leave_type_id": lt["id"], "leave_type_name": lt["name"], "year": year, "entitled": lt["default_days"], "used": 0})
    await audit(user, "employee.create", "employee", emp["id"], emp["name"])
    return emp

@api_router.get("/employees/{emp_id}")
async def get_employee(emp_id: str, user=Depends(get_current_user)):
    f = employee_scope_filter(user)
    q = {"$and": [{"id": emp_id}, f]} if f else {"id": emp_id}
    emp = await db.employees.find_one(q, NO_ID)
    if not emp:
        raise HTTPException(404, "Employee not found or out of scope")
    return emp


# ---------- Leave ----------
class HandoverTask(BaseModel):
    task: str
    assignee_id: str = ""
    assignee_name: str = ""
    notes: str = ""

class LeaveCreate(BaseModel):
    leave_type_id: str
    start_date: str
    end_date: str
    days: int
    reason: str = ""
    handover: List[HandoverTask] = []
    contact_during_leave: str = ""
    is_draft: bool = False

def resolver_label(role):
    return {"HOD": "Line Manager (HOD)", "HR": "HR Manager", "GM": "General Manager", "MD": "Managing Director", "CHIEF_HR": "Chief HR"}.get(role, role)

async def build_chain(requester):
    wf_key = "manager_leave" if requester["role"] in ("HOD", "GM") else "standard_leave"
    wf = await db.approval_workflows.find_one({"key": wf_key}, NO_ID)
    chain = []
    for i, step in enumerate(wf["steps"]):
        if step["role"] == requester["role"]:
            continue
        chain.append({"step": i + 1, "role": step["role"], "label": step.get("label") or resolver_label(step["role"]), "sla_hours": step.get("sla_hours", 24), "status": "pending", "actor_id": None, "actor_name": None, "acted_at": None, "comment": None})
    for i, c in enumerate(chain):
        c["step"] = i + 1
    return chain, wf["name"]

@api_router.post("/leave/requests")
async def create_leave(body: LeaveCreate, user=Depends(get_current_user)):
    lt = await db.leave_types.find_one({"id": body.leave_type_id}, NO_ID)
    if not lt:
        raise HTTPException(400, "Invalid leave type")
    year = date.today().year
    ent = await db.leave_entitlements.find_one({"employee_id": user["id"], "leave_type_id": lt["id"], "year": year}, NO_ID)
    remaining = (ent["entitled"] - ent["used"]) if ent else lt["default_days"]
    if not body.is_draft and body.days > remaining:
        raise HTTPException(400, f"Insufficient balance: {remaining} days remaining")
    chain, wf_name = await build_chain(user)
    req = {
        "id": uid(), "employee_id": user["id"], "employee_name": user["name"], "staff_id": user["staff_id"],
        "office_id": user["office_id"], "office_name": user["office_name"],
        "department_id": user["department_id"], "department_name": user["department_name"],
        "leave_type_id": lt["id"], "leave_type_name": lt["name"], "leave_type_color": lt["color"],
        "start_date": body.start_date, "end_date": body.end_date, "days": body.days, "reason": body.reason,
        "contact_during_leave": body.contact_during_leave,
        "handover": [h.model_dump() for h in body.handover],
        "workflow_name": wf_name, "chain": chain, "current_step": 0 if body.is_draft else 1,
        "status": "draft" if body.is_draft else "pending", "created_at": now_iso(),
    }
    await db.leave_requests.insert_one({**req})
    await audit(user, "leave.draft" if body.is_draft else "leave.submit", "leave_request", req["id"], f"{lt['name']} {body.days}d")
    return req

@api_router.post("/leave/requests/{req_id}/submit")
async def submit_draft(req_id: str, user=Depends(get_current_user)):
    req = await db.leave_requests.find_one({"id": req_id, "employee_id": user["id"], "status": "draft"}, NO_ID)
    if not req:
        raise HTTPException(404, "Draft not found")
    await db.leave_requests.update_one({"id": req_id}, {"$set": {"status": "pending", "current_step": 1}})
    await audit(user, "leave.submit", "leave_request", req_id, req["leave_type_name"])
    return {"ok": True}

@api_router.get("/leave/requests")
async def list_leave(user=Depends(get_current_user), status: str = "", office: str = "", tab: str = ""):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    if status:
        q["status"] = status
    if office:
        q["office_id"] = office
    if tab == "approvals":
        q["status"] = "pending"
    items = await db.leave_requests.find(q, NO_ID).sort("created_at", -1).to_list(500)
    if tab == "approvals":
        items = [r for r in items if r["chain"] and 0 < r["current_step"] <= len(r["chain"]) and r["chain"][r["current_step"] - 1]["role"] == user["role"] and r["employee_id"] != user["id"]]
        if user["role"] in ("HOD", "HR", "GM"):
            items = [r for r in items if r["office_id"] == user["office_id"]]
        if user["role"] == "HOD":
            items = [r for r in items if r["department_id"] == user["department_id"]]
    return items

class LeaveAction(BaseModel):
    action: str
    comment: str = ""

@api_router.post("/leave/requests/{req_id}/action")
async def action_leave(req_id: str, body: LeaveAction, user=Depends(get_current_user)):
    req = await db.leave_requests.find_one({"id": req_id}, NO_ID)
    if not req or req["status"] != "pending":
        raise HTTPException(404, "Pending request not found")
    step_idx = req["current_step"] - 1
    if step_idx < 0 or step_idx >= len(req["chain"]):
        raise HTTPException(400, "No active step")
    step = req["chain"][step_idx]
    if step["role"] != user["role"]:
        raise HTTPException(403, f"Current step requires {step['role']}")
    if user["role"] in ("HOD", "HR", "GM") and req["office_id"] != user["office_id"]:
        raise HTTPException(403, "Out of office scope")
    if user["role"] == "HOD" and req["department_id"] != user["department_id"]:
        raise HTTPException(403, "Out of department scope")
    chain = req["chain"]
    chain[step_idx].update({"status": "approved" if body.action == "approve" else "rejected", "actor_id": user["id"], "actor_name": user["name"], "acted_at": now_iso(), "comment": body.comment})
    update = {"chain": chain}
    if body.action == "reject":
        update["status"] = "rejected"
    elif req["current_step"] >= len(chain):
        update["status"] = "approved"
        year = int(req["start_date"][:4])
        await db.leave_entitlements.update_one({"employee_id": req["employee_id"], "leave_type_id": req["leave_type_id"], "year": year}, {"$inc": {"used": req["days"]}})
    else:
        update["current_step"] = req["current_step"] + 1
    await db.leave_requests.update_one({"id": req_id}, {"$set": update})
    await audit(user, f"leave.{body.action}", "leave_request", req_id, f"{req['employee_name']} · {req['leave_type_name']}")
    return {"ok": True, "status": update.get("status", "pending")}

@api_router.get("/leave/balances")
async def leave_balances(user=Depends(get_current_user), employee_id: str = ""):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    q["year"] = date.today().year
    if employee_id:
        q["employee_id"] = employee_id
    ents = await db.leave_entitlements.find(q, NO_ID).to_list(2000)
    emp_ids = list({e["employee_id"] for e in ents})
    emps = await db.employees.find({"id": {"$in": emp_ids}}, NO_ID).to_list(2000)
    emap = {e["id"]: e for e in emps}
    for e in ents:
        emp = emap.get(e["employee_id"], {})
        e["employee_name"] = emp.get("name", "")
        e["office_name"] = emp.get("office_name", "")
        e["department_name"] = emp.get("department_name", "")
    return ents

@api_router.get("/leave/calendar")
async def leave_calendar(user=Depends(get_current_user), month: str = ""):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    q["status"] = {"$in": ["approved", "pending"]}
    items = await db.leave_requests.find(q, NO_ID).to_list(500)
    holidays = await db.holidays.find({}, NO_ID).to_list(50)
    return {"leaves": items, "holidays": holidays}

@api_router.get("/leave/stats")
async def leave_stats(user=Depends(get_current_user)):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    pending = await db.leave_requests.count_documents({**q, "status": "pending"})
    approved = await db.leave_requests.count_documents({**q, "status": "approved"})
    rejected = await db.leave_requests.count_documents({**q, "status": "rejected"})
    today = date.today().isoformat()
    on_leave = await db.leave_requests.count_documents({**q, "status": "approved", "start_date": {"$lte": today}, "end_date": {"$gte": today}})
    return {"pending": pending, "approved": approved, "rejected": rejected, "on_leave_today": on_leave}


# ---------- Attendance ----------
@api_router.get("/attendance")
async def list_attendance(user=Depends(get_current_user), day: str = "", office: str = "", status: str = ""):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    q["date"] = day or date.today().isoformat()
    if office:
        q["office_id"] = office
    if status:
        q["status"] = status
    items = await db.attendance_records.find(q, NO_ID).sort("check_in", 1).to_list(500)
    return items

@api_router.get("/attendance/trend")
async def attendance_trend(user=Depends(get_current_user)):
    ids = await visible_employee_ids(user)
    q = scoped_filter_for_ids(ids)
    days = [(date.today() - timedelta(days=i)) for i in range(19, -1, -1)]
    days = [d.isoformat() for d in days if d.weekday() < 5][-14:]
    out = []
    for d in days:
        recs = await db.attendance_records.find({**q, "date": d}, {"status": 1}).to_list(500)
        total = len(recs)
        present = len([r for r in recs if r["status"] in ("present", "remote")])
        late = len([r for r in recs if r["status"] == "late"])
        on_time_pct = round(present / total * 100) if total else 0
        presence_pct = round((present + late) / total * 100) if total else 0
        out.append({"date": d, "label": d[5:], "on_time": on_time_pct, "presence": presence_pct, "late": late})
    return out

@api_router.post("/attendance/check-in")
async def check_in(user=Depends(get_current_user)):
    today = date.today().isoformat()
    existing = await db.attendance_records.find_one({"employee_id": user["id"], "date": today}, NO_ID)
    if existing and existing.get("check_in"):
        raise HTTPException(400, "Already checked in today")
    now = datetime.now(timezone.utc)
    t = now.strftime("%H:%M")
    status = "present" if t <= "09:00" else "late"
    rec = {"id": uid(), "employee_id": user["id"], "employee_name": user["name"], "office_id": user["office_id"], "office_name": user["office_name"], "department_name": user["department_name"], "date": today, "check_in": t, "check_out": None, "hours": 0, "status": status}
    await db.attendance_records.update_one({"employee_id": user["id"], "date": today}, {"$set": rec}, upsert=True)
    await audit(user, "attendance.check_in", "attendance", rec["id"], t)
    return rec

@api_router.post("/attendance/check-out")
async def check_out(user=Depends(get_current_user)):
    today = date.today().isoformat()
    rec = await db.attendance_records.find_one({"employee_id": user["id"], "date": today}, NO_ID)
    if not rec or not rec.get("check_in"):
        raise HTTPException(400, "Not checked in today")
    t = datetime.now(timezone.utc).strftime("%H:%M")
    h_in, m_in = map(int, rec["check_in"].split(":"))
    h_out, m_out = map(int, t.split(":"))
    hours = round(max(0, (h_out * 60 + m_out - h_in * 60 - m_in)) / 60, 1)
    await db.attendance_records.update_one({"employee_id": user["id"], "date": today}, {"$set": {"check_out": t, "hours": hours}})
    await audit(user, "attendance.check_out", "attendance", rec["id"], t)
    return {"ok": True, "check_out": t, "hours": hours}


# ---------- Dashboard ----------
@api_router.get("/dashboard")
async def dashboard(user=Depends(get_current_user)):
    ids = await visible_employee_ids(user)
    emp_q = employee_scope_filter(user)
    workforce = await db.employees.count_documents(emp_q or {})
    lq = scoped_filter_for_ids(ids)
    pending_leave = await db.leave_requests.count_documents({**lq, "status": "pending"})
    ref = date.today()
    while ref.weekday() >= 5:
        ref -= timedelta(days=1)
    recs = await db.attendance_records.find({**lq, "date": ref.isoformat()}, {"status": 1}).to_list(500)
    present = len([r for r in recs if r["status"] in ("present", "late", "remote")])
    presence_rate = round(present / workforce * 100) if workforce else 0
    by_office = []
    for office in await db.offices.find({}, NO_ID).to_list(10):
        f = {"office_id": office["id"]}
        if emp_q:
            f = {"$and": [emp_q, f]}
        c = await db.employees.count_documents(f)
        if c:
            by_office.append({"name": office["name"], "value": c, "city": office["city"]})
    approvals = await list_leave(user=user, tab="approvals")
    ann_q = {"$or": [{"office_id": None}, {"office_id": user["office_id"]}]}
    announcements = await db.announcements.find(ann_q, NO_ID).sort("created_at", -1).to_list(6)
    return {
        "kpis": {"workforce": workforce, "pending_leave": pending_leave, "presence_rate": presence_rate, "aggregate_kpi": 87},
        "workforce_by_office": by_office, "approvals_queue": approvals[:6], "announcements": announcements,
    }


# ---------- Payroll ----------
@api_router.get("/payroll/runs")
async def payroll_runs(user=Depends(get_current_user)):
    if user["role"] not in ("HR", "CHIEF_HR", "MD", "GM"):
        raise HTTPException(403, "No payroll access")
    runs = await db.payroll_runs.find({}, NO_ID).sort("period", -1).to_list(50)
    if user["role"] in ("HR", "GM"):
        office = await db.offices.find_one({"id": user["office_id"]}, NO_ID)
        runs = [r for r in runs if r["country"] == office["country"]]
    return runs

@api_router.get("/payroll/payslips")
async def payslips(user=Depends(get_current_user), run_id: str = ""):
    if user["role"] == "EMPLOYEE" or user["role"] == "HOD":
        q = {"employee_id": user["id"]}
    else:
        ids = await visible_employee_ids(user)
        q = scoped_filter_for_ids(ids)
    if run_id:
        q["run_id"] = run_id
    return await db.payslips.find(q, NO_ID).sort("employee_name", 1).to_list(500)

class RunPayroll(BaseModel):
    country: str
    period: str

@api_router.post("/payroll/run")
async def run_payroll(body: RunPayroll, user=Depends(get_current_user)):
    if user["role"] not in ("HR", "CHIEF_HR"):
        raise HTTPException(403, "Only HR can run payroll")
    existing = await db.payroll_runs.find_one({"country": body.country, "period": body.period}, NO_ID)
    if existing:
        raise HTTPException(400, f"Run already exists for {body.country} {body.period}")
    offices = await db.offices.find({"country": body.country}, NO_ID).to_list(5)
    office_ids = [o["id"] for o in offices]
    currency = "GHS" if body.country == "GH" else "NGN"
    emps = await db.employees.find({"office_id": {"$in": office_ids}, "status": {"$ne": "exited"}}, NO_ID).to_list(500)
    cfg = await db.configs.find_one({"key": f"statutory_{body.country}"}, NO_ID) or {"rates": {}}
    rates = cfg.get("rates", {})
    run = {"id": uid(), "country": body.country, "currency": currency, "period": body.period, "status": "completed", "employee_count": len(emps), "total_net": 0, "created_at": now_iso(), "run_by": user["name"]}
    total_net = 0
    slips = []
    for e in emps:
        basic = e.get("salary_basic", 3000)
        housing = round(basic * 0.2, 2)
        transport = round(basic * 0.1, 2)
        gross = basic + housing + transport
        if body.country == "GH":
            deds = [{"name": "SSNIT (5.5%)", "amount": round(basic * rates.get("ssnit", 0.055), 2)}, {"name": "PAYE", "amount": round(gross * rates.get("paye", 0.12), 2)}]
        else:
            deds = [{"name": "Pension (8%)", "amount": round(basic * rates.get("pension", 0.08), 2)}, {"name": "PAYE", "amount": round(gross * rates.get("paye", 0.10), 2)}, {"name": "NHF (2.5%)", "amount": round(basic * rates.get("nhf", 0.025), 2)}]
        td = round(sum(d["amount"] for d in deds), 2)
        net = round(gross - td, 2)
        total_net += net
        slips.append({"id": uid(), "run_id": run["id"], "employee_id": e["id"], "employee_name": e["name"], "staff_id": e["staff_id"], "office_name": e["office_name"], "department_name": e["department_name"], "period": body.period, "currency": currency, "bank_name": e.get("bank_name", ""), "bank_account": e.get("bank_account", ""), "earnings": [{"name": "Basic Salary", "amount": basic}, {"name": "Housing Allowance", "amount": housing}, {"name": "Transport Allowance", "amount": transport}], "deductions": deds, "gross": gross, "total_deductions": td, "net": net})
    run["total_net"] = round(total_net, 2)
    await db.payroll_runs.insert_one({**run})
    if slips:
        await db.payslips.insert_many([{**s} for s in slips])
    await audit(user, "payroll.run", "payroll_run", run["id"], f"{body.country} {body.period}")
    return run

@api_router.get("/payroll/bank-file/{run_id}")
async def bank_file(run_id: str, user=Depends(get_current_user)):
    if user["role"] not in ("HR", "CHIEF_HR"):
        raise HTTPException(403, "Only HR can export bank files")
    slips = await db.payslips.find({"run_id": run_id}, NO_ID).to_list(500)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Staff ID", "Employee Name", "Bank", "Account Number", "Currency", "Net Pay"])
    for s in slips:
        w.writerow([s["staff_id"], s["employee_name"], s["bank_name"], s["bank_account"], s["currency"], s["net"]])
    await audit(user, "payroll.bank_export", "payroll_run", run_id, f"{len(slips)} rows")
    return PlainTextResponse(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": f"attachment; filename=bank_file_{run_id[:8]}.csv"})


# ---------- My Space ----------
@api_router.get("/myspace")
async def myspace(user=Depends(get_current_user)):
    year = date.today().year
    ents = await db.leave_entitlements.find({"employee_id": user["id"], "year": year}, NO_ID).to_list(20)
    reqs = await db.leave_requests.find({"employee_id": user["id"]}, NO_ID).sort("created_at", -1).to_list(10)
    slips = await db.payslips.find({"employee_id": user["id"]}, NO_ID).sort("period", -1).to_list(3)
    today = date.today().isoformat()
    att = await db.attendance_records.find_one({"employee_id": user["id"], "date": today}, NO_ID)
    return {"profile": user, "balances": ents, "recent_requests": reqs, "payslips": slips, "today_attendance": att}


# ---------- Admin Config ----------
class LeaveTypeBody(BaseModel):
    name: str
    default_days: int
    color: str = "#17936A"
    requires_document: bool = False
    carry_over: bool = False

def require_admin(user):
    if user["role"] != "CHIEF_HR":
        raise HTTPException(403, "Chief HR only")

@api_router.post("/admin/leave-types")
async def create_leave_type(body: LeaveTypeBody, user=Depends(get_current_user)):
    require_admin(user)
    lt = {"id": uid(), **body.model_dump()}
    await db.leave_types.insert_one({**lt})
    await audit(user, "config.leave_type.create", "leave_type", lt["id"], body.name)
    return lt

@api_router.put("/admin/leave-types/{lt_id}")
async def update_leave_type(lt_id: str, body: LeaveTypeBody, user=Depends(get_current_user)):
    require_admin(user)
    await db.leave_types.update_one({"id": lt_id}, {"$set": body.model_dump()})
    await audit(user, "config.leave_type.update", "leave_type", lt_id, body.name)
    return {"ok": True}

@api_router.delete("/admin/leave-types/{lt_id}")
async def delete_leave_type(lt_id: str, user=Depends(get_current_user)):
    require_admin(user)
    await db.leave_types.delete_one({"id": lt_id})
    await audit(user, "config.leave_type.delete", "leave_type", lt_id)
    return {"ok": True}

@api_router.get("/admin/workflows")
async def get_workflows(user=Depends(get_current_user)):
    return await db.approval_workflows.find({}, NO_ID).to_list(10)

class WorkflowStep(BaseModel):
    role: str
    label: str = ""
    sla_hours: int = 24

class WorkflowBody(BaseModel):
    name: str
    steps: List[WorkflowStep]

@api_router.put("/admin/workflows/{wf_key}")
async def update_workflow(wf_key: str, body: WorkflowBody, user=Depends(get_current_user)):
    require_admin(user)
    await db.approval_workflows.update_one({"key": wf_key}, {"$set": {"name": body.name, "steps": [s.model_dump() for s in body.steps]}})
    await audit(user, "config.workflow.update", "workflow", wf_key, body.name)
    return {"ok": True}

@api_router.get("/admin/statutory")
async def get_statutory(user=Depends(get_current_user)):
    if user["role"] not in ("CHIEF_HR", "HR", "MD", "GM"):
        raise HTTPException(403, "Restricted")
    return await db.configs.find({"key": {"$in": ["statutory_GH", "statutory_NG"]}}, NO_ID).to_list(5)

class StatutoryBody(BaseModel):
    rates: dict

@api_router.put("/admin/statutory/{country}")
async def update_statutory(country: str, body: StatutoryBody, user=Depends(get_current_user)):
    require_admin(user)
    if country not in ("GH", "NG"):
        raise HTTPException(400, "Invalid country")
    rates = {k: float(v) for k, v in body.rates.items()}
    await db.configs.update_one({"key": f"statutory_{country}"}, {"$set": {"rates": rates}}, upsert=True)
    await audit(user, "config.statutory.update", "config", f"statutory_{country}", str(rates))
    return {"ok": True, "rates": rates}

@api_router.get("/admin/audit-logs")
async def audit_logs(user=Depends(get_current_user)):
    if user["role"] not in ("CHIEF_HR", "MD"):
        raise HTTPException(403, "Restricted")
    return await db.audit_logs.find({}, NO_ID).sort("created_at", -1).to_list(100)


# ---------- Announcements ----------
class AnnouncementBody(BaseModel):
    title: str
    body: str
    office_id: Optional[str] = None

@api_router.get("/announcements")
async def get_announcements(user=Depends(get_current_user)):
    q = {"$or": [{"office_id": None}, {"office_id": user["office_id"]}]}
    return await db.announcements.find(q, NO_ID).sort("created_at", -1).to_list(20)

@api_router.post("/announcements")
async def create_announcement(body: AnnouncementBody, user=Depends(get_current_user)):
    if user["role"] not in ("HR", "CHIEF_HR", "MD", "GM"):
        raise HTTPException(403, "No permission")
    ann = {"id": uid(), "title": body.title, "body": body.body, "office_id": body.office_id, "author_name": user["name"], "author_role": user["role"], "created_at": now_iso()}
    await db.announcements.insert_one({**ann})
    await audit(user, "announcement.create", "announcement", ann["id"], body.title)
    return ann


@api_router.get("/")
async def root():
    return {"message": "Sambus HRMS API", "status": "ok"}

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
