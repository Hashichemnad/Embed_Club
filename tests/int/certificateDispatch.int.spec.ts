import { dueAt } from '@/lib/certificateDispatch'
import { certificateFieldsOnSave } from '@/lib/certificateStatus'
import type { Certificate, FormSubmission } from '@/payload/payload-types'
import { describe, expect, it } from 'vitest'

/**
 * The two decisions that decide whether somebody gets a certificate: when it is
 * due, and what status a saved response carries. Both ran untested while a
 * resubmit could quietly queue a second send.
 */

const certificate = (value: Partial<Certificate>): Certificate => value as Certificate
const submission = (answersByLabel: Record<string, unknown>): FormSubmission =>
  ({ answersByLabel }) as FormSubmission

describe('dueAt', () => {
  it('treats an immediate certificate as always due', () => {
    expect(dueAt(certificate({ delivery: 'immediate' }), submission({}))?.getTime()).toBe(0)
  })

  it('is never due when a scheduled certificate has no time at all', () => {
    expect(dueAt(certificate({ delivery: 'scheduled' }), submission({}))).toBeNull()
  })

  it('falls back to the form send time when no batch matches', () => {
    const at = '2026-11-25T09:00:00.000Z'
    expect(
      dueAt(
        certificate({ delivery: 'scheduled', sendAt: at }),
        submission({ Section: 'C' }),
      )?.toISOString(),
    ).toBe(at)
  })

  it('uses the first batch whose answer matches', () => {
    const a = '2026-11-25T09:00:00.000Z'
    const b = '2026-11-25T17:00:00.000Z'
    const cert = certificate({
      delivery: 'scheduled',
      sendAt: '2026-11-26T09:00:00.000Z',
      batches: [
        { label: 'A', matchField: 'Section', matchValue: 'A', sendAt: a },
        { label: 'B', matchField: 'Section', matchValue: 'B', sendAt: b },
      ],
    })
    expect(dueAt(cert, submission({ Section: 'B' }))?.toISOString()).toBe(b)
    expect(dueAt(cert, submission({ Section: 'A' }))?.toISOString()).toBe(a)
  })

  it('matches a multi-answer question as any of its values', () => {
    const at = '2026-11-25T17:00:00.000Z'
    const cert = certificate({
      delivery: 'scheduled',
      batches: [{ label: 'B', matchField: 'Days', matchValue: 'Day 2', sendAt: at }],
    })
    expect(dueAt(cert, submission({ Days: ['Day 1', 'Day 2'] }))?.toISOString()).toBe(at)
  })
})

describe('certificateFieldsOnSave', () => {
  it('keeps a sent certificate sent on a resubmission', () => {
    expect(certificateFieldsOnSave('sent', true)).toEqual({ certificateStatus: 'sent' })
    expect(certificateFieldsOnSave('sent', false)).toEqual({ certificateStatus: 'sent' })
  })

  it('retries a failed certificate with the corrected answers', () => {
    expect(certificateFieldsOnSave('failed', true)).toEqual({
      certificateStatus: 'pending',
      certificateSentAt: null,
      certificateError: null,
    })
  })

  it('queues a response that was not applicable before a certificate existed', () => {
    expect(certificateFieldsOnSave('notApplicable', true).certificateStatus).toBe('pending')
  })

  it('settles a response when there is no certificate', () => {
    expect(certificateFieldsOnSave('pending', false).certificateStatus).toBe('notApplicable')
  })
})
