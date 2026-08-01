import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const executionId = `exec-${Math.floor(1000 + Math.random() * 9000)}-${Date.now()}`

    return NextResponse.json({
      execution_id: executionId,
      status: 'accepted',
      message: 'Execution run successfully enqueued and dispatched to worker cluster.',
      correlation_id: `corr-${Date.now()}`
    }, { status: 202 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
}
