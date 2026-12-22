const TOKEN_KEY = 'access_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
}

export function decodeToken(token = getToken()) {
  if (!token) return null

  try {
    const parts = token.split('.')
    if (parts.length < 2) return null

    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded))

    if (payload.exp && Date.now() / 1000 > payload.exp) {
      return null
    }

    return payload
  } catch {
    return null
  }
}

export function getUserRole() {
  const payload = decodeToken()
  return payload?.role || null
}

export function getCurrentSessionUser() {
  const payload = decodeToken()
  if (!payload) return null

  return {
    id: payload.sub ? Number(payload.sub) : null,
    role: payload.role || 'Employee',
    username: payload.username || payload.role || 'User',
    employeeId: payload.employee_id ?? null,
  }
}

