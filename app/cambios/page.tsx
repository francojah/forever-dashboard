import { CAMBIOS } from '@/lib/cambios/config'
import { livePlazos } from '@/lib/cambios/live'
import CambiosApp from './CambiosApp'

export const dynamic = 'force-dynamic'

/** Portada del portal: elegir entre hacer un cambio o seguir uno ya pedido. ?seguir abre directo el seguimiento; ?orden=1351 precarga la orden. */
export default async function CambiosPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  const mode = 'seguir' in searchParams ? 'seguir' : 'cambiar' in searchParams || one(searchParams.orden) ? 'cambiar' : 'inicio'
  const { windowDays } = await livePlazos()
  return <CambiosApp windowDays={windowDays} whatsapp={CAMBIOS.whatsapp} storeUrl={CAMBIOS.storeUrl} initialMode={mode} initialOrder={one(searchParams.orden).replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)} />
}
