import { NextResponse } from 'next/server'
import { PUBLIC_FIELDS, labelInfo } from '@/lib/cambios/service'
import { ZONE_LABEL, statusLabel } from '@/lib/cambios/config'
import { supabaseAdmin } from '@/lib/cambios/tiendanube'
import { parseTrackQuery, progressOf, type Branch } from '@/lib/cambios/steps'

export const dynamic = 'force-dynamic'

type Row = {
  code: string; status_token: string; type: string; status: string; zone: string; order_number: string; email: string
  created_at: string; paid_at: string | null; received_at: string | null; dispatched_at: string | null
  moto_date: string | null; tracking_number: string | null
  items: { name?: string; variant_label?: string; new_product_name?: string | null; new_variant_label?: string | null; quantity?: number }[] | null
  events: unknown; address: { dispatch_branch?: Branch; return_branch?: Branch } | null
}

/**
 * "Seguir mi cambio": con el número de orden (o el código CB-…) y el email de la compra
 * devuelve los cambios de esa orden. Sin email correcto no se muestra nada.
 * No consulta Tiendanube: lee solo la tabla de cambios, así responde rápido aunque la orden ya esté fuera de plazo.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const q = parseTrackQuery(String(body.query ?? ''))
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!q) return NextResponse.json({ ok: false, reason: 'Escribí el número de orden (ej: 1351) o el código del cambio (ej: CB-1048).' })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, reason: 'Revisá el email: tiene que ser el de la compra.' })

    const sb = supabaseAdmin()
    let query = sb.from('exchanges').select(`${PUBLIC_FIELDS}, email, events, address`).order('created_at', { ascending: false }).limit(10)
    query = q.kind === 'code' ? query.eq('code', q.code) : query.eq('order_number', q.number)
    const { data, error } = await query
    if (error) throw new Error(error.message)

    const rows = ((data ?? []) as unknown as Row[]).filter((r) => (r.email || '').trim().toLowerCase() === email)
    const exchanges = rows.map((r) => {
      const label = labelInfo(r.events)
      const p = progressOf({
        type: r.type, status: r.status, zone: r.zone, paid_at: r.paid_at, received_at: r.received_at, dispatched_at: r.dispatched_at,
        moto_date: r.moto_date, tracking_number: r.tracking_number, label_sent_at: label?.at ?? null,
        dispatch_branch: r.address?.dispatch_branch, return_branch: r.address?.return_branch,
      })
      return {
        code: r.code,
        token: r.status_token,
        order_number: r.order_number,
        status: r.status,
        status_label: r.type === 'cambio' ? statusLabel(r.status, r.zone) : statusLabel(r.status, ''),
        zone_label: ZONE_LABEL[r.zone] ?? r.zone,
        created_at: r.created_at,
        cancelled: r.status === 'cancelado',
        done: p.done, total: p.total,
        items: (Array.isArray(r.items) ? r.items : []).slice(0, 4).map((it) => ({
          from: [it.name, it.variant_label].filter(Boolean).join(' · '),
          to: it.new_variant_label ? [it.new_product_name, it.new_variant_label].filter(Boolean).join(' ') : null,
        })),
      }
    })
    return NextResponse.json({ ok: true, exchanges })
  } catch (e) {
    console.error('[cambios/seguir]', e)
    return NextResponse.json({ ok: false, reason: 'No pudimos buscar tu cambio. Probá de nuevo en un rato.' }, { status: 500 })
  }
}
