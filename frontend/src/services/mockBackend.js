const DB_STORAGE_KEY = 'companyhrms_mock_db_v1'

function toBase64Url(value) {
  const json = typeof value === 'string' ? value : JSON.stringify(value)
  return btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function createMockJwt(user) {
  const header = toBase64Url({ alg: 'HS256', typ: 'JWT' })
  const payload = toBase64Url({
    sub: String(user.id),
    role: user.role,
    username: user.username,
    employee_id: user.employee_id,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
  })
  return `${header}.${payload}.mock-signature`
}

function formatDateOffset(daysAgo = 0) {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString().slice(0, 10)
}

function createInitialDb() {
  const departments = [
    {
      id: 1,
      department_id: 'DEP-ENG',
      department_name: 'Engineering',
      description: 'Product engineering, QA, and platform architecture',
    },
    {
      id: 2,
      department_id: 'DEP-OPS',
      department_name: 'Operations',
      description: 'Daily service delivery, facilities, and field operations',
    },
    {
      id: 3,
      department_id: 'DEP-SUP',
      department_name: 'Customer Support',
      description: 'Client onboarding, ticket resolution, and account care',
    },
    {
      id: 4,
      department_id: 'DEP-SAL',
      department_name: 'Sales & Marketing',
      description: 'Enterprise partnerships, demand generation, and growth',
    },
    {
      id: 5,
      department_id: 'DEP-FIN',
      department_name: 'Finance & Payroll',
      description: 'Accounting, disbursements, tax compliance, and audit',
    },
    {
      id: 6,
      department_id: 'DEP-HR',
      department_name: 'Human Resources',
      description: 'Talent acquisition, employee relations, and people ops',
    },
    {
      id: 7,
      department_id: 'DEP-IT',
      department_name: 'IT & Infrastructure',
      description: 'Systems administration, security, and internal tooling',
    },
    {
      id: 8,
      department_id: 'DEP-LOG',
      department_name: 'Logistics & Supply',
      description: 'Procurement, fleet dispatch, and warehouse coordination',
    },
  ]

  const firstNames = [
    'Arjun', 'Priya', 'Rahul', 'Sneha', 'Karthik', 'Ananya', 'Vikram', 'Meera',
    'Rohan', 'Divya', 'Aditya', 'Kavya', 'Siddharth', 'Neha', 'Nikhil', 'Pooja',
    'Aarav', 'Ishita', 'Varun', 'Nandini', 'Kiran', 'Swathi', 'Deepak', 'Aishwarya',
    'Manish', 'Riya', 'Suresh', 'Lakshmi', 'Tarun', 'Shruti', 'Harish', 'Bhavna',
  ]
  const lastNames = [
    'Menon', 'Nair', 'Verma', 'Iyer', 'Sharma', 'Patel', 'Reddy', 'Rao',
    'Kulkarni', 'Gupta', 'Pillai', 'Desai', 'Joshi', 'Bhat', 'Choudhary', 'Sinha',
    'Mathew', 'Thomas', 'Shetty', 'Kaur', 'Malhotra', 'Banerjee', 'Das', 'Krishnan',
  ]
  const cities = [
    'Bengaluru', 'Kochi', 'Hyderabad', 'Chennai', 'Mumbai', 'Pune', 'Delhi', 'Coimbatore',
  ]
  const deptWeights = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 8]

  const employees = []
  const totalSeedEmployees = 512

  for (let i = 1; i <= totalSeedEmployees; i += 1) {
    const first =
      i === 1
        ? 'Arjun'
        : i === 2
          ? 'Priya'
          : i === 3
            ? 'Rahul'
            : firstNames[(i * 7) % firstNames.length]
    const last =
      i === 1
        ? 'Menon'
        : i === 2
          ? 'Nair'
          : i === 3
            ? 'Verma'
            : lastNames[(i * 11) % lastNames.length]
    const name = `${first} ${last}`
    const empCode = `EMP-${String(i).padStart(4, '0')}`
    const deptId =
      i === 1 ? 6 : i === 2 ? 6 : i === 3 ? 1 : deptWeights[(i - 1) % deptWeights.length]
    const city = cities[i % cities.length]
    const emailSlug = `${first.toLowerCase()}.${last.toLowerCase()}.${i}`

    employees.push({
      id: i,
      employee_id: empCode,
      name,
      phone_no: `+91 98${String(10000000 + i * 7919).slice(0, 8)}`,
      email_address: `${emailSlug}@companyhrms.com`,
      national_id: `NID-${String(410000 + i)}`,
      national_address: `${10 + (i % 80)} MG Road, ${city}`,
      passport_number: i % 5 === 0 ? '' : `P${String(7000000 + i)}`,
      local_address: `Block ${String.fromCharCode(65 + (i % 6))}, ${city}`,
      home_address: `${22 + (i % 50)} Lakeview Colony, ${city}`,
      department_id: deptId,
    })
  }

  const users = [
    {
      id: 1,
      username: 'admin',
      email: 'arjun.menon.1@companyhrms.com',
      password: 'Admin@123',
      role: 'Admin',
      is_active: true,
      employee_id: 1,
    },
    {
      id: 2,
      username: 'hr',
      email: 'priya.nair.2@companyhrms.com',
      password: 'Hr@12345',
      role: 'HR',
      is_active: true,
      employee_id: 2,
    },
    {
      id: 3,
      username: 'emp001',
      email: 'rahul.verma.3@companyhrms.com',
      password: 'Emp@12345',
      role: 'Employee',
      is_active: true,
      employee_id: 3,
    },
    {
      id: 4,
      username: 'sneha.fin',
      email: 'sneha.iyer.4@companyhrms.com',
      password: 'Emp@12345',
      role: 'HR',
      is_active: true,
      employee_id: 4,
    },
    {
      id: 5,
      username: 'karthik.eng',
      email: 'karthik.sharma.5@companyhrms.com',
      password: 'Emp@12345',
      role: 'Employee',
      is_active: true,
      employee_id: 5,
    },
    {
      id: 6,
      username: 'former.staff',
      email: 'former.staff@companyhrms.com',
      password: 'Emp@12345',
      role: 'Employee',
      is_active: false,
      employee_id: 6,
    },
  ]

  const today = formatDateOffset(0)
  const yesterday = formatDateOffset(1)
  const twoDaysAgo = formatDateOffset(2)

  const attendanceStatuses = ['Present', 'Present', 'Present', 'Present', 'Late', 'Half-Day', 'Absent', 'Leave']
  const attendance = []
  let attId = 1
  for (let empId = 1; empId <= 24; empId += 1) {
    const statusToday = empId === 3 ? 'Present' : attendanceStatuses[empId % attendanceStatuses.length]
    attendance.push({
      id: attId++,
      employee_id: empId,
      attendance_date: today,
      status: statusToday,
      check_in: ['Absent', 'Leave'].includes(statusToday) ? null : statusToday === 'Late' ? '09:42:00' : '09:02:00',
      check_out: ['Absent', 'Leave'].includes(statusToday) ? null : statusToday === 'Half-Day' ? '13:30:00' : '18:05:00',
      remarks: statusToday === 'Late' ? 'Traffic delay' : statusToday === 'Leave' ? 'Approved leave' : '',
    })
  }
  for (let empId = 1; empId <= 12; empId += 1) {
    attendance.push({
      id: attId++,
      employee_id: empId,
      attendance_date: yesterday,
      status: empId % 7 === 0 ? 'Late' : 'Present',
      check_in: empId % 7 === 0 ? '09:35:00' : '08:58:00',
      check_out: '18:10:00',
      remarks: '',
    })
  }
  attendance.push({
    id: attId++,
    employee_id: 3,
    attendance_date: twoDaysAgo,
    status: 'Present',
    check_in: '09:00:00',
    check_out: '18:02:00',
    remarks: 'Sprint planning',
  })

  const leaves = [
    {
      id: 1,
      employee_id: 3,
      leave_type: 'Casual Leave',
      start_date: formatDateOffset(-5),
      end_date: formatDateOffset(-4),
      reason: 'Family function out of town',
      status: 'Pending',
      applied_date: today,
    },
    {
      id: 2,
      employee_id: 7,
      leave_type: 'Sick Leave',
      start_date: today,
      end_date: formatDateOffset(-1),
      reason: 'Viral fever and medical rest',
      status: 'Pending',
      applied_date: yesterday,
    },
    {
      id: 3,
      employee_id: 14,
      leave_type: 'Annual Leave',
      start_date: formatDateOffset(-10),
      end_date: formatDateOffset(-13),
      reason: 'Planned annual vacation',
      status: 'Pending',
      applied_date: twoDaysAgo,
    },
    {
      id: 4,
      employee_id: 22,
      leave_type: 'Sick Leave',
      start_date: formatDateOffset(4),
      end_date: formatDateOffset(3),
      reason: 'Dental procedure',
      status: 'Approved',
      applied_date: formatDateOffset(5),
    },
    {
      id: 5,
      employee_id: 3,
      leave_type: 'Annual Leave',
      start_date: formatDateOffset(18),
      end_date: formatDateOffset(16),
      reason: 'Personal travel',
      status: 'Approved',
      applied_date: formatDateOffset(22),
    },
    {
      id: 6,
      employee_id: 19,
      leave_type: 'Unpaid Leave',
      start_date: formatDateOffset(9),
      end_date: formatDateOffset(8),
      reason: 'Personal errands',
      status: 'Rejected',
      applied_date: formatDateOffset(12),
    },
    {
      id: 7,
      employee_id: 31,
      leave_type: 'Casual Leave',
      start_date: formatDateOffset(-3),
      end_date: formatDateOffset(-3),
      reason: 'Bank and documentation work',
      status: 'Pending',
      applied_date: yesterday,
    },
  ]

  const now = new Date()
  const currMonth = now.getMonth() + 1
  const currYear = now.getFullYear()
  const prevMonth = currMonth === 1 ? 12 : currMonth - 1
  const prevYear = currMonth === 1 ? currYear - 1 : currYear

  const payrolls = []
  let payId = 1
  for (let empId = 1; empId <= 18; empId += 1) {
    const basic = 32000 + (empId % 8) * 6500
    const allowances = 4500 + (empId % 4) * 1500
    const deductions = 1800 + (empId % 3) * 600
    const isPaid = empId % 3 !== 0

    payrolls.push({
      id: payId++,
      employee_id: empId,
      pay_month: currMonth,
      pay_year: currYear,
      basic_salary: basic,
      allowances,
      deductions,
      net_salary: basic + allowances - deductions,
      payment_status: isPaid ? 'Paid' : 'Pending',
      payment_date: isPaid ? formatDateOffset(1) : null,
    })
  }
  payrolls.push({
    id: payId++,
    employee_id: 3,
    pay_month: prevMonth,
    pay_year: prevYear,
    basic_salary: 51500,
    allowances: 9000,
    deductions: 1800,
    net_salary: 58700,
    payment_status: 'Paid',
    payment_date: formatDateOffset(30),
  })

  const recruitments = [
    {
      id: 1,
      job_title: 'Senior Backend Engineer (FastAPI)',
      department: 'Engineering',
      job_description: 'Build scalable HR APIs, PostgreSQL schemas, and payroll jobs.',
      vacancies: 2,
      employment_type: 'Full-Time',
      location: 'Bengaluru / Hybrid',
      application_deadline: formatDateOffset(-20),
      status: 'Open',
    },
    {
      id: 2,
      job_title: 'HR Operations Specialist',
      department: 'Human Resources',
      job_description: 'Manage onboarding for 500+ staff, attendance audits, and compliance.',
      vacancies: 1,
      employment_type: 'Full-Time',
      location: 'Kochi',
      application_deadline: formatDateOffset(-14),
      status: 'Open',
    },
    {
      id: 3,
      job_title: 'Payroll Executive',
      department: 'Finance & Payroll',
      job_description: 'Monthly payroll runs, statutory deductions, and reconciliation.',
      vacancies: 1,
      employment_type: 'Full-Time',
      location: 'Mumbai',
      application_deadline: formatDateOffset(-7),
      status: 'Closed',
    },
  ]

  const trainings = [
    {
      id: 1,
      training_title: 'Workplace Safety & Compliance',
      description: 'Mandatory annual onboarding workshop for all staff.',
      trainer_name: 'Priya Nair',
      start_date: formatDateOffset(-3),
      end_date: formatDateOffset(-4),
      location: 'Main Auditorium / Zoom',
      status: 'Scheduled',
      employee_id: 3,
    },
    {
      id: 2,
      training_title: 'PostgreSQL Performance & Indexing',
      description: 'Query optimization for high-volume operational databases.',
      trainer_name: 'Arjun Menon',
      start_date: formatDateOffset(6),
      end_date: formatDateOffset(5),
      location: 'Engineering Lab B',
      status: 'Completed',
      employee_id: 5,
    },
  ]

  const performances = [
    {
      id: 1,
      employee_id: 3,
      review_date: formatDateOffset(14),
      reviewer_name: 'Arjun Menon',
      rating: 5,
      strengths: 'Consistently delivers frontend features ahead of schedule.',
      areas_for_improvement: 'Document API contracts early for backend peers.',
      feedback: 'Strong contributor across Q4 initiatives.',
    },
    {
      id: 2,
      employee_id: 5,
      review_date: formatDateOffset(20),
      reviewer_name: 'Priya Nair',
      rating: 4,
      strengths: 'Reliable attendance and helpful mentoring of junior hires.',
      areas_for_improvement: 'More proactive status updates during sprint handoffs.',
      feedback: 'Exceeds expectations on core deliverables.',
    },
  ]

  return {
    departments,
    employees,
    users,
    attendance,
    leaves,
    payrolls,
    recruitments,
    trainings,
    performances,
  }
}

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY)
    if (raw) {
      return JSON.parse(raw)
    }
  } catch {
    // ignore storage errors and re-seed
  }
  const initial = createInitialDb()
  saveDb(initial)
  return initial
}

function saveDb(db) {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db))
  } catch {
    // ignore storage quota errors
  }
}

export function resetMockDatabase() {
  const initial = createInitialDb()
  saveDb(initial)
  return initial
}

function enrichEmployee(employee, db) {
  const dept = db.departments.find((d) => d.id === employee.department_id)
  return {
    ...employee,
    department_name: dept ? dept.department_name : null,
  }
}

function enrichDepartment(department, db) {
  const employee_count = db.employees.filter(
    (emp) => emp.department_id === department.id
  ).length
  return {
    ...department,
    employee_count,
  }
}

function sanitizeUser(user) {
  const { password: _password, ...safeUser } = user
  return safeUser
}

function nextId(items) {
  return items.length === 0 ? 1 : Math.max(...items.map((item) => item.id)) + 1
}

function parseBody(data) {
  if (!data) return {}
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch {
      return {}
    }
  }
  return data
}

function makeResponse(config, status, data) {
  return {
    data,
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'Error',
    headers: { 'content-type': 'application/json' },
    config,
    request: {},
  }
}

function makeError(config, status, detail) {
  const error = new Error(detail)
  error.config = config
  error.isAxiosError = true
  error.response = {
    status,
    statusText: 'Error',
    headers: { 'content-type': 'application/json' },
    data: { detail },
    config,
  }
  return error
}

function getBearerUser(config, db) {
  const authHeader =
    config.headers?.Authorization ||
    config.headers?.authorization ||
    ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return null

  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded))
    const userId = Number(payload.sub)
    const user = db.users.find((u) => u.id === userId)
    if (!user || !user.is_active) return null
    return user
  } catch {
    return null
  }
}

function parseQueryAndPath(config) {
  const rawUrl = config.url || '/'
  const [rawPath, queryStr] = rawUrl.split('?')
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  const searchParams = new URLSearchParams(queryStr || '')
  const params = { ...(config.params || {}) }
  for (const [k, v] of searchParams.entries()) {
    params[k] = v
  }
  return { path, params }
}

export async function mockAxiosAdapter(config) {
  await new Promise((resolve) => setTimeout(resolve, 70))

  const db = loadDb()
  const method = (config.method || 'get').toUpperCase()
  const { path, params } = parseQueryAndPath(config)
  const body = parseBody(config.data)

  // --- USERS & AUTH ---
  if (method === 'POST' && path === '/users/login') {
    const user = db.users.find(
      (u) => u.username === body.username && u.password === body.password
    )
    if (!user) {
      throw makeError(config, 401, 'Invalid username or password')
    }
    if (!user.is_active) {
      throw makeError(config, 403, 'User account is inactive')
    }
    return makeResponse(config, 200, {
      access_token: createMockJwt(user),
      token_type: 'bearer',
    })
  }

  if (method === 'POST' && path === '/users/register') {
    if (body.role && body.role !== 'Employee') {
      throw makeError(
        config,
        403,
        'Public registration is only allowed for Employee accounts'
      )
    }
    if (!body.password || body.password.length < 8) {
      throw makeError(config, 422, 'Password must contain at least 8 characters')
    }
    const existing = db.users.find(
      (u) => u.username === body.username || u.email === body.email
    )
    if (existing) {
      throw makeError(config, 400, 'Username or email already exists')
    }
    if (body.employee_id !== undefined && body.employee_id !== null && body.employee_id !== '') {
      const empId = Number(body.employee_id)
      const emp = db.employees.find((e) => e.id === empId)
      if (!emp) throw makeError(config, 404, 'Employee not found')
      const linked = db.users.find((u) => u.employee_id === empId)
      if (linked) throw makeError(config, 409, 'This employee already has a user account')
    }
    const newUser = {
      id: nextId(db.users),
      username: body.username,
      email: body.email,
      password: body.password,
      role: 'Employee',
      is_active: true,
      employee_id: body.employee_id ? Number(body.employee_id) : null,
    }
    db.users.push(newUser)
    saveDb(db)
    return makeResponse(config, 200, sanitizeUser(newUser))
  }

  if (method === 'GET' && path === '/users/me/profile') {
    const currentUser = getBearerUser(config, db)
    if (!currentUser) throw makeError(config, 401, 'Authentication required')
    if (currentUser.employee_id === null || currentUser.employee_id === undefined) {
      throw makeError(config, 404, 'No employee profile is linked to this account')
    }
    const employee = db.employees.find((e) => e.id === currentUser.employee_id)
    if (!employee) throw makeError(config, 404, 'Employee profile not found')
    const enriched = enrichEmployee(employee, db)
    return makeResponse(config, 200, {
      user_id: currentUser.id,
      username: currentUser.username,
      role: currentUser.role,
      employee: enriched,
    })
  }

  if (method === 'GET' && path === '/users/') {
    const currentUser = getBearerUser(config, db)
    if (!currentUser) throw makeError(config, 401, 'Authentication required')
    if (!['Admin', 'HR'].includes(currentUser.role)) {
      throw makeError(config, 403, 'You do not have permission to access this resource')
    }
    return makeResponse(config, 200, db.users.map(sanitizeUser))
  }

  let match = path.match(/^\/users\/(\d+)\/role$/)
  if (method === 'PATCH' && match) {
    const currentUser = getBearerUser(config, db)
    if (!currentUser) throw makeError(config, 401, 'Authentication required')
    if (!['Admin', 'HR'].includes(currentUser.role)) {
      throw makeError(config, 403, 'You do not have permission to access this resource')
    }
    const targetId = Number(match[1])
    const role = body.role
    if (!['Admin', 'HR', 'Employee'].includes(role)) {
      throw makeError(config, 400, 'Invalid role. Choose Admin, HR or Employee.')
    }
    if (currentUser.id === targetId) {
      throw makeError(config, 400, 'You cannot change your own role.')
    }
    const user = db.users.find((u) => u.id === targetId)
    if (!user) throw makeError(config, 404, 'User not found')
    if (user.role === 'Admin' && role !== 'Admin' && user.is_active) {
      const activeAdmins = db.users.filter((u) => u.role === 'Admin' && u.is_active).length
      if (activeAdmins <= 1) {
        throw makeError(config, 400, 'Cannot remove the last active Admin.')
      }
    }
    user.role = role
    saveDb(db)
    return makeResponse(config, 200, sanitizeUser(user))
  }

  match = path.match(/^\/users\/(\d+)\/status$/)
  if (method === 'PATCH' && match) {
    const currentUser = getBearerUser(config, db)
    if (!currentUser) throw makeError(config, 401, 'Authentication required')
    if (!['Admin', 'HR'].includes(currentUser.role)) {
      throw makeError(config, 403, 'You do not have permission to access this resource')
    }
    const targetId = Number(match[1])
    const isActive = Boolean(body.is_active)
    if (currentUser.id === targetId && !isActive) {
      throw makeError(config, 400, 'You cannot deactivate your own account.')
    }
    const user = db.users.find((u) => u.id === targetId)
    if (!user) throw makeError(config, 404, 'User not found')
    if (user.role === 'Admin' && user.is_active && !isActive) {
      const activeAdmins = db.users.filter((u) => u.role === 'Admin' && u.is_active).length
      if (activeAdmins <= 1) {
        throw makeError(config, 400, 'Cannot deactivate the last active Admin.')
      }
    }
    user.is_active = isActive
    saveDb(db)
    return makeResponse(config, 200, sanitizeUser(user))
  }

  // --- DASHBOARD & REPORTS ---
  if (method === 'GET' && path === '/dashboard/statistics') {
    const assigned = db.employees.filter((e) => e.department_id !== null).length
    return makeResponse(config, 200, {
      total_employees: db.employees.length,
      total_departments: db.departments.length,
      employees_assigned: assigned,
      employees_unassigned: db.employees.length - assigned,
    })
  }

  if (method === 'GET' && path === '/reports/department-employees') {
    return makeResponse(
      config,
      200,
      db.departments.map((d) => ({
        department: d.department_name,
        employee_count: db.employees.filter((e) => e.department_id === d.id).length,
      }))
    )
  }

  // --- DEPARTMENTS ---
  if (method === 'GET' && path === '/departments/') {
    return makeResponse(
      config,
      200,
      db.departments.map((d) => enrichDepartment(d, db))
    )
  }

  if (method === 'POST' && path === '/departments/') {
    const dup = db.departments.find(
      (d) =>
        d.department_id.toLowerCase() === String(body.department_id || '').toLowerCase() ||
        d.department_name.toLowerCase() === String(body.department_name || '').toLowerCase()
    )
    if (dup) throw makeError(config, 409, 'Department ID or name already exists')
    const created = {
      id: nextId(db.departments),
      department_id: body.department_id,
      department_name: body.department_name,
      description: body.description || '',
    }
    db.departments.push(created)
    saveDb(db)
    return makeResponse(config, 200, enrichDepartment(created, db))
  }

  match = path.match(/^\/departments\/(\d+)\/employees$/)
  if (method === 'GET' && match) {
    const deptId = Number(match[1])
    const dept = db.departments.find((d) => d.id === deptId)
    if (!dept) throw makeError(config, 404, 'Department not found')
    return makeResponse(
      config,
      200,
      db.employees
        .filter((e) => e.department_id === deptId)
        .map((e) => enrichEmployee(e, db))
    )
  }

  match = path.match(/^\/departments\/(\d+)$/)
  if (match) {
    const deptId = Number(match[1])
    const idx = db.departments.findIndex((d) => d.id === deptId)
    if (idx === -1) throw makeError(config, 404, 'Department not found')

    if (method === 'GET') {
      return makeResponse(config, 200, enrichDepartment(db.departments[idx], db))
    }
    if (method === 'PUT') {
      db.departments[idx] = {
        ...db.departments[idx],
        department_id: body.department_id,
        department_name: body.department_name,
        description: body.description || '',
      }
      saveDb(db)
      return makeResponse(config, 200, enrichDepartment(db.departments[idx], db))
    }
    if (method === 'DELETE') {
      db.employees = db.employees.map((e) =>
        e.department_id === deptId ? { ...e, department_id: null } : e
      )
      db.departments.splice(idx, 1)
      saveDb(db)
      return makeResponse(config, 200, { message: 'Department deleted successfully' })
    }
  }

  // --- EMPLOYEES ---
  if (method === 'GET' && path === '/employees/search') {
    const keyword = String(params.keyword || '').trim().toLowerCase()
    if (!keyword) throw makeError(config, 422, 'Search keyword is required')
    const matched = db.employees
      .filter(
        (e) =>
          e.name.toLowerCase().includes(keyword) ||
          e.employee_id.toLowerCase().includes(keyword) ||
          (e.email_address || '').toLowerCase().includes(keyword)
      )
      .map((e) => enrichEmployee(e, db))
    return makeResponse(config, 200, matched)
  }

  if (method === 'GET' && path === '/employees/') {
    let list = db.employees
    if (params.department_id !== undefined && params.department_id !== '') {
      const deptId = Number(params.department_id)
      const dept = db.departments.find((d) => d.id === deptId)
      if (!dept) throw makeError(config, 404, 'Department not found')
      list = list.filter((e) => e.department_id === deptId)
    }
    if (params.page !== undefined || params.limit !== undefined) {
      const page = Math.max(1, Number(params.page || 1))
      const limit = Math.max(1, Number(params.limit || 25))
      const start = (page - 1) * limit
      list = list.slice(start, start + limit)
    }
    return makeResponse(
      config,
      200,
      list.map((e) => enrichEmployee(e, db))
    )
  }

  if (method === 'POST' && path === '/employees/') {
    const deptId = body.department_id ? Number(body.department_id) : null
    if (deptId !== null && !db.departments.some((d) => d.id === deptId)) {
      throw makeError(config, 404, 'Department not found')
    }
    const uniqueChecks = [
      ['employee_id', 'Employee ID'],
      ['email_address', 'Email address'],
      ['national_id', 'National ID'],
    ]
    for (const [field, label] of uniqueChecks) {
      if (
        body[field] &&
        db.employees.some(
          (e) => String(e[field] || '').toLowerCase() === String(body[field]).toLowerCase()
        )
      ) {
        throw makeError(config, 409, `${label} already exists`)
      }
    }
    if (
      body.passport_number &&
      db.employees.some(
        (e) =>
          String(e.passport_number || '').toLowerCase() ===
          String(body.passport_number).toLowerCase()
      )
    ) {
      throw makeError(config, 409, 'Passport number already exists')
    }

    const created = {
      id: nextId(db.employees),
      employee_id: body.employee_id,
      name: body.name,
      phone_no: body.phone_no || '',
      email_address: body.email_address,
      national_id: body.national_id || '',
      national_address: body.national_address || '',
      passport_number: body.passport_number || '',
      local_address: body.local_address || '',
      home_address: body.home_address || '',
      department_id: deptId,
    }
    db.employees.unshift(created)
    saveDb(db)
    return makeResponse(config, 200, enrichEmployee(created, db))
  }

  match = path.match(/^\/employees\/(\d+)$/)
  if (match) {
    const empId = Number(match[1])
    const idx = db.employees.findIndex((e) => e.id === empId)
    if (idx === -1) throw makeError(config, 404, 'Employee not found')

    if (method === 'GET') {
      return makeResponse(config, 200, enrichEmployee(db.employees[idx], db))
    }
    if (method === 'PUT') {
      const deptId = body.department_id ? Number(body.department_id) : null
      if (deptId !== null && !db.departments.some((d) => d.id === deptId)) {
        throw makeError(config, 404, 'Department not found')
      }
      db.employees[idx] = {
        ...db.employees[idx],
        ...body,
        id: empId,
        department_id: deptId,
      }
      saveDb(db)
      return makeResponse(config, 200, enrichEmployee(db.employees[idx], db))
    }
    if (method === 'DELETE') {
      db.employees.splice(idx, 1)
      saveDb(db)
      return makeResponse(config, 200, { message: 'Employee deleted successfully' })
    }
  }

  // --- ATTENDANCE ---
  if (method === 'GET' && path === '/attendance/') {
    const sorted = [...db.attendance].sort((a, b) =>
      b.attendance_date.localeCompare(a.attendance_date)
    )
    return makeResponse(config, 200, sorted)
  }

  if (method === 'POST' && path === '/attendance/') {
    const empId = Number(body.employee_id)
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    const duplicate = db.attendance.find(
      (a) => a.employee_id === empId && a.attendance_date === body.attendance_date
    )
    if (duplicate) {
      throw makeError(config, 400, 'Attendance already recorded for this employee on this date')
    }
    const created = {
      id: nextId(db.attendance),
      employee_id: empId,
      attendance_date: body.attendance_date,
      status: body.status,
      check_in: body.check_in || null,
      check_out: body.check_out || null,
      remarks: body.remarks || '',
    }
    db.attendance.unshift(created)
    saveDb(db)
    return makeResponse(config, 200, created)
  }

  match = path.match(/^\/attendance\/employee\/(\d+)$/)
  if (method === 'GET' && match) {
    const empId = Number(match[1])
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    return makeResponse(
      config,
      200,
      db.attendance
        .filter((a) => a.employee_id === empId)
        .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date))
    )
  }

  match = path.match(/^\/attendance\/summary\/(\d+)$/)
  if (method === 'GET' && match) {
    const empId = Number(match[1])
    const emp = db.employees.find((e) => e.id === empId)
    if (!emp) throw makeError(config, 404, 'Employee not found')
    const recs = db.attendance.filter((a) => a.employee_id === empId)
    return makeResponse(config, 200, {
      employee_id: empId,
      employee_name: emp.name,
      total_records: recs.length,
      present_days: recs.filter((r) => r.status === 'Present').length,
      absent_days: recs.filter((r) => r.status === 'Absent').length,
      leave_days: recs.filter((r) => r.status === 'Leave').length,
    })
  }

  match = path.match(/^\/attendance\/(\d+)$/)
  if (match) {
    const attId = Number(match[1])
    const idx = db.attendance.findIndex((a) => a.id === attId)
    if (idx === -1) throw makeError(config, 404, 'Attendance record not found')

    if (method === 'GET') return makeResponse(config, 200, db.attendance[idx])
    if (method === 'PUT') {
      db.attendance[idx] = {
        ...db.attendance[idx],
        ...body,
        id: attId,
        employee_id: Number(body.employee_id || db.attendance[idx].employee_id),
      }
      saveDb(db)
      return makeResponse(config, 200, db.attendance[idx])
    }
    if (method === 'DELETE') {
      db.attendance.splice(idx, 1)
      saveDb(db)
      return makeResponse(config, 200, { message: 'Attendance record deleted successfully' })
    }
  }

  // --- LEAVES ---
  if (method === 'GET' && path === '/leaves/') {
    const sorted = [...db.leaves].sort((a, b) =>
      (b.applied_date || '').localeCompare(a.applied_date || '')
    )
    return makeResponse(config, 200, sorted)
  }

  if (method === 'POST' && path === '/leaves/') {
    const empId = Number(body.employee_id)
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    if (body.end_date < body.start_date) {
      throw makeError(config, 422, 'End date cannot be before start date')
    }
    const created = {
      id: nextId(db.leaves),
      employee_id: empId,
      leave_type: body.leave_type,
      start_date: body.start_date,
      end_date: body.end_date,
      reason: body.reason,
      status: 'Pending',
      applied_date: formatDateOffset(0),
    }
    db.leaves.unshift(created)
    saveDb(db)
    return makeResponse(config, 200, created)
  }

  match = path.match(/^\/leaves\/employee\/(\d+)\/history$/)
  if (method === 'GET' && match) {
    const empId = Number(match[1])
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    return makeResponse(
      config,
      200,
      db.leaves
        .filter((l) => l.employee_id === empId)
        .sort((a, b) => (b.applied_date || '').localeCompare(a.applied_date || ''))
    )
  }

  match = path.match(/^\/leaves\/(\d+)\/(approve|reject)$/)
  if (method === 'PUT' && match) {
    const leaveId = Number(match[1])
    const action = match[2]
    const leave = db.leaves.find((l) => l.id === leaveId)
    if (!leave) throw makeError(config, 404, 'Leave application not found')
    if (leave.status !== 'Pending') {
      throw makeError(config, 400, `Only pending leave applications can be ${action}d`)
    }
    leave.status = action === 'approve' ? 'Approved' : 'Rejected'
    saveDb(db)
    return makeResponse(config, 200, {
      message: `Leave ${action}d successfully`,
      leave_id: leave.id,
      status: leave.status,
    })
  }

  match = path.match(/^\/leaves\/(\d+)$/)
  if (match) {
    const leaveId = Number(match[1])
    const idx = db.leaves.findIndex((l) => l.id === leaveId)
    if (idx === -1) throw makeError(config, 404, 'Leave application not found')

    if (method === 'GET') return makeResponse(config, 200, db.leaves[idx])
    if (method === 'PUT') {
      if (db.leaves[idx].status !== 'Pending') {
        throw makeError(config, 400, 'Only pending leave applications can be updated')
      }
      db.leaves[idx] = {
        ...db.leaves[idx],
        ...body,
        id: leaveId,
        employee_id: Number(body.employee_id || db.leaves[idx].employee_id),
      }
      saveDb(db)
      return makeResponse(config, 200, db.leaves[idx])
    }
    if (method === 'DELETE') {
      db.leaves.splice(idx, 1)
      saveDb(db)
      return makeResponse(config, 200, { message: 'Leave application deleted successfully' })
    }
  }

  // --- PAYROLL ---
  if (method === 'GET' && path === '/payroll/') {
    return makeResponse(config, 200, db.payrolls)
  }

  if (method === 'POST' && path === '/payroll/') {
    const empId = Number(body.employee_id)
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    const payMonth = Number(body.pay_month)
    const payYear = Number(body.pay_year)
    if (payMonth < 1 || payMonth > 12) throw makeError(config, 400, 'Invalid pay month')
    if (payYear < 2000) throw makeError(config, 400, 'Invalid pay year')

    const basic = Number(body.basic_salary || 0)
    const allowances = Number(body.allowances || 0)
    const deductions = Number(body.deductions || 0)
    if (Math.min(basic, allowances, deductions) < 0) {
      throw makeError(config, 400, 'Salary amounts cannot be negative')
    }
    const net = basic + allowances - deductions
    if (net < 0) throw makeError(config, 400, 'Deductions exceed total earnings')

    const duplicate = db.payrolls.find(
      (p) => p.employee_id === empId && p.pay_month === payMonth && p.pay_year === payYear
    )
    if (duplicate) {
      throw makeError(config, 400, 'Payroll already exists for this month')
    }

    const status = body.payment_status || 'Pending'
    const created = {
      id: nextId(db.payrolls),
      employee_id: empId,
      pay_month: payMonth,
      pay_year: payYear,
      basic_salary: basic,
      allowances,
      deductions,
      net_salary: net,
      payment_status: status,
      payment_date: status === 'Paid' ? body.payment_date || formatDateOffset(0) : null,
    }
    db.payrolls.unshift(created)
    saveDb(db)
    return makeResponse(config, 200, created)
  }

  match = path.match(/^\/payroll\/employee\/(\d+)\/history$/)
  if (method === 'GET' && match) {
    const empId = Number(match[1])
    if (!db.employees.some((e) => e.id === empId)) {
      throw makeError(config, 404, 'Employee not found')
    }
    return makeResponse(
      config,
      200,
      db.payrolls
        .filter((p) => p.employee_id === empId)
        .sort((a, b) => b.pay_year - a.pay_year || b.pay_month - a.pay_month)
    )
  }

  match = path.match(/^\/payroll\/(\d+)\/pay$/)
  if (method === 'PUT' && match) {
    const payId = Number(match[1])
    const payroll = db.payrolls.find((p) => p.id === payId)
    if (!payroll) throw makeError(config, 404, 'Payroll record not found')
    if (payroll.payment_status === 'Paid') {
      throw makeError(config, 400, 'Salary is already marked as paid')
    }
    payroll.payment_status = 'Paid'
    payroll.payment_date = formatDateOffset(0)
    saveDb(db)
    return makeResponse(config, 200, {
      message: 'Salary marked as paid successfully',
      payroll_id: payroll.id,
      payment_status: payroll.payment_status,
      payment_date: payroll.payment_date,
    })
  }

  match = path.match(/^\/payroll\/(\d+)$/)
  if (match) {
    const payId = Number(match[1])
    const idx = db.payrolls.findIndex((p) => p.id === payId)
    if (idx === -1) throw makeError(config, 404, 'Payroll record not found')

    if (method === 'GET') return makeResponse(config, 200, db.payrolls[idx])
    if (method === 'PUT') {
      const empId = Number(body.employee_id || db.payrolls[idx].employee_id)
      const payMonth = Number(body.pay_month || db.payrolls[idx].pay_month)
      const payYear = Number(body.pay_year || db.payrolls[idx].pay_year)
      const basic = Number(body.basic_salary ?? db.payrolls[idx].basic_salary)
      const allowances = Number(body.allowances ?? db.payrolls[idx].allowances)
      const deductions = Number(body.deductions ?? db.payrolls[idx].deductions)
      const net = basic + allowances - deductions
      if (net < 0) throw makeError(config, 400, 'Deductions exceed total earnings')
      const duplicate = db.payrolls.find(
        (p) =>
          p.employee_id === empId &&
          p.pay_month === payMonth &&
          p.pay_year === payYear &&
          p.id !== payId
      )
      if (duplicate) throw makeError(config, 400, 'Payroll already exists for this month')

      db.payrolls[idx] = {
        ...db.payrolls[idx],
        ...body,
        id: payId,
        employee_id: empId,
        pay_month: payMonth,
        pay_year: payYear,
        basic_salary: basic,
        allowances,
        deductions,
        net_salary: net,
      }
      saveDb(db)
      return makeResponse(config, 200, db.payrolls[idx])
    }
    if (method === 'DELETE') {
      db.payrolls.splice(idx, 1)
      saveDb(db)
      return makeResponse(config, 200, { message: 'Payroll record deleted successfully' })
    }
  }

  // --- PHASE 2 MODULES (RECRUITMENT, TRAINING, PERFORMANCE) ---
  const secondaryCollections = [
    { prefix: '/recruitments', key: 'recruitments', label: 'Recruitment record' },
    { prefix: '/trainings', key: 'trainings', label: 'Training record' },
    { prefix: '/performances', key: 'performances', label: 'Performance record' },
  ]

  for (const col of secondaryCollections) {
    if (method === 'GET' && path === `${col.prefix}/`) {
      return makeResponse(config, 200, db[col.key])
    }
    if (method === 'POST' && path === `${col.prefix}/`) {
      const created = { id: nextId(db[col.key]), ...body }
      db[col.key].unshift(created)
      saveDb(db)
      return makeResponse(config, 200, created)
    }
    const itemMatch = path.match(new RegExp(`^${col.prefix}/(\\d+)$`))
    if (itemMatch) {
      const itemId = Number(itemMatch[1])
      const idx = db[col.key].findIndex((item) => item.id === itemId)
      if (idx === -1) throw makeError(config, 404, `${col.label} not found`)
      if (method === 'GET') return makeResponse(config, 200, db[col.key][idx])
      if (method === 'PUT') {
        db[col.key][idx] = { ...db[col.key][idx], ...body, id: itemId }
        saveDb(db)
        return makeResponse(config, 200, db[col.key][idx])
      }
      if (method === 'DELETE') {
        db[col.key].splice(idx, 1)
        saveDb(db)
        return makeResponse(config, 200, { message: `${col.label} deleted successfully` })
      }
    }
  }

  throw makeError(config, 404, `Mock endpoint not implemented: ${method} ${path}`)
}

