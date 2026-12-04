import { NextResponse } from 'next/server'
import { pushEvent } from '@/lib/cambios/service'
import { supabaseAdmin } from '@/lib/cambios/tiendanube'
import { notifyTeam } from '@/lib/cambios/notify'

export const dynamic = 'force-dynamic'

/**
 * El cliente avisa que despachó la prenda por Correo (con o sin seguimiento). Se guarda como evento
 * `customer_shipped` (mismo formato que lee el panel de Faro): el cambio pasa a "en camino" y deja de figurar demorado.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const token = String(body.token || '')
    const tr = String(body.tracking ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 40)
    if (tr && !/^[A-Z0-9-]{6,40}$/.test(tr)) return NextResponse.json({ ok: false, reason: 'Revisá el número de seguimiento: solo letras y números.' })
    if (token.length < 16) return NextResponse.json({ ok: false, reason: 'No encontramos el cambio.' }, { status: 404 })
    const sb = supabaseAdmin()
    const { data: ex } = await sb.from('exchanges').select('id, code, type, status, events').eq('status_token', token).maybeSingle()
    if (!ex) return NextResponse.json({ ok: false, reason: 'No encontramos el cambio.' }, { status: 404 })
    if (ex.type !== 'cambio' || ex.status !== 'etiqueta_enviada') return NextResponse.json({ ok: false, reason: 'Este cambio no está esperando que despaches la prenda.' })
    const detail = `cliente: ${tr ? `seguimiento ${tr}` : 'sin seguimiento'}`
    const already = (Array.isArray(ex.events) ? ex.events : []).some((e: { type?: string; detail?: string | null }) => e.type === 'customer_shipped' && e.detail === detail)
    if (!already) {
      const { error } = await sb.from('exchanges').update({ events: pushEvent(ex.events, 'customer_shipped', detail), updated_at: new Date().toISOString() }).eq('id', ex.id)
      if (error) throw new Error(error.message)
      await notifyTeam(`${ex.code}: el cliente despachó`, tr ? `Seguimiento ${tr}` : 'Sin número de seguimiento')
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[cambios/despache]', e)
    return NextResponse.json({ ok: false, reason: 'No pudimos registrarlo. Probá de nuevo.' }, { status: 500 })
  }
}
