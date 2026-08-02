import { useMemo, useState } from 'react'
import { Masker, type MaskerOptions } from './masker'
import { PRESETS } from './presets'
// './files' pulls in xlsx/jszip/papaparse — load it lazily so the text panel
// stays lightweight and those libs only download when a file is processed.

const DETECTORS: { key: keyof MaskerOptions; label: string }[] = [
  { key: 'email', label: 'Emails' },
  { key: 'phone', label: 'Phones' },
  { key: 'card', label: 'Card numbers' },
  { key: 'ssn', label: 'SSN / ID' },
  { key: 'ip', label: 'IP addresses' },
  { key: 'mac', label: 'MAC addresses' },
  { key: 'jwt', label: 'JWT tokens' },
  { key: 'apikey', label: 'API keys' },
  { key: 'tin', label: 'TIN / EIN' },
  { key: 'iban', label: 'IBAN' },
  { key: 'routing', label: 'Routing #' },
]

const MASK_CHARS = ['X', 'x', '*', '#', '●']

const SAMPLE = `Customer Name: Michael Anderson
Customer ID: CUST-784512
SSN: 123-45-6154
Primary Email: michael.anderson@company.com
Mobile: +1 (313) 555-8124
Credit Card: 4111 1111 1111 1111
Passport Number: X54892136
Routing Number: 072000805
API Key: sk_test_51NxQpYJQWERTY123456789ABCDEFG`

interface FileRow {
  name: string
  status: 'ok' | 'copy' | 'error'
  message: string
  href?: string
  download?: string
}

export function App() {
  const [detectors, setDetectors] = useState<Record<string, boolean>>(
    Object.fromEntries(DETECTORS.map((d) => [d.key, true])),
  )
  const [maskChar, setMaskChar] = useState('X')
  const [keepLast4, setKeepLast4] = useState(true)
  const [preset, setPreset] = useState('(none)')
  const [labels, setLabels] = useState('')
  const [extra, setExtra] = useState('')
  const [regex, setRegex] = useState('')

  const [input, setInput] = useState(SAMPLE)
  const [rows, setRows] = useState<FileRow[]>([])
  const [busy, setBusy] = useState(false)

  const makeMasker = useMemo(() => {
    return () => {
      const sensitiveLabels = [
        ...(preset in PRESETS ? PRESETS[preset] : []),
        ...labels.split(',').map((s) => s.trim()).filter(Boolean),
      ]
      const opts: MaskerOptions = {
        ...detectors,
        maskChar,
        keepLast4,
        sensitiveLabels,
        extraTerms: extra.split(','),
        customPatterns: regex ? [regex] : [],
      }
      return new Masker(opts)
    }
  }, [detectors, maskChar, keepLast4, preset, labels, extra, regex])

  const output = useMemo(() => makeMasker().mask(input), [makeMasker, input])
  const changedCount = useMemo(() => {
    // rough count: how many input lines changed
    const inLines = input.split('\n')
    const outLines = output.split('\n')
    let n = 0
    for (let i = 0; i < inLines.length; i++) if (inLines[i] !== outLines[i]) n++
    return n
  }, [input, output])

  function toggle(key: string) {
    setDetectors((d) => ({ ...d, [key]: !d[key] }))
  }

  async function onFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return
    setBusy(true)
    const { isSupported, processFile } = await import('./files')
    const masker = makeMasker()
    const next: FileRow[] = []
    for (const file of Array.from(fileList)) {
      if (!isSupported(file.name)) {
        next.push({
          name: file.name,
          status: 'error',
          message: file.name.toLowerCase().endsWith('.pdf')
            ? 'PDF: use the CLI for true redaction (document-masker file.pdf).'
            : 'Unsupported type. Supported: .csv, .xlsx, .docx',
        })
        continue
      }
      try {
        const res = await processFile(file, masker)
        next.push({
          name: file.name,
          status: res.changed ? 'ok' : 'copy',
          message: res.changed ? 'masked' : 'no sensitive data found (copy)',
          href: URL.createObjectURL(res.blob),
          download: res.outName,
        })
      } catch (e) {
        next.push({
          name: file.name,
          status: 'error',
          message: e instanceof Error ? e.message : String(e),
        })
      }
    }
    setRows(next)
    setBusy(false)
  }

  return (
    <div className="wrap">
      <header>
        <h1>Document Masker</h1>
        <span className="badge" title="Nothing is uploaded. All masking runs in your browser.">
          ● 100% offline
        </span>
      </header>
      <p className="sub">
        Mask emails, phones, cards, SSNs, IPs, MACs, JWTs, API keys, TIN, IBAN,
        routing numbers and labeled fields — in text, <code>.csv</code>,{' '}
        <code>.xlsx</code> and <code>.docx</code>. Files never leave this page.
      </p>

      <section className="panel">
        <h2>Options</h2>
        <div className="detectors">
          {DETECTORS.map((d) => (
            <label key={d.key} className="chk">
              <input
                type="checkbox"
                checked={detectors[d.key]}
                onChange={() => toggle(d.key)}
              />
              {d.label}
            </label>
          ))}
        </div>
        <div className="opts-row">
          <label>
            Mask char{' '}
            <select value={maskChar} onChange={(e) => setMaskChar(e.target.value)}>
              {MASK_CHARS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="chk">
            <input
              type="checkbox"
              checked={keepLast4}
              onChange={(e) => setKeepLast4(e.target.checked)}
            />
            Reveal last 4 digits
          </label>
          <label>
            Preset{' '}
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>
              {['(none)', ...Object.keys(PRESETS).sort()].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="opts-grid">
          <label>
            Extra labels (comma-separated)
            <input
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
              placeholder="Customer ID, Passport Number"
            />
          </label>
          <label>
            Extra terms to mask (e.g. names)
            <input
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="John Smith, Acme Corp"
            />
          </label>
          <label>
            Custom regex
            <input
              value={regex}
              onChange={(e) => setRegex(e.target.value)}
              placeholder="TICKET-\d+"
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <h2>Text</h2>
        <div className="cols">
          <div className="col">
            <div className="col-head">
              <span>Input</span>
              <button onClick={() => setInput('')}>Clear</button>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
            />
          </div>
          <div className="col">
            <div className="col-head">
              <span>
                Masked{' '}
                <em className="muted">
                  {changedCount > 0 ? `(${changedCount} line(s) changed)` : '(no change)'}
                </em>
              </span>
              <button onClick={() => navigator.clipboard?.writeText(output)}>Copy</button>
            </div>
            <textarea value={output} readOnly spellCheck={false} />
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Files</h2>
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void onFiles(e.dataTransfer.files)
          }}
        >
          <input
            type="file"
            multiple
            accept=".csv,.xlsx,.docx"
            onChange={(e) => void onFiles(e.target.files)}
          />
          <span>{busy ? 'Working…' : 'Choose files or drop them here (.csv, .xlsx, .docx)'}</span>
        </label>
        <p className="muted small">
          PDFs aren’t processed in the browser — true redaction (removing the text
          layer) runs in the CLI: <code>document-masker file.pdf</code>.
        </p>
        {rows.length > 0 && (
          <ul className="results">
            {rows.map((r, i) => (
              <li key={i} className={r.status}>
                <span className="mark">
                  {r.status === 'ok' ? '✔' : r.status === 'copy' ? '–' : '✗'}
                </span>
                <span className="fname">{r.name}</span>
                <span className="msg">{r.message}</span>
                {r.href && (
                  <a href={r.href} download={r.download}>
                    download {r.download}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="muted small">
        Pattern-based detection — always spot-check masked output before sharing.
      </footer>
    </div>
  )
}
