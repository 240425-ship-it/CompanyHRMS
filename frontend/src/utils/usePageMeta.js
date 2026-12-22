import { useEffect } from 'react'

export function usePageMeta(title, description) {
  useEffect(() => {
    const fullTitle = title ? `${title} — CompanyHRMS` : 'CompanyHRMS — Workforce & HR Operations'
    document.title = fullTitle

    if (description) {
      let meta = document.querySelector('meta[name="description"]')
      if (!meta) {
        meta = document.createElement('meta')
        meta.name = 'description'
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', description)

      const ogTitle = document.querySelector('meta[property="og:title"]')
      if (ogTitle) ogTitle.setAttribute('content', fullTitle)

      const ogDesc = document.querySelector('meta[property="og:description"]')
      if (ogDesc) ogDesc.setAttribute('content', description)
    }
  }, [title, description])
}

