import { useEffect, useState } from 'react'
import { Building2, Plus, Pencil, Trash2, Users } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import api from '../services/api'

const EMPTY_DEPT = {
  department_id: '',
  department_name: '',
  description: '',
}

function Departments() {
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | null
  const [selectedDept, setSelectedDept] = useState(null)
  const [form, setForm] = useState(EMPTY_DEPT)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [membersDept, setMembersDept] = useState(null)
  const [members, setMembers] = useState([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const refreshDepartments = async () => {
    const res = await api.get('/departments/')
    setDepartments(Array.isArray(res.data) ? res.data : res.data.departments || [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const res = await api.get('/departments/')
        if (!active) return
        setDepartments(Array.isArray(res.data) ? res.data : res.data.departments || [])
      } catch {
        if (active) setError('Unable to load departments.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const totalStaff = departments.reduce((sum, d) => sum + (d.employee_count || 0), 0)

  const openCreate = () => {
    setForm(EMPTY_DEPT)
    setSelectedDept(null)
    setFormError('')
    setModalMode('create')
  }

  const openEdit = (dept) => {
    setSelectedDept(dept)
    setForm({
      department_id: dept.department_id || '',
      department_name: dept.department_name || '',
      description: dept.description || '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const openMembers = async (dept) => {
    setMembersDept(dept)
    setMembersLoading(true)
    try {
      const res = await api.get(`/departments/${dept.id}/employees`)
      setMembers(Array.isArray(res.data) ? res.data : [])
    } catch {
      setMembers([])
    } finally {
      setMembersLoading(false)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)

    try {
      if (modalMode === 'create') {
        await api.post('/departments/', form)
        setFeedback(`Created department ${form.department_name}.`)
      } else if (modalMode === 'edit' && selectedDept) {
        await api.put(`/departments/${selectedDept.id}`, form)
        setFeedback(`Updated department ${form.department_name}.`)
      }
      await refreshDepartments()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save department.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/departments/${deleteTarget.id}`)
      setFeedback(`Deleted department ${deleteTarget.department_name}.`)
      setDeleteTarget(null)
      await refreshDepartments()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete department.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell
      title="Departments"
      subtitle={`${departments.length} departments · ${totalStaff.toLocaleString()} assigned employees`}
      actions={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Add department
          </button>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading departments...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {departments.map((dept) => {
            const count = dept.employee_count || 0
            const pct = totalStaff > 0 ? Math.round((count / totalStaff) * 100) : 0

            return (
              <div
                key={dept.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-teal-50 p-2 text-teal-700">
                        <Building2 size={18} />
                      </span>
                      <div>
                        <span className="font-mono text-xs text-slate-500">
                          {dept.department_id}
                        </span>
                        <h2 className="text-base font-semibold text-slate-900">
                          {dept.department_name}
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(dept)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Edit department"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(dept)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Delete department"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-600 line-clamp-2">
                    {dept.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span className="tabular-nums font-semibold text-slate-700">
                      {count} employees ({pct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => openMembers(dept)}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-800"
                    >
                      <Users size={13} />
                      View staff
                    </button>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600"
                      style={{ width: `${Math.max(pct, 3)}%` }}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalMode === 'create' || modalMode === 'edit'}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Add department' : 'Edit department'}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Department Code *
            </label>
            <input
              type="text"
              required
              value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value })}
              placeholder="e.g. DEP-ENG"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Department Name *
            </label>
            <input
              type="text"
              required
              value={form.department_name}
              onChange={(e) => setForm({ ...form, department_name: e.target.value })}
              placeholder="e.g. Engineering"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Description *
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save department'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Department Members Modal */}
      <Modal
        open={Boolean(membersDept)}
        onClose={() => setMembersDept(null)}
        title={membersDept ? `${membersDept.department_name} Staff` : 'Department Staff'}
        subtitle={`${members.length} employees in this department`}
        size="lg"
      >
        {membersLoading ? (
          <p className="text-sm text-slate-500">Loading department members...</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-slate-500">No employees assigned to this department.</p>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100">
            {members.map((emp) => (
              <div key={emp.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{emp.name}</p>
                  <p className="text-xs text-slate-500">{emp.email_address}</p>
                </div>
                <span className="font-mono text-xs text-slate-600">{emp.employee_id}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Delete Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete department"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? 'Deleting...' : 'Delete'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete <strong>{deleteTarget?.department_name}</strong>? Employees in this department will become unassigned.
        </p>
      </Modal>
    </AppShell>
  )
}

export default Departments
