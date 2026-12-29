import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Fingerprint,
  RefreshCw,
  Upload,
  Wifi,
  Users,
  Pencil,
  Trash2,
  KeyRound,
  Download,
  Clock,
  Activity,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import StatusBadge from '../components/StatusBadge'
import api, { downloadAuthorizedFile } from '../services/api'

const DEVICE_MODELS = [
  'ZKTeco SpeedFace-V5L',
  'ZKTeco K40 / K50',
  'ZKTeco iClock 680 / 880',
  'ZKTeco uFace 800',
  'eSSL X990 / F22',
  'Generic ADMS / TCP Terminal',
]

const PROTOCOLS = [
  'ZKTeco ADMS / Push',
  'TCP/IP Pull (Port 4370)',
  'USB Attlog / API Sync',
]

const VERIFY_MODES = ['Fingerprint', 'Face', 'Palm', 'Card', 'Password']
const PUNCH_STATES = ['Check In', 'Check Out', 'Break Out', 'Break In', 'Overtime In', 'Overtime Out']

const EMPTY_DEVICE_FORM = {
  device_name: '',
  serial_number: '',
  ip_address: '192.168.1.201',
  port: '4370',
  branch_area: '',
  device_model: DEVICE_MODELS[0],
  protocol: PROTOCOLS[0],
  comm_key: '0',
  heartbeat_interval_sec: '60',
  is_active: true,
  notes: '',
}

function nowLocalDateTimeInput() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function formatDateTime(val) {
  if (!val) return 'Never'
  const dt = new Date(val)
  if (Number.isNaN(dt.getTime())) return String(val)
  return dt.toLocaleString()
}

function Devices() {
  const [activeTab, setActiveTab] = useState('devices') // 'devices' | 'punches'
  const [devices, setDevices] = useState([])
  const [punches, setPunches] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busyId, setBusyId] = useState(null)

  // Device create / edit modal
  const [deviceModal, setDeviceModal] = useState(null) // 'create' | 'edit' | null
  const [editingDevice, setEditingDevice] = useState(null)
  const [deviceForm, setDeviceForm] = useState(EMPTY_DEVICE_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // Biometric punch modal (mark attendance via terminal)
  const [punchDevice, setPunchDevice] = useState(null)
  const [punchForm, setPunchForm] = useState({
    employee_id: '',
    biometric_pin: '',
    punch_time: nowLocalDateTimeInput(),
    punch_state: 'Check In',
    verify_mode: 'Fingerprint',
    work_code: '',
  })
  const [punchError, setPunchError] = useState('')

  // Upload USB attlog / CSV modal
  const [uploadDevice, setUploadDevice] = useState(null)
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadResult, setUploadResult] = useState(null)
  const [uploadError, setUploadError] = useState('')

  // ADMS / LAN bridge modal
  const [admsDevice, setAdmsDevice] = useState(null)

  // App -> Device user sync preview modal
  const [syncUsersResult, setSyncUsersResult] = useState(null)

  // Punch log filter
  const [punchDeviceFilter, setPunchDeviceFilter] = useState('all')

  const refreshAll = async () => {
    const [devRes, punchRes, empRes] = await Promise.all([
      api.get('/devices/'),
      api.get('/devices/punches'),
      api.get('/employees/'),
    ])
    setDevices(Array.isArray(devRes.data) ? devRes.data : [])
    setPunches(Array.isArray(punchRes.data) ? punchRes.data : [])
    setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [devRes, punchRes, empRes] = await Promise.all([
          api.get('/devices/'),
          api.get('/devices/punches'),
          api.get('/employees/'),
        ])
        if (!active) return
        setDevices(Array.isArray(devRes.data) ? devRes.data : [])
        setPunches(Array.isArray(punchRes.data) ? punchRes.data : [])
        setEmployees(Array.isArray(empRes.data) ? empRes.data : empRes.data.employees || [])
      } catch {
        if (active) setError('Unable to load biometric devices.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  const stats = useMemo(() => {
    const online = devices.filter((d) => ['Online', 'Standby (ADMS Push)'].includes(d.status)).length
    const pending = devices.reduce((sum, d) => sum + Number(d.pending_punches || 0), 0)
    const totalPunches = devices.reduce((sum, d) => sum + Number(d.total_punches || 0), 0)
    return {
      totalDevices: devices.length,
      online,
      totalPunches,
      pending,
    }
  }, [devices])

  const filteredPunches = useMemo(() => {
    if (punchDeviceFilter === 'all') return punches
    return punches.filter((p) => String(p.device_id) === String(punchDeviceFilter))
  }, [punches, punchDeviceFilter])

  const openCreateDevice = () => {
    setEditingDevice(null)
    setDeviceForm({
      ...EMPTY_DEVICE_FORM,
      serial_number: `ZK-${String(devices.length + 1).padStart(4, '0')}`,
    })
    setFormError('')
    setDeviceModal('create')
  }

  const openEditDevice = (dev) => {
    setEditingDevice(dev)
    setDeviceForm({
      device_name: dev.device_name,
      serial_number: dev.serial_number,
      ip_address: dev.ip_address,
      port: String(dev.port ?? 4370),
      branch_area: dev.branch_area || '',
      device_model: dev.device_model,
      protocol: dev.protocol,
      comm_key: '',
      heartbeat_interval_sec: String(dev.heartbeat_interval_sec ?? 60),
      is_active: Boolean(dev.is_active),
      notes: dev.notes || '',
    })
    setFormError('')
    setDeviceModal('edit')
  }

  const handleSaveDevice = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)

    const payload = {
      device_name: deviceForm.device_name.trim(),
      serial_number: deviceForm.serial_number.trim(),
      ip_address: deviceForm.ip_address.trim(),
      port: Number(deviceForm.port || 4370),
      branch_area: deviceForm.branch_area.trim() || null,
      device_model: deviceForm.device_model,
      protocol: deviceForm.protocol,
      comm_key: deviceForm.comm_key.trim() || null,
      heartbeat_interval_sec: Number(deviceForm.heartbeat_interval_sec || 60),
      is_active: Boolean(deviceForm.is_active),
      notes: deviceForm.notes.trim() || null,
    }

    try {
      if (deviceModal === 'create') {
        await api.post('/devices/', payload)
        setFeedback(`Registered biometric device "${payload.device_name}".`)
      } else if (deviceModal === 'edit' && editingDevice) {
        await api.put(`/devices/${editingDevice.id}`, payload)
        setFeedback(`Updated biometric device "${payload.device_name}".`)
      }
      await refreshAll()
      setDeviceModal(null)
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save biometric device.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteDevice = async (dev) => {
    setError('')
    try {
      await api.delete(`/devices/${dev.id}`)
      setFeedback(`Removed device "${dev.device_name}".`)
      await refreshAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to remove device.')
    }
  }

  const handleTestConnection = async (dev) => {
    setBusyId(dev.id)
    setError('')
    try {
      const res = await api.post(`/devices/${dev.id}/test-connection`)
      setFeedback(res.data.message)
      await refreshAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Connection check failed.')
    } finally {
      setBusyId(null)
    }
  }

  const handleSyncUsers = async (dev) => {
    setBusyId(dev.id)
    setError('')
    try {
      const res = await api.post(`/devices/${dev.id}/sync-users?include_all_branches=true`)
      setSyncUsersResult({ device: dev, ...res.data })
      setFeedback(
        `Prepared ${res.data.synced_count} employee biometric profiles (${res.data.auto_assigned_pins} new PINs assigned).`
      )
      await refreshAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to sync users to device.')
    } finally {
      setBusyId(null)
    }
  }

  const handleSyncLogs = async (dev) => {
    setBusyId(dev.id)
    setError('')
    try {
      const res = await api.post(`/devices/${dev.id}/sync-logs`, { punches: [] })
      setFeedback(
        `Synced "${dev.device_name}": ${res.data.processed_punches} punches processed (${res.data.attendance_created} created, ${res.data.attendance_updated} updated in Attendance).`
      )
      await refreshAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to sync device logs.')
    } finally {
      setBusyId(null)
    }
  }

  const openPunchModal = (dev) => {
    const firstEmp = employees[0]
    setPunchDevice(dev)
    setPunchForm({
      employee_id: firstEmp ? String(firstEmp.id) : '',
      biometric_pin: firstEmp?.biometric_user_id || firstEmp?.employee_id || '',
      punch_time: nowLocalDateTimeInput(),
      punch_state: 'Check In',
      verify_mode: 'Fingerprint',
      work_code: '',
    })
    setPunchError('')
  }

  const handleRecordPunch = async (e) => {
    e.preventDefault()
    if (!punchDevice) return
    setPunchError('')
    if (!punchForm.employee_id && !punchForm.biometric_pin.trim()) {
      setPunchError('Select an employee or enter a biometric PIN.')
      return
    }
    setSaving(true)
    try {
      const res = await api.post(`/devices/${punchDevice.id}/punch`, {
        employee_id: punchForm.employee_id ? Number(punchForm.employee_id) : null,
        biometric_pin: punchForm.biometric_pin.trim() || null,
        punch_time: punchForm.punch_time || null,
        punch_state: punchForm.punch_state,
        verify_mode: punchForm.verify_mode,
        work_code: punchForm.work_code.trim() || null,
      })
      setFeedback(`${res.data.message} Synced to Attendance.`)
      await refreshAll()
      setPunchDevice(null)
    } catch (err) {
      setPunchError(err.response?.data?.detail || 'Failed to record biometric punch.')
    } finally {
      setSaving(false)
    }
  }

  const openUploadModal = (dev) => {
    setUploadDevice(dev)
    setUploadFile(null)
    setUploadResult(null)
    setUploadError('')
  }

  const handleUploadLogs = async (e) => {
    e.preventDefault()
    if (!uploadDevice || !uploadFile) {
      setUploadError('Please choose a ZKTeco .dat/.txt, .csv, or .xlsx attendance log file.')
      return
    }
    setUploadError('')
    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('file', uploadFile)
      const res = await api.post(`/devices/${uploadDevice.id}/upload-logs`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setUploadResult(res.data)
      setFeedback(
        `Uploaded logs for "${uploadDevice.device_name}": ${res.data.inserted_punches} new punches, ${res.data.attendance_created + res.data.attendance_updated} attendance records synced.`
      )
      await refreshAll()
    } catch (err) {
      setUploadError(err.response?.data?.detail || 'Unable to process uploaded device log file.')
    } finally {
      setSaving(false)
    }
  }

  const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

  return (
    <AppShell
      title="Biometric Devices"
      subtitle="ZKTeco / ADMS terminal registry, biometric punching, and two-way attendance sync"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            {[
              { id: 'devices', label: 'Devices', icon: Fingerprint },
              { id: 'punches', label: `Transactions (${punches.length})`, icon: Activity },
            ].map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition ${
                    active ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={openCreateDevice}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} />
            Add device
          </button>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          ['Registered Terminals', stats.totalDevices, 'text-slate-900'],
          ['Online / Ready', stats.online, 'text-emerald-700'],
          ['Total Punches', stats.totalPunches, 'text-teal-700'],
          ['Pending Attendance Sync', stats.pending, 'text-amber-700'],
        ].map(([label, val, tone]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone}`}>{val}</p>
          </div>
        ))}
      </div>

      {/* TAB 1: DEVICES LIST */}
      {activeTab === 'devices' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {loading ? (
            <p className="p-8 text-sm text-slate-500">Loading biometric devices...</p>
          ) : devices.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-800">No biometric terminals registered yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Add your ZKTeco / ADMS / LAN biometric terminal to sync staff PINs, record punches, and auto-update Attendance.
              </p>
              <button
                type="button"
                onClick={openCreateDevice}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus size={15} />
                Register first device
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Device &amp; Model</th>
                    <th className="px-4 py-3">Serial &amp; Endpoint</th>
                    <th className="px-4 py-3">Branch / Area</th>
                    <th className="px-4 py-3">Status &amp; Last Sync</th>
                    <th className="px-4 py-3">Stats</th>
                    <th className="px-4 py-3 text-right">Device Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {devices.map((dev) => (
                    <tr key={dev.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{dev.device_name}</p>
                        <p className="text-xs text-slate-500">
                          {dev.device_model} · {dev.protocol}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-800">{dev.serial_number}</p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {dev.ip_address}:{dev.port}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {dev.branch_area || 'All Branches'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={dev.status} />
                        <p className="mt-1 text-[11px] text-slate-500">
                          Sync: {formatDateTime(dev.last_sync_at)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                        <p>{dev.enrolled_employees} enrolled staff</p>
                        <p className="text-slate-500">
                          {dev.total_punches} punches ({dev.pending_punches} pending)
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPunchModal(dev)}
                            className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                            title="Mark attendance via this biometric device"
                          >
                            <Fingerprint size={13} />
                            Punch
                          </button>
                          <button
                            type="button"
                            disabled={busyId === dev.id}
                            onClick={() => handleSyncUsers(dev)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            title="Sync employee PINs to device"
                          >
                            <Users size={13} />
                            Users
                          </button>
                          <button
                            type="button"
                            disabled={busyId === dev.id}
                            onClick={() => handleSyncLogs(dev)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            title="Process pending punches into Attendance"
                          >
                            <RefreshCw size={13} />
                            Sync
                          </button>
                          <button
                            type="button"
                            onClick={() => openUploadModal(dev)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Upload ZKTeco .dat / .csv / .xlsx log file"
                          >
                            <Upload size={13} />
                            Logs
                          </button>
                          <button
                            type="button"
                            disabled={busyId === dev.id}
                            onClick={() => handleTestConnection(dev)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-sky-50 hover:text-sky-700"
                            title="Test TCP / ADMS connection"
                          >
                            <Wifi size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdmsDevice(dev)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                            title="ADMS Push & LAN Bridge credentials"
                          >
                            <KeyRound size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDevice(dev)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                            title="Edit device"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDevice(dev)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            title="Delete device"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PUNCH TRANSACTIONS */}
      {activeTab === 'punches' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={punchDeviceFilter}
              onChange={(e) => setPunchDeviceFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="all">All devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.device_name} ({d.serial_number})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {filteredPunches.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No biometric punch transactions recorded yet. Use Punch, Upload Logs, or ADMS Push from a device.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Punch Time</th>
                      <th className="px-4 py-3">Employee / PIN</th>
                      <th className="px-4 py-3">Device</th>
                      <th className="px-4 py-3">State &amp; Verify</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Attendance Sync</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPunches.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 tabular-nums text-slate-800">
                          {formatDateTime(p.punch_time)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {p.employee_name || 'Unmatched PIN'}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            PIN: {p.biometric_pin}
                            {p.employee_code ? ` · ${p.employee_code}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium">{p.device_name}</p>
                          <p className="font-mono text-slate-500">{p.device_serial}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={p.punch_state} />
                          <span className="ml-2 text-xs text-slate-600">{p.verify_mode}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{p.sync_source}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={p.processed_to_attendance ? 'Synced' : 'Pending'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register / Edit Device Modal */}
      <Modal
        open={Boolean(deviceModal)}
        onClose={() => setDeviceModal(null)}
        title={deviceModal === 'create' ? 'Register biometric device' : 'Edit biometric device'}
        subtitle="Configure ZKTeco / ADMS / TCP terminal parameters"
        size="lg"
      >
        <form onSubmit={handleSaveDevice} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Device Name *</label>
              <input
                type="text"
                required
                value={deviceForm.device_name}
                onChange={(e) => setDeviceForm({ ...deviceForm, device_name: e.target.value })}
                placeholder="e.g. Main Lobby Face Terminal"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Serial Number *</label>
              <input
                type="text"
                required
                value={deviceForm.serial_number}
                onChange={(e) => setDeviceForm({ ...deviceForm, serial_number: e.target.value })}
                placeholder="e.g. CKPG214560012"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Device IP Address *</label>
              <input
                type="text"
                required
                value={deviceForm.ip_address}
                onChange={(e) => setDeviceForm({ ...deviceForm, ip_address: e.target.value })}
                placeholder="192.168.1.201"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">TCP Port</label>
              <input
                type="number"
                min="1"
                max="65535"
                value={deviceForm.port}
                onChange={(e) => setDeviceForm({ ...deviceForm, port: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch / Area</label>
              <input
                type="text"
                value={deviceForm.branch_area}
                onChange={(e) => setDeviceForm({ ...deviceForm, branch_area: e.target.value })}
                placeholder="e.g. Head Office, Plant A"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Device Model</label>
              <select
                value={deviceForm.device_model}
                onChange={(e) => setDeviceForm({ ...deviceForm, device_model: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {DEVICE_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Sync Protocol</label>
              <select
                value={deviceForm.protocol}
                onChange={(e) => setDeviceForm({ ...deviceForm, protocol: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {PROTOCOLS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Comm Key (Optional)</label>
              <input
                type="password"
                value={deviceForm.comm_key}
                onChange={(e) => setDeviceForm({ ...deviceForm, comm_key: e.target.value })}
                placeholder="Leave blank to keep existing"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={deviceForm.is_active}
              onChange={(e) => setDeviceForm({ ...deviceForm, is_active: e.target.checked })}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Device active and accepting biometric punches</span>
          </label>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setDeviceModal(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : deviceModal === 'create' ? 'Register device' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Biometric Terminal Punch Modal */}
      <Modal
        open={Boolean(punchDevice)}
        onClose={() => setPunchDevice(null)}
        title={`Biometric Punch — ${punchDevice?.device_name || ''}`}
        subtitle="Record biometric attendance through this terminal and sync immediately to Attendance"
      >
        <form onSubmit={handleRecordPunch} className="space-y-4">
          {punchError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {punchError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Employee *</label>
            <select
              value={punchForm.employee_id}
              onChange={(e) => {
                const emp = employees.find((item) => String(item.id) === e.target.value)
                setPunchForm({
                  ...punchForm,
                  employee_id: e.target.value,
                  biometric_pin: emp?.biometric_user_id || emp?.employee_id || '',
                })
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="">Lookup by Biometric PIN below</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employee_id} — {emp.name} {emp.biometric_user_id ? `(PIN ${emp.biometric_user_id})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Biometric PIN</label>
              <input
                type="text"
                value={punchForm.biometric_pin}
                onChange={(e) => setPunchForm({ ...punchForm, biometric_pin: e.target.value })}
                placeholder="e.g. 101"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Punch Timestamp</label>
              <input
                type="datetime-local"
                step="1"
                value={punchForm.punch_time}
                onChange={(e) => setPunchForm({ ...punchForm, punch_time: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Punch State</label>
              <select
                value={punchForm.punch_state}
                onChange={(e) => setPunchForm({ ...punchForm, punch_state: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {PUNCH_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Verify Mode</label>
              <select
                value={punchForm.verify_mode}
                onChange={(e) => setPunchForm({ ...punchForm, verify_mode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
              >
                {VERIFY_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setPunchDevice(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Clock size={15} />
              {saving ? 'Punching...' : 'Record biometric punch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Upload Device Logs Modal */}
      <Modal
        open={Boolean(uploadDevice)}
        onClose={() => setUploadDevice(null)}
        title={`Import Device Logs — ${uploadDevice?.device_name || ''}`}
        subtitle="Upload USB ZKTeco attendance logs (.dat / .txt) or CSV / Excel transaction exports"
      >
        <form onSubmit={handleUploadLogs} className="space-y-4">
          {uploadError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {uploadError}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Supported formats:</p>
            <p>• ZKTeco USB `.dat` / `.txt` (`PIN &lt;tab&gt; YYYY-MM-DD HH:MM:SS &lt;tab&gt; State &lt;tab&gt; Verify`)</p>
            <p>• `.csv` or `.xlsx` with columns `pin`, `punch_time`, `punch_state`, `verify_mode`</p>
          </div>

          <input
            type="file"
            accept=".dat,.txt,.csv,.xlsx,.xlsm"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-800"
          />

          {uploadResult && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center text-xs">
              <div>
                <p className="text-slate-600">Parsed</p>
                <p className="text-base font-bold text-slate-900 tabular-nums">{uploadResult.total_parsed}</p>
              </div>
              <div>
                <p className="text-slate-600">New Punches</p>
                <p className="text-base font-bold text-emerald-700 tabular-nums">{uploadResult.inserted_punches}</p>
              </div>
              <div>
                <p className="text-slate-600">Duplicates</p>
                <p className="text-base font-bold text-slate-700 tabular-nums">{uploadResult.duplicate_punches}</p>
              </div>
              <div>
                <p className="text-slate-600">Att. Synced</p>
                <p className="text-base font-bold text-teal-700 tabular-nums">
                  {uploadResult.attendance_created + uploadResult.attendance_updated}
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setUploadDevice(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Upload size={15} />
              {saving ? 'Syncing...' : 'Upload & sync logs'}
            </button>
          </div>
        </form>
      </Modal>

      {/* App -> Device Synced Users Modal */}
      <Modal
        open={Boolean(syncUsersResult)}
        onClose={() => setSyncUsersResult(null)}
        title={`Device User Roster — ${syncUsersResult?.device_name || ''}`}
        subtitle={`${syncUsersResult?.synced_count || 0} employee PINs prepared for biometric enrollment`}
        size="lg"
      >
        {syncUsersResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Auto-assigned {syncUsersResult.auto_assigned_pins} new Biometric PINs. Download this CSV or sync via LAN Bridge.
              </p>
              <button
                type="button"
                onClick={() =>
                  downloadAuthorizedFile(
                    `/devices/${syncUsersResult.device.id}/export-users?include_all_branches=true`,
                    `${syncUsersResult.device.serial_number}_users.csv`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download size={14} />
                Export terminal users (.csv)
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Biometric PIN</th>
                    <th className="px-3 py-2">Employee ID</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Branch / Area</th>
                    <th className="px-3 py-2">Shift</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {syncUsersResult.users.map((u) => (
                    <tr key={u.employee_pk}>
                      <td className="px-3 py-2 font-mono font-semibold text-teal-800">{u.biometric_pin}</td>
                      <td className="px-3 py-2 font-mono text-slate-700">{u.employee_id}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{u.name}</td>
                      <td className="px-3 py-2 text-slate-600">{u.branch_area || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{u.shift_name || 'Default'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* ADMS Push & LAN Bridge Info Modal */}
      <Modal
        open={Boolean(admsDevice)}
        onClose={() => setAdmsDevice(null)}
        title={`ADMS Push & LAN Bridge — ${admsDevice?.device_name || ''}`}
        subtitle="Connect your office ZKTeco hardware (192.168.x.x:4370) directly to this cloud HRMS"
        size="lg"
      >
        {admsDevice && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <p className="text-slate-500">Push Endpoint URL</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                  {apiBaseUrl}/devices/iclock/push
                </p>
              </div>
              <div>
                <p className="text-slate-500">Device Serial &amp; Token Header (`X-Device-Token`)</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                  Serial: {admsDevice.serial_number}
                </p>
                <p className="mt-0.5 font-mono text-teal-800 break-all">
                  Token: {admsDevice.api_token}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 font-semibold text-slate-800">
                Sample ZKTeco LAN Bridge Payload (`POST /devices/iclock/push`)
              </p>
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3.5 text-[11px] text-slate-100">
{`curl -X POST "${apiBaseUrl}/devices/iclock/push" \\
  -H "Content-Type: application/json" \\
  -H "X-Device-Token: ${admsDevice.api_token}" \\
  -d '{
    "serial_number": "${admsDevice.serial_number}",
    "punches": [
      {
        "biometric_pin": "101",
        "punch_time": "2026-12-30T09:02:15",
        "punch_state": "Check In",
        "verify_mode": "Fingerprint"
      }
    ]
  }'`}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  )
}

export default Devices

