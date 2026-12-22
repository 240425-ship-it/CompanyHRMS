
import { useEffect, useState } from 'react'
import api from '../services/api'
import { Users, ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

function Employees() {
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const response = await api.get('/employees/')
        const data = Array.isArray(response.data)
          ? response.data
          : response.data.employees || []

        setEmployees(data)
      } catch (err) {
        console.error('Error fetching employees:', err)
        setError('Unable to load employees.')
      } finally {
        setLoading(false)
      }
    }

    fetchEmployees()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-blue-600 mb-6"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-3 mb-6">
          <Users size={30} className="text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              Employees
            </h1>
            <p className="text-sm text-slate-500">
              Manage company employee records
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {loading ? (
            <p className="p-6 text-slate-500">Loading employees...</p>
          ) : error ? (
            <p className="p-6 text-red-500">{error}</p>
          ) : employees.length === 0 ? (
            <p className="p-6 text-slate-500">No employees found.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-4">Employee ID</th>
                  <th className="p-4">Name</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Phone</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr
                    key={employee.id || employee.employee_id}
                    className="border-t border-slate-100"
                  >
                    <td className="p-4">{employee.employee_id}</td>
                    <td className="p-4 font-medium">{employee.name}</td>
                    <td className="p-4">{employee.email_address}</td>
                    <td className="p-4">{employee.phone_no}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="text-sm text-slate-500 mt-4">
          Total employees: {employees.length}
        </p>
      </div>
    </div>
  )
}

export default Employees
