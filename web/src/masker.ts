/**
 * Browser port of document_masker/core.py's Masker.
 *
 * Behaviour is kept faithful to the Python original so the web UI produces the
 * same output as the CLI. See masker.test.ts for the parity assertions.
 */

// --------------------------------------------------------------- checksums

/** True if `digits` passes the Luhn checksum (valid card number). */
export function luhn(digits: string): boolean {
  let total = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    const ch = digits[i]
    if (ch < '0' || ch > '9') continue
    let d = ch.charCodeAt(0) - 48
    if (alt) {
      d *= 2
      if (d > 9) d -= 9
    }
    total += d
    alt = !alt
  }
  return total % 10 === 0
}

/** True if a 9-digit string is a valid ABA routing number. */
export function abaChecksum(digits: string): boolean {
  if (digits.length !== 9 || !/^\d{9}$/.test(digits)) return false
  const d = Array.from(digits, (c) => c.charCodeAt(0) - 48)
  return (
    (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) %
      10 ===
    0
  )
}

// ------------------------------------------------------------- pattern table

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g
const CARD_RE = /\b(?:\d[ -]?){13,19}\b/g
const PHONE_RE = /(?:\+?\d{1,3}[ .\-]?)?\(?\d{2,4}\)?[ .\-]?\d{3}[ .\-]?\d{4}\b/g
const IPV4_RE =
  /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g
const MAC_RE = /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g
const APIKEY_RE = /\b(?:sk|pk|rk|api|key)[_-](?:test|live)?[_-]?[A-Za-z0-9]{12,}\b/g
const TIN_RE = /\b\d{2}-\d{7}\b/g
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g
const ROUTING_RE = /\b\d{9}\b/g

const ALNUM_RE = /[A-Za-z0-9]/

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export interface MaskerOptions {
  email?: boolean
  phone?: boolean
  card?: boolean
  ssn?: boolean
  ip?: boolean
  mac?: boolean
  jwt?: boolean
  apikey?: boolean
  tin?: boolean
  iban?: boolean
  routing?: boolean
  keepLast4?: boolean
  maskChar?: string
  extraTerms?: Iterable<string>
  sensitiveLabels?: Iterable<string>
  customPatterns?: Iterable<string>
}

export class Masker {
  readonly email: boolean
  readonly phone: boolean
  readonly card: boolean
  readonly ssn: boolean
  readonly ip: boolean
  readonly mac: boolean
  readonly jwt: boolean
  readonly apikey: boolean
  readonly tin: boolean
  readonly iban: boolean
  readonly routing: boolean
  readonly keepLast4: boolean
  readonly maskChar: string
  readonly extraTerms: string[]
  readonly sensitiveLabels: string[]
  readonly customPatterns: RegExp[]
  private readonly labelRes: RegExp[]

  constructor(opts: MaskerOptions = {}) {
    this.email = opts.email ?? true
    this.phone = opts.phone ?? true
    this.card = opts.card ?? true
    this.ssn = opts.ssn ?? true
    this.ip = opts.ip ?? true
    this.mac = opts.mac ?? true
    this.jwt = opts.jwt ?? true
    this.apikey = opts.apikey ?? true
    this.tin = opts.tin ?? true
    this.iban = opts.iban ?? true
    this.routing = opts.routing ?? true
    this.keepLast4 = opts.keepLast4 ?? true
    this.maskChar = (opts.maskChar || 'X')[0]
    this.extraTerms = [...(opts.extraTerms ?? [])]
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
    this.sensitiveLabels = [...(opts.sensitiveLabels ?? [])]
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    this.customPatterns = []
    for (const p of opts.customPatterns ?? []) {
      if (!p) continue
      try {
        this.customPatterns.push(new RegExp(p, 'g'))
      } catch {
        // Skip invalid user patterns instead of aborting the whole run.
      }
    }
    this.labelRes = this.sensitiveLabels.map(
      (lbl) =>
        new RegExp(
          '^(\\s*' + escapeRegExp(lbl) + '\\s*[:=\\-]\\s*)(\\S.*?)\\s*$',
          'gim',
        ),
    )
  }

  // -- helpers --
  private rep(n: number): string {
    return this.maskChar.repeat(Math.max(n, 0))
  }

  private maskDigits(match: string): string {
    let total = 0
    for (const c of match) if (c >= '0' && c <= '9') total++
    const upto = this.keepLast4 ? Math.max(total - 4, 0) : total
    let di = 0
    let out = ''
    for (const ch of match) {
      if (ch >= '0' && ch <= '9') {
        di++
        out += di <= upto ? this.maskChar : ch
      } else {
        out += ch
      }
    }
    return out
  }

  /** Mask every alphanumeric char, keeping separators (for IP/MAC/JWT/keys). */
  private maskToken(match: string): string {
    let out = ''
    for (const c of match) out += ALNUM_RE.test(c) ? this.maskChar : c
    return out
  }

  private maskEmail(m: string): string {
    const at = m.indexOf('@')
    const user = m.slice(0, at)
    const domain = m.slice(at + 1)
    const mu =
      user.length <= 2
        ? user[0] + this.maskChar
        : user.slice(0, 2) + this.rep(Math.min(user.length - 2, 6))
    const parts = domain.split('.')
    let md = (parts[0].slice(0, 1) || '') + this.rep(Math.max(parts[0].length - 1, 1))
    if (parts.length > 1) md += '.' + parts.slice(1).join('.')
    return mu + '@' + md
  }

  // -- main entry --
  mask(text: string | null | undefined): string {
    if (text === null || text === undefined || text === '') return text as string
    let t = String(text)

    // High-specificity structured tokens first (contain . _ - that others eat)
    if (this.jwt) t = t.replace(JWT_RE, (m) => this.maskToken(m))
    if (this.apikey) t = t.replace(APIKEY_RE, (m) => this.maskToken(m))
    if (this.email) t = t.replace(EMAIL_RE, (m) => this.maskEmail(m))
    if (this.mac) t = t.replace(MAC_RE, (m) => this.maskToken(m))
    if (this.ip) t = t.replace(IPV4_RE, (m) => this.maskToken(m))
    if (this.ssn) t = t.replace(SSN_RE, (m) => this.maskDigits(m))
    if (this.tin) t = t.replace(TIN_RE, (m) => this.maskDigits(m))
    if (this.iban) t = t.replace(IBAN_RE, (m) => this.maskToken(m))
    if (this.card) {
      t = t.replace(CARD_RE, (m) => {
        const d = m.replace(/\D/g, '')
        return d.length >= 13 && d.length <= 19 && luhn(d) ? this.maskDigits(m) : m
      })
    }
    if (this.routing) {
      t = t.replace(ROUTING_RE, (m) => (abaChecksum(m) ? this.maskDigits(m) : m))
    }
    if (this.phone) t = t.replace(PHONE_RE, (m) => this.maskDigits(m))

    // Custom user regexes
    for (const pat of this.customPatterns) t = t.replace(pat, (m) => this.maskToken(m))

    // Label-based: mask the value after "Label:" on a line
    for (const rx of this.labelRes) {
      t = t.replace(rx, (_m, p1: string, p2: string) => p1 + this.rep(p2.length))
    }

    // Literal extra terms (names, company names, ...)
    for (const term of this.extraTerms) {
      const re = new RegExp(escapeRegExp(term), 'gi')
      t = t.replace(re, (m) => this.rep(m.length))
    }
    return t
  }

  changed(text: string | null | undefined): boolean {
    if (text === null || text === undefined || text === '') return false
    return this.mask(text) !== String(text)
  }
}
