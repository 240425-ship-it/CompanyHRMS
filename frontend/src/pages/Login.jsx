import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react'
import api from '../services/api'
import { setToken } from '../utils/auth'

function Login() {
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [honeypot, setHoneypot] = useState('')

  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const validateLogin = () => {
    const errs = {}
    if (!username.trim()) errs.username = 'Username is required.'
    if (!password) errs.password = 'Password is required.'
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')

    if (honeypot.trim()) {
      setError('Submission blocked by spam protection.')
      return
    }
    if (!validateLogin()) return

    setLoading(true)

    try {
      const response = await api.post('/users/login', {
        username: username.trim(),
        password,
        website: honeypot,
      })
      setToken(response.data.access_token)
      navigate('/', { replace: true })
    } catch (err) {
      if (!err.response) {
        setError('Cannot reach the backend server. Make sure FastAPI is running on port 8000.')
      } else {
        setError(err.response?.data?.detail || 'Sign in failed. Check your credentials.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/favicon.svg"
            alt="CompanyHRMS logo"
            className="h-12 w-12 rounded-xl shadow-sm"
          />
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            Company<span className="text-teal-700">HRMS</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Human Resource Management Portal
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-4 mb-6">
            <span className="rounded-lg bg-teal-50 p-2 text-teal-800">
              <Lock size={16} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sign in to your account</h2>
              <p className="text-xs text-slate-600">Internal access for company staff</p>
            </div>
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} noValidate className="space-y-4">
            <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <label htmlFor="website-hp-login">Website</label>
              <input
                id="website-hp-login"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-slate-800">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                placeholder="Enter username"
                autoComplete="username"
                required
              />
              {fieldErrors.username && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.username}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-slate-800">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition"
            >
              <span>{loading ? 'Signing in...' : 'Sign in to HR Portal'}</span>
              {!loading && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            Accounts are provisioned internally by HR or System Administrators.
          </p>

          <div className="mt-5 border-t border-slate-200 pt-4 flex items-center justify-center gap-4 text-xs text-slate-600">
            <Link to="/privacy" className="font-medium hover:text-teal-800 hover:underline">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/terms" className="font-medium hover:text-teal-800 hover:underline">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
