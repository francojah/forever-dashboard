import { describe, it, expect } from 'vitest'
import { argentinaDateStr } from '../lib/dates'

describe('argentinaDateStr', () => {
  it('a las 02:59 UTC todavía es el día anterior en Argentina', () => {
    expect(argentinaDateStr(new Date('2026-10-01T02:59:59Z'))).toBe('2026-09-30')
  })
  it('a las 03:00 UTC empieza el día en Argentina', () => {
    expect(argentinaDateStr(new Date('2026-10-01T03:00:00Z'))).toBe('2026-10-01')
  })
  it('cruza fin de año correctamente', () => {
    expect(argentinaDateStr(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31')
  })
})
