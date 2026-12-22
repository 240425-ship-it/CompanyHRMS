
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, ArrowLeft } from 'lucide-react'
import api from '../services/api'

function LeaveManagement() {
  const navigate = useNavigate()

  const [leaves, setLeaves] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchLeaves = async () => {
      try {
        const response = await api.get('/leaves/')
        const data = response.data

        setLeaves(
          Array.isArray(data) ? data : data.leaves || []
        )
      } catch (err) {
        setError('Unable to load leave records.')
      } finally {
        setLoading(false)
      }
    }

    fetchLeaves()
  }, [])

  const getStatusStyle = (status) => {
    const value = status?.toLowerCase()

    if (value === 'approved') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'rejected') {
      return 'bg-red-100 text-red-700'
    }

    return 'bg-yellow-100 text-yellow-700'
  }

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
            <CalendarDays size={26} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Leave Management
            </h1>
            <p className="text-slate-500">
              View and manage employee leave requests
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-5 mb-6">
          <p className="text-slate-500 text-sm">
            Total Leave Requests
          </p>

          <h2 className="text-3xl font-bold text-slate-800 mt-2">
            {leaves.length}
          </h2>
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading leave records...
            </p>
          ) : error ? (
            <p className="p-8 text-center text-red-500">
              {error}
            </p>
          ) : leaves.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              No leave requests found.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-4">Employee ID</th>
                  <th className="p-4">Leave Type</th>
                  <th className="p-4">Start Date</th>
                  <th className="p-4">End Date</th>
                  <th className="p-4">Reason</th>
                  <th className="p-4">Applied Date</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {leaves.map((leave) => (
                  <tr
                    key={leave.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-4">{leave.employee_id}</td>
                    <td className="p-4">{leave.leave_type}</td>
                    <td className="p-4">{leave.start_date}</td>
                    <td className="p-4">{leave.end_date}</td>
                    <td className="p-4">{leave.reason || '—'}</td>
                    <td className="p-4">{leave.applied_date || '—'}</td>

                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs ${getStatusStyle(leave.status)}`}>
                        {leave.status || 'Pending'}
                      </span>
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

export default LeaveManagement
