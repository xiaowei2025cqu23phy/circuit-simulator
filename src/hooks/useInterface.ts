import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

const mobileQuery = window.matchMedia('(max-width: 959px)')
function subscribe(onChange: () => void) {
  mobileQuery.addEventListener('change', onChange)
  return () => mobileQuery.removeEventListener('change', onChange)
}

const THEME_KEY = 'circuits_theme'

export function useInterface() {
  const mobile = useSyncExternalStore(subscribe, () => mobileQuery.matches)
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem(THEME_KEY) === 'dark' } catch { return false }
  })
  const [toast, setToast] = useState('')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const value = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = value
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17212e' : '#ffffff')
    try { localStorage.setItem(THEME_KEY, value) } catch { /* 禁用存储时仅保留本次主题 */ }
  }, [dark])

  useEffect(() => () => window.clearTimeout(timer.current), [])
  function notify(text: string) {
    setToast(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2200)
  }
  return { mobile, dark, toggleTheme: () => setDark(v => !v), toast, notify }
}
