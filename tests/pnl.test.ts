import { describe, it, expect } from 'vitest'
import { calcPnL, aggregatePnL, type MonthData, type Expense } from '../lib/pnl'

const month = (o: Partial<MonthData> = {}): MonthData => ({
  meta_spend: 0, tn_revenue: 0, tn_orders: 0, tn_units: 0,
  shipping_real: null, installments_real: null, merch_real: null, source: 'live', ...o,
})

const expense = (amount_ars: number, m = '2026-10'): Expense => ({
  id: String(amount_ars), month: m, category: 'otro', description: '', amount_ars, created_at: '',
})

describe('calcPnL', () => {
  // Pedido #1371 de Tiendanube: el cliente pagó 42.100 (bruto). TN descontó 2.134,43 de
  // procesamiento (5,07%) y 5.323,33 de cuotas → neto 34.642,24.
  it('pedido #1371: ventas en bruto, procesamiento y cuotas se descuentan una sola vez', () => {
    const p = calcPnL(
      month({ tn_revenue: 42100, tn_orders: 1, tn_units: 1, shipping_real: 0, installments_real: 5323.33, merch_real: 0 }),
      [],
      { tnCommissionPct: 0, processingFeePct: 2134.43 / 421, packagingPerOrder: 0 },
    )
    expect(p.tn_revenue).toBe(42100)
    expect(p.platform).toBeCloseTo(2134.43, 2)
    expect(p.cuotas_cost).toBeCloseTo(5323.33, 2)
    expect(p.gross_profit).toBeCloseTo(34642.24, 2)   // = "Total neto" que muestra TN
  })

  it('platform suma comisión del plan + fee de procesamiento', () => {
    const p = calcPnL(month({ tn_revenue: 1_000_000 }), [], { tnCommissionPct: 1.2, processingFeePct: 3.9 })
    expect(p.platform).toBeCloseTo(51_000, 2)
  })

  it('sin fee de procesamiento el resultado es el mismo que antes (retrocompatible)', () => {
    const base = calcPnL(month({ tn_revenue: 1_000_000 }), [], { tnCommissionPct: 1.2 })
    expect(base.platform).toBeCloseTo(12_000, 2)
  })

  it('usa envío real cuando existe (incluso 0) y % de fallback cuando es null', () => {
    expect(calcPnL(month({ tn_revenue: 100_000, shipping_real: 0 }), [], {}).shipping).toBe(0)
    expect(calcPnL(month({ tn_revenue: 100_000, shipping_real: null }), [], { shippingFallbackPct: 10 }).shipping).toBe(10_000)
  })

  it('cuotas: real tiene prioridad; si no, % sobre fracción tarjeta', () => {
    const real = calcPnL(month({ tn_revenue: 100_000, installments_real: 500 }), [], { cuotasCostPct: 10, cardFraction: 0.5 })
    expect(real.cuotas_cost).toBe(500)
    expect(real.cuotas_is_real).toBe(true)
    const est = calcPnL(month({ tn_revenue: 100_000 }), [], { cuotasCostPct: 10, cardFraction: 0.5 })
    expect(est.cuotas_cost).toBe(5_000)
    expect(est.cuotas_is_real).toBe(false)
  })

  it('merchandise: COGS real o unidades × costo default', () => {
    expect(calcPnL(month({ tn_revenue: 1, tn_units: 10, merch_real: 12_345 }), [], { unitCostDefault: 999 }).merch).toBe(12_345)
    expect(calcPnL(month({ tn_revenue: 1, tn_units: 10 }), [], { unitCostDefault: 1_000 }).merch).toBe(10_000)
    expect(calcPnL(month({ tn_revenue: 1, tn_orders: 4, tn_units: 0 }), [], { unitCostDefault: 1_000, unitsPerOrder: 3 }).merch).toBe(12_000)
  })

  it('resultado neto = ventas − costos − Meta − fijos − gastos variables − IIBB', () => {
    const p = calcPnL(
      month({ tn_revenue: 1_000_000, tn_orders: 10, tn_units: 20, meta_spend: 100_000, shipping_real: 50_000, installments_real: 0, merch_real: 400_000 }),
      [expense(30_000)],
      { tnCommissionPct: 1, packagingPerOrder: 350, recurringTotal: 20_000, iibbRatePct: 2 },
    )
    // costos: 400.000 + 50.000 + 10.000 + 3.500 = 463.500
    expect(p.cogs).toBe(463_500)
    expect(p.gross_profit).toBe(536_500)
    expect(p.ad_result).toBe(436_500)
    expect(p.net_result).toBe(436_500 - 20_000 - 30_000 - 20_000)
    expect(p.margin_net).toBeCloseTo(p.net_result / 1_000_000, 6)
  })

  it('sin ventas no divide por cero', () => {
    const p = calcPnL(month(), [], {})
    expect(p.margin_gross).toBe(0)
    expect(p.roi_ads).toBe(0)
    expect(Number.isFinite(p.net_result)).toBe(true)
  })
})

describe('aggregatePnL', () => {
  it('suma meses resolviendo envío real/estimado por mes y filtra gastos por período', () => {
    const months = [
      month({ tn_revenue: 100_000, tn_orders: 2, shipping_real: 7_000, merch_real: 0 }),
      month({ tn_revenue: 200_000, tn_orders: 3, shipping_real: null, merch_real: 0 }),
    ]
    const p = aggregatePnL(months, [expense(1_000, '2026-09'), expense(5_000, '2026-10'), expense(9_999, '2026-01')], ['2026-09', '2026-10'],
      { shippingFallbackPct: 10, packagingPerOrder: 0 })
    expect(p.tn_revenue).toBe(300_000)
    expect(p.shipping).toBe(7_000 + 20_000)
    expect(p.var_total).toBe(6_000)
    expect(p.tn_orders).toBe(5)
  })

  it('equivale a calcPnL cuando es un solo mes', () => {
    const m = month({ tn_revenue: 500_000, tn_orders: 5, tn_units: 9, meta_spend: 50_000, merch_real: 150_000 })
    const cfg = { tnCommissionPct: 1.2, processingFeePct: 3, shippingFallbackPct: 8, cuotasCostPct: 5, cardFraction: 0.6 }
    const a = aggregatePnL([m], [], ['2026-10'], cfg)
    const b = calcPnL(m, [], cfg)
    expect(a.net_result).toBeCloseTo(b.net_result, 6)
    expect(a.cogs).toBeCloseTo(b.cogs, 6)
  })
})
