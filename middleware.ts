import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const CAMBIOS_HOST_PREFIX = 'cambios.'

// Endpoints /api accesibles sin sesión. Cada uno se protege por su cuenta:
// - tn-webhook: firma HMAC de Tiendanube
// - tn-callback: intercambio OAuth (necesita el code de TN)
// - health / version: monitoreo
// - cambios/*: portal público de cambios (submit, lookup, receipt, status) + login/admin con cookie propia
const PUBLIC_API_EXACT = new Set(['/api/tn-webhook', '/api/tn-callback', '/api/health', '/api/version'])

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_EXACT.has(pathname) || pathname.startsWith('/api/cambios/')
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// Llamadas servidor→servidor (webhook → sync, cron externo): x-cron-secret o Authorization: Bearer
function hasValidCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const bearer = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const header = request.headers.get('x-cron-secret') || ''
  return safeEqual(bearer, secret) || safeEqual(header, secret)
}

export async function middleware(request: NextRequest) {
  // Subdominio público de cambios (cambios.foreverbasics.com.ar): solo el portal, nada del dashboard
  const host = (request.headers.get('host') || '').toLowerCase()
  if (host.startsWith(CAMBIOS_HOST_PREFIX)) {
    const p = request.nextUrl.pathname
    if (p === '/') return NextResponse.rewrite(new URL('/cambios', request.url))
    if (p === '/admin') return NextResponse.rewrite(new URL('/cambios/admin', request.url))
    if (p === '/cambios' || p.startsWith('/cambios/') || p.startsWith('/api/cambios/')) return NextResponse.next()
    return NextResponse.redirect(new URL('/', request.url))
  }

  let response = NextResponse.next({ request: { headers: request.headers } })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        get(name: string) { return request.cookies.get(name)?.value },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        set(name: string, value: string, options: any) {
          request.cookies.set({ name, value, ...options })
          response = NextResponse.next({ request: { headers: request.headers } })
          response.cookies.set({ name, value, ...options })
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        remove(name: string, options: any) {
          request.cookies.set({ name, value: '', ...options })
          response = NextResponse.next({ request: { headers: request.headers } })
          response.cookies.set({ name, value: '', ...options })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  // API: requiere sesión, salvo endpoints públicos por diseño (webhooks, OAuth, health,
  // portal de cambios con auth propia) o llamadas internas/cron con CRON_SECRET.
  if (pathname.startsWith('/api')) {
    if (isPublicApi(pathname) || hasValidCronSecret(request) || user) return response
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  // Rutas públicas: landing estática de Faro + portal de cambios (sin auth)
  if (pathname === '/landing.html' || pathname === '/cambios' || pathname.startsWith('/cambios/')) {
    return response
  }

  // Home pública: quien NO inició sesión ve la landing de Faro en "/"
  // (el usuario logueado ve su dashboard en "/" normalmente).
  if (!user && pathname === '/') {
    return NextResponse.rewrite(new URL('/landing.html', request.url))
  }

  // Resto de rutas protegidas: sin sesión → login
  if (!user && !pathname.startsWith('/login') && !pathname.startsWith('/signup')) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // Si ya está logueado y va al login → dashboard (home)
  if (user && pathname === '/login') {
    return NextResponse.redirect(new URL('/', request.url))
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|icon-|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|txt|xml)$).*)'],
}
