/** Valores por defecto de Ajustes (app_settings). Fuente única: la usan /api/settings y la página de Configuración. */
export const SETTINGS_DEFAULTS = {
  breakeven_cpa:        30462, // CPA de equilibrio Forever Basics (ver migración 20260701_brand_id_isolation)
  roas_min:             1.77,
  roas_scale:           6,
  tn_commission_pct:    1.2,   // comisión del plan TN
  processing_fee_pct:   0,     // fee de procesamiento del medio de pago (Pago Nube / MP), sin cuotas
  shipping_pct:         10,    // fallback % de ventas cuando no hay costo real de envío
  cuotas_cost_pct:      0,     // % sobre ventas con tarjeta (solo si no hay costo real de cuotas)
  card_sales_pct:       50,    // % de ventas con tarjeta (fallback manual)
  iibb_rate_pct:        0,     // alícuota IIBB sobre ventas
  unit_cost_default:    6500,  // ARS por unidad (fallback cuando un producto no tiene costo cargado)
  packaging_per_order:  350,   // ARS de packaging/insumos por orden
  units_per_order:      3,     // unidades promedio por orden (fallback cuando TN no trae unidades)
} as const

export type SettingsShape = { -readonly [K in keyof typeof SETTINGS_DEFAULTS]: number }
