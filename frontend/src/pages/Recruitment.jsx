import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'

function defaultDeadlineIso() {
  return new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
}

function Recruitment() {
  const [recruitments, setRecruitments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => ({
    job_title: '',
    department: 'Engineering',
    job_description: '',
    vacancies: 1,
    employment_type: 'Full-Time',
    location: 'Bengaluru',
    application_deadline: defaultDeadlineIso(),
    status: 'Open',
  }))

  const refresh = async () => {
    const res = await api.get('/recruitments/')
    setRecruitments(Array.isArray(res.data) ? res.data : res.data.recruitments || [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const res = await api.get('/recruitments/')
        if (!active) return
        setRecruitments(Array.isArray(res.data) ? res.data : res.data.recruitments || [])
      } catch {
        if (active) setError('Unable to load recruitment records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.post('/recruitments/', {
        ...form,
        vacancies: Number(form.vacancies),
      })
      setModalOpen(false)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to create job opening.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    await api.delete(`/recruitments/${id}`)
    await refresh()
  }

  return (
    <AppShell
      title="Recruitment"
      subtitle="Optional Phase 2 module — active job openings"
      actions={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Add opening
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading job openings...</p>
        ) : recruitments.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No job openings posted.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Job Title</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Vacancies</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recruitments.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{job.job_title}</p>
                      <p className="text-xs text-slate-500 line-clamp-1">{job.job_description}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{job.department}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{job.vacancies}</td>
                    <td className="px-4 py-3 text-slate-600">{job.employment_type}</td>
                    <td className="px-4 py-3 text-slate-600">{job.location || '—'}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">{job.application_deadline || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(job.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add job opening">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Job Title *</label>
              <input
                type="text"
                required
                value={form.job_title}
                onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Department *</label>
              <input
                type="text"
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Vacancies *</label>
              <input
                type="number"
                min="1"
                required
                value={form.vacancies}
                onChange={(e) => setForm({ ...form, vacancies: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description *</label>
            <textarea
              rows={3}
              required
              value={form.job_description}
              onChange={(e) => setForm({ ...form, job_description: e.target.value })}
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
              {saving ? 'Saving...' : 'Post opening'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default Recruitment
