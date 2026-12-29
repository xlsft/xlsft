import type { TocLink } from '@nuxtjs/mdc'

export interface ContentsItem { id: string, number: string, text: string }

export function contentsItems(links: TocLink[] = []): ContentsItem[] {
    // Projects often have a single h2 title followed by h3 sections.
    const sections = links.length === 1 && links[0]?.children?.length
        ? links[0].children
        : links.flatMap(link => [link, ...link.children ?? []])
    return sections.map(({ id, text }, index) => {
        const prefix = /^(\d+)\.\s+/.exec(text)
        return { id, number: prefix?.[1] ?? String(index + 1), text: text.slice(prefix?.[0].length ?? 0) }
    })
}

export function documentCommand(path: string, { file, stack, contents }: { file?: string, stack?: boolean, contents?: boolean }): string {
    const commands = [
        file && `\0ocat \0s${file}`,
        stack && '\0obat \0sstack.tsv',
        file && contents && `\0omarkdown-toc \0s${file}`,
    ]
    return `\0d~/${path} \0p$ ${commands.filter(Boolean).join('\0d && ')}`
}
