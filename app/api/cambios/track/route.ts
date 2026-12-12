import { NextResponse } from 'next/server'
import { findOrderByNumber } from '@/lib/cambios/tiendanube'
import { emailMatches, classifyZone, customerInfo } from '@/lib/cambios/logic'

/**
 * Seguimiento público de pedidos para la tienda (foreverbasics.com.ar → "Seguí tu pedido").
 * Solo lectura. Responde datos del pedido únicamente si número + email coinciden.
 */
export const dynamic = 'force-dynamic'

const ALLOWED = [/^https:\/\/(www\.)?foreverbasics\.com\.ar$/, /^https:\/\/[a-z0-9-]+\.mitiendanube\.com$/]

function cors(req: Request) {
  const origin = req.headers.get('origin') || ''
  const ok = ALLOWED.some((r) => r.test(origin))
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://www.foreverbasics.com.ar',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  }
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: cors(req) })
}

type Any = Record<string, unknown>

export async function POST(req: Request) {
  const headers = cors(req)
  try {
    const { orderNumber, email } = await req.json()
    const num = String(orderNumber ?? '').replace(/[^0-9]/g, '')
    const mail = String(email ?? '').trim()
    if (!num || !mail) return NextResponse.json({ ok: false, reason: 'Completá número de pedido y email.' }, { headers })

    const order = await findOrderByNumber(num)
    if (!order || !emailMatches(order, mail)) {
      return NextResponse.json({ ok: false, reason: 'No encontramos un pedido con ese número y email. Revisá que sea el email con el que compraste.' }, { headers })
    }

    const o = order as unknown as Any
    const zone = classifyZone(order)
    const method = zone === 'correo' ? 'correo' : zone === 'caba' || zone === 'moto_gba' ? 'moto' : zone === 'retiro' ? 'retiro' : 'otro'
    const ful = (Array.isArray(o.fulfillments) ? o.fulfillments : []) as Any[]
    const fulStatus = ful.map((f) => String(f.status || '').toLowerCase())
    const ship = String(order.shipping_status || '').toLowerCase()

    // 0 pago pendiente · 1 confirmado/preparando · 2 despachado · 3 entregado · -1 cancelado
    let step = 1
    if (order.status === 'cancelled') step = -1
    else if (!['paid', 'authorized'].includes(String(order.payment_status))) step = 0
    else if (fulStatus.some((s) => s === 'delivered' || s === 'picked_up')) step = 3
    else if (['shipped', 'fulfilled'].includes(ship) || fulStatus.some((s) => ['dispatched', 'shipped', 'in_transit', 'ready_for_pickup', 'in_transit_to_pickup'].includes(s))) step = 2

    const trackingNumber = (o.shipping_tracking_number as string) || null
    const trackingUrl = (o.shipping_tracking_url as string) || null
    const units = (order.products || []).reduce((s, p) => s + (Number(p.quantity) || 0), 0)

    return NextResponse.json({
      ok: true,
      order: {
        number: order.number,
        firstName: customerInfo(order).name.split(' ')[0] || '',
        createdAt: order.created_at,
        shippedAt: order.shipped_at,
        step,
        method,
        option: order.shipping_option,
        branch: order.shipping_store_branch_name || null,
        trackingNumber,
        trackingUrl,
        units,
      },
    }, { headers })
  } catch (e) {
    console.error('[cambios/track]', e)
    return NextResponse.json({ ok: false, reason: 'No pudimos consultar el pedido. Probá de nuevo en un rato.' }, { status: 500, headers })
  }
}
