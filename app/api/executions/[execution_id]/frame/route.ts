import { NextResponse } from 'next/server'
import { getExecution, setLatestFrame } from '@/lib/execution-store'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ execution_id: string }> }
) {
  const { execution_id: executionId } = await params
  const record = getExecution(executionId || 'exec-123')

  if (!record?.latest_frame_base64) {
    return NextResponse.json({ type: 'frame', data: null }, { status: 200 })
  }

  return NextResponse.json({
    type: 'frame',
    data: record.latest_frame_base64,
  }, { status: 200 })
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ execution_id: string }> }
) {
  const { execution_id: executionId } = await params
  const body = await request.json().catch(() => ({})) as { data?: string | null }
  const data = typeof body.data === 'string' ? body.data.replace(/^data:image\/jpeg;base64,/, '') : ''

  if (!executionId || !data) {
    return NextResponse.json({ type: 'frame', stored: false }, { status: 400 })
  }

  setLatestFrame(executionId, data)
  return NextResponse.json({ type: 'frame', stored: true }, { status: 202 })
}
