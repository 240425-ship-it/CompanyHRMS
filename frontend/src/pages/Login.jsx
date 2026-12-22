import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Database, KeyRound, ShieldCheck, UserPlus, Users } from 'lucide-react'
import api, { isMockModeEnabled, setApiMode } from '../services/api'
import { setToken } from '../utils/auth'

const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    username: 'admin',
    password: 'Admin@123',
    note: 'Full access across 512+ staff & settings',
    icon: ShieldCheck,
  },
  {
    label: 'HR Manager',
    username: 'hr',
    password: 'Hr@12345',
    note: 'Employees, leaves, attendance & payroll',
    icon: Users,
  },
  {
    label: 'Employee',
    username: 'emp001',
    password: 'Emp@12345',
    note: 'Self-service profile, attendance & leave',
    icon: Building2,
  },
]

function Login() {
  const navigate = useNavigate()

  const [tab, setTab] = useState('login')
  const [mockMode, setMockMode] = useState(() => isMockModeEnabled())

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regEmployeeId, setRegEmployeeId] = useState('')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const handleToggleApiMode = (nextMock) => {
    setApiMode(nextMock ? 'mock' : 'live')
    setMockMode(nextMock)
    setError('')
    setSuccess('')
  }

  const signInWithCredentials = async (user, pass) => {
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      const response = await api.post('/users/login', {
        username: user,
        password: pass,
      })
      setToken(response.data.access_token)
      navigate('/', { replace: true })
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          (mockMode
            ? 'Sign in failed. Check your credentials.'
            : 'Unable to reach FastAPI server at http://127.0.0.1:8000.')
      )
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    await signInWithCredentials(username, password)
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      await api.post('/users/register', {
        username: regUsername,
        email: regEmail,
        password: regPassword,
        role: 'Employee',
        employee_id: regEmployeeId ? Number(regEmployeeId) : null,
      })
      setSuccess('Account created. Sign in with your new credentials.')
      setUsername(regUsername)
      setPassword(regPassword)
      setRegUsername('')
      setRegEmail('')
      setRegPassword('')
      setRegEmployeeId('')
      setTab('login')
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Brand & Demo Info */}
        <div className="lg:col-span-5 rounded-2xl bg-slate-900 p-7 text-white flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-teal-300">
              <Database size={14} />
              <span>{mockMode ? 'Dummy Backend Active' : 'Live FastAPI Mode'}</span>
            </div>

            <h1 className="mt-6 text-3xl font-bold tracking-tight">
              Company<span className="text-teal-400">HRMS</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Minimal HR operations for 500+ staff — employee records, departments, daily attendance, leave approvals, and monthly payroll in one workspace.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-800/60 p-4">
              <p className="text-xs font-semibold text-slate-300">API Connection</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleApiMode(true)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                    mockMode
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Dummy Backend
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleApiMode(false)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                    !mockMode
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Live FastAPI
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                {mockMode
                  ? 'Runs offline with 512 seeded employees stored in browser localStorage.'
                  : 'Connects directly to your friend’s FastAPI backend at http://127.0.0.1:8000.'}
              </p>
            </div>

            <p className="text-xs text-slate-500">
              CompanyHRMS Workspace
            </p>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-4 mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('login')
                setError('')
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === 'login'
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <KeyRound size={16} />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register')
                setError('')
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === 'register'
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserPlus size={16} />
              Employee Signup
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {success}
            </div>
          )}

          {tab === 'login' ? (
            <>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    placeholder="Enter username"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    placeholder="Enter password"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition"
                >
                  {loading ? 'Signing in...' : 'Sign in'}
                </button>
              </form>

              {mockMode && (
                <div className="mt-7 border-t border-slate-200 pt-5">
                  <p className="text-xs font-semibold text-slate-500 mb-3">
                    Quick demo sign-in (Dummy Backend)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {DEMO_ACCOUNTS.map((acc) => {
                      const Icon = acc.icon
                      return (
                        <button
                          key={acc.username}
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setUsername(acc.username)
                            setPassword(acc.password)
                            signInWithCredentials(acc.username, acc.password)
                          }}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left hover:border-teal-400 hover:bg-teal-50/50 transition disabled:opacity-50"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Icon size={14} className="text-teal-700" />
                            <span>{acc.label}</span>
                          </div>
                          <p className="mt-1 text-[11px] font-mono text-slate-500">
                            {acc.username} / {acc.password}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                            {acc.note}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Username
                  </label>
                  <input
                    type="text"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                    placeholder="e.g. ananya.hr"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Employee Record ID (optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={regEmployeeId}
                    onChange={(e) => setRegEmployeeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                    placeholder="e.g. 10"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Work Email
                </label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  placeholder="name@company.com"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  placeholder="At least 8 characters"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition"
              >
                {loading ? 'Creating account...' : 'Create employee account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default Login
