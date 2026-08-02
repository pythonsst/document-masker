import { describe, expect, it } from 'vitest'
import { Masker, luhn } from './masker'
import { PRESETS } from './presets'

// Mirrors tests/test_core.py to prove the TS port matches the Python behaviour.

describe('checksums', () => {
  it('luhn', () => {
    expect(luhn('4111111111111111')).toBe(true)
    expect(luhn('4012888888881881')).toBe(true)
    expect(luhn('4111111111111112')).toBe(false)
    expect(luhn('1234567812345678')).toBe(false)
  })
})

describe('detectors', () => {
  it('email keeps the TLD', () => {
    const out = new Masker().mask('reach me at john.smith@company.com please')
    expect(out).not.toContain('john.smith@company.com')
    expect(out.endsWith('.com please')).toBe(true)
  })

  it('valid card masked, keeping last 4', () => {
    expect(new Masker({ maskChar: 'X' }).mask('Card 4111 1111 1111 1111 end')).toBe(
      'Card XXXX XXXX XXXX 1111 end',
    )
  })

  it('invalid card left untouched', () => {
    const text = 'Order 9999 and code 1234 5678 9012 3456 stay'
    expect(new Masker().mask(text)).toBe(text)
  })

  it('ssn', () => {
    expect(new Masker({ maskChar: 'X' }).mask('SSN 123-45-6789')).toBe('SSN XXX-XX-6789')
  })

  it('phone', () => {
    expect(new Masker({ maskChar: 'X' }).mask('call 415-555-0198 now')).toBe(
      'call XXX-XXX-0198 now',
    )
  })

  it('keep_last4 off', () => {
    expect(
      new Masker({ maskChar: 'X', keepLast4: false }).mask('SSN 123-45-6789'),
    ).toBe('SSN XXX-XX-XXXX')
  })

  it('mask char options', () => {
    for (const ch of ['X', 'x', '*', '#']) {
      expect(new Masker({ maskChar: ch }).mask('SSN 123-45-6789')).toBe(
        `SSN ${ch}${ch}${ch}-${ch}${ch}-6789`,
      )
    }
  })

  it('extra terms are case-insensitive', () => {
    const out = new Masker({ maskChar: 'X', extraTerms: ['Acme Corp'] }).mask(
      'From ACME CORP today',
    )
    expect(out).not.toContain('ACME CORP')
    expect(out).toContain('XXXXXXXXX')
  })

  it('toggle off disables a detector', () => {
    expect(new Masker({ email: false }).mask('a@b.com')).toBe('a@b.com')
  })

  it('ipv4', () => {
    expect(new Masker({ maskChar: 'X' }).mask('host 10.25.64.112 up')).toBe(
      'host XX.XX.XX.XXX up',
    )
  })

  it('mac', () => {
    const out = new Masker({ maskChar: 'X' }).mask('mac 00:1A:2B:3C:4D:5E')
    expect(out).not.toContain('00:1A')
    expect((out.match(/:/g) || []).length).toBe(5)
  })

  it('jwt', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.PAYLOAD123.SIG456'
    expect(new Masker().mask('token ' + jwt)).not.toContain(jwt)
  })

  it('api key', () => {
    const key = 'sk_test_51NxQpYJQWERTY123456789ABCDEFG'
    expect(new Masker().mask('key=' + key)).not.toContain(key)
  })

  it('tin', () => {
    expect(new Masker({ maskChar: 'X' }).mask('value 92-7845123 end')).not.toContain(
      '92-7845123',
    )
  })

  it('routing: valid ABA only', () => {
    expect(new Masker({ phone: false }).mask('rtn 072000805')).not.toContain('072000805')
    expect(new Masker({ phone: false }).mask('num 111111111 x')).toBe('num 111111111 x')
  })

  it('labels mask the value', () => {
    const m = new Masker({
      maskChar: 'X',
      sensitiveLabels: ['Customer ID', 'Passport Number'],
    })
    const out = m.mask('Customer ID: CUST-784512\nPassport Number: X54892136')
    expect(out).not.toContain('CUST-784512')
    expect(out).not.toContain('X54892136')
    expect(out.startsWith('Customer ID: X')).toBe(true)
  })

  it('custom regex', () => {
    const m = new Masker({ maskChar: 'X', customPatterns: ['TICKET-\\d+'] })
    expect(m.mask('ref TICKET-99 open')).not.toContain('TICKET-99')
  })

  it('changed flag', () => {
    const m = new Masker()
    expect(m.changed('SSN 123-45-6789')).toBe(true)
    expect(m.changed('nothing sensitive here')).toBe(false)
    expect(m.changed('')).toBe(false)
  })

  it('dte sample: no leaks', () => {
    const doc =
      'Customer Name: Michael Anderson\n' +
      'Customer ID: CUST-784512\n' +
      'SSN: 123-45-6154\n' +
      'Primary Email: michael.anderson@company.com\n' +
      'Mobile: +1 (313) 555-8124\n' +
      'Credit Card: 4111 1111 1111 1111\n' +
      'Passport Number: X54892136\n' +
      'TIN: 92-7845123\n' +
      'MAC Address: 00:1A:2B:3C:4D:5E\n' +
      'IPv4: 10.25.64.112\n' +
      'API Key: sk_test_51NxQpYJQWERTY123456789ABCDEFG\n' +
      'JWT: eyJhbGciOiJIUzI1NiJ9.TESTPAYLOAD.TESTSIG\n'
    const out = new Masker({ sensitiveLabels: PRESETS.dte }).mask(doc)
    for (const secret of [
      'Michael Anderson', 'CUST-784512', '123-45-6154',
      'michael.anderson@company.com', '555-8124', '4111 1111 1111 1111',
      'X54892136', '92-7845123', '00:1A:2B:3C:4D:5E', '10.25.64.112',
      'sk_test_51NxQpYJQWERTY123456789ABCDEFG',
      'eyJhbGciOiJIUzI1NiJ9.TESTPAYLOAD.TESTSIG',
    ]) {
      expect(out, 'leaked: ' + secret).not.toContain(secret)
    }
  })
})
