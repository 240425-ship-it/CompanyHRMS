import { useEffect, useState } from 'react'
import { MapPin, Plus, Pencil, Trash2, Users } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import api from '../services/api'

const EMPTY_BRANCH = {
  branch_code: '',
  branch_name: '',
  location: '',
  description: '',
}

function Branches() {
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | null
  const [selectedBranch, setSelectedBranch] = useState(null)
  const [form, setForm] = useState(EMPTY_BRANCH)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [membersBranch, setMembersBranch] = useState(null)
  const [members, setMembers] = useState([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const refreshBranches = async () => {
    const res = await api.get('/branches/')
    setBranches(Array.isArray(res.data) ? res.data : [])
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await api.get('/branches/')
        if (!active) return
        setBranches(Array.isArray(res.data) ? res.data : [])
      } catch {
        if (active) setError('Unable to load branches / areas.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  const totalStaff = branches.reduce((sum, b) => sum + (b.employee_count || 0), 0)

  const openCreate = () => {
    setForm({
      ...EMPTY_BRANCH,
      branch_code: `BR-${String(branches.length + 1).padStart(2, '0')}`,
    })
    setSelectedBranch(null)
    setFormError('')
    setModalMode('create')
  }

  const openEdit = (br) => {
    setSelectedBranch(br)
    setForm({
      branch_code: br.branch_code || '',
      branch_name: br.branch_name || '',
      location: br.location || '',
      description: br.description || '',
    })
    setFormError('')
    setModalMode('edit')
  }

  const openMembers = async (br) => {
    setMembersBranch(br)
    setMembersLoading(true)
    try {
      const res = await api.get(`/branches/${br.id}/employees`)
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
        await api.post('/branches/', form)
        setFeedback(`Created branch/area ${form.branch_name}.`)
      } else if (modalMode === 'edit' && selectedBranch) {
        await api.put(`/branches/${selectedBranch.id}`, form)
        setFeedback(`Updated branch/area ${form.branch_name}.`)
      }
      await refreshBranches()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save branch / area.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/branches/${deleteTarget.id}`)
      setFeedback(`Deleted branch/area ${deleteTarget.branch_name}.`)
      setDeleteTarget(null)
      await refreshBranches()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete branch / area.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell
      title="Branch & Area Master"
      subtitle={`${branches.length} locations · ${totalStaff.toLocaleString()} assigned employees`}
      actions={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Add branch / area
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
          Loading branches &amp; areas...
        </div>
      ) : branches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No branches or work areas created yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Add locations (e.g., Head Office, Plant A, Site 2) to link employees, biometric devices, and branch attendance rules.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {branches.map((br) => {
            const count = br.employee_count || 0
            const pct = totalStaff > 0 ? Math.round((count / totalStaff) * 100) : 0

            return (
              <div
                key={br.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-teal-50 p-2 text-teal-700">
                        <MapPin size={18} />
                      </span>
                      <div>
                        <span className="font-mono text-xs text-slate-500">
                          {br.branch_code}
                        </span>
                        <h2 className="text-base font-semibold text-slate-900">
                          {br.branch_name}
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(br)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Edit branch"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(br)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Delete branch"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {br.location && (
                    <p className="mt-2 text-xs font-medium text-teal-800">{br.location}</p>
                  )}
                  <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                    {br.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span className="tabular-nums font-semibold text-slate-700">
                      {count} employees ({pct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => openMembers(br)}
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
        title={modalMode === 'create' ? 'Add branch / area' : 'Edit branch / area'}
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
              Branch Code *
            </label>
            <input
              type="text"
              required
              value={form.branch_code}
              onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
              placeholder="e.g. BR-HQ"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Branch / Area Name *
            </label>
            <input
              type="text"
              required
              value={form.branch_name}
              onChange={(e) => setForm({ ...form, branch_name: e.target.value })}
              placeholder="e.g. Head Office"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              City / Site Address
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Riyadh Industrial Zone"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Description
            </label>
            <textarea
              rows={2}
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
              {saving ? 'Saving...' : 'Save branch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Members Modal */}
      <Modal
        open={Boolean(membersBranch)}
        onClose={() => setMembersBranch(null)}
        title={membersBranch ? `${membersBranch.branch_name} Staff` : 'Branch Staff'}
        subtitle={`${members.length} employees in this branch / area`}
        size="lg"
      >
        {membersLoading ? (
          <p className="text-sm text-slate-500">Loading staff...</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-slate-500">No employees assigned to this branch.</p>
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
        title="Delete branch / area"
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
          Delete <strong>{deleteTarget?.branch_name}</strong>? Linked employees will remain intact.
        </p>
      </Modal>
    </AppShell>
  )
}

export default Branches

