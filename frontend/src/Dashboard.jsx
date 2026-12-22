
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from './services/api'

import {
  LayoutDashboard,
  Users,
  Building2,
  Wallet,
  CalendarCheck,
  CalendarDays,
  BriefcaseBusiness,
  GraduationCap,
  ChartNoAxesCombined,
  ShieldCheck,
  Bell,
  Search,
  ArrowUpRight,
  Clock,
  Menu,
  LogOut,
  UserRound
} from 'lucide-react'

function getUserRole() {
  try {
    const token = localStorage.getItem('access_token')
    if (!token) return null

    const payload = token.split('.')[1]
    const decoded = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    )

    return decoded.role || null
  } catch {
    return null
  }
}

const menuItems = [
  { name: 'Dashboard', icon: LayoutDashboard, path: '/', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'My Profile', icon: UserRound, path: '/profile', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Employees', icon: Users, path: '/employees', roles: ['Admin', 'HR'] },
  { name: 'Departments', icon: Building2, path: '/departments', roles: ['Admin', 'HR'] },
  { name: 'Payroll', icon: Wallet, path: '/payroll', roles: ['Admin', 'HR'] },
  { name: 'Attendance', icon: CalendarCheck, path: '/attendance', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Leave Management', icon: CalendarDays, path: '/leaves', roles: ['Admin', 'HR', 'Employee'] },
  { name: 'Recruitment', icon: BriefcaseBusiness, path: '/recruitments', roles: ['Admin', 'HR'] },
  { name: 'Training', icon: GraduationCap, path: '/training', roles: ['Admin', 'HR'] },
  { name: 'Performance', icon: ChartNoAxesCombined, path: '/performance', roles: ['Admin', 'HR'] },
  { name: 'User & Role Management', icon: ShieldCheck, path: '/users', roles: ['Admin', 'HR'] },
]

function Dashboard() {
  const navigate = useNavigate()
  const role = getUserRole() || 'Employee'

  const [employeeCount, setEmployeeCount] = useState(0)
  const [departmentCount, setDepartmentCount] = useState(0)
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0)
  const [payrollCount, setPayrollCount] = useState(0)

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    navigate('/login', { replace: true })
  }

  const visibleMenuItems = menuItems.filter(
    item => item.roles.includes(role)
  )

  useEffect(() => {
    if (!['Admin', 'HR'].includes(role)) return

    const fetchDashboardData = async () => {
      try {
        const employeesResponse = await api.get('/employees/')
        const employees = Array.isArray(employeesResponse.data)
          ? employeesResponse.data
          : employeesResponse.data.employees || []

        setEmployeeCount(employees.length)

        const departmentsResponse = await api.get('/departments/')
        const departments = Array.isArray(departmentsResponse.data)
          ? departmentsResponse.data
          : departmentsResponse.data.departments || []

        setDepartmentCount(departments.length)

        const leavesResponse = await api.get('/leaves/')
        const leaves = Array.isArray(leavesResponse.data)
          ? leavesResponse.data
          : leavesResponse.data.leaves || []

        setPendingLeaveCount(
          leaves.filter(
            leave => leave.status?.toLowerCase() === 'pending'
          ).length
        )

        const payrollResponse = await api.get('/payroll/')
        const payrolls = Array.isArray(payrollResponse.data)
          ? payrollResponse.data
          : payrollResponse.data.payrolls || []

        setPayrollCount(payrolls.length)

      } catch (error) {
        console.error('Dashboard data loading error:', error)
      }
    }

    fetchDashboardData()
  }, [role])

  const stats = [
    {
      title: 'Total Employees',
      value: employeeCount,
      icon: Users,
      color: 'bg-blue-100 text-blue-600',
    },
    {
      title: 'Departments',
      value: departmentCount,
      icon: Building2,
      color: 'bg-purple-100 text-purple-600',
    },
    {
      title: 'Pending Leaves',
      value: pendingLeaveCount,
      icon: CalendarDays,
      color: 'bg-orange-100 text-orange-600',
    },
    {
      title: 'Payroll Records',
      value: payrollCount,
      icon: Wallet,
      color: 'bg-green-100 text-green-600',
    },
  ]

  const quickActions = [
    { name: 'My Profile', path: '/profile', icon: UserRound, roles: ['Admin', 'HR', 'Employee'], color: 'text-indigo-600' },
    { name: 'View Employees', path: '/employees', icon: Users, roles: ['Admin', 'HR'], color: 'text-blue-600' },
    { name: 'View Departments', path: '/departments', icon: Building2, roles: ['Admin', 'HR'], color: 'text-purple-600' },
    { name: 'View Payroll', path: '/payroll', icon: Wallet, roles: ['Admin', 'HR'], color: 'text-green-600' },
    { name: 'View Recruitment', path: '/recruitments', icon: BriefcaseBusiness, roles: ['Admin', 'HR'], color: 'text-blue-600' },
    { name: 'Manage Users & Roles', path: '/users', icon: ShieldCheck, roles: ['Admin', 'HR'], color: 'text-indigo-600' },
    { name: 'View Attendance', path: '/attendance', icon: CalendarCheck, roles: ['Admin', 'HR', 'Employee'], color: 'text-blue-600' },
    { name: 'Manage Leaves', path: '/leaves', icon: CalendarDays, roles: ['Admin', 'HR', 'Employee'], color: 'text-orange-600' },
  ]

  const visibleQuickActions = quickActions.filter(
    action => action.roles.includes(role)
  )

  return (
    <div className="min-h-screen bg-slate-100 flex">

      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white min-h-screen hidden md:block">

        <div className="p-6 border-b border-slate-700">
          <h1 className="text-2xl font-bold">
            Company<span className="text-blue-400">HRMS</span>
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Human Resource Management
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500 uppercase mb-4">
            Main Menu
          </p>

          {visibleMenuItems.map(item => {
            const Icon = item.icon
            const isActive =
              item.path === '/'
                ? window.location.pathname === '/'
                : window.location.pathname === item.path

            return (
              <button
                key={item.name}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg mb-1 cursor-pointer transition text-left ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon size={19} />
                <span className="text-sm">{item.name}</span>
              </button>
            )
          })}
        </div>

        <div className="absolute bottom-5 left-5 text-xs text-slate-500">
          Company HRMS © 2026
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">

        {/* Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">

          <div className="flex items-center gap-3">
            <Menu className="text-slate-600 md:hidden" size={22} />

            <div>
              <h2 className="text-xl font-bold text-slate-800">
                Dashboard
              </h2>
              <p className="text-sm text-slate-500">
                Welcome to your HRMS dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-3 py-2 rounded-lg">
              <Search size={17} className="text-slate-400" />
              <input
                type="text"
                placeholder="Search..."
                className="bg-transparent outline-none text-sm w-32"
              />
            </div>

            <Bell size={20} className="text-slate-500 cursor-pointer" />

            <div
              className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold"
              title={role}
            >
              {role.charAt(0)}
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition"
              title="Logout"
            >
              <LogOut size={18} />
              <span className="text-sm font-medium">Logout</span>
            </button>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="p-6 md:p-8">

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-slate-800">
              Welcome Back!
            </h2>
            <p className="text-slate-500 mt-1">
              You are logged in as <strong>{role}</strong>.
            </p>
          </div>

          {/* Statistics */}
          {['Admin', 'HR'].includes(role) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">

              {stats.map(stat => {
                const Icon = stat.icon

                return (
                  <div
                    key={stat.title}
                    className="bg-white p-6 rounded-xl shadow-sm border border-slate-100"
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-sm text-slate-500">
                          {stat.title}
                        </p>

                        <h3 className="text-3xl font-bold text-slate-800 mt-2">
                          {stat.value}
                        </h3>
                      </div>

                      <div className={`p-3 rounded-xl ${stat.color}`}>
                        <Icon size={24} />
                      </div>
                    </div>
                  </div>
                )
              })}

            </div>
          )}

          {/* Bottom Sections */}
          <div className={`grid grid-cols-1 ${['Admin', 'HR'].includes(role) ? 'lg:grid-cols-2' : ''} gap-6`}>

            {/* Recent Activities */}
            {['Admin', 'HR'].includes(role) && (
              <div className="bg-white rounded-xl shadow-sm p-6">

                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg font-bold text-slate-800">
                    Recent Activities
                  </h3>
                  <Clock size={19} className="text-slate-400" />
                </div>

                <div className="space-y-5">

                  <div className="flex items-start gap-3">
                    <div className="bg-blue-100 text-blue-600 p-2 rounded-lg">
                      <Users size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Employee Management
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {employeeCount} employees registered in the system.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="bg-purple-100 text-purple-600 p-2 rounded-lg">
                      <Building2 size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Department Management
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {departmentCount} departments available.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="bg-orange-100 text-orange-600 p-2 rounded-lg">
                      <CalendarDays size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Leave Management
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {pendingLeaveCount} pending leave requests.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="bg-green-100 text-green-600 p-2 rounded-lg">
                      <Wallet size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Payroll Management
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {payrollCount} payroll records available.
                      </p>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* Quick Actions */}
            <div className="bg-white rounded-xl shadow-sm p-6">

              <h3 className="text-lg font-bold text-slate-800 mb-6">
                Quick Actions
              </h3>

              <div className="space-y-3">

                {visibleQuickActions.map(action => {
                  const Icon = action.icon

                  return (
                    <button
                      key={action.name}
                      onClick={() => navigate(action.path)}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-blue-50 rounded-lg transition"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={action.color} size={20} />
                        <span className="text-sm font-medium text-slate-700">
                          {action.name}
                        </span>
                      </div>

                      <ArrowUpRight size={18} className="text-slate-400" />
                    </button>
                  )
                })}

              </div>
            </div>

          </div>

          <footer className="text-center text-xs text-slate-400 mt-8">
            © 2026 Company HRMS. All rights reserved.
          </footer>

        </div>
      </main>
    </div>
  )
}

export default Dashboard
