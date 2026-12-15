// ─── P&L del Balance ──────────────────────────────────────────────────────────
// Lógica pura (sin React) para poder testearla. La usa components/Balance/BalanceClient.tsx.

export const UNIT_COST_DEFAULT_FALLBACK = 0       // Sin costo default — debe cargarse manualmente por producto
export const UNITS_PER_ORDER_FALLBACK   = 3       // unidades promedio por orden
export const SHIPPING_PCT_DEFAULT       = 0.10    // fallback: 10% cuando no hay dato real
export const PLATFORM_PCT_DEFAULT       = 0.012   // fallback: ~1.2% (comisión plan TN típica)
export const PACKAGING_PER_ORD_FALLBACK = 350     // ARS por orden (si settings no carga)
export const AOV_DEFAULT                = 57500   // ticket promedio estimado (se calcula desde TN cuando hay datos)

export interface Expense {
  id:          string
  month:       string
  category:    string
  description: string
  amount_ars:  number
  created_at:  string
}

export interface MonthData {
  meta_spend:         number
  tn_revenue:         number
  tn_orders:          number
  tn_units:           number
  shipping_real:      number | null  // costo real shipping_cost_owner desde TN; null = usar fallback %
  installments_real:  number | null  // costo real cuotas s/interés (payment_details.installments_cost); null = usar % estimado
  merch_real?:        number | null  // COGS real por producto (product_costs); null = usar UNIT_COST plano
  source:             'live' | 'saved' | 'empty'
}

export interface PnL {
  tn_revenue:        number
  merch:             number
  merch_is_real:     boolean   // true = merch_cost manual del mes; false = unidades × costo default
  shipping:          number
  shipping_is_real:  boolean   // true = costo real de TN; false = estimación porcentual
  platform:          number    // comisión plan TN + fee de procesamiento (Pago Nube / MP)
  packaging:         number
  cuotas_cost:       number
  cuotas_is_real:    boolean   // true = installments_cost real de TN; false = % estimado
  cogs:              number
  gross_profit:      number
  meta_spend:        number
  ad_result:         number
  recurring_total:   number
  var_total:         number
  iibb_cost:         number
  net_result:        number
  margin_gross:      number
  margin_net:        number
  roi_ads:           number   // net_result / meta_spend × 100
  roi_negocio:       number   // net_result / total_invested × 100
  tn_orders:         number
  tn_units:          number
  aov:               number
}

/** Parámetros de costo configurables (Ajustes). Todos los porcentajes en "puntos" (1.2 = 1,2%). */
export interface PnLConfig {
  recurringTotal:      number
  cuotasCostPct:       number
  iibbRatePct:         number
  cardFraction:        number   // 0–1: fracción de ventas con tarjeta
  tnCommissionPct:     number   // comisión del plan TN
  processingFeePct:    number   // fee de procesamiento del medio de pago (Pago Nube / MP), sin cuotas
  shippingFallbackPct: number
  unitCostDefault:     number
  packagingPerOrder:   number
  unitsPerOrder:       number
}

export const DEFAULT_PNL_CONFIG: PnLConfig = {
  recurringTotal:      0,
  cuotasCostPct:       0,
  iibbRatePct:         0,
  cardFraction:        1,
  tnCommissionPct:     PLATFORM_PCT_DEFAULT * 100,
  processingFeePct:    0,
  shippingFallbackPct: SHIPPING_PCT_DEFAULT * 100,
  unitCostDefault:     UNIT_COST_DEFAULT_FALLBACK,
  packagingPerOrder:   PACKAGING_PER_ORD_FALLBACK,
  unitsPerOrder:       UNITS_PER_ORDER_FALLBACK,
}

/**
 * Calcula el P&L con datos reales de TN cuando están disponibles.
 * - ventas (tn_revenue) = bruto pagado por el cliente (total_revenue de TN, antes de comisiones)
 * - shipping: usa data.shipping_real (costo real a correo) o fallback shippingFallbackPct
 * - platform: (comisión plan TN + fee de procesamiento) % sobre ventas
 * - cuotas: dato real por orden o, si no hay, % estimado sobre la fracción tarjeta
 */
export function calcPnL(data: MonthData, varExpenses: Expense[], config: Partial<PnLConfig> = {}): PnL {
  const c = { ...DEFAULT_PNL_CONFIG, ...config }
  const { tn_revenue, meta_spend, tn_orders, tn_units, shipping_real, installments_real, merch_real } = data
  const aov    = tn_orders > 0 ? tn_revenue / tn_orders : AOV_DEFAULT
  const units  = tn_units  > 0 ? tn_units  : tn_orders * c.unitsPerOrder
  // COGS real por producto (product_costs) cuando está disponible; si no, costo configurado en Settings.
  const merch_is_real = merch_real != null && merch_real >= 0
  const merch  = merch_is_real ? merch_real! : units * c.unitCostDefault

  const shipping_is_real = shipping_real != null && shipping_real >= 0
  const shipping         = shipping_is_real
    ? shipping_real!
    : tn_revenue * (c.shippingFallbackPct / 100)

  const platform  = tn_revenue * ((c.tnCommissionPct + c.processingFeePct) / 100)
  const packaging = tn_orders * c.packagingPerOrder

  const cuotas_is_real = installments_real != null && installments_real >= 0
  const cuotas_cost    = cuotas_is_real
    ? installments_real!
    : (c.cuotasCostPct > 0 ? tn_revenue * c.cardFraction * (c.cuotasCostPct / 100) : 0)

  const cogs         = merch + shipping + platform + packaging + cuotas_cost
  const gross_profit = tn_revenue - cogs
  const ad_result    = gross_profit - meta_spend
  const var_total    = varExpenses.reduce((s, e) => s + e.amount_ars, 0)
  const iibb_cost    = tn_revenue * (c.iibbRatePct / 100)
  const net_result   = ad_result - c.recurringTotal - var_total - iibb_cost

  const total_invested = cogs + meta_spend + c.recurringTotal + var_total + iibb_cost
  const roi_ads        = meta_spend > 0 ? (net_result / meta_spend) * 100 : 0
  const roi_negocio    = total_invested > 0 ? (net_result / total_invested) * 100 : 0

  return {
    tn_revenue, merch, merch_is_real, shipping, shipping_is_real, platform, packaging,
    cuotas_cost, cuotas_is_real, cogs, gross_profit, meta_spend, ad_result,
    recurring_total: c.recurringTotal, var_total, iibb_cost, net_result,
    margin_gross: tn_revenue > 0 ? gross_profit / tn_revenue : 0,
    margin_net:   tn_revenue > 0 ? net_result   / tn_revenue : 0,
    roi_ads, roi_negocio,
    tn_orders, tn_units: units, aov,
  }
}

/**
 * P&L de varios meses: mercadería, envío y cuotas se resuelven mes a mes (real o estimado)
 * antes de sumar. Un concepto figura como "real" solo si lo es en todos los meses con ventas.
 */
export function aggregatePnL(
  months:      MonthData[],
  allExpenses: Expense[],
  keys:        string[],
  config:      Partial<PnLConfig> = {},
): PnL {
  const c = { ...DEFAULT_PNL_CONFIG, ...config }
  const isReal = (v: number | null | undefined): v is number => v != null && v >= 0

  let totalMerch        = 0
  let totalShipping     = 0
  let totalInstallments = 0
  const merged: MonthData = {
    meta_spend: 0, tn_revenue: 0, tn_orders: 0, tn_units: 0,
    shipping_real: 0, installments_real: 0, merch_real: 0,   // se setean abajo con las sumas pre-computadas
    source: 'live',
  }
  months.forEach(m => {
    merged.meta_spend += m.meta_spend
    merged.tn_revenue += m.tn_revenue
    merged.tn_orders  += m.tn_orders
    merged.tn_units   += m.tn_units
    const units = m.tn_units > 0 ? m.tn_units : m.tn_orders * c.unitsPerOrder
    totalMerch        += isReal(m.merch_real) ? m.merch_real : units * c.unitCostDefault
    totalShipping     += isReal(m.shipping_real) ? m.shipping_real : m.tn_revenue * (c.shippingFallbackPct / 100)
    totalInstallments += isReal(m.installments_real)
      ? m.installments_real
      : (c.cuotasCostPct > 0 ? m.tn_revenue * c.cardFraction * (c.cuotasCostPct / 100) : 0)
  })
  merged.merch_real        = totalMerch
  merged.shipping_real     = totalShipping
  merged.installments_real = totalInstallments

  const withSales = months.filter(m => m.tn_revenue > 0)
  const expenses  = allExpenses.filter(e => keys.includes(e.month))
  // Fallbacks en 0 porque ya están resueltos mes a mes
  const pnl = calcPnL(merged, expenses, { ...c, shippingFallbackPct: 0, cuotasCostPct: 0 })
  return {
    ...pnl,
    merch_is_real:    withSales.every(m => isReal(m.merch_real)),
    shipping_is_real: withSales.every(m => isReal(m.shipping_real)),
    cuotas_is_real:   withSales.every(m => isReal(m.installments_real)),
  }
}
