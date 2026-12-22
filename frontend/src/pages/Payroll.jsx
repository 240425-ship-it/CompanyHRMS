
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Wallet, ArrowLeft } from 'lucide-react'
import api from '../services/api'

function Payroll() {
  const navigate = useNavigate()

  const [payrolls, setPayrolls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchPayroll = async () => {
      try {
        const response = await api.get('/payroll/')
        const data = response.data

        setPayrolls(
          Array.isArray(data) ? data : data.payrolls || []
        )
      } catch (err) {
        setError('Unable to load payroll records.')
      } finally {
        setLoading(false)
      }
    }

    fetchPayroll()
  }, [])

  const formatMoney = (amount) =>
    `₹${Number(amount || 0).toLocaleString('en-IN')}`

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="max-w-7xl mx-auto">

        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-blue-600 mb-6 hover:text-blue-800"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-3 mb-8">
          <div className="bg-blue-600 text-white p-3 rounded-xl">
            <Wallet size={26} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Payroll Management
            </h1>
            <p className="text-slate-500">
              View employee salary and payment records
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-5 mb-6">
          <p className="text-slate-500 text-sm">Total Payroll Records</p>
          <h2 className="text-3xl font-bold text-slate-800 mt-2">
            {payrolls.length}
          </h2>
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading payroll records...
            </p>
          ) : error ? (
            <p className="p-8 text-center text-red-500">{error}</p>
          ) : payrolls.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              No payroll records found.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-4">Employee ID</th>
                  <th className="p-4">Month</th>
                  <th className="p-4">Year</th>
                  <th className="p-4">Basic Salary</th>
                  <th className="p-4">Allowances</th>
                  <th className="p-4">Deductions</th>
                  <th className="p-4">Net Salary</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Payment Date</th>
                </tr>
              </thead>

              <tbody>
                {payrolls.map((payroll) => (
                  <tr
                    key={payroll.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-4">{payroll.employee_id}</td>
                    <td className="p-4">{payroll.pay_month}</td>
                    <td className="p-4">{payroll.pay_year}</td>
                    <td className="p-4">{formatMoney(payroll.basic_salary)}</td>
                    <td className="p-4">{formatMoney(payroll.allowances)}</td>
                    <td className="p-4">{formatMoney(payroll.deductions)}</td>
                    <td className="p-4 font-semibold">
                      {formatMoney(payroll.net_salary)}
                    </td>
                    <td className="p-4">
                      <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-xs">
                        {payroll.payment_status}
                      </span>
                    </td>
                    <td className="p-4">
                      {payroll.payment_date || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

        </div>
      </div>
    </div>
  )
}

export default Payroll
