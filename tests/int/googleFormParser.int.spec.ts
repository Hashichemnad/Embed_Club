import { parseGoogleFormHtml } from '@/lib/googleFormParser'
import { describe, expect, it } from 'vitest'

/**
 * The importer's output is what a member saves as the live form. A wrong index
 * or a downgraded question type is invisible until responses arrive with the
 * wrong columns.
 */

function pageWith(data: unknown): string {
  return `<html><body><script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify(data)};</script></body></html>`
}

const data = (items: unknown[]) => [
  null,
  ['A short description', items, null, null, null, null, null, null, 'Workshop Feedback'],
]

describe('parseGoogleFormHtml', () => {
  it('reads the description from the form metadata, not the items array', () => {
    const parsed = parseGoogleFormHtml(
      pageWith(data([[1, 'Your name', '', 0, [[100001, null, 1]]]])),
    )
    expect(parsed.title).toBe('Workshop Feedback')
    expect(parsed.description).toBe('A short description')
  })

  it('keeps a linear scale range and its end labels', () => {
    const parsed = parseGoogleFormHtml(
      pageWith(
        data([
          [
            2,
            'How was it?',
            '',
            5,
            [[100002, [['1'], ['2'], ['3'], ['4'], ['5']], 0, ['Poor', 'Excellent']]],
          ],
        ]),
      ),
    )
    const field = parsed.steps[0].fields[0]
    expect(field.fieldType).toBe('linearScale')
    expect(field.scaleMin).toBe(1)
    expect(field.scaleMax).toBe(5)
    expect(field.scaleMinLabel).toBe('Poor')
    expect(field.scaleMaxLabel).toBe('Excellent')
  })

  it('keeps an unusual scale range as explicit choices', () => {
    const parsed = parseGoogleFormHtml(
      pageWith(data([[3, 'Rank', '', 5, [[100003, [['2'], ['3'], ['4']], 0]]]])),
    )
    const field = parsed.steps[0].fields[0]
    expect(field.fieldType).toBe('radio')
    expect(field.options?.map((o) => o.option)).toEqual(['2', '3', '4'])
  })

  it('uses the native time input instead of a text placeholder', () => {
    const parsed = parseGoogleFormHtml(pageWith(data([[4, 'Arrival time', '', 10, [[100004]]]])))
    const field = parsed.steps[0].fields[0]
    expect(field.fieldType).toBe('time')
    expect(field.placeholder).toBeUndefined()
  })
})
