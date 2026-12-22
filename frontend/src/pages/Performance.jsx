import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import api from '../services/api'

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function Performance() {
  const [performances, setPerformances] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => ({
    employee_id: '3',
    review_date: todayIso(),
    reviewer_name: 'Arjun Menon',
    rating: '5',
    strengths: '',
    areas_for_improvement: '',
    feedback: '',
  }))

  const refresh = async () => {
    const res = await api.get('/performances/')
    setPerformances(Array.isArray(res.data) ? res.data : [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const res = await api.get('/performances/')
        if (active) setPerformances(Array.isArray(res.data) ? res.data : [])
      } catch {
        if (active) setError('Unable to load performance records.')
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
      await api.post('/performances/', {
        ...form,
        employee_id: Number(form.employee_id),
        rating: Number(form.rating),
      })
      setModalOpen(false)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to save performance review.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    await api.delete(`/performances/${id}`)
    await refresh()
  }

  return (
    <AppShell
      title="Performance"
      subtitle="Optional Phase 2 module — employee evaluations & reviews"
      actions={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Add review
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
          <p className="p-8 text-sm text-slate-500">Loading performance reviews...</p>
        ) : performances.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No performance reviews recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Review Date</th>
                  <th className="px-4 py-3">Reviewer</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Strengths</th>
                  <th className="px-4 py-3">Feedback</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {performances.map((perf) => (
                  <tr key={perf.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 tabular-nums font-medium text-slate-800">
                      #{perf.employee_id}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">{perf.review_date}</td>
                    <td className="px-4 py-3 text-slate-700">{perf.reviewer_name}</td>
                    <td className="px-4 py-3 font-semibold text-teal-700 tabular-nums">
                      {perf.rating}/5
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs">{perf.strengths || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs">{perf.feedback || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(perf.id)}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add performance review">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee ID *</label>
              <input
                type="number"
                min="1"
                required
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Rating (1–5) *</label>
              <input
                type="number"
                min="1"
                max="5"
                required
                value={form.rating}
                onChange={(e) => setForm({ ...form, rating: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reviewer *</label>
              <input
                type="text"
                required
                value={form.reviewer_name}
                onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Review Date *</label>
              <input
                type="date"
                required
                value={form.review_date}
                onChange={(e) => setForm({ ...form, review_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Strengths</label>
            <textarea
              rows={2}
              value={form.strengths}
              onChange={(e) => setForm({ ...form, strengths: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Feedback</label>
            <textarea
              rows={2}
              value={form.feedback}
              onChange={(e) => setForm({ ...form, feedback: e.target.value })}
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
              {saving ? 'Saving...' : 'Save review'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  )
}

export default Performance
