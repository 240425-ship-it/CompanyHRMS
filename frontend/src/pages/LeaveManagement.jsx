import { useEffect, useMemo, useState } from 'react'
import { Plus, Check, X, Trash2 } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'
import { getCurrentSessionUser } from '../utils/auth'

const LEAVE_TYPES = ['Casual Leave', 'Sick Leave', 'Annual Leave', 'Unpaid Leave']

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function LeaveManagement() {
  const session = getCurrentSessionUser()
  const isAdminOrHr = ['Admin', 'HR'].includes(session?.role)
  const myEmpId = session?.employeeId

  const [leaves, setLeaves] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [statusTab, setStatusTab] = useState('All')
  const [busyId, setBusyId] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    employee_id: myEmpId ? String(myEmpId) : '1',
    leave_type: 'Casual Leave',
    start_date: todayIso(),
    end_date: todayIso(),
    reason: '',
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const refreshLeaves = async () => {
    if (isAdminOrHr) {
      const [leaveRes, empRes] = await Promise.all([
        api.get('/leaves/'),
        api.get('/employees/'),
      ])
      setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : leaveRes.data.leaves || [])
      setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
    } else if (myEmpId) {
      const leaveRes = await api.get(`/leaves/employee/${myEmpId}/history`)
      setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : [])
    }
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        if (isAdminOrHr) {
          const [leaveRes, empRes] = await Promise.all([
            api.get('/leaves/'),
            api.get('/employees/'),
          ])
          if (!active) return
          setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : leaveRes.data.leaves || [])
          setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
        } else if (myEmpId) {
          const leaveRes = await api.get(`/leaves/employee/${myEmpId}/history`)
          if (!active) return
          setLeaves(Array.isArray(leaveRes.data) ? leaveRes.data : [])
        }
      } catch {
        if (active) setError('Unable to load leave records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [isAdminOrHr, myEmpId])

  const employeeMap = useMemo(() => {
    const map = new Map()
    for (const emp of employees) {
      map.set(emp.id, emp)
    }
    return map
  }, [employees])

  const filteredLeaves = useMemo(() => {
    if (statusTab === 'All') return leaves
    return leaves.filter((l) => (l.status || 'Pending').toLowerCase() === statusTab.toLowerCase())
  }, [leaves, statusTab])

  const counts = useMemo(() => {
    return {
      All: leaves.length,
      Pending: leaves.filter((l) => l.status === 'Pending').length,
      Approved: leaves.filter((l) => l.status === 'Approved').length,
      Rejected: leaves.filter((l) => l.status === 'Rejected').length,
    }
  }, [leaves])

  const handleDecision = async (leaveId, decision) => {
    setBusyId(leaveId)
    setError('')
    try {
      await api.put(`/leaves/${leaveId}/${decision}`)
      setFeedback(`Leave request ${decision}d.`)
      await refreshLeaves()
    } catch (err) {
      setError(err.response?.data?.detail || `Unable to ${decision} leave request.`)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (leaveId) => {
    setBusyId(leaveId)
    try {
      await api.delete(`/leaves/${leaveId}`)
      setFeedback('Leave application removed.')
      await refreshLeaves()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete leave application.')
    } finally {
      setBusyId(null)
    }
  }

  const handleApplyLeave = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!form.start_date || !form.end_date) {
      setFormError('Start date and end date are required.')
      return
    }
    if (form.end_date < form.start_date) {
      setFormError('End date cannot be earlier than start date.')
      return
    }
    if (form.reason.trim().length < 3) {
      setFormError('Please provide a brief reason (at least 3 characters).')
      return
    }

    setSaving(true)

    try {
      await api.post('/leaves/', {
        employee_id: Number(form.employee_id),
        leave_type: form.leave_type,
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason,
      })
      setFeedback('Leave request submitted.')
      setModalOpen(false)
      setForm({
        employee_id: isAdminOrHr ? String(employees[0]?.id || 1) : String(myEmpId || 1),
        leave_type: 'Casual Leave',
        start_date: todayIso(),
        end_date: todayIso(),
        reason: '',
      })
      await refreshLeaves()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to submit leave request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell
      title="Leave Management"
      subtitle={isAdminOrHr ? 'Review, approve, and track employee time-off' : 'Submit and track your leave requests'}
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', 'Pending', 'Approved', 'Rejected'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusTab(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusTab === tab
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setForm({
                employee_id: isAdminOrHr ? String(employees[0]?.id || 1) : String(myEmpId || 1),
                leave_type: 'Casual Leave',
                start_date: todayIso(),
                end_date: todayIso(),
                reason: '',
              })
              setFormError('')
              setModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Apply leave
          </button>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading leave requests...</p>
        ) : filteredLeaves.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No leave requests in this category.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Leave Type</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Applied</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeaves.map((leave) => {
                  const emp = employeeMap.get(leave.employee_id)
                  const isPending = (leave.status || 'Pending') === 'Pending'

                  return (
                    <tr key={leave.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {emp ? emp.name : `Employee #${leave.employee_id}`}
                        </p>
                        {emp && (
                          <p className="font-mono text-xs text-slate-500">{emp.employee_id}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{leave.leave_type}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {leave.start_date} → {leave.end_date}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs">{leave.reason || '—'}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{leave.applied_date || '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={leave.status || 'Pending'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isAdminOrHr && isPending && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === leave.id}
                                onClick={() => handleDecision(leave.id, 'approve')}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Check size={13} /> Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === leave.id}
                                onClick={() => handleDecision(leave.id, 'reject')}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <X size={13} /> Reject
                              </button>
                            </>
                          )}
                          {(isAdminOrHr || isPending) && (
                            <button
                              type="button"
                              disabled={busyId === leave.id}
                              onClick={() => handleDelete(leave.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Apply Leave Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Apply for leave"
        size="sm"
      >
        <form onSubmit={handleApplyLeave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          {isAdminOrHr && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
              <select
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {employees.slice(0, 100).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_id} — {emp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Leave Type *</label>
            <select
              value={form.leave_type}
              onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              {LEAVE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Start Date *</label>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">End Date *</label>
              <input
                type="date"
                required
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reason *</label>
            <textarea
              rows={3}
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Brief reason for leave"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Submitting...' : 'Submit request'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default LeaveManagement
