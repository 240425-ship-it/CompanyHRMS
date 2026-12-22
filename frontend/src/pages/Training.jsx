
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import { ArrowLeft, GraduationCap, MapPin, CalendarDays, User } from 'lucide-react'

function Training() {
  const navigate = useNavigate()

  const [trainings, setTrainings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchTrainings = async () => {
      try {
        const response = await api.get('/trainings/')
        setTrainings(response.data)
      } catch (err) {
        console.error('Error fetching trainings:', err)
        setError('Unable to load training records.')
      } finally {
        setLoading(false)
      }
    }

    fetchTrainings()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <button
          onClick={() => navigate('/')}
          className="mb-6 flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Training Management
            </h1>
            <p className="mt-2 text-slate-500">
              Manage and view employee training programs.
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
            <div className="rounded-lg bg-blue-100 p-3 text-blue-600">
              <GraduationCap size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-500">Total Trainings</p>
              <p className="text-2xl font-bold text-slate-800">
                {trainings.length}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-5">
            <h2 className="text-lg font-semibold text-slate-800">
              Training Records
            </h2>
          </div>

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading training records...
            </p>
          ) : error ? (
            <p className="p-8 text-center text-red-500">{error}</p>
          ) : trainings.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              No training records found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-6 py-4">ID</th>
                    <th className="px-6 py-4">Training Title</th>
                    <th className="px-6 py-4">Trainer</th>
                    <th className="px-6 py-4">Employee ID</th>
                    <th className="px-6 py-4">Start Date</th>
                    <th className="px-6 py-4">End Date</th>
                    <th className="px-6 py-4">Location</th>
                    <th className="px-6 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {trainings.map((training) => (
                    <tr key={training.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 font-medium text-slate-700">
                        {training.id}
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-800">
                          {training.training_title}
                        </p>
                        <p className="mt-1 max-w-xs text-xs text-slate-500">
                          {training.description}
                        </p>
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        <span className="flex items-center gap-2">
                          <User size={15} />
                          {training.trainer_name}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        {training.employee_id}
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        {training.start_date}
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        {training.end_date}
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        <span className="flex items-center gap-1">
                          <MapPin size={15} />
                          {training.location}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                          {training.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}

export default Training
