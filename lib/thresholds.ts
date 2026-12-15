import type { SupabaseClient } from '@supabase/supabase-js'
import { SETTINGS_DEFAULTS } from '@/lib/settingsDefaults'

/**
 * Umbrales de rentabilidad (CPA de equilibrio y ROAS mínimo) desde app_settings (tabla clave/valor).
 * Si la tabla no existe o la clave no está cargada, usa SETTINGS_DEFAULTS.
 */
export async function getThresholds(supabase: SupabaseClient): Promise<{ breakeven_cpa: number; roas_min: number }> {
  const fallback = { breakeven_cpa: SETTINGS_DEFAULTS.breakeven_cpa, roas_min: SETTINGS_DEFAULTS.roas_min }
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['breakeven_cpa', 'roas_min'])
    const map: Record<string, number> = {}
    ;(data || []).forEach(({ key, value }: { key: string; value: unknown }) => {
      const n = typeof value === 'number' ? value : parseFloat(String(value))
      if (Number.isFinite(n) && n > 0) map[key] = n
    })
    return {
      breakeven_cpa: map.breakeven_cpa ?? fallback.breakeven_cpa,
      roas_min:      map.roas_min      ?? fallback.roas_min,
    }
  } catch {
    return fallback
  }
}
