/**
 * Client-side file processors. Everything runs in the browser — no upload.
 *
 * Supported: .csv, .xlsx, .docx. PDFs are not processed here: true redaction
 * (removing the underlying text, not just covering it) isn't reliably doable
 * in the browser, so we point users to the CLI instead.
 */

import JSZip from 'jszip'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { Masker } from './masker'

export const SUPPORTED_EXTS = ['.csv', '.xlsx', '.docx'] as const

export interface MaskResult {
  blob: Blob
  changed: boolean
  outName: string
}

/** `invoice.csv` -> `invoice_masked.csv` */
export function outName(name: string, suffix = '_masked'): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return name + suffix
  return name.slice(0, dot) + suffix + name.slice(dot)
}

function extOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? '' : name.slice(dot).toLowerCase()
}

// ------------------------------------------------------------------- CSV

export function maskCsvText(
  text: string,
  masker: Masker,
): { text: string; changed: boolean } {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: false })
  let changed = false
  const rows = (parsed.data as string[][]).map((row) =>
    row.map((cell) => {
      const m = masker.mask(cell)
      if (m !== cell) changed = true
      return m
    }),
  )
  return { text: Papa.unparse(rows), changed }
}

// ------------------------------------------------------------------- XLSX

function maskXlsx(buf: ArrayBuffer, masker: Masker): { blob: Blob; changed: boolean } {
  const wb = XLSX.read(buf, { type: 'array' })
  let changed = false
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]
    if (!ws || !ws['!ref']) continue
    const range = XLSX.utils.decode_range(ws['!ref'])
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const addr = XLSX.utils.encode_cell({ r: R, c: C })
        const cell = ws[addr]
        if (!cell || cell.v === null || cell.v === undefined) continue
        const original = String(cell.v)
        const m = masker.mask(original)
        if (m !== original) {
          cell.v = m
          cell.t = 's'
          delete cell.w // cached formatted text
          delete cell.f // formula
          changed = true
        }
      }
    }
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return {
    blob: new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    changed,
  }
}

// ------------------------------------------------------------------- DOCX

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

/**
 * Mask one WordprocessingML XML part. Works at the paragraph level: it joins
 * every <w:t> text node in a <w:p> (including those inside <w:hyperlink>, which
 * the Python run-based path missed), masks the joined text, and writes the
 * result back into the first node — clearing the rest.
 */
function maskDocXml(xml: string, masker: Masker): { xml: string; changed: boolean } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { xml, changed: false }
  }
  const paras = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'))
  let changed = false
  for (const p of paras) {
    const tNodes = Array.from(p.getElementsByTagNameNS(W_NS, 't'))
    if (tNodes.length === 0) continue
    const full = tNodes.map((n) => n.textContent ?? '').join('')
    if (!full || !masker.changed(full)) continue
    const masked = masker.mask(full)
    tNodes[0].textContent = masked
    tNodes[0].setAttributeNS(
      'http://www.w3.org/XML/1998/namespace',
      'xml:space',
      'preserve',
    )
    for (let i = 1; i < tNodes.length; i++) tNodes[i].textContent = ''
    changed = true
  }
  return { xml: new XMLSerializer().serializeToString(doc), changed }
}

async function maskDocx(
  buf: ArrayBuffer,
  masker: Masker,
): Promise<{ blob: Blob; changed: boolean }> {
  const zip = await JSZip.loadAsync(buf)
  let changed = false
  const targets = Object.keys(zip.files).filter((n) =>
    /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n),
  )
  for (const name of targets) {
    const part = zip.file(name)
    if (!part) continue
    const xml = await part.async('string')
    const res = maskDocXml(xml, masker)
    if (res.changed) {
      zip.file(name, res.xml)
      changed = true
    }
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  return { blob, changed }
}

// ------------------------------------------------------------------- dispatch

export function isSupported(name: string): boolean {
  return (SUPPORTED_EXTS as readonly string[]).includes(extOf(name))
}

export async function processFile(file: File, masker: Masker): Promise<MaskResult> {
  const ext = extOf(file.name)
  const out = outName(file.name)
  if (ext === '.csv') {
    const text = await file.text()
    const { text: masked, changed } = maskCsvText(text, masker)
    return { blob: new Blob([masked], { type: 'text/csv' }), changed, outName: out }
  }
  if (ext === '.xlsx') {
    const { blob, changed } = maskXlsx(await file.arrayBuffer(), masker)
    return { blob, changed, outName: out }
  }
  if (ext === '.docx') {
    const { blob, changed } = await maskDocx(await file.arrayBuffer(), masker)
    return { blob, changed, outName: out }
  }
  if (ext === '.pdf') {
    throw new Error(
      'PDF redaction runs in the CLI (true text removal). Use: document-masker file.pdf',
    )
  }
  throw new Error('Unsupported file type: ' + (ext || '(none)'))
}
