import { useEffect, useState } from 'react'
import {
  UserRound,
  Mail,
  Phone,
  Building2,
  BadgeCheck,
  Hash,
  MapPin,
  AlertCircle,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

function Profile() {
  const [profile, setProfile] = useState(null)
  const [attSummary, setAttSummary] = useState(null)
  const [leaves, setLeaves] = useState([])
  const [payrolls, setPayrolls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const res = await api.get('/users/me/profile')
        if (!active) return
        setProfile(res.data)

        const empId = res.data?.employee?.id
        if (empId) {
          const [sumRes, leaveRes, payRes] = await Promise.all([
            api.get(`/attendance/summary/${empId}`),
            api.get(`/leaves/employee/${empId}/history`),
            api.get(`/payroll/employee/${empId}/history`),
          ])
          if (!active) return
          setAttSummary(sumRes.data)
          setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : [])
          setPayrolls(Array.isArray(payRes.data) ? payRes.data : [])
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.detail || 'Unable to load employee profile.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const employee = profile?.employee

  const details = employee
    ? [
        { label: 'Employee ID', value: employee.employee_id, icon: Hash },
        { label: 'Full Name', value: employee.name, icon: UserRound },
        { label: 'Work Email', value: employee.email_address, icon: Mail },
        { label: 'Phone Number', value: employee.phone_no || '—', icon: Phone },
        { label: 'Department', value: employee.department_name || 'Unassigned', icon: Building2 },
        { label: 'Position / Designation', value: employee.position_name || '—', icon: BadgeCheck },
        { label: 'Branch / Area', value: employee.branch_area || '—', icon: MapPin },
        { label: 'Employee Type', value: employee.employee_type || 'Full-Time', icon: BadgeCheck },
        { label: 'Joining Date', value: employee.joining_date || '—', icon: BadgeCheck },
        { label: 'Gender / Nationality', value: [employee.gender, employee.nationality].filter(Boolean).join(' · ') || '—', icon: UserRound },
        { label: 'Date of Birth', value: employee.date_of_birth || '—', icon: BadgeCheck },
        { label: 'Reporting Manager', value: employee.reporting_manager_name || '—', icon: UserRound },
        { label: 'Assigned Shift', value: employee.shift_name || 'Default Company Shift', icon: BadgeCheck },
        { label: 'ID Expiry Date', value: employee.id_expiry_date || '—', icon: BadgeCheck },
        { label: 'Emergency Contact', value: employee.emergency_contact_name ? `${employee.emergency_contact_name} (${employee.emergency_contact_relation || 'Contact'}) · ${employee.emergency_contact_phone || '—'}` : '—', icon: Phone },
        { label: 'Account Role', value: profile.role, icon: BadgeCheck },
        { label: 'Local Address', value: employee.local_address || '—', icon: MapPin },
        { label: 'Home Address', value: employee.home_address || '—', icon: MapPin },
      ]
    : []

  return (
    <AppShell
      title="My Profile"
      subtitle="Personal information, attendance summary, and salary history"
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading your profile...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-700 text-xl font-bold text-white">
                {employee.name.charAt(0)}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">{employee.name}</h2>
                <p className="text-sm text-slate-500">
                  <span className="font-mono">{employee.employee_id}</span> · {employee.department_name || 'Unassigned'}
                </p>
              </div>
            </div>
            <StatusBadge status="Active" />
          </div>

          {/* Info Grid */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              Employee Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {details.map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="rounded-lg bg-teal-50 p-2 text-teal-700">
                      <Icon size={17} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{item.label}</p>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 break-words">
                        {item.value}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Attendance Summary + Salary History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                Attendance Summary
              </h3>
              {attSummary ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    ['Total', attSummary.total_records, 'text-slate-900'],
                    ['Present', attSummary.present_days, 'text-emerald-700'],
                    ['Absent', attSummary.absent_days, 'text-rose-700'],
                    ['Leave', attSummary.leave_days, 'text-indigo-700'],
                  ].map(([label, val, tone]) => (
                    <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{val}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No attendance summary yet.</p>
              )}

              <h4 className="text-sm font-semibold text-slate-800 mt-6 mb-3">
                Recent Leave Requests
              </h4>
              {leaves.length === 0 ? (
                <p className="text-sm text-slate-500">No leave requests found.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {leaves.slice(0, 4).map((l) => (
                    <div key={l.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-slate-800">{l.leave_type}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {l.start_date} → {l.end_date}
                        </p>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                Salary History
              </h3>
              {payrolls.length === 0 ? (
                <p className="text-sm text-slate-500">No payroll records available yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {payrolls.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">
                          {MONTHS[(p.pay_month || 1) - 1]} {p.pay_year}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Basic ₹{Number(p.basic_salary).toLocaleString('en-IN')} · Net{' '}
                          <strong className="text-slate-800">
                            ₹{Number(p.net_salary).toLocaleString('en-IN')}
                          </strong>
                        </p>
                      </div>
                      <StatusBadge status={p.payment_status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

export default Profile
