export function download(name: string, data: string, format: 'json' | 'csv') {
  const mime = format === 'json' ? 'application/json' : 'text/csv'
  const blob = new Blob([format === 'csv' ? '\uFEFF' : '', data], { type: mime + ';charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${name.replace(/[\\/:*?"<>|]/g, '_')}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
