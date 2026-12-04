import { NextResponse } from 'next/server'
import { CAMBIOS, PUBLIC_FIELDS, labelInfo } from '@/lib/cambios/service'
import { ZONE_LABEL, statusLabel } from '@/lib/cambios/config'
import { supabaseAdmin } from '@/lib/cambios/tiendanube'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') || ''
  if (token.length < 16) return NextResponse.json({ ok: false }, { status: 404 })
  const sb = supabaseAdmin()
  const { data: raw } = await sb.from('exchanges').select(`${PUBLIC_FIELDS}, events, address`).eq('status_token', token).single()
  const data = raw as unknown as (Record<string, unknown> & { events: unknown; status: string; code: string; zone: string; type: string }) | null
  if (!data) return NextResponse.json({ ok: false }, { status: 404 })
  const label = labelInfo(data.events)
  let label_url: string | null = null
  if (label && data.status !== 'cancelado') {
    const s = await sb.storage.from('exchange-receipts').createSignedUrl(label.path, 7 * 86400, { download: `etiqueta-${data.code}` })
    label_url = s.data?.signedUrl ?? null
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { events, address, ...pub } = data
  const dispatch_branch = (address as { dispatch_branch?: unknown } | null)?.dispatch_branch ?? null
  const return_branch = (address as { return_branch?: unknown } | null)?.return_branch ?? null
  const sh = (Array.isArray(events) ? events : []).filter((e: { type?: string; at?: string }) => e?.type === 'customer_shipped' && e.at).pop() as { at: string; detail?: string | null } | undefined
  const customer_shipped = sh ? { at: sh.at, tracking: (sh.detail || '').match(/seguimiento ([A-Z0-9-]+)/)?.[1] ?? null } : null
  return NextResponse.json({
    ok: true,
    exchange: { ...pub, dispatch_branch, return_branch, customer_shipped, label_url, label_sent_at: label?.at ?? null, status_label: data.type === 'cambio' ? statusLabel(data.status, data.zone) : statusLabel(data.status, ''), zone_label: ZONE_LABEL[data.zone] ?? data.zone },
    alias: CAMBIOS.alias, cvu: CAMBIOS.cvu, returnAddress: CAMBIOS.returnAddress, whatsapp: CAMBIOS.whatsapp, storeUrl: CAMBIOS.storeUrl,
  })
}
