import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users,
  Building2,
  CalendarDays,
  Wallet,
  CalendarCheck,
  UserRound,
  ArrowRight,
  Check,
  X,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import DocumentExpiryGrid from '../components/DocumentExpiryGrid'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

function getTodayIso() {
  return new Date().toISOString().slice(0, 10)
}

function Dashboard() {
  const navigate = useNavigate()
  const session = getCurrentSessionUser()
  const role = session?.role || 'Employee'
  const isAdminOrHr = ['Admin', 'HR'].includes(role)

  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [leaves, setLeaves] = useState([])
  const [attendance, setAttendance] = useState([])
  const [payrolls, setPayrolls] = useState([])
  const [documents, setDocuments] = useState([])
  const [actionBusyId, setActionBusyId] = useState(null)

  const loadDashboard = async () => {
    try {
      if (isAdminOrHr) {
        const [empRes, deptRes, leaveRes, attRes, payRes, docRes] = await Promise.all([
          api.get('/employees/'),
          api.get('/departments/'),
          api.get('/leaves/'),
          api.get('/attendance/'),
          api.get('/payroll/'),
          api.get('/documents/'),
        ])
        const empData = Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || []
        const deptData = Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || []
        const leaveData = Array.isArray(leaveRes.data) ? leaveRes.data : leaveRes.data.leaves || []
        const attData = Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || []
        const payData = Array.isArray(payRes.data) ? payRes.data : payRes.data.payrolls || []
        const docData = Array.isArray(docRes.data) ? docRes.data : []

        setEmployees(empData)
        setDepartments(deptData)
        setLeaves(leaveData)
        setAttendance(attData)
        setPayrolls(payData)
        setDocuments(docData)
      } else {
        const empId = session?.employeeId
        if (empId) {
          const [leaveRes, attRes, docRes] = await Promise.all([
            api.get(`/leaves/employee/${empId}/history`),
            api.get(`/attendance/employee/${empId}`),
            api.get(`/documents/employee/${empId}`),
          ])
          setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : [])
          setAttendance(Array.isArray(attRes.data) ? attRes.data : [])
          setDocuments(Array.isArray(docRes.data) ? docRes.data : [])
        }
      }
    } catch (err) {
      console.error('Dashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function init() {
      try {
        if (isAdminOrHr) {
          const [empRes, deptRes, leaveRes, attRes, payRes, docRes] = await Promise.all([
            api.get('/employees/'),
            api.get('/departments/'),
            api.get('/leaves/'),
            api.get('/attendance/'),
            api.get('/payroll/'),
            api.get('/documents/'),
          ])
          if (!active) return
          const empData = Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || []
          const deptData = Array.isArray(deptRes.data) ? deptRes.data : deptRes.data.departments || []
          const leaveData = Array.isArray(leaveRes.data) ? leaveRes.data : leaveRes.data.leaves || []
          const attData = Array.isArray(attRes.data) ? attRes.data : attRes.data.attendance || []
          const payData = Array.isArray(payRes.data) ? payRes.data : payRes.data.payrolls || []
          const docData = Array.isArray(docRes.data) ? docRes.data : []

          setEmployees(empData)
          setDepartments(deptData)
          setLeaves(leaveData)
          setAttendance(attData)
          setPayrolls(payData)
          setDocuments(docData)
        } else if (session?.employeeId) {
          const [leaveRes, attRes, docRes] = await Promise.all([
            api.get(`/leaves/employee/${session.employeeId}/history`),
            api.get(`/attendance/employee/${session.employeeId}`),
            api.get(`/documents/employee/${session.employeeId}`),
          ])
          if (!active) return
          setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : [])
          setAttendance(Array.isArray(attRes.data) ? attRes.data : [])
          setDocuments(Array.isArray(docRes.data) ? docRes.data : [])
        }
      } catch (err) {
        console.error('Dashboard load error:', err)
      } finally {
        if (active) setLoading(false)
      }
    }

    init()
    return () => {
      active = false
    }
  }, [isAdminOrHr, session?.employeeId])

  const handleLeaveDecision = async (leaveId, decision) => {
    setActionBusyId(leaveId)
    try {
      await api.put(`/leaves/${leaveId}/${decision}`)
      await loadDashboard()
    } finally {
      setActionBusyId(null)
    }
  }

  const employeeCount = employees.length
  const pendingLeaves = leaves.filter((l) => l.status?.toLowerCase() === 'pending')
  const paidPayrolls = payrolls.filter((p) => p.payment_status === 'Paid').length
  const pendingPayrolls = payrolls.filter((p) => p.payment_status !== 'Paid').length

  const [today] = useState(getTodayIso)
  const todayAttendance = attendance.filter((a) => a.attendance_date === today)
  const presentToday = todayAttendance.filter((a) => ['Present', 'Late', 'Half-Day'].includes(a.status)).length

  return (
    <AppShell
      title="Overview"
      subtitle={`Signed in as ${session?.username || role} (${role})`}
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading workspace summary...
        </div>
      ) : isAdminOrHr ? (
        <div className="space-y-6">
          {/* Top KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => navigate('/employees')}
              className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-teal-400 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">Total Employees</span>
                <span className="rounded-lg bg-teal-50 p-2 text-teal-700">
                  <Users size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {employeeCount.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-600">Across {departments.length} departments</p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/attendance')}
              className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-teal-400 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">Today&apos;s Check-ins</span>
                <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                  <CalendarCheck size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {presentToday}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {todayAttendance.length} logged today ({attendance.length} total records)
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/leaves')}
              className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-teal-400 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">Pending Leaves</span>
                <span className="rounded-lg bg-amber-50 p-2 text-amber-700">
                  <CalendarDays size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {pendingLeaves.length}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Out of {leaves.length} total requests
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/payroll')}
              className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-teal-400 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">Payroll Status</span>
                <span className="rounded-lg bg-sky-50 p-2 text-sky-700">
                  <Wallet size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {paidPayrolls}/{payrolls.length}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {pendingPayrolls} pending disbursement
              </p>
            </button>
          </div>

          {/* Documents Expiry Grid */}
          <DocumentExpiryGrid
            documents={documents}
            employees={employees}
            isAdminOrHr
            onRefresh={loadDashboard}
          />

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Pending Leave Approvals Queue */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Pending Leave Approvals
                  </h2>
                  <p className="text-xs text-slate-600">
                    Approve or reject employee requests directly
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/leaves')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View all <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>

              {pendingLeaves.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-600">
                  All caught up — no pending leave requests right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingLeaves.slice(0, 5).map((leave) => (
                    <div
                      key={leave.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            Employee #{leave.employee_id}
                          </span>
                          <StatusBadge status={leave.leave_type} />
                        </div>
                        <p className="mt-1 text-xs text-slate-600 tabular-nums">
                          {leave.start_date} to {leave.end_date} — {leave.reason}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={actionBusyId === leave.id}
                          onClick={() => handleLeaveDecision(leave.id, 'approve')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check size={13} aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === leave.id}
                          onClick={() => handleLeaveDecision(leave.id, 'reject')}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <X size={13} aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Department Breakdown */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Headcount by Department
                  </h2>
                  <p className="text-xs text-slate-600">
                    Distribution across {employeeCount.toLocaleString()} active profiles
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/departments')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Manage <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>

              <div className="p-5 space-y-3.5">
                {departments.length === 0 ? (
                  <p className="text-sm text-slate-600">No departments created yet.</p>
                ) : (
                  departments.map((dept) => {
                    const count = dept.employee_count || 0
                    const pct = employeeCount > 0 ? Math.round((count / employeeCount) * 100) : 0
                    return (
                      <div key={dept.id}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="font-medium text-slate-800">
                            {dept.department_name}
                          </span>
                          <span className="text-xs text-slate-600 tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${Math.max(pct, 3)}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Employee Directory', path: '/employees', icon: Users },
              { label: 'Departments', path: '/departments', icon: Building2 },
              { label: 'Mark Attendance', path: '/attendance', icon: CalendarCheck },
              { label: 'Run Payroll', path: '/payroll', icon: Wallet },
            ].map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:border-teal-400 hover:text-teal-800 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={17} className="text-teal-700" aria-hidden="true" />
                    {item.label}
                  </span>
                  <ArrowRight size={15} className="text-slate-500" aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        /* Employee Self-Service Dashboard */
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">Attendance Logs</p>
              <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                {attendance.length}
              </p>
              <button
                type="button"
                onClick={() => navigate('/attendance')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Open attendance <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">My Leave Requests</p>
              <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                {leaves.length}
              </p>
              <button
                type="button"
                onClick={() => navigate('/leaves')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Apply or view leaves <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">Employee Profile</p>
              <p className="mt-2 text-lg font-semibold text-slate-900 flex items-center gap-2">
                <UserRound size={20} className="text-teal-700" aria-hidden="true" />
                {session?.username}
              </p>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                View profile &amp; payslips <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Employee's Document Expiries */}
          <DocumentExpiryGrid documents={documents} isAdminOrHr={false} />

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Recent Leave Requests</h2>
              <button
                type="button"
                onClick={() => navigate('/leaves')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Request leave
              </button>
            </div>

            {leaves.length === 0 ? (
              <p className="p-6 text-sm text-slate-600">No leave applications submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {leaves.slice(0, 5).map((leave) => (
                  <div key={leave.id} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{leave.leave_type}</p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {leave.start_date} to {leave.end_date} — {leave.reason}
                      </p>
                    </div>
                    <StatusBadge status={leave.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  )
}

export default Dashboard
