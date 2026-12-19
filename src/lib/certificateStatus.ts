import type { FormSubmission } from '@/payload/payload-types'

export type CertificateStatus = FormSubmission['certificateStatus']

/** Fields written to a submission when it is saved. Omitted means untouched. */
export type CertificateSaveFields = Pick<FormSubmission, 'certificateStatus'> &
  Partial<Pick<FormSubmission, 'certificateSentAt' | 'certificateError'>>

/**
 * The certificate fields written when a submission is saved.
 *
 * A second response from the same person replaces the first (see `submitForm`).
 * It must not re-queue a certificate that has already gone out: the dedupe is
 * there so nobody gets two, and resetting the status to `pending` on every save
 * quietly broke that promise.
 *
 * A `sent` row is history and is left alone. Anything else is re-evaluated, so a
 * failed send is retried with the newly corrected answers and a row that was
 * `notApplicable` before a certificate existed is queued now.
 */
export function certificateFieldsOnSave(
  current: CertificateStatus | undefined,
  issuesCertificate: boolean,
): CertificateSaveFields {
  if (current === 'sent') return { certificateStatus: 'sent' }

  return issuesCertificate
    ? { certificateStatus: 'pending', certificateSentAt: null, certificateError: null }
    : { certificateStatus: 'notApplicable', certificateSentAt: null, certificateError: null }
}
