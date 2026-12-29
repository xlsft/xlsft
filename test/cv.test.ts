import { expect, it } from 'vitest'
import { cvDisposition, cvDownloadName, cvFileStem } from '../shared/utils/cv'

it.each(['pdf', 'docx', 'md'] as const)('names %s exports from the localized profile title', (format) => {
    for (const name of ['Илья Торшин', 'Ilya Torshin']) {
        const title = `Senior Software Engineer (Frontend) / ${name}`
        const header = cvDisposition(cvFileStem(title), format)
        expect(header.split(';')[0]).toBe(format === 'pdf' ? 'inline' : 'attachment')
        expect(header).toMatch(/^[ -~]+$/)
        expect(cvDownloadName(header)).toBe(`${name} - Senior Software Engineer (Frontend).${format}`)
    }
})

it('keeps filenames safe and handles missing titles and legacy responses', () => {
    expect(cvFileStem('Developer: Vue / A\\B\r\n')).toBe('A B - Developer Vue')
    expect(cvFileStem('')).toBe('cv')
    expect(cvDownloadName(null)).toBeUndefined()
    expect(cvDownloadName('inline; filename*=UTF-8\'\'%ZZ')).toBeUndefined()
})
