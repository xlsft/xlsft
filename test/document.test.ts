import { describe, expect, it } from 'vitest'
import { contentsItems, documentCommand } from '../app/lib/document'
import { themes, tokens } from '../app/lib/og'

describe('contentsItems', () => {
    const sections = [
        { id: 'setup', depth: 3, text: 'Installation' },
        { id: 'usage', depth: 3, text: 'Usage' },
    ]

    it('lists project sections with or without a shared title', () => {
        const expected = [
            { id: 'setup', number: '1', text: 'Installation' },
            { id: 'usage', number: '2', text: 'Usage' },
        ]
        expect(contentsItems(sections)).toEqual(expected)
        expect(contentsItems([{ id: 'title', depth: 2, text: 'Project', children: sections }])).toEqual(expected)
    })

    it('keeps the original anchors and explicit numbers of legal sections', () => {
        expect(contentsItems([{ id: '_10-права', depth: 2, text: '10. Права' }])).toEqual([
            { id: '_10-права', number: '10', text: 'Права' },
        ])
    })

    it('keeps document order across multiple parent headings', () => {
        expect(contentsItems([
            { id: 'start', depth: 2, text: 'Start', children: sections },
            { id: 'end', depth: 2, text: 'End' },
        ]).map(item => item.id)).toEqual(['start', 'setup', 'usage', 'end'])
    })
})

describe('documentCommand', () => {
    const line = (text: string): string => tokens(text, themes.dark).map(token => token.text).join('')

    it('shows the stack before the contents when both are present', () => {
        expect(line(documentCommand('projects/flow', { file: 'about.md', stack: true, contents: true })))
            .toBe('~/projects/flow $ cat about.md && bat stack.tsv && markdown-toc about.md')
    })

    it('only shows commands for available blocks', () => {
        expect(line(documentCommand('legal/', { file: 'privacy.md', contents: true })))
            .toBe('~/legal/ $ cat privacy.md && markdown-toc privacy.md')
        expect(line(documentCommand('projects/demo', { stack: true }))).toBe('~/projects/demo $ bat stack.tsv')
        expect(line(documentCommand('projects/demo', { file: 'about.md' }))).toBe('~/projects/demo $ cat about.md')
    })
})
