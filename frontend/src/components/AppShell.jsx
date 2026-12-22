import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  UserRound,
  Users,
  Building2,
  CalendarCheck,
  CalendarDays,
  Wallet,
  ShieldCheck,
  BriefcaseBusiness,
  GraduationCap,
  ChartNoAxesCombined,
  Search,
  Menu,
  X,
  LogOut,
  RotateCcw,
  Database,
} from 'lucide-react'
import { clearSession, getCurrentSessionUser } from '../utils/auth'
import { isMockModeEnabled, resetDemoData, setApiMode } from '../services/api'

const coreMenuItems = [
  { name: 'Dashboard', icon: LayoutDashboard, path: '/', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'My Profile', icon: UserRound, path: '/profile', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Employees', icon: Users, path: '/employees', roles: ['Admin', 'HR'] },
  { name: 'Departments', icon: Building2, path: '/departments', roles: ['Admin', 'HR'] },
  { name: 'Attendance', icon: CalendarCheck, path: '/attendance', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Leave Management', icon: CalendarDays, path: '/leaves', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Payroll', icon: Wallet, path: '/payroll', roles: ['Admin', 'HR'] },
  { name: 'Users & Roles', icon: ShieldCheck, path: '/users', roles: ['Admin', 'HR'] },
]

const secondaryMenuItems = [
  { name: 'Recruitment', icon: BriefcaseBusiness, path: '/recruitments', roles: ['Admin', 'HR'] },
  { name: 'Training', icon: GraduationCap, path: '/training', roles: ['Admin', 'HR'] },
  { name: 'Performance', icon: ChartNoAxesCombined, path: '/performance', roles: ['Admin', 'HR'] },
]

function AppShell({ title, subtitle, actions, children }) {
  const navigate = useNavigate()
  const sessionUser = getCurrentSessionUser()
  const role = sessionUser?.role || 'Employee'
  const username = sessionUser?.username || role
  const mockEnabled = isMockModeEnabled()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [quickSearch, setQuickSearch] = useState('')

  const visibleCore = coreMenuItems.filter((item) => item.roles.includes(role))
  const visibleSecondary = secondaryMenuItems.filter((item) => item.roles.includes(role))

  const handleLogout = () => {
    clearSession()
    navigate('/login', { replace: true })
  }

  const handleQuickSearch = (e) => {
    e.preventDefault()
    const query = quickSearch.trim()
    if (!query) return
    if (['Admin', 'HR'].includes(role)) {
      navigate(`/employees?q=${encodeURIComponent(query)}`)
    }
  }

  const handleResetDemo = () => {
    resetDemoData()
    window.location.reload()
  }

  const handleToggleMode = () => {
    setApiMode(mockEnabled ? 'live' : 'mock')
    clearSession()
    navigate('/login', { replace: true })
  }

  const renderNav = (onNavigate) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
        <div>
          <span className="text-lg font-bold tracking-tight text-white">
            Company<span className="text-teal-400">HRMS</span>
          </span>
          <p className="mt-0.5 text-xs text-slate-400">Workforce Operations</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-xs font-semibold text-slate-500">
            Core HR
          </p>
          <div className="space-y-1">
            {visibleCore.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`
                  }
                >
                  <Icon size={18} />
                  <span>{item.name}</span>
                </NavLink>
              )
            })}
          </div>
        </div>

        {visibleSecondary.length > 0 && (
          <div>
            <p className="px-3 mb-2 text-xs font-semibold text-slate-500">
              Talent &amp; Growth
            </p>
            <div className="space-y-1">
              {visibleSecondary.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'bg-teal-600 text-white'
                          : 'text-slate-400 hover:bg-slate-800/80 hover:text-white'
                      }`
                    }
                  >
                    <Icon size={17} />
                    <span>{item.name}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between rounded-lg bg-slate-800/70 px-3 py-2 text-xs">
          <span className="flex items-center gap-2 text-slate-300">
            <Database size={14} className={mockEnabled ? 'text-teal-400' : 'text-sky-400'} />
            {mockEnabled ? 'Dummy Backend' : 'Live FastAPI'}
          </span>
          <button
            type="button"
            onClick={handleToggleMode}
            className="font-medium text-teal-400 hover:text-teal-300"
          >
            Switch
          </button>
        </div>

        {mockEnabled && (
          <button
            type="button"
            onClick={handleResetDemo}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw size={13} />
            Reset demo data
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-slate-900 text-white sticky top-0 h-screen">
        {renderNav(undefined)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-slate-900 text-white h-full">
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg sm:text-xl font-bold text-slate-900">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs sm:text-sm text-slate-500">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {['Admin', 'HR'].includes(role) && (
                <form
                  onSubmit={handleQuickSearch}
                  className="hidden md:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 focus-within:border-teal-600 focus-within:bg-white"
                >
                  <Search size={15} className="text-slate-400" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Find employee..."
                    className="w-40 bg-transparent text-sm text-slate-700 placeholder:text-slate-400 outline-none"
                  />
                </form>
              )}

              <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-teal-700 text-xs font-semibold text-white">
                  {username.charAt(0).toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-800">{username}</p>
                  <p className="text-[11px] text-slate-500">{role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 transition"
              >
                <LogOut size={15} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>

          {actions && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              {actions}
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}

export default AppShell

