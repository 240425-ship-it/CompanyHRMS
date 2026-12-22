
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, ArrowLeft } from 'lucide-react'
import api from '../services/api'

function Attendance() {
  const navigate = useNavigate()

  const [attendance, setAttendance] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchAttendance = async () => {
      try {
        const response = await api.get('/attendance/')
        const data = response.data

        setAttendance(
          Array.isArray(data) ? data : data.attendance || []
        )
      } catch (err) {
        setError('Unable to load attendance records.')
      } finally {
        setLoading(false)
      }
    }

    fetchAttendance()
  }, [])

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
            <CalendarCheck size={26} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Attendance Management
            </h1>
            <p className="text-slate-500">
              View employee attendance records
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-5 mb-6">
          <p className="text-slate-500 text-sm">
            Total Attendance Records
          </p>
          <h2 className="text-3xl font-bold text-slate-800 mt-2">
            {attendance.length}
          </h2>
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading attendance records...
            </p>
          ) : error ? (
            <p className="p-8 text-center text-red-500">
              {error}
            </p>
          ) : attendance.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              No attendance records found.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-4">Employee ID</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Check In</th>
                  <th className="p-4">Check Out</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Remarks</th>
                </tr>
              </thead>

              <tbody>
                {attendance.map((record) => (
                  <tr
                    key={record.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="p-4">{record.employee_id}</td>
                    <td className="p-4">{record.attendance_date}</td>
                    <td className="p-4">{record.check_in || '—'}</td>
                    <td className="p-4">{record.check_out || '—'}</td>

                    <td className="p-4">
                      <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs">
                        {record.status}
                      </span>
                    </td>

                    <td className="p-4">
                      {record.remarks || '—'}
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

export default Attendance
