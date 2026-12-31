import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  UserRound,
  Users,
  CalendarCheck,
  CalendarDays,
  Wallet,
  ShieldCheck,
  Fingerprint,
  BriefcaseBusiness,
  GraduationCap,
  ChartNoAxesCombined,
  Search,
  Menu,
  X,
  LogOut,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { clearSession, getCurrentSessionUser } from '../utils/auth'

const secondaryMenuItems = [
  { name: 'Recruitment', icon: BriefcaseBusiness, path: '/recruitments', roles: ['Admin', 'HR'] },
  { name: 'Training', icon: GraduationCap, path: '/training', roles: ['Admin', 'HR'] },
  { name: 'Performance', icon: ChartNoAxesCombined, path: '/performance', roles: ['Admin', 'HR'] },
]

function AppShell({ title, subtitle, actions, children }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const sessionUser = getCurrentSessionUser()
  const role = sessionUser?.role || 'Employee'
  const username = sessionUser?.username || role
  const isAdminOrHr = ['Admin', 'HR'].includes(role)

  const [mobileOpen, setMobileOpen] = useState(false)
  const [quickSearch, setQuickSearch] = useState('')

  const employeePaths = ['/employees', '/departments', '/positions', '/branches']
  const attendancePaths = [
    '/attendance',
    '/attendance/timetables',
    '/attendance/shifts',
    '/attendance/assign-schedule',
    '/attendance/manual-punch',
    '/attendance/rules',
  ]

  const [openMenus, setOpenMenus] = useState(() => ({
    employee: employeePaths.some((p) => pathname.startsWith(p)),
    attendance: attendancePaths.some((p) => pathname.startsWith(p)),
  }))

  const toggleMenu = (key) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const coreMenuItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/', roles: ['Admin', 'HR', 'Employee'] },
    { name: 'My Profile', icon: UserRound, path: '/profile', roles: ['Admin', 'HR', 'Employee'] },
    {
      name: 'Employee',
      key: 'employee',
      icon: Users,
      roles: ['Admin', 'HR'],
      children: [
        { name: 'Employees', path: '/employees' },
        { name: 'Departments', path: '/departments' },
        { name: 'Positions', path: '/positions' },
        { name: 'Branch / Area', path: '/branches' },
      ],
    },
    isAdminOrHr
      ? {
          name: 'Attendance',
          key: 'attendance',
          icon: CalendarCheck,
          roles: ['Admin', 'HR'],
          children: [
            { name: 'Daily Logs & Reports', path: '/attendance', exact: true },
            { name: 'Timetables', path: '/attendance/timetables' },
            { name: 'Shift', path: '/attendance/shifts' },
            { name: 'Assign Schedule', path: '/attendance/assign-schedule' },
            { name: 'Manual Punch', path: '/attendance/manual-punch' },
            { name: 'Attendance Rules', path: '/attendance/rules' },
          ],
        }
      : { name: 'Attendance', icon: CalendarCheck, path: '/attendance', roles: ['Employee'] },
    { name: 'Biometric Devices', icon: Fingerprint, path: '/devices', roles: ['Admin', 'HR'] },
    { name: 'Leave Management', icon: CalendarDays, path: '/leaves', roles: ['Admin', 'HR', 'Employee'] },
    { name: 'Payroll', icon: Wallet, path: '/payroll', roles: ['Admin', 'HR'] },
    { name: 'Users & Roles', icon: ShieldCheck, path: '/users', roles: ['Admin', 'HR'] },
  ]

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
    if (isAdminOrHr) {
      navigate(`/employees?q=${encodeURIComponent(query)}`)
    }
  }

  const renderNav = (onNavigate) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
        <Link to="/" className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="CompanyHRMS logo"
            className="h-8 w-8 rounded-lg shrink-0"
          />
          <div>
            <span className="text-lg font-bold tracking-tight text-white">
              Company<span className="text-teal-300">HRMS</span>
            </span>
            <p className="mt-0.5 text-xs text-slate-300">Workforce Operations</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        <div>
          <p className="px-3 mb-2 text-xs font-semibold text-slate-300">
            Core HR
          </p>
          <div className="space-y-1">
            {visibleCore.map((item) => {
              const Icon = item.icon
              if (item.children) {
                const isGroupActive = item.children.some((c) => pathname === c.path)
                const isOpen = openMenus[item.key] || isGroupActive
                return (
                  <div key={item.key}>
                    <button
                      type="button"
                      onClick={() => toggleMenu(item.key)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                        isGroupActive
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon size={18} aria-hidden="true" />
                        <span>{item.name}</span>
                      </span>
                      {isOpen ? (
                        <ChevronDown size={15} className="text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronRight size={15} className="text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="mt-1 ml-4 space-y-0.5 border-l border-slate-700/80 pl-3">
                        {item.children.map((sub) => (
                          <NavLink
                            key={sub.path}
                            to={sub.path}
                            end={sub.exact}
                            onClick={onNavigate}
                            className={({ isActive }) =>
                              `block rounded-md px-2.5 py-2 text-xs font-medium transition ${
                                isActive
                                  ? 'bg-teal-700 text-white'
                                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              }`
                            }
                          >
                            {sub.name}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                )
              }

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.name}</span>
                </NavLink>
              )
            })}
          </div>
        </div>

        {visibleSecondary.length > 0 && (
          <div>
            <p className="px-3 mb-2 text-xs font-semibold text-slate-300">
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
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                      }`
                    }
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.name}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-300">
        CompanyHRMS © 2026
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
            className="fixed inset-0 bg-slate-950/60"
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
                className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
                aria-label="Open menu"
              >
                <Menu size={20} aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg sm:text-xl font-bold text-slate-900">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs sm:text-sm text-slate-600">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {isAdminOrHr && (
                <form
                  onSubmit={handleQuickSearch}
                  className="hidden md:flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 focus-within:border-teal-700 focus-within:bg-white"
                >
                  <Search size={15} className="text-slate-500" aria-hidden="true" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Find employee..."
                    aria-label="Find employee"
                    className="w-40 bg-transparent text-sm text-slate-800 placeholder:text-slate-500 outline-none"
                  />
                </form>
              )}

              <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-teal-700 text-xs font-semibold text-white">
                  {username.charAt(0).toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-900">{username}</p>
                  <p className="text-[11px] text-slate-600">{role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-800 transition"
              >
                <LogOut size={15} aria-hidden="true" />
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

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 py-4 text-xs text-slate-600">
          <div className="mx-auto max-w-[1400px] flex flex-wrap items-center justify-between gap-3">
            <span>CompanyHRMS Workforce Operations</span>
            <div className="flex items-center gap-4">
              <Link to="/privacy" className="font-medium text-slate-700 hover:text-teal-800 hover:underline">
                Privacy Policy
              </Link>
              <Link to="/terms" className="font-medium text-slate-700 hover:text-teal-800 hover:underline">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default AppShell
