import { useEffect, useMemo, useState } from 'react'
import { Plus, CheckCircle2, FileText, Pencil, Trash2, Printer, Sparkles } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api from '../services/api'

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

function getDefaultPayrollForm() {
  const now = new Date()
  return {
    employee_id: '1',
    pay_month: String(now.getMonth() + 1),
    pay_year: String(now.getFullYear()),
    basic_salary: '45000',
    allowances: '6000',
    deductions: '2000',
    payment_status: 'Pending',
  }
}

function Payroll() {

  const [payrolls, setPayrolls] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [statusFilter, setStatusFilter] = useState('all')
  const [monthFilter, setMonthFilter] = useState('all')

  const [modalMode, setModalMode] = useState(null) // 'create' | 'edit' | 'generate' | null
  const [editing, setEditing] = useState(null)
  const [payslip, setPayslip] = useState(null)
  const [form, setForm] = useState(getDefaultPayrollForm)
  const [genForm, setGenForm] = useState(() => {
    const now = new Date()
    return {
      pay_month: String(now.getMonth() + 1),
      pay_year: String(now.getFullYear()),
      branch_area: '',
    }
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const refreshPayroll = async () => {
    const [payRes, empRes] = await Promise.all([
      api.get('/payroll/'),
      api.get('/employees/'),
    ])
    setPayrolls(Array.isArray(payRes.data) ? payRes.data : payRes.data.payrolls || [])
    setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [payRes, empRes] = await Promise.all([
          api.get('/payroll/'),
          api.get('/employees/'),
        ])
        if (!active) return
        setPayrolls(Array.isArray(payRes.data) ? payRes.data : payRes.data.payrolls || [])
        setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
      } catch {
        if (active) setError('Unable to load payroll records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  const employeeMap = useMemo(() => {
    const map = new Map()
    for (const emp of employees) {
      map.set(emp.id, emp)
    }
    return map
  }, [employees])

  const filteredPayrolls = useMemo(() => {
    return payrolls.filter((p) => {
      if (statusFilter !== 'all' && p.payment_status !== statusFilter) return false
      if (monthFilter !== 'all' && String(p.pay_month) !== String(monthFilter)) return false
      return true
    })
  }, [payrolls, statusFilter, monthFilter])

  const totals = useMemo(() => {
    const totalNet = filteredPayrolls.reduce((sum, p) => sum + Number(p.net_salary || 0), 0)
    const paidSum = filteredPayrolls
      .filter((p) => p.payment_status === 'Paid')
      .reduce((sum, p) => sum + Number(p.net_salary || 0), 0)
    const pendingSum = filteredPayrolls
      .filter((p) => p.payment_status !== 'Paid')
      .reduce((sum, p) => sum + Number(p.net_salary || 0), 0)
    return { totalNet, paidSum, pendingSum }
  }, [filteredPayrolls])

  const previewNet =
    Number(form.basic_salary || 0) +
    Number(form.allowances || 0) -
    Number(form.deductions || 0)

  const openCreate = () => {
    const defaults = getDefaultPayrollForm()
    const firstEmp = employees[0]
    setEditing(null)
    setForm({
      ...defaults,
      employee_id: String(firstEmp?.id || 1),
      basic_salary: String(firstEmp?.basic_salary ?? defaults.basic_salary),
      allowances: String(firstEmp?.allowances ?? defaults.allowances),
      deductions: String(firstEmp?.default_deductions ?? defaults.deductions),
    })
    setFormError('')
    setModalMode('create')
  }

  const handleSelectEmployeeForPayroll = (empIdStr) => {
    const emp = employeeMap.get(Number(empIdStr))
    if (emp && modalMode === 'create') {
      setForm((prev) => ({
        ...prev,
        employee_id: empIdStr,
        basic_salary: String(emp.basic_salary ?? 0),
        allowances: String(emp.allowances ?? 0),
        deductions: String(emp.default_deductions ?? 0),
      }))
    } else {
      setForm((prev) => ({ ...prev, employee_id: empIdStr }))
    }
  }

  const handleGenerateMonthly = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      const res = await api.post('/payroll/generate-monthly', {
        pay_month: Number(genForm.pay_month),
        pay_year: Number(genForm.pay_year),
        branch_area: genForm.branch_area.trim() || null,
      })
      setFeedback(
        `${res.data.message} (${res.data.skipped_existing} already existed, ${res.data.skipped_no_salary} had zero base salary.)`
      )
      await refreshPayroll()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to generate monthly payroll.')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (p) => {
    setEditing(p)
    setForm({
      employee_id: String(p.employee_id),
      pay_month: String(p.pay_month),
      pay_year: String(p.pay_year),
      basic_salary: String(p.basic_salary),
      allowances: String(p.allowances),
      deductions: String(p.deductions),
      payment_status: p.payment_status,
    })
    setFormError('')
    setModalMode('edit')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')

    const basic = Number(form.basic_salary)
    const allowances = Number(form.allowances || 0)
    const deductions = Number(form.deductions || 0)

    if (Number.isNaN(basic) || basic < 0 || allowances < 0 || deductions < 0) {
      setFormError('Salary, allowances, and deductions must be zero or positive numbers.')
      return
    }
    if (basic + allowances - deductions < 0) {
      setFormError('Deductions cannot exceed total earnings.')
      return
    }

    setSaving(true)

    const payload = {
      employee_id: Number(form.employee_id),
      pay_month: Number(form.pay_month),
      pay_year: Number(form.pay_year),
      basic_salary: Number(form.basic_salary),
      allowances: Number(form.allowances || 0),
      deductions: Number(form.deductions || 0),
      payment_status: form.payment_status,
      payment_date:
        form.payment_status === 'Paid' ? new Date().toISOString().slice(0, 10) : null,
    }

    try {
      if (modalMode === 'create') {
        await api.post('/payroll/', payload)
        setFeedback('Payroll entry created.')
      } else if (modalMode === 'edit' && editing) {
        await api.put(`/payroll/${editing.id}`, payload)
        setFeedback('Payroll entry updated.')
      }
      await refreshPayroll()
      setModalMode(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save payroll record.')
    } finally {
      setSaving(false)
    }
  }

  const handleMarkPaid = async (id) => {
    try {
      await api.put(`/payroll/${id}/pay`)
      setFeedback('Marked salary as paid.')
      await refreshPayroll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to mark salary as paid.')
    }
  }

  const handleDelete = async (id) => {
    try {
      await api.delete(`/payroll/${id}`)
      setFeedback('Payroll record deleted.')
      await refreshPayroll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete payroll record.')
    }
  }

  const payslipEmployee = payslip ? employeeMap.get(payslip.employee_id) : null

  return (
    <AppShell
      title="Payroll"
      subtitle="Monthly salary registers, payouts, and employee payslips"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All months</option>
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError('')
                setModalMode('generate')
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Sparkles size={15} />
              Generate monthly
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus size={16} />
              Create payroll
            </button>
          </div>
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

      {/* Totals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Net Payroll ({filteredPayrolls.length})</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(totals.totalNet)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Disbursed (Paid)</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatMoney(totals.paidSum)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pending Payouts</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {formatMoney(totals.pendingSum)}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500">Loading payroll records...</p>
        ) : filteredPayrolls.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No payroll records match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Basic</th>
                  <th className="px-4 py-3">Allowances</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Salary</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayrolls.map((p) => {
                  const emp = employeeMap.get(p.employee_id)
                  const isPaid = p.payment_status === 'Paid'

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {emp ? emp.name : `Employee #${p.employee_id}`}
                        </p>
                        {emp && (
                          <p className="font-mono text-xs text-slate-500">{emp.employee_id}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">
                        {MONTHS[(p.pay_month || 1) - 1]} {p.pay_year}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{formatMoney(p.basic_salary)}</td>
                      <td className="px-4 py-3 tabular-nums text-emerald-700">+{formatMoney(p.allowances)}</td>
                      <td className="px-4 py-3 tabular-nums text-rose-700">-{formatMoney(p.deductions)}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-slate-900">
                        {formatMoney(p.net_salary)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.payment_status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(p.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 size={13} /> Mark paid
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPayslip(p)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            title="View payslip"
                          >
                            <FileText size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                            title="Edit"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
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

      {/* Create / Edit Payroll Modal */}
      <Modal
        open={modalMode === 'create' || modalMode === 'edit'}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Create payroll entry' : 'Edit payroll entry'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
            <select
              value={form.employee_id}
              onChange={(e) => handleSelectEmployeeForPayroll(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employee_id} — {emp.name}
                </option>
              ))}
            </select>
            {modalMode === 'create' && (
              <p className="mt-1 text-[11px] text-slate-500">
                Salary figures auto-fill from the employee&apos;s profile defaults.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pay Month *</label>
              <select
                value={form.pay_month}
                onChange={(e) => setForm({ ...form, pay_month: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pay Year *</label>
              <input
                type="number"
                min="2000"
                required
                value={form.pay_year}
                onChange={(e) => setForm({ ...form, pay_year: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Basic Salary *</label>
              <input
                type="number"
                min="0"
                required
                value={form.basic_salary}
                onChange={(e) => setForm({ ...form, basic_salary: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Allowances</label>
              <input
                type="number"
                min="0"
                value={form.allowances}
                onChange={(e) => setForm({ ...form, allowances: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Deductions</label>
              <input
                type="number"
                min="0"
                value={form.deductions}
                onChange={(e) => setForm({ ...form, deductions: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-sm">
            <span className="text-slate-600 font-medium">Calculated Net Salary</span>
            <span className={`text-base font-bold tabular-nums ${previewNet < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {formatMoney(previewNet)}
            </span>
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
              {saving ? 'Saving...' : 'Save payroll'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Generate Monthly Payroll Modal */}
      <Modal
        open={modalMode === 'generate'}
        onClose={() => setModalMode(null)}
        title="Generate monthly payroll"
        subtitle="Automatically build pending payroll slips from employee salary profiles"
        size="sm"
      >
        <form onSubmit={handleGenerateMonthly} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pay Month *</label>
              <select
                value={genForm.pay_month}
                onChange={(e) => setGenForm({ ...genForm, pay_month: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pay Year *</label>
              <input
                type="number"
                min="2000"
                required
                value={genForm.pay_year}
                onChange={(e) => setGenForm({ ...genForm, pay_year: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Branch / Area Filter (Optional)</label>
            <input
              type="text"
              value={genForm.branch_area}
              onChange={(e) => setGenForm({ ...genForm, branch_area: e.target.value })}
              placeholder="Leave blank for all employees"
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
              {saving ? 'Generating...' : 'Generate payroll'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Payslip Modal */}
      <Modal
        open={Boolean(payslip)}
        onClose={() => setPayslip(null)}
        title="Employee Payslip"
        subtitle={
          payslip
            ? `${MONTHS[(payslip.pay_month || 1) - 1]} ${payslip.pay_year}`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayslip(null)}
              className="no-print rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Printer size={15} />
              Print payslip
            </button>
          </>
        }
      >
        {payslip && (
          <div className="print-area space-y-5 text-sm">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-lg font-bold text-slate-900">CompanyHRMS</p>
                <p className="text-xs text-slate-500">Salary Statement</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-slate-900">
                  {MONTHS[(payslip.pay_month || 1) - 1]} {payslip.pay_year}
                </p>
                <StatusBadge status={payslip.payment_status} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-xs">
              <div>
                <p className="text-slate-500">Employee Name</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {payslipEmployee?.name || `Employee #${payslip.employee_id}`}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Employee ID</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                  {payslipEmployee?.employee_id || payslip.employee_id}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Department</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {payslipEmployee?.department_name || 'Unassigned'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Payment Date</p>
                <p className="mt-0.5 font-medium text-slate-800 tabular-nums">
                  {payslip.payment_date || 'Pending'}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-600">Basic Salary</span>
                <span className="font-medium tabular-nums">{formatMoney(payslip.basic_salary)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-600">Allowances</span>
                <span className="font-medium text-emerald-700 tabular-nums">
                  +{formatMoney(payslip.allowances)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-600">Deductions</span>
                <span className="font-medium text-rose-700 tabular-nums">
                  -{formatMoney(payslip.deductions)}
                </span>
              </div>
              <div className="flex justify-between bg-slate-50 px-4 py-3 font-bold text-slate-900">
                <span>Net Pay</span>
                <span className="tabular-nums">{formatMoney(payslip.net_salary)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  )
}

export default Payroll
