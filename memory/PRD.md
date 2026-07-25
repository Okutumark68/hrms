# Sambus HRMS — PRD & Memory

## Original Problem Statement
Configuration-driven, role-aware HR Management System for Sambus Geospatial across Accra, Abuja, Lagos. v1: dashboard, employee directory, leave management (flagship, with digitized Sambus application form + handover notes + configurable approval workflows), attendance, payroll (GH/NG), My Space portal, Admin Config, mock user switcher across 6 roles + 3 offices, role/scope enforcement (self/department/office/global + corporate-team privacy) in FastAPI. Match provided mockup design: Plus Jakarta Sans, primary green #17936A, body bg #E7ECE7, 266px sidebar + 66px header.

## User Choices
- Full v1 (Phases 1–6) in one delivery
- Existing React JS (CRA) template instead of Vite+TS
- Default demo user: Chief HR
- No mockup asset was retrievable — built from spec's detailed design tokens

## Architecture
- Frontend: React (CRA) + Tailwind + shadcn-style custom components + Recharts + TanStack Query + React Router. Pages: Dashboard, Employees, Leave, LeaveApply, Attendance, Payroll, MySpace, Admin. Layout.jsx has sidebar/header/user-switcher.
- Backend: FastAPI single server.py (/api prefix). Mock auth via `X-User-Id` header (localStorage `sg_user_id`); GET /api/users/switcher lists demo users.
- Scope: employee_scope_filter() — EMPLOYEE self, HOD dept+office, HR/GM office minus Corporate dept (privacy rule), CHIEF_HR/MD global.
- Workflows: standard_leave (HOD→HR→GM), manager_leave (HR→MD); steps editable at runtime; chain snapshotted onto each request.
- MongoDB collections: offices, departments, employees, leave_types, leave_entitlements, leave_requests, approval_workflows, attendance_records, payroll_runs, payslips, announcements, audit_logs, holidays, configs. UUID string ids.
- Seed: /app/backend/seed.py (31 employees, 3 offices, 6 leave types, 2 workflows, 10 requests, 21 days attendance, GH+NG payroll runs, holidays, announcements). Reseed regenerates IDs.

## Implemented (June 2026)
- All v1 features: dashboard KPIs/charts/queue/announcements; directory with filters/drawer/add/export CSV; leave tabs + approve/reject + audit; leave form with handover rows, balance ring, approval route; draft save+submit; attendance log/check-in-out/trend; payroll runs + payslips + bank file CSV + run payroll (statutory placeholder rates in configs); My Space; Admin (leave types CRUD, roles & scope, workflow builder, audit log); mock switcher; scope enforcement incl. corporate privacy.
- Testing: iteration_1 — 26/26 backend pytest pass, frontend smoke 100%. Regression suite: /app/backend/tests/test_hrms.py.

## Backlog / Next
- P1: Notifications bell wired to real events; announcement composer UI; SLA breach highlighting in approvals queue
- P2: Entra ID SSO (deferred per spec), avatar/attachment uploads (object storage), email delivery, biometric integration
- P2: Statutory rate editor UI in Admin (rates live in configs collection, editable via DB only currently)
- Known minor: Recharts initial-size console warning (benign)
