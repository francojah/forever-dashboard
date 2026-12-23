'use client'
/**
 * Portada del portal de cambios: dos caminos claros.
 *  01 · Quiero cambiar una prenda → busca la compra (flujo de siempre).
 *  02 · Ya pedí un cambio → lo encuentra con orden o código + email y abre su seguimiento.
 * Sin APIs raras: funciona en los navegadores de Instagram, WhatsApp y Gmail.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, ErrorBox, inputCls, waLink, LAST_KEY } from './ui'

export type Mode = 'inicio' | 'cambiar' | 'seguir'

type Found = {
  code: string; token: string; order_number: string; status: string; status_label: string; zone_label: string
  created_at: string; cancelled: boolean; done: number; total: number
  items: { from: string; to: string | null }[]
}
type Last = { token: string; code: string; label: string; at: number }

const GOLD = '#C9A961'

export default function Home(p: {
  windowDays: number; whatsapp: string; storeUrl: string; initialMode: Mode
  orderNumber: string; setOrderNumber: (v: string) => void
  email: string; setEmail: (v: string) => void
  loading: boolean; error: string; setError: (v: string) => void
  onLookup: () => void
}) {
  const [mode, setModeState] = useState<Mode>(p.initialMode)
  const [last, setLast] = useState<Last | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Seguir: estado propio
  const [q, setQ] = useState('')
  const [tEmail, setTEmail] = useState('')
  const [tBusy, setTBusy] = useState(false)
  const [tErr, setTErr] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LAST_KEY)
      if (raw) {
        const l = JSON.parse(raw) as Last
        if (l?.token && Date.now() - (l.at || 0) < 60 * 86400000) setLast(l)
      }
    } catch { /* sin storage */ }
    // Respaldo: si el servidor no recibió la query (rewrite del dominio), la leemos acá
    const fromUrl = modeFromUrl()
    if (fromUrl !== 'inicio') setModeState(fromUrl)
    try {
      const orden = new URLSearchParams(window.location.search).get('orden')
      if (orden && !p.orderNumber) p.setOrderNumber(orden.replace(/[^0-9]/g, '').slice(0, 12))
    } catch { /* sin URLSearchParams */ }
    const onPop = () => setModeState(modeFromUrl())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function go(m: Mode) {
    p.setError(''); setTErr('')
    setModeState(m)
    try {
      const url = window.location.pathname + (m === 'inicio' ? '' : `?${m}`)
      window.history.pushState({ m }, '', url)
    } catch { /* webviews viejos */ }
    // Llevar la vista al formulario (en el celu queda arriba de todo)
    window.setTimeout(() => {
      const el = panelRef.current
      if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 72), behavior: 'smooth' })
    }, 30)
  }

  async function onTrack() {
    setTErr(''); setFound(null); setTBusy(true)
    try {
      const r = await (await fetch('/api/cambios/seguir', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, email: tEmail }),
      })).json()
      if (!r.ok) setTErr(r.reason || 'No pudimos buscar tu cambio.')
      else {
        const list = r.exchanges as Found[]
        const live = list.filter((x) => !x.cancelled)
        // Un solo cambio en curso: directo a su seguimiento
        if (live.length === 1 && list.length <= 2) { window.location.href = `/cambios/estado/${live[0].token}`; return }
        setFound(list)
      }
    } catch { setTErr('No pudimos conectarnos. Revisá tu conexión y probá de nuevo.') }
    setTBusy(false)
  }

  function startFromTrack() {
    const digits = q.replace(/[^0-9]/g, '')
    if (digits && !/cb/i.test(q)) p.setOrderNumber(digits)
    if (tEmail) p.setEmail(tEmail)
    setFound(null)
    go('cambiar')
  }

  return (
    <div className="fbh">
      <style>{CSS}</style>

      {/* ── Hero oscuro ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-[#0B0708] text-white">
        <div aria-hidden className="fbh-glow" />
        <div aria-hidden className="fbh-grain" />
        <span aria-hidden className="fbh-ghost font-display">CAMBIOS</span>

        <div className="relative mx-auto max-w-5xl px-5 pt-9 pb-12 md:pt-16 md:pb-20">
          <p className="fbh-rise text-[11px] font-semibold tracking-[0.34em] uppercase" style={{ color: GOLD }}>✦ Cambios Forever</p>
          <h1 className={`${mode === 'inicio' ? '' : 'hidden md:block '}fbh-rise fbh-d1 font-display mt-4 text-[44px] leading-[0.95] sm:text-[60px] md:text-[78px] font-extrabold tracking-[-0.02em] uppercase`}>
            Cambiá<br />
            <span className="fbh-gold italic pr-2">sin vueltas.</span>
          </h1>
          <p className={`${mode === 'inicio' ? '' : 'hidden md:block '}fbh-rise fbh-d2 mt-5 text-[16px] md:text-[18px] leading-relaxed text-[#D8D2C6] max-w-[38ch]`}>
            Elegí otro talle, color o modelo con el stock real, o seguí el cambio que ya pediste. Todo desde acá.
          </p>

          {last && mode === 'inicio' && (
            <a href={`/cambios/estado/${last.token}`} className="fbh-rise fbh-d2 group mt-6 inline-flex max-w-full items-center gap-3 rounded-full border border-[#C9A961]/40 bg-white/[0.04] py-2 pl-2 pr-4 backdrop-blur">
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C9A961]/15">
                <span className="fbh-ping absolute inset-0 rounded-full bg-[#C9A961]/30" />
                <span className="relative h-2 w-2 rounded-full bg-[#C9A961]" />
              </span>
              <span className="min-w-0 text-[13.5px] leading-tight">
                <span className="block text-[#A79F90] text-[11.5px]">Tu cambio {last.code}</span>
                <span className="block truncate font-semibold">{last.label}</span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold transition-transform group-hover:translate-x-0.5" style={{ color: GOLD }}>Ver →</span>
            </a>
          )}

          {/* ── Las dos puertas ── */}
          <div ref={panelRef} className={mode === 'inicio' ? 'mt-9 md:mt-12' : 'mt-3 md:mt-12'}>
            {mode === 'inicio' ? (
              <>
                <p className="fbh-rise fbh-d3 mb-3 text-[13px] font-semibold text-[#A79F90]">¿Qué necesitás?</p>
                <div className="grid gap-3 md:grid-cols-2 md:gap-5">
                  <Door
                    n="01" tag="Lo resolvés en 2 minutos" title="Quiero cambiar una prenda"
                    desc="Otro talle, otro color u otro modelo. Ves el stock real antes de confirmar."
                    cta="Empezar mi cambio" art={<SwapArt />} onClick={() => go('cambiar')} delay="fbh-d3"
                  />
                  <Door
                    n="02" tag="Pago · etiqueta · envío" title="Ya pedí un cambio"
                    desc="Mirá en qué paso está, descargá tu etiqueta o avisá que despachaste la prenda."
                    cta="Seguir mi cambio" art={<RouteArt />} onClick={() => go('seguir')} delay="fbh-d4"
                  />
                </div>
              </>
            ) : (
              <div key={mode} className="fbh-in grid gap-6 md:grid-cols-[1fr_1.05fr] md:gap-12 md:items-start">
                <div>
                  <button type="button" onClick={() => go('inicio')} className="inline-flex items-center gap-1.5 text-[13px] text-[#A79F90] hover:text-white py-1">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
                    Volver a las opciones
                  </button>
                  <p className="mt-4 text-[11px] font-semibold tracking-[0.3em] uppercase" style={{ color: GOLD }}>
                    {mode === 'cambiar' ? '01 · Cambiar una prenda' : '02 · Seguir mi cambio'}
                  </p>
                  <h2 className="font-display mt-2 text-[30px] md:text-[40px] leading-[1.02] font-extrabold tracking-[-0.01em]">
                    {mode === 'cambiar' ? 'Buscá tu compra' : '¿En qué anda tu cambio?'}
                  </h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-[#D8D2C6] max-w-[40ch]">
                    {mode === 'cambiar'
                      ? 'Con el número de orden y el email que usaste al comprar. Después elegís talle, color o modelo.'
                      : 'Con el número de orden (o el código del cambio, empieza con CB) y el email de la compra.'}
                  </p>
                  <ol className="mt-6 hidden md:block space-y-3">
                    {(mode === 'cambiar'
                      ? ['Buscá tu compra', 'Elegí talle, color o modelo', 'Coordinamos el envío']
                      : ['Pago confirmado', 'Etiqueta o moto coordinada', 'Tu prenda nueva en camino']
                    ).map((t, i) => (
                      <li key={t} className="flex items-center gap-3 text-[14px] text-[#D8D2C6]">
                        <span className="font-display flex h-7 w-7 items-center justify-center rounded-full border text-[12px] font-bold" style={{ borderColor: GOLD, color: GOLD }}>{i + 1}</span>
                        {t}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-[22px] bg-[#FBF8F2] p-5 text-black shadow-[0_30px_80px_-30px_rgba(201,169,97,0.45)] ring-1 ring-[#C9A961]/40 sm:p-6">
                  {mode === 'cambiar' ? (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (p.orderNumber && p.email && !p.loading) p.onLookup() }}>
                      <Field label="Número de orden">
                        <input className={inputCls} inputMode="numeric" placeholder="Ej: 1351" value={p.orderNumber} autoFocus
                          onChange={(e) => p.setOrderNumber(e.target.value)} />
                      </Field>
                      <Field label="Email de la compra">
                        <input className={inputCls} type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" placeholder="tu@email.com" value={p.email}
                          onChange={(e) => p.setEmail(e.target.value)} />
                      </Field>
                      {p.error && <ErrorBox>{p.error}</ErrorBox>}
                      <Btn type="submit" disabled={p.loading || !p.orderNumber || !p.email}>{p.loading ? 'Buscando tu compra…' : 'Buscar mi compra'}</Btn>
                      <p className="text-[12.5px] text-neutral-500 text-center">El número de orden está en el mail de confirmación de tu compra.</p>
                    </form>
                  ) : (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (q && tEmail && !tBusy) onTrack() }}>
                      <Field label="Número de orden o código del cambio">
                        <input className={`${inputCls} uppercase placeholder:normal-case`} placeholder="Ej: 1351 o CB-1048" value={q} autoFocus autoCapitalize="characters" autoCorrect="off"
                          onChange={(e) => { setQ(e.target.value); setFound(null) }} />
                      </Field>
                      <Field label="Email de la compra">
                        <input className={inputCls} type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" placeholder="tu@email.com" value={tEmail}
                          onChange={(e) => { setTEmail(e.target.value); setFound(null) }} />
                      </Field>
                      {tErr && <ErrorBox>{tErr}</ErrorBox>}
                      {!found && <Btn type="submit" disabled={tBusy || !q || !tEmail}>{tBusy ? 'Buscando tu cambio…' : 'Ver mi cambio'}</Btn>}

                      {found && found.length === 0 && (
                        <div className="rounded-xl border border-[#E9D5A6] bg-[#FBF1DC] p-4 space-y-3">
                          <p className="text-[14.5px] leading-relaxed text-[#5A4410]">
                            <b>No encontramos un cambio con esos datos.</b> Revisá que el email sea el de la compra. Si todavía no lo pediste, lo hacés ahora.
                          </p>
                          <Btn onClick={startFromTrack}>Pedir un cambio con esta orden</Btn>
                          <button type="button" className="block w-full text-center text-[13px] underline text-[#6B5110]" onClick={() => setFound(null)}>Probar con otros datos</button>
                        </div>
                      )}
                      {found && found.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-[13px] font-semibold text-neutral-600">{found.length === 1 ? 'Encontramos este cambio' : `Encontramos ${found.length} cambios`}</p>
                          {found.map((x) => <FoundCard key={x.code} x={x} />)}
                          <button type="button" className="block w-full pt-1 text-center text-[13px] underline text-neutral-600" onClick={() => setFound(null)}>Buscar otro</button>
                        </div>
                      )}
                      {!found && <p className="text-[12.5px] text-neutral-500 text-center">El código del cambio te llegó por mail cuando lo pediste.</p>}
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Cómo funciona ───────────────────────────────────────── */}
      <section className="bg-[#F4F1EA]">
        <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
          <p className="text-[11px] font-semibold tracking-[0.32em] uppercase text-[#8B6914]">Así funciona</p>
          <h2 className="font-display mt-2 text-[28px] md:text-[36px] font-extrabold leading-tight uppercase tracking-[-0.01em]">Tres pasos y listo</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-8">
            {[
              ['Buscá tu compra', 'Con el número de orden y el email. Te mostramos las prendas que podés cambiar.'],
              ['Elegí el cambio', 'Talle, color o modelo, con el stock real. Si cuesta más, ves la diferencia antes de confirmar.'],
              ['Coordinamos el envío', 'Moto en CABA y GBA, o Correo Argentino a todo el país. Despachamos los cambios los lunes.'],
            ].map(([t, d], i) => (
              <li key={t} className="relative border-t-2 border-black pt-4 pr-16 md:pr-14">
                <span aria-hidden className="fbh-num font-display">0{i + 1}</span>
                <h3 className="font-display text-[18px] font-bold">{t}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-neutral-600">{d}</p>
              </li>
            ))}
          </ol>

          <ul className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#E2DCCF] bg-[#E2DCCF] md:grid-cols-4">
            {[
              ['M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', `${p.windowDays} días`, 'desde que recibís tu compra'],
              ['M5 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM15 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM7 17H4V9h9l3 4h3v4h-2M9 9V6h4', 'Moto', 'en CABA y GBA, retira y entrega en un viaje'],
              ['M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8', 'Correo', 'Argentino a todo el país'],
              ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 12l2 2 4-4', 'Seguimiento', 'online en cada paso'],
            ].map(([d, t, s]) => (
              <li key={t} className="bg-[#FBF8F2] p-4 md:p-5">
                <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#8B6914]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
                <p className="font-display mt-3 text-[17px] font-bold leading-none">{t}</p>
                <p className="mt-1 text-[13px] leading-snug text-neutral-600">{s}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Preguntas ───────────────────────────────────────────── */}
      <section className="bg-[#F4F1EA] border-t border-[#E2DCCF]">
        <div className="mx-auto max-w-5xl px-5 py-12 md:grid md:grid-cols-[1fr_1.6fr] md:gap-12 md:py-16">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.32em] uppercase text-[#8B6914]">Preguntas</p>
            <h2 className="font-display mt-2 text-[28px] md:text-[36px] font-extrabold leading-tight uppercase tracking-[-0.01em]">Lo que más nos preguntan</h2>
          </div>
          <div className="mt-6 md:mt-0 divide-y divide-[#E2DCCF] border-y border-[#E2DCCF]">
            <Faq q="¿Dónde encuentro el número de orden?">En el mail de confirmación de tu compra, arriba de todo (por ejemplo, #1351).</Faq>
            <Faq q="¿Cuánto cuesta el cambio?">Pagás el envío del cambio, que depende de tu zona, y lo ves antes de confirmar. Si la prenda nueva cuesta más, abonás la diferencia. Si cuesta menos, la diferencia no se reintegra.</Faq>
            <Faq q="¿Qué prendas no tienen cambio?">Ropa interior y accesorios, por higiene. Las prendas compradas en promoción (por ejemplo, 3x2 o 6x4) se cambian por talle, color o modelo, pero no tienen reintegro parcial.</Faq>
            <Faq q="¿Cuándo sale mi prenda nueva?">Despachamos los cambios todos los lunes. En &quot;Seguir mi cambio&quot; ves en qué paso está.</Faq>
            <Faq q="Mi prenda vino con una falla, ¿qué hago?">Iniciá el cambio y elegí &quot;Vino con una falla&quot;. Si es otro motivo, escribinos por WhatsApp y lo resolvemos.</Faq>
          </div>
        </div>
      </section>

      {/* ── Cierre ──────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-[#0B0708] text-white">
        <div aria-hidden className="fbh-glow fbh-glow-low" />
        <div className="relative mx-auto max-w-5xl px-5 py-12 md:py-16 md:flex md:items-end md:justify-between md:gap-10">
          <div>
            <h2 className="font-display text-[34px] md:text-[48px] font-extrabold uppercase leading-[0.95] tracking-[-0.02em]">
              ¿Arrancamos?
            </h2>
            <p className="mt-3 text-[15px] text-[#D8D2C6]">Elegí una opción y en dos minutos lo tenés resuelto.</p>
          </div>
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2 md:mt-0 md:w-[440px]">
            <button type="button" onClick={() => go('cambiar')} className="h-[52px] rounded-xl bg-[#C9A961] text-[15px] font-semibold text-black transition-colors hover:bg-[#D8BC7A]">Cambiar una prenda</button>
            <button type="button" onClick={() => go('seguir')} className="h-[52px] rounded-xl border border-white/25 text-[15px] font-semibold transition-colors hover:border-[#C9A961] hover:text-[#E9D6A6]">Seguir mi cambio</button>
          </div>
        </div>
        <div className="relative mx-auto max-w-5xl px-5 pb-10 text-[13px] text-[#A79F90]">
          ¿Algo distinto? <a className="font-semibold underline decoration-[#C9A961]/60 underline-offset-4 text-white" href={waLink(p.whatsapp, 'Hola! Tengo una consulta sobre un cambio')}>Escribinos por WhatsApp</a>
        </div>
      </section>
    </div>
  )
}

function modeFromUrl(): Mode {
  const s = typeof window === 'undefined' ? '' : window.location.search
  return /[?&]seguir/.test(s) ? 'seguir' : /[?&](cambiar|orden=)/.test(s) ? 'cambiar' : 'inicio'
}

function Door({ n, tag, title, desc, cta, art, onClick, delay }: {
  n: string; tag: string; title: string; desc: string; cta: string; art: ReactNode; onClick: () => void; delay: string
}) {
  return (
    <button type="button" onClick={onClick} className={`fbh-door fbh-rise ${delay} group relative w-full overflow-hidden rounded-[22px] border border-white/10 p-5 text-left sm:p-6 md:min-h-[300px]`}>
      <span aria-hidden className="fbh-door-sheen" />
      <span className="relative flex items-start justify-between gap-4">
        <span className="font-display text-[13px] font-bold tracking-[0.2em]" style={{ color: GOLD }}>{n}</span>
        <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#D8D2C6]">{tag}</span>
      </span>
      <span className="relative mt-4 flex items-center gap-4 md:block">
        <span className="block w-[92px] shrink-0 md:mt-2 md:w-[170px]">{art}</span>
        <span className="block min-w-0 md:mt-6">
          <span className="font-display block text-[21px] font-extrabold leading-[1.1] tracking-[-0.01em] text-white md:text-[28px]">{title}</span>
          <span className="mt-1.5 block text-[13.5px] leading-snug text-[#A79F90] md:text-[15px]">{desc}</span>
        </span>
      </span>
      <span className="relative mt-5 flex items-center justify-between border-t border-white/10 pt-4">
        <span className="text-[15px] font-semibold text-white">{cta}</span>
        <span className="fbh-arrow flex h-10 w-10 items-center justify-center rounded-full bg-[#C9A961] text-black">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </span>
      </span>
    </button>
  )
}

/** Dos remeras que se intercambian. */
function SwapArt() {
  const tee = 'M8.5 2.5 3 5.5l2 4 2-1v11.5h10V8.5l2 1 2-4-5.5-3c-.6 1.6-2 2.6-3.5 2.6S9.1 4.1 8.5 2.5z'
  return (
    <svg viewBox="0 0 120 64" className="w-full h-auto" fill="none" aria-hidden>
      <g className="fbh-tee-a"><path d={tee} transform="translate(4 6) scale(2.2)" stroke="#F3E6D0" strokeWidth="0.75" strokeLinejoin="round" /></g>
      <g className="fbh-tee-b"><path d={tee} transform="translate(64 6) scale(2.2)" fill="#C9A961" fillOpacity="0.14" stroke="#C9A961" strokeWidth="0.75" strokeLinejoin="round" /></g>
      <g className="fbh-spin" style={{ transformOrigin: '60px 32px' }}>
        <path d="M52 28a9 9 0 0 1 15-4" stroke="#C9A961" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M68 20v5h-5" stroke="#C9A961" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M68 36a9 9 0 0 1-15 4" stroke="#C9A961" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M52 44v-5h5" stroke="#C9A961" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Un recorrido que se va completando, parada por parada. */
function RouteArt() {
  const d = 'M8 46 C 26 46, 28 18, 46 18 S 70 46, 88 40 S 106 16, 112 16'
  return (
    <svg viewBox="0 0 120 64" className="w-full h-auto" fill="none" aria-hidden>
      <path d={d} stroke="#F3E6D0" strokeOpacity="0.28" strokeWidth="1.6" strokeDasharray="2 4" strokeLinecap="round" />
      <path d={d} pathLength={100} className="fbh-route" stroke="#C9A961" strokeWidth="2.2" strokeLinecap="round" />
      {[[8, 46], [46, 18], [88, 40]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.6" className={`fbh-stop fbh-stop-${i}`} fill="#0B0708" stroke="#C9A961" strokeWidth="1.6" />
      ))}
      <g transform="translate(112 16)">
        <circle r="7" className="fbh-pin-ring" fill="#C9A961" fillOpacity="0.18" />
        <circle r="4.2" fill="#C9A961" />
      </g>
    </svg>
  )
}

function FoundCard({ x }: { x: Found }) {
  const day = new Date(x.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
  return (
    <a href={`/cambios/estado/${x.token}`} className={`block rounded-xl border bg-white p-3.5 transition-colors hover:border-black ${x.cancelled ? 'border-[#E6E6E3] opacity-70' : 'border-[#D9D2C2]'}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[12px] text-neutral-500">Orden #{x.order_number} · {x.zone_label} · {day}</span>
          <span className="font-display block text-[17px] font-bold leading-tight mt-0.5">{x.code}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${x.cancelled ? 'bg-[#F3E3E3] text-[#8A1C1C]' : 'bg-[#1A1510] text-[#E9D6A6]'}`}>{x.status_label}</span>
      </span>
      {!x.cancelled && (
        <span className="mt-3 flex gap-1" aria-label={`Paso ${x.done} de ${x.total}`}>
          {Array.from({ length: x.total }).map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < x.done ? 'bg-[#B8892B]' : 'bg-[#E6E1D6]'}`} />
          ))}
        </span>
      )}
      {x.items.length > 0 && (
        <span className="mt-2.5 block text-[13px] leading-snug text-neutral-600">
          {x.items.map((it, i) => <span key={i} className="block truncate">{it.from}{it.to ? <> <span className="text-neutral-400">→</span> <b className="text-black font-semibold">{it.to}</b></> : null}</span>)}
        </span>
      )}
      <span className="mt-2.5 block text-[13px] font-semibold text-[#8B6914]">Ver seguimiento →</span>
    </a>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-semibold mb-1.5">{label}</span>
      {children}
    </label>
  )
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="fbh-faq group py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-semibold">
        {q}
        <span aria-hidden className="fbh-plus relative h-4 w-4 shrink-0" />
      </summary>
      <p className="mt-2 pr-8 text-[14.5px] leading-relaxed text-neutral-600">{children}</p>
    </details>
  )
}

const CSS = `
.fbh-glow{position:absolute;inset:-20% -10% auto auto;width:780px;height:780px;border-radius:9999px;
  background:radial-gradient(closest-side,rgba(201,169,97,.22),rgba(129,35,44,.10) 55%,transparent 72%);filter:blur(10px);pointer-events:none}
.fbh-glow-low{inset:auto auto -55% -15%;width:620px;height:620px}
.fbh-grain{position:absolute;inset:0;opacity:.07;pointer-events:none;mix-blend-mode:overlay;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.fbh-ghost{position:absolute;right:-2vw;top:120px;font-weight:800;font-size:clamp(120px,22vw,300px);line-height:.8;letter-spacing:-.04em;
  color:transparent;-webkit-text-stroke:1px rgba(201,169,97,.09);pointer-events:none;user-select:none;white-space:nowrap}
@media (max-width:767px){.fbh-ghost{top:auto;bottom:-14px;right:-30px;font-size:120px}}
.fbh-gold{background:linear-gradient(100deg,#E9D6A6 0%,#C9A961 40%,#9C7A3C 70%,#E9D6A6 100%);background-size:200% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;animation:fbh-shine 6s ease-in-out infinite}
@keyframes fbh-shine{0%,100%{background-position:0% 0}50%{background-position:100% 0}}
.fbh-rise{opacity:0;transform:translateY(14px);animation:fbh-rise .7s cubic-bezier(.2,.7,.2,1) forwards}
.fbh-d1{animation-delay:.06s}.fbh-d2{animation-delay:.14s}.fbh-d3{animation-delay:.24s}.fbh-d4{animation-delay:.32s}
@keyframes fbh-rise{to{opacity:1;transform:none}}
.fbh-in{animation:fbh-rise .45s cubic-bezier(.2,.7,.2,1) both}
.fbh-door{background:linear-gradient(160deg,#1C1612 0%,#120E0C 55%,#0E0A09 100%);
  box-shadow:0 1px 0 rgba(255,255,255,.06) inset,0 24px 60px -28px rgba(0,0,0,.9);transition:border-color .3s,box-shadow .3s,transform .3s}
.fbh-door:hover,.fbh-door:focus-visible{border-color:rgba(201,169,97,.65);transform:translateY(-3px);
  box-shadow:0 1px 0 rgba(255,255,255,.08) inset,0 30px 70px -30px rgba(201,169,97,.45)}
.fbh-door:active{transform:translateY(0) scale(.99)}
.fbh-door-sheen{position:absolute;inset:0;background:radial-gradient(600px 220px at 85% -10%,rgba(201,169,97,.16),transparent 60%);pointer-events:none;transition:opacity .3s;opacity:.7}
.fbh-door:hover .fbh-door-sheen{opacity:1}
.fbh-arrow{transition:transform .3s}
.fbh-door:hover .fbh-arrow{transform:translateX(4px)}
.fbh-spin{animation:fbh-spin 5s cubic-bezier(.6,0,.4,1) infinite}
@keyframes fbh-spin{0%,30%{transform:rotate(0)}50%,80%{transform:rotate(180deg)}100%{transform:rotate(360deg)}}
.fbh-tee-a{animation:fbh-float 5s ease-in-out infinite}
.fbh-tee-b{animation:fbh-float 5s ease-in-out infinite reverse}
@keyframes fbh-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
.fbh-route{stroke-dasharray:100;stroke-dashoffset:100;animation:fbh-route 4.5s cubic-bezier(.6,0,.3,1) infinite}
@keyframes fbh-route{0%{stroke-dashoffset:100}55%,85%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
.fbh-stop{animation:fbh-stop 4.5s infinite}
.fbh-stop-1{animation-delay:.6s}.fbh-stop-2{animation-delay:1.4s}
@keyframes fbh-stop{0%{fill:#0B0708}12%,85%{fill:#C9A961}100%{fill:#0B0708}}
.fbh-pin-ring{transform-origin:center;animation:fbh-pulse 2.2s ease-out infinite}
@keyframes fbh-pulse{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.9);opacity:0}}
.fbh-ping{animation:fbh-pulse 2s ease-out infinite}
.fbh-num{position:absolute;right:0;top:6px;font-size:64px;font-weight:800;line-height:1;color:transparent;-webkit-text-stroke:1px rgba(139,105,20,.35)}
.fbh-faq summary::-webkit-details-marker{display:none}
.fbh-plus:before,.fbh-plus:after{content:'';position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;background:#000;transition:transform .25s}
.fbh-plus:after{transform:rotate(90deg)}
.fbh-faq[open] .fbh-plus:after{transform:rotate(0)}
@media (prefers-reduced-motion: reduce){.fbh-rise{opacity:1!important;transform:none!important}.fbh-route{stroke-dashoffset:0!important}}
`
