import { createClient } from '@supabase/supabase-js'

export type TNCredentials = { token: string; userId: string }

/**
 * Credenciales de Tiendanube: Supabase (app_config.tiendanube_credentials, guardado por el
 * callback OAuth) primero; variables de entorno como respaldo.
 * Devuelve null si no hay ninguna fuente configurada.
 */
export async function resolveTNCredentials(): Promise<TNCredentials | null> {
  try {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data } = await sb.from('app_config').select('value').eq('key', 'tiendanube_credentials').single()
    const v = data?.value as { access_token?: string; user_id?: string | number } | null
    if (v?.access_token && v?.user_id) return { token: v.access_token, userId: String(v.user_id) }
  } catch { /* tabla inexistente o sin fila: usar env */ }

  const token  = process.env.TIENDANUBE_ACCESS_TOKEN ?? process.env.TN_ACCESS_TOKEN
  const userId = process.env.TIENDANUBE_USER_ID      ?? process.env.TN_STORE_ID
  return token && userId ? { token, userId: String(userId) } : null
}
