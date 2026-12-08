/**
 * Pasos del seguimiento de un cambio, tal como los ve el cliente.
 * Lo usan la página de estado y "Seguir mi cambio" (sin dependencias de cliente ni de servidor).
 */

export type Branch = { name?: string; address?: string; locality?: string; hours?: string } | null | undefined

export type StepInput = {
  type: string; status: string; zone: string
  paid_at: string | null; received_at: string | null; dispatched_at: string | null
  moto_date: string | null; tracking_number: string | null; label_sent_at: string | null
  dispatch_branch?: Branch; return_branch?: Branch
}
export type Step = { label: string; detail?: string; done: boolean }

/** Próximo lunes (estrictamente después de hoy) en formato "lunes 6/10". */
export function nextMondayLabel(from: Date = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const add = ((8 - d.getDay()) % 7) || 7
  d.setDate(d.getDate() + add)
  return `lunes ${d.getDate()}/${d.getMonth() + 1}`
}

export const isMotoZone = (zone: string) => zone === 'caba' || zone === 'moto_gba'

export function buildSteps(e: StepInput): Step[] {
  const monday = nextMondayLabel()
  if (e.type !== 'cambio') {
    return [
      { label: 'Solicitud recibida', done: true },
      { label: 'Te contactamos por WhatsApp', done: e.status === 'resuelto' },
    ]
  }
  if (isMotoZone(e.zone)) {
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

/** Avance resumido: pasos hechos, total y el paso en curso. */
export function progressOf(e: StepInput): { done: number; total: number; current: string | null } {
  const steps = buildSteps(e)
  const i = steps.findIndex((s) => !s.done)
  return { done: i === -1 ? steps.length : i, total: steps.length, current: i === -1 ? null : steps[i].label }
}

/**
 * Lo que escribe el cliente en "Seguir mi cambio": un número de orden (#1351, 1351)
 * o el código del cambio (CB-1048, cb 1048, CB1048).
 */
export function parseTrackQuery(q: string): { kind: 'code'; code: string } | { kind: 'order'; number: string } | null {
  const s = String(q || '').trim().toUpperCase().replace(/\s+/g, '').replace(/^#/, '')
  const m = s.match(/^CB-?(\d{3,7})$/)
  if (m) return { kind: 'code', code: `CB-${m[1]}` }
  if (/^\d{1,9}$/.test(s)) return { kind: 'order', number: String(Number(s)) }
  return null
}
