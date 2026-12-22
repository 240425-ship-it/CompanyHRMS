const CONSENT_KEY = 'companyhrms_cookie_consent'

let initialized = false

export function getCookieConsent() {
  return localStorage.getItem(CONSENT_KEY) // 'all' | 'essential' | null
}

export function setCookieConsent(choice) {
  localStorage.setItem(CONSENT_KEY, choice)
  if (choice === 'all') {
    initAnalytics()
  }
}

export function initAnalytics() {
  if (initialized || getCookieConsent() !== 'all') return

  const gaId = import.meta.env.VITE_GA_MEASUREMENT_ID
  const plausibleDomain = import.meta.env.VITE_PLAUSIBLE_DOMAIN

  if (gaId && typeof document !== 'undefined') {
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`
    document.head.appendChild(script)

    window.dataLayer = window.dataLayer || []
    window.gtag = function gtag() {
      window.dataLayer.push(arguments)
    }
    window.gtag('js', new Date())
    window.gtag('config', gaId, { anonymize_ip: true })
  }

  if (plausibleDomain && typeof document !== 'undefined') {
    const script = document.createElement('script')
    script.defer = true
    script.setAttribute('data-domain', plausibleDomain)
    script.src = 'https://plausible.io/js/script.js'
    document.head.appendChild(script)
  }

  initialized = true
}

export function trackPageView(pathname) {
  if (getCookieConsent() !== 'all') return
  initAnalytics()

  if (typeof window.gtag === 'function' && import.meta.env.VITE_GA_MEASUREMENT_ID) {
    window.gtag('event', 'page_view', { page_path: pathname })
  }

  if (typeof window.plausible === 'function') {
    window.plausible('pageview')
  }
}

