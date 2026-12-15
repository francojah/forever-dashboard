/**
 * Plazos del portal de cambios tomados de la configuración de Faro (app.faroventas.com/cambios → Ajustes).
 *
 * El portal público (cambios.foreverbasics.com.ar) corre en este proyecto, pero el plazo se configura en Faro,
 * que lo guarda en `exchange_settings.config`. Antes este portal usaba un valor fijo (CAMBIOS_WINDOW_DAYS = 10)
 * y los cambios de configuración no llegaban a los clientes. Ahora se lee de la base en cada pedido
 * (con un caché corto) y, si la base no responde, se usa el valor por defecto.
 */
import { CAMBIOS } from './config'
import { supabaseAdmin } from './tiendanube'

export type LivePlazos = {
  /** Días desde que reciben el pedido para pedir el cambio */
  windowDays: number
  /** Margen de tránsito por zona (días), porque Tiendanube no informa la fecha de entrega */
  transitMarginDays: Record<string, number>
}

/** Slug del portal de Forever en Faro (exchange_settings.slug). */
const SLUG = (process.env.CAMBIOS_FARO_SLUG || 'forever').trim().toLowerCase()
const TTL_MS = 30_000

let cache: { at: number; value: LivePlazos } | null = null

const fallback = (): LivePlazos => ({ windowDays: CAMBIOS.windowDays, transitMarginDays: { ...CAMBIOS.transitMarginDays } })

const intIn = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null
}

/** Convierte la configuración guardada por Faro en los plazos del portal. Exportada para los tests. */
export function plazosFromConfig(config: unknown): LivePlazos {
  const base = fallback()
  if (!config || typeof config !== 'object') return base
  const c = config as Record<string, unknown>
  const windowDays = intIn(c.windowDays, 1, 120) ?? base.windowDays
  const transit = { ...base.transitMarginDays }
  const zones = c.zones && typeof c.zones === 'object' ? (c.zones as Record<string, unknown>) : {}
  for (const k of ['caba', 'moto_gba', 'correo', 'retiro']) {
    const z = zones[k]
    if (z && typeof z === 'object') {
      const t = intIn((z as Record<string, unknown>).transitDays, 0, 60)
      if (t != null) transit[k] = t
    }
  }
  return { windowDays, transitMarginDays: transit }
}

export async function livePlazos(): Promise<LivePlazos> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value
  try {
    const { data, error } = await supabaseAdmin().from('exchange_settings').select('config').eq('slug', SLUG).maybeSingle()
    if (error) throw new Error(error.message)
    const value = plazosFromConfig(data?.config)
    cache = { at: Date.now(), value }
    return value
  } catch (e) {
    console.error('[cambios/live] no se pudo leer la configuración de Faro:', e instanceof Error ? e.message : e)
    // Si ya había un valor leído de Faro, se mantiene; si no, el valor por defecto
    return cache?.value ?? fallback()
  }
}
