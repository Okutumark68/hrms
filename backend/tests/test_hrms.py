"""Sambus HRMS backend regression tests."""
import os
import pytest
import requests
from datetime import date, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://sambus-hrms-v1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ---------- fixtures ----------
@pytest.fixture(scope="session")
def switcher():
    r = requests.get(f"{API}/users/switcher", timeout=15)
    assert r.status_code == 200, r.text
    users = r.json()
    assert len(users) >= 6
    return users


def _find(users, role, office=None, name_contains=None):
    for u in users:
        if u["role"] != role:
            continue
        if office and u.get("office_name") != office:
            continue
        if name_contains and name_contains.lower() not in u["name"].lower():
            continue
        return u
    return None


@pytest.fixture(scope="session")
def users(switcher):
    return {
        "MD": _find(switcher, "MD"),
        "CHIEF_HR": _find(switcher, "CHIEF_HR"),
        "HR_ACCRA": _find(switcher, "HR", office="Accra HQ") or _find(switcher, "HR"),
        "GM_ACCRA": _find(switcher, "GM", office="Accra HQ") or _find(switcher, "GM"),
        "HOD_ACCRA": _find(switcher, "HOD", office="Accra HQ") or _find(switcher, "HOD"),
        "EMP_ACCRA": _find(switcher, "EMPLOYEE", name_contains="Kwame") or _find(switcher, "EMPLOYEE"),
    }


def H(u):
    return {"X-User-Id": u["id"]}


# ---------- Auth / basics ----------
class TestAuth:
    def test_switcher_no_password(self, switcher):
        for u in switcher:
            assert "password" not in u
            assert "id" in u and "role" in u

    def test_missing_header_401(self):
        r = requests.get(f"{API}/employees")
        assert r.status_code == 401

    def test_unknown_user_401(self):
        r = requests.get(f"{API}/employees", headers={"X-User-Id": "bogus"})
        assert r.status_code == 401

    def test_me(self, users):
        r = requests.get(f"{API}/me", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        assert r.json()["role"] == "CHIEF_HR"


# ---------- Scope ----------
class TestScope:
    def test_employee_sees_only_self(self, users):
        r = requests.get(f"{API}/employees", headers=H(users["EMP_ACCRA"]))
        assert r.status_code == 200
        d = r.json()
        assert d["total"] == 1
        assert d["items"][0]["id"] == users["EMP_ACCRA"]["id"]

    def test_chief_hr_sees_all(self, users):
        r = requests.get(f"{API}/employees?limit=200", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        d = r.json()
        assert d["total"] >= 20
        # Expect 31 per spec
        assert d["total"] == 31

    def test_hr_hides_corporate_dept(self, users):
        r = requests.get(f"{API}/employees?limit=200", headers=H(users["HR_ACCRA"]))
        assert r.status_code == 200
        items = r.json()["items"]
        depts = {i["department_name"] for i in items}
        # HR user themselves may be included, but no other Corporate members
        for i in items:
            if i["id"] == users["HR_ACCRA"]["id"]:
                continue
            assert i["department_name"] != "Corporate", f"Corporate leaked: {i['name']}"

    def test_hod_scope_dept_office(self, users):
        r = requests.get(f"{API}/employees?limit=200", headers=H(users["HOD_ACCRA"]))
        assert r.status_code == 200
        items = r.json()["items"]
        for i in items:
            if i["id"] == users["HOD_ACCRA"]["id"]:
                continue
            assert i["office_id"] == users["HOD_ACCRA"]["office_id"]
            assert i["department_id"] == users["HOD_ACCRA"]["department_id"]


# ---------- Leave E2E ----------
@pytest.fixture(scope="session")
def meta():
    r = requests.get(f"{API}/meta")
    assert r.status_code == 200
    return r.json()


class TestLeaveE2E:
    def test_full_chain_employee_to_gm(self, users, meta):
        emp = users["EMP_ACCRA"]
        # pick Annual Leave
        lt = next((x for x in meta["leave_types"] if "annual" in x["name"].lower()), meta["leave_types"][0])
        start = (date.today() + timedelta(days=14)).isoformat()
        end = (date.today() + timedelta(days=15)).isoformat()
        body = {
            "leave_type_id": lt["id"], "start_date": start, "end_date": end, "days": 2,
            "reason": "TEST_leave", "handover": [{"task": "cover"}]
        }
        r = requests.post(f"{API}/leave/requests", json=body, headers=H(emp))
        assert r.status_code == 200, r.text
        req = r.json()
        assert req["status"] == "pending"
        chain_roles = [c["role"] for c in req["chain"]]
        assert chain_roles == ["HOD", "HR", "GM"], chain_roles

        rid = req["id"]

        # Grab initial used
        rb = requests.get(f"{API}/leave/balances?employee_id={emp['id']}", headers=H(emp))
        assert rb.status_code == 200
        before_used = next(b["used"] for b in rb.json() if b["leave_type_id"] == lt["id"])

        # HOD approve
        r = requests.post(f"{API}/leave/requests/{rid}/action", json={"action": "approve"}, headers=H(users["HOD_ACCRA"]))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "pending"

        # HR approve
        r = requests.post(f"{API}/leave/requests/{rid}/action", json={"action": "approve"}, headers=H(users["HR_ACCRA"]))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "pending"

        # GM approve → approved
        r = requests.post(f"{API}/leave/requests/{rid}/action", json={"action": "approve"}, headers=H(users["GM_ACCRA"]))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "approved"

        # Balance updated
        rb = requests.get(f"{API}/leave/balances?employee_id={emp['id']}", headers=H(emp))
        after_used = next(b["used"] for b in rb.json() if b["leave_type_id"] == lt["id"])
        assert after_used == before_used + 2

    def test_manager_leave_two_step(self, users, meta):
        hod = users["HOD_ACCRA"]
        lt = next((x for x in meta["leave_types"] if "annual" in x["name"].lower()), meta["leave_types"][0])
        start = (date.today() + timedelta(days=20)).isoformat()
        end = (date.today() + timedelta(days=20)).isoformat()
        body = {"leave_type_id": lt["id"], "start_date": start, "end_date": end, "days": 1}
        r = requests.post(f"{API}/leave/requests", json=body, headers=H(hod))
        assert r.status_code == 200, r.text
        chain_roles = [c["role"] for c in r.json()["chain"]]
        assert chain_roles == ["HR", "MD"], chain_roles

    def test_insufficient_balance(self, users, meta):
        emp = users["EMP_ACCRA"]
        lt = next((x for x in meta["leave_types"] if "annual" in x["name"].lower()), meta["leave_types"][0])
        body = {"leave_type_id": lt["id"], "start_date": "2026-08-01", "end_date": "2026-12-31", "days": 999}
        r = requests.post(f"{API}/leave/requests", json=body, headers=H(emp))
        assert r.status_code == 400

    def test_draft_then_submit(self, users, meta):
        emp = users["EMP_ACCRA"]
        lt = meta["leave_types"][0]
        body = {"leave_type_id": lt["id"], "start_date": "2026-09-01", "end_date": "2026-09-01", "days": 1, "is_draft": True}
        r = requests.post(f"{API}/leave/requests", json=body, headers=H(emp))
        assert r.status_code == 200
        rid = r.json()["id"]
        assert r.json()["status"] == "draft"
        r2 = requests.post(f"{API}/leave/requests/{rid}/submit", headers=H(emp))
        assert r2.status_code == 200

    def test_rejection(self, users, meta):
        emp = users["EMP_ACCRA"]
        lt = meta["leave_types"][0]
        body = {"leave_type_id": lt["id"], "start_date": "2026-09-10", "end_date": "2026-09-10", "days": 1}
        r = requests.post(f"{API}/leave/requests", json=body, headers=H(emp))
        rid = r.json()["id"]
        r = requests.post(f"{API}/leave/requests/{rid}/action", json={"action": "reject", "comment": "no"}, headers=H(users["HOD_ACCRA"]))
        assert r.status_code == 200
        assert r.json()["status"] == "rejected"


# ---------- Attendance ----------
class TestAttendance:
    def _last_weekday(self):
        d = date.today()
        while d.weekday() >= 5:
            d -= timedelta(days=1)
        return d.isoformat()

    def test_list_attendance(self, users):
        day = self._last_weekday()
        r = requests.get(f"{API}/attendance?day={day}", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_trend_14_points(self, users):
        r = requests.get(f"{API}/attendance/trend", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        pts = r.json()
        assert len(pts) == 14
        assert any(p["presence"] > 0 for p in pts)

    def test_check_in_then_double_fails(self, users):
        # use a fresh employee: MD (unlikely seeded attendance for today)
        u = users["EMP_ACCRA"]
        r1 = requests.post(f"{API}/attendance/check-in", headers=H(u))
        # If already checked in from prior test day, may 400 - accept both
        assert r1.status_code in (200, 400)
        r2 = requests.post(f"{API}/attendance/check-in", headers=H(u))
        assert r2.status_code == 400


# ---------- Dashboard ----------
class TestDashboard:
    def test_chief_hr(self, users):
        r = requests.get(f"{API}/dashboard", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        d = r.json()
        assert "kpis" in d and "workforce_by_office" in d and "approvals_queue" in d and "announcements" in d
        assert d["kpis"]["workforce"] > 0
        assert d["kpis"]["aggregate_kpi"] == 87
        assert d["kpis"]["presence_rate"] > 0
        assert len(d["workforce_by_office"]) == 3


# ---------- Payroll ----------
class TestPayroll:
    def test_employee_forbidden(self, users):
        r = requests.get(f"{API}/payroll/runs", headers=H(users["EMP_ACCRA"]))
        assert r.status_code == 403

    def test_hr_sees_own_country(self, users):
        r = requests.get(f"{API}/payroll/runs", headers=H(users["HR_ACCRA"]))
        assert r.status_code == 200
        for run in r.json():
            assert run["country"] == "GH"

    def test_run_payroll_and_duplicate(self, users):
        body = {"country": "GH", "period": "2026-06"}
        r = requests.post(f"{API}/payroll/run", json=body, headers=H(users["HR_ACCRA"]))
        # First call may succeed or duplicate if prior run exists
        assert r.status_code in (200, 400)
        r2 = requests.post(f"{API}/payroll/run", json=body, headers=H(users["HR_ACCRA"]))
        assert r2.status_code == 400

        # Find the run
        runs = requests.get(f"{API}/payroll/runs", headers=H(users["HR_ACCRA"])).json()
        run = next((x for x in runs if x["country"] == "GH" and x["period"] == "2026-06"), None)
        assert run is not None
        # Bank file
        rb = requests.get(f"{API}/payroll/bank-file/{run['id']}", headers=H(users["HR_ACCRA"]))
        assert rb.status_code == 200
        assert "Staff ID" in rb.text

    def test_employee_own_payslips(self, users):
        r = requests.get(f"{API}/payroll/payslips", headers=H(users["EMP_ACCRA"]))
        assert r.status_code == 200
        for s in r.json():
            assert s["employee_id"] == users["EMP_ACCRA"]["id"]


# ---------- Admin ----------
class TestAdmin:
    def test_non_chief_forbidden(self, users):
        r = requests.post(f"{API}/admin/leave-types", json={"name": "X", "default_days": 1}, headers=H(users["HR_ACCRA"]))
        assert r.status_code == 403

    def test_leave_type_crud(self, users):
        body = {"name": "TEST_LT", "default_days": 3, "color": "#123456"}
        r = requests.post(f"{API}/admin/leave-types", json=body, headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        lt_id = r.json()["id"]
        body["name"] = "TEST_LT_upd"
        r = requests.put(f"{API}/admin/leave-types/{lt_id}", json=body, headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        r = requests.delete(f"{API}/admin/leave-types/{lt_id}", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200

    def test_workflow_update(self, users):
        # fetch current
        wfs = requests.get(f"{API}/admin/workflows", headers=H(users["CHIEF_HR"])).json()
        wf = next(w for w in wfs if w["key"] == "standard_leave")
        body = {"name": wf["name"], "steps": wf["steps"]}
        r = requests.put(f"{API}/admin/workflows/standard_leave", json=body, headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200

    def test_audit_logs_restricted(self, users):
        r = requests.get(f"{API}/admin/audit-logs", headers=H(users["HR_ACCRA"]))
        assert r.status_code == 403
        r = requests.get(f"{API}/admin/audit-logs", headers=H(users["CHIEF_HR"]))
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------- My Space ----------
class TestMyspace:
    def test_returns_all_sections(self, users):
        r = requests.get(f"{API}/myspace", headers=H(users["EMP_ACCRA"]))
        assert r.status_code == 200
        d = r.json()
        for k in ("profile", "balances", "recent_requests", "payslips"):
            assert k in d
        assert len(d["balances"]) >= 4
