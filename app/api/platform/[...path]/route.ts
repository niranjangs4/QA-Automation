import { NextRequest, NextResponse } from 'next/server'

const PLATFORM_API_URL = (process.env.NEXT_PUBLIC_PLATFORM_API_URL || 'http://localhost:8000').replace(/\/$/, '')

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params
  const upstreamUrl = new URL(`${PLATFORM_API_URL}/${path.join('/')}`)
  request.nextUrl.searchParams.forEach((value, key) => upstreamUrl.searchParams.set(key, value))

  const headers = new Headers()
  const forwardedHeaders = ['authorization', 'content-type', 'x-tenant-id', 'x-actor-id', 'x-actor-roles']
  forwardedHeaders.forEach((key) => {
    const value = request.headers.get(key)
    if (value) headers.set(key, value)
  })

  const response = await fetch(upstreamUrl, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text(),
    cache: 'no-store',
  })

  const responseHeaders = new Headers()
  const contentType = response.headers.get('content-type')
  if (contentType) responseHeaders.set('content-type', contentType)

  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  })
}

export const GET = proxy
export const POST = proxy
export const PATCH = proxy
export const DELETE = proxy
