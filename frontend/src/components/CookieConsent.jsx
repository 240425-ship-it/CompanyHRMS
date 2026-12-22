import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cookie } from 'lucide-react'
import { getCookieConsent, setCookieConsent } from '../utils/analytics'

function CookieConsent() {
  const [visible, setVisible] = useState(() => getCookieConsent() === null)

  if (!visible) return null

  const choose = (level) => {
    setCookieConsent(level)
    setVisible(false)
  }

  return (
    <div
      role="dialog"
      aria-label="Cookie and storage preferences"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-3xl rounded-xl border border-slate-300 bg-slate-900 p-4 text-white shadow-2xl sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-lg bg-slate-800 p-2 text-teal-400 shrink-0">
            <Cookie size={18} aria-hidden="true" />
          </span>
          <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <p className="font-semibold text-white">Cookie &amp; Privacy Preferences</p>
            <p className="mt-0.5 text-slate-300">
              We use essential browser storage for secure HR sign-in sessions and optional analytics to improve reliability.{' '}
              <Link to="/privacy" className="font-medium text-teal-300 underline hover:text-teal-200">
                Privacy Policy
              </Link>
              {' · '}
              <Link to="/terms" className="font-medium text-teal-300 underline hover:text-teal-200">
                Terms
              </Link>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="rounded-lg border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500 transition"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}

export default CookieConsent

