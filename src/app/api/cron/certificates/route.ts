import { dispatchDueCertificates } from '@/lib/certificateDispatch'
import { forwardPendingSubmissions } from '@/lib/googleForms'
import { syncPendingSubmissions } from '@/lib/googleSheets'
import { type NextRequest, NextResponse } from 'next/server'

// Sending is real work against SMTP and the DB - never prerender or cache it.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Scheduled worker: emails any certificate that is due, then pushes any
 * unsynced submissions to the Google Sheet (if that is configured at all).
 *
 * Guarded by `CRON_SECRET`. Vercel Cron sends it as `Authorization: Bearer
 * <secret>`; the same secret in a `?secret=` query works for manual runs.
 * Without the env var set the route refuses outright rather than defaulting
 * open - this endpoint sends mail to real people.
 */
function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false

  const header = req.headers.get('authorization')
  if (header === `Bearer ${secret}`) return true

  return req.nextUrl.searchParams.get('secret') === secret
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // One failing job must not stop the others: a broken Google Sheet must not
  // hold up certificates that are due for people who are waiting on them.
  const errors: string[] = []
  async function run<T>(name: string, job: () => Promise<T>): Promise<T | null> {
    try {
      return await job()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[Cron] ${name} failed:`, message)
      errors.push(`${name}: ${message}`)
      return null
    }
  }

  const certificates = await run('certificates', dispatchDueCertificates)
  const sheets = await run('sheets', syncPendingSubmissions)
  const forms = await run('forms', forwardPendingSubmissions)

  if (errors.length > 0) {
    return NextResponse.json({ ok: false, errors, certificates, sheets, forms }, { status: 500 })
  }
  return NextResponse.json({ ok: true, certificates, sheets, forms })
}
