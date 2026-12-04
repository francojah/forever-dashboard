'use client'

import { useEffect, useState } from 'react'
import { Card, Btn, ErrorBox, money, waLink, nextMondayLabel } from '../../ui'

type Ex = {
  code: string; type: string; status: string; status_label: string; order_number: string; customer_name: string | null
  zone: string; zone_label: string; shipping_amount: number | null
  items: { name: string; variant_label: string; new_variant_label?: string | null; new_product_name?: string | null; price_diff?: number | null; quantity: number }[]
  receipt_uploaded_at: string | null; moto_date: string | null; tracking_number: string | null
  created_at: string; paid_at: string | null; received_at: string | null; dispatched_at: string | null
  label_url: string | null; label_sent_at: string | null
  dispatch_branch?: { name?: string; address?: string; locality?: string; hours?: string } | null
  return_branch?: { name?: string; address?: string; locality?: string; hours?: string } | null
  customer_shipped?: { at: string; tracking: string | null } | null
}
type Resp = { ok: boolean; exchange: Ex; alias: string; cvu?: string; whatsapp: string; storeUrl?: string }
type Step = { label: string; detail?: string; done: boolean }

const isMoto = (e: Ex) => e.zone === 'caba' || e.zone === 'moto_gba'

function buildSteps(e: Ex): Step[] {
  const monday = nextMondayLabel()
  if (e.type !== 'cambio') {
    return [
      { label: 'Solicitud recibida', done: true },
      { label: 'Te contactamos por WhatsApp', done: e.status === 'resuelto' },
    ]
  }
  if (isMoto(e)) {
    return [
      { label: 'Pedido de cambio recibido', done: true },
      { label: 'Pago confirmado', detail: 'Transferí el total y subí el comprobante (arriba).', done: !!e.paid_at },
      {
        label: 'Coordinamos la moto',
        detail: e.moto_date
          ? `Pasa ${e.moto_date}. Retira tu prenda y te entrega la nueva en el mismo viaje.`
          : `Una moto retira tu prenda y te entrega la nueva en el mismo viaje. Despachamos los lunes (próximo: ${monday}).`,
        done: !!e.dispatched_at,
      },
      { label: 'Cambio entregado', done: !!e.received_at },
    ]
  }
  if (e.zone === 'retiro') {
    return [
      { label: 'Pedido de cambio recibido', done: true },
      { label: 'Coordinamos día y horario', detail: e.moto_date ? `Te esperamos ${e.moto_date}.` : undefined, done: !!e.dispatched_at },
      { label: 'Cambio realizado', done: !!e.received_at },
    ]
  }
  // Correo Argentino
  return [
    { label: 'Pedido de cambio recibido', done: true },
    { label: 'Pago confirmado', detail: 'Transferí el total y subí el comprobante (arriba).', done: !!e.paid_at },
    { label: e.label_sent_at ? 'Etiqueta recibida' : 'Pendiente de recibir etiqueta', detail: `Te mandamos por mail la etiqueta de Correo Argentino para que despaches la prenda ${e.dispatch_branch?.name ? 'en la sucursal que elegiste' : 'en cualquier sucursal'}.`, done: !!e.label_sent_at },
    { label: 'Recibimos tu prenda', detail: e.dispatch_branch?.name ? `Despachá el paquete en ${e.dispatch_branch.name}. Cuando llega, preparamos la nueva.` : 'Despachá el paquete en cualquier sucursal de Correo Argentino. Cuando llega, preparamos la nueva.', done: !!e.received_at },
    { label: 'Te enviamos la nueva', detail: e.tracking_number ? `Seguimiento: ${e.tracking_number}` : `${e.return_branch?.name ? `Va a ${e.return_branch.name}${e.return_branch.address ? ` (${e.return_branch.address})` : ''}. Llevá tu DNI. ` : ''}Despachamos los cambios los lunes.`, done: !!e.dispatched_at },
  ]
}

export default function EstadoPage({ params }: { params: { token: string } }) {
  const [data, setData] = useState<Resp | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')

  async function load() {
    try {
      const res = await fetch(`/api/cambios/status?token=${encodeURIComponent(params.token)}`, { cache: 'no-store' })
      const j = await res.json()
      if (!j.ok) setNotFound(true); else setData(j)
    } catch { setNotFound(true) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function upload() {
    if (!file) return
    setErr(''); setMsg(''); setUploading(true)
    try {
      const fd = new FormData()
      fd.append('token', params.token)
      fd.append('file', file)
      const res = await fetch('/api/cambios/receipt', { method: 'POST', body: fd })
      const j = await res.json()
      if (!j.ok) setErr(j.reason || 'No pudimos subir el archivo.')
      else { setMsg('¡Listo! Recibimos tu comprobante. Te avisamos cuando lo confirmemos.'); setFile(null); await load() }
    } catch { setErr('No pudimos subir el archivo. Probá de nuevo.') }
    setUploading(false)
  }

  function copyAlias(alias: string, which = 'alias') {
    try {
      const ta = document.createElement('textarea')
      ta.value = alias; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta)
      setCopied(which); setTimeout(() => setCopied(''), 2000)
    } catch { /* algunos webviews no permiten copiar */ }
  }

  if (notFound) return <main className="mx-auto max-w-xl px-4 py-8"><Card><p>No encontramos este cambio. Revisá el link o <a className="underline font-semibold" href="/">iniciá uno nuevo</a>.</p></Card></main>
  if (!data) return <main className="mx-auto max-w-xl px-4 py-8"><p className="text-neutral-500 text-sm">Cargando tu cambio…</p></main>

  const e = data.exchange
  const steps = buildSteps(e)
  const current = steps.findIndex((s) => !s.done)
  const finished = current === -1
  const diff = e.items.reduce((a, it) => a + (Number(it.price_diff) || 0), 0)
  const total = e.shipping_amount == null ? null : e.shipping_amount + diff
  const correo = e.type === 'cambio' && (e.zone === 'correo' || e.zone === 'otro')

  const cancelled = e.status === 'cancelado'
  return (
    <>
      <section className="bg-black text-white">
        <div className="mx-auto max-w-xl px-5 pt-6 pb-16">
          <p className="text-neutral-400 text-sm">Orden #{e.order_number} · {e.zone_label}</p>
          <h1 className="font-display text-[30px] leading-tight font-bold tracking-[-0.01em] mt-1">Cambio {e.code}</h1>
          <p className={`inline-flex items-center gap-2 mt-3 text-[13px] font-semibold rounded-full px-3 py-1 ${cancelled ? 'bg-[#4A1414] text-[#F7C6C6]' : 'bg-[#2A2214] text-[#E9C77A]'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${cancelled ? 'bg-[#F27A7A]' : 'bg-[#E9C77A]'}`} />
            {e.status_label}
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-xl px-4 -mt-10 pb-8 space-y-5">
        {/* Acción pendiente del cliente: pagar */}
        {e.type === 'cambio' && e.status === 'pendiente_pago' && (
          <Card className="space-y-4 border-2 border-[#B8892B] shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]">
            {total == null ? (
              <p className="text-[15px]">Estamos calculando el costo del envío. Te lo confirmamos por mail y WhatsApp.</p>
            ) : (
              <>
                <div>
                  <p className="text-[13px] font-semibold text-[#8B6914]">Tu próximo paso</p>
                  <p className="text-[15px] mt-1">Transferí</p>
                  <p className="font-display text-[32px] font-bold leading-tight">{money(total)}</p>
                  {diff > 0 && <p className="text-[13px] text-neutral-500">Envío {money(e.shipping_amount)} + diferencia de precio {money(diff)}</p>}
                </div>
                <div className="rounded-xl bg-[#F4F4F3] border border-[#E6E6E3] divide-y divide-[#E6E6E3]">
                  <button type="button" onClick={() => copyAlias(data.alias, 'alias')} className="w-full px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-left min-w-0">
                      <span className="block text-[12px] text-neutral-500">Alias</span>
                      <span className="block font-display text-[19px] font-bold">{data.alias}</span>
                    </span>
                    <span className={`shrink-0 text-[13px] font-semibold ${copied === 'alias' ? 'text-[#1F7A4D]' : 'text-[#8B6914]'}`}>{copied === 'alias' ? 'Copiado ✓' : 'Copiar'}</span>
                  </button>
                  {data.cvu && (
                    <button type="button" onClick={() => copyAlias(data.cvu as string, 'cvu')} className="w-full px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-left min-w-0">
                        <span className="block text-[12px] text-neutral-500">CVU</span>
                        <span className="block font-display text-[15px] font-semibold tracking-wide break-all">{data.cvu}</span>
                      </span>
                      <span className={`shrink-0 text-[13px] font-semibold ${copied === 'cvu' ? 'text-[#1F7A4D]' : 'text-[#8B6914]'}`}>{copied === 'cvu' ? 'Copiado ✓' : 'Copiar'}</span>
                    </button>
                  )}
                </div>
                <p className="text-[13.5px] text-neutral-600">Es una cuenta de Mercado Pago: <b className="text-black">podés transferir desde cualquier banco o billetera</b>.</p>
                <p className="text-[13px] rounded-lg bg-[#FBF6EA] text-[#6B5110] px-3 py-2">Te reservamos la prenda por 48 h. Si en ese plazo no recibimos la transferencia, la solicitud se cancela sola.</p>
                <p className="text-[13.5px] text-neutral-600">En el concepto poné <b className="text-black">{e.code}</b>.</p>
                <div className="pt-4 border-t border-[#EFEFEC] space-y-3">
                  <p className="text-[14px] font-semibold">{e.receipt_uploaded_at ? 'Comprobante recibido ✓' : 'Subí el comprobante'}</p>
                  {e.receipt_uploaded_at && <p className="text-[13px] text-neutral-500 -mt-2">Lo estamos revisando. Si te equivocaste, podés subir otro.</p>}
                  <label className="flex items-center gap-3 rounded-xl border border-dashed border-[#CFCFCB] px-4 py-3 cursor-pointer">
                    <span className="text-[#8B6914] text-[13px] font-semibold shrink-0">Elegir archivo</span>
                    <span className="text-[13px] text-neutral-500 truncate">{file ? file.name : 'Foto o PDF del comprobante'}</span>
                    <input type="file" accept="image/*,application/pdf" className="sr-only"
                      onChange={(ev) => setFile(ev.target.files && ev.target.files[0] ? ev.target.files[0] : null)} />
                  </label>
                  {err && <ErrorBox>{err}</ErrorBox>}
                  {msg && <p className="text-sm text-[#1F7A4D]">{msg}</p>}
                  <Btn onClick={upload} disabled={!file || uploading}>{uploading ? 'Subiendo…' : 'Enviar comprobante'}</Btn>
                </div>
              </>
            )}
          </Card>
        )}

        {/* Correo: etiqueta */}
        {correo && (e.status === 'pago_confirmado' || e.status === 'etiqueta_enviada') && (
          <Card className="space-y-3 border-2 border-[#B8892B] shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]">
            <p className="text-[13px] font-semibold text-[#8B6914]">Tu próximo paso</p>
            {e.label_url ? (
              <>
                <p className="font-display text-[20px] font-bold leading-tight">Tu etiqueta está lista</p>
                <ol className="text-[14px] text-neutral-700 space-y-1.5 list-decimal pl-5">
                  <li>Descargala e imprimila.</li>
                  <li>Pegala en el paquete con la prenda.</li>
                  <li>Despachalo en {e.dispatch_branch?.name ? <b>{e.dispatch_branch.name}</b> : 'cualquier sucursal de Correo Argentino'}{e.dispatch_branch?.address ? ` (${e.dispatch_branch.address})` : ''}.</li>
                </ol>
                <a href={e.label_url} className="block w-full h-[52px] rounded-xl bg-black text-white text-[15px] font-semibold leading-[52px] text-center">Descargar etiqueta</a>
                {e.status === 'etiqueta_enviada' && <Shipped token={params.token} shipped={e.customer_shipped ?? null} onDone={load} />}
              </>
            ) : (
              <>
                <p className="font-display text-[20px] font-bold leading-tight">Pendiente de recibir etiqueta</p>
                <p className="text-[15px] leading-relaxed">Confirmamos tu pago. <b>Te vamos a enviar por mail la etiqueta de Correo Argentino</b> para que despaches la prenda{e.dispatch_branch?.name ? <> desde <b>{e.dispatch_branch.name}</b></> : null}. Cuando esté lista también la vas a poder descargar acá.</p>
              </>
            )}
          </Card>
        )}

        {/* Línea de tiempo */}
        <Card className={e.status === 'pendiente_pago' || (correo && (e.status === 'pago_confirmado' || e.status === 'etiqueta_enviada')) ? '' : 'shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]'}>
          <h2 className="font-display text-[15px] font-bold mb-4">Seguimiento</h2>
          <ol>
            {steps.map((s, i) => {
              const isCurrent = i === current && !cancelled
              const last = i === steps.length - 1
              return (
                <li key={i} className="flex gap-3">
                  <span className="flex flex-col items-center">
                    <span className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold
                      ${s.done ? 'bg-[#B8892B] text-white' : isCurrent ? 'border-2 border-black text-black bg-white' : 'border border-[#D9D9D6] text-neutral-400 bg-white'}`}>
                      {s.done ? <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L20 7" /></svg> : i + 1}
                    </span>
                    {!last && <span className={`w-[2px] flex-1 min-h-[18px] ${s.done ? 'bg-[#B8892B]' : 'bg-[#E6E6E3]'}`} />}
                  </span>
                  <span className={`min-w-0 ${last ? '' : 'pb-5'}`}>
                    <span className={`block text-[15px] leading-7 ${s.done || isCurrent ? 'text-black' : 'text-neutral-400'} ${isCurrent ? 'font-semibold' : ''}`}>{s.label}</span>
                    {s.detail && (isCurrent || (s.done && last)) && <span className="block text-[13.5px] text-neutral-600 leading-relaxed">{s.detail}</span>}
                  </span>
                </li>
              )
            })}
          </ol>
          {e.type === 'cambio' && !finished && !cancelled && (
            <p className="mt-5 rounded-xl bg-[#FBF6EA] text-[#6B5110] text-[13.5px] px-3 py-2.5">
              Despachamos los cambios todos los lunes. Próximo despacho: <b>{nextMondayLabel()}</b>.
            </p>
          )}
        </Card>

        <Card>
          <h2 className="font-display text-[15px] font-bold mb-3">Tu cambio</h2>
          <ul className="space-y-3">
            {e.items.map((it, i) => (
              <li key={i} className="text-[14px] leading-snug">
                <span className="block text-neutral-500">{it.name} · {it.variant_label}{it.quantity > 1 ? ` · ${it.quantity} u.` : ''}</span>
                {it.new_variant_label && (
                  <span className="block font-semibold mt-0.5">→ {it.new_product_name ? `${it.new_product_name} ` : ''}{it.new_variant_label}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <a href={data.storeUrl || 'https://www.foreverbasics.com.ar'} className="block w-full h-[52px] rounded-xl border border-black text-black text-[15px] font-semibold leading-[50px] text-center bg-white">Volver a la tienda</a>

        <p className="text-xs text-neutral-500 text-center">
          ¿Dudas? <a className="underline" href={waLink(data.whatsapp, `Hola! Consulta por el cambio ${e.code}`)}>Escribinos por WhatsApp</a>
        </p>
      </main>
    </>
  )
}

/** "Ya lo despaché": el cliente avisa (con el seguimiento si lo tiene) y el equipo lo ve en camino en el panel. */
function Shipped({ token, shipped, onDone }: { token: string; shipped: { at: string; tracking: string | null } | null; onDone: () => Promise<void> | void }) {
  const [open, setOpen] = useState(false)
  const [tracking, setTracking] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function send() {
    setBusy(true); setErr('')
    try {
      const r = await (await fetch('/api/cambios/despache', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, tracking }) })).json()
      if (!r.ok) setErr(r.reason || 'No pudimos registrarlo.')
      else { setOpen(false); await onDone() }
    } catch { setErr('No pudimos conectarnos. Probá de nuevo.') }
    setBusy(false)
  }
  const day = shipped ? new Date(shipped.at).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }) : ''
  if (shipped && !open) {
    return (
      <div className="rounded-xl bg-[#EEF6EE] text-[#2F5E33] px-3 py-2.5 text-[14px]">
        <b>Listo, nos avisaste que lo despachaste el {day}.</b>{shipped.tracking ? ` Seguimiento ${shipped.tracking}.` : ''} Cuando llegue te mandamos la nueva.
        {!shipped.tracking && <button type="button" className="block mt-1 underline text-[13px]" onClick={() => setOpen(true)}>Agregar el número de seguimiento</button>}
      </div>
    )
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="block w-full h-[48px] rounded-xl border-2 border-black text-[15px] font-semibold text-center">
        Ya lo despaché
      </button>
    )
  }
  return (
    <div className="space-y-2 rounded-xl border border-[#E6E6E3] p-3">
      <label className="block">
        <span className="block text-[13px] font-semibold mb-1.5">Número de seguimiento (opcional)</span>
        <input className="h-12 w-full rounded-xl border border-[#D9D9D6] px-3 text-[15px] uppercase" placeholder="Está en el ticket del correo" value={tracking} onChange={(e) => setTracking(e.target.value)} />
      </label>
      {err && <p className="text-[13px] text-[#B42318]">{err}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={send} className="flex-1 h-12 rounded-xl bg-black text-white text-[15px] font-semibold disabled:opacity-50">{busy ? 'Enviando…' : 'Avisar que lo despaché'}</button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="h-12 px-4 rounded-xl border border-[#D9D9D6] text-[14px]">Cancelar</button>
      </div>
    </div>
  )
}
