import { publicPage } from './pages'

type RequestPage = (path: string) => Promise<Response>

export async function warmPages(request: RequestPage, locales: string[]): Promise<number> {
    const paths = new Set(locales.flatMap(locale => [`/${locale}`, `/${locale}/legal/privacy`, `/${locale}/legal/processing`]))
    const sitemap = await request('/api/sitemap')
    if (!sitemap.ok) throw new Error(`Sitemap returned ${sitemap.status}`)
    const entries: { loc: string }[] = await sitemap.json()
    if (!Array.isArray(entries) || !entries.length) throw new Error('Missing projects')
    for (const entry of entries) {
        if (!entry || typeof entry.loc !== 'string' || !publicPage(entry.loc) || !entry.loc.includes('/projects/')) {
            throw new Error('Unexpected sitemap path')
        }
        paths.add(entry.loc)
    }

    async function warm(path: string): Promise<void> {
        const response = await request(path)
        const html = await response.text()
        if (!response.ok || !html.includes('id="__NUXT_DATA__"') || !html.includes('<h1')) {
            throw new Error(`Invalid page: ${path} (${response.status})`)
        }
        const check = await request(path)
        await check.body?.cancel()
        if (!check.ok || !check.headers.get('server-timing')?.includes('page;desc="hit"')) {
            throw new Error(`Cache miss on ${path}`)
        }
    }

    const pages = [...paths]
    const failures: string[] = []
    for (let index = 0; index < pages.length; index += 2) {
        const results = await Promise.allSettled(pages.slice(index, index + 2).map(warm))
        for (const result of results) {
            if (result.status === 'rejected') failures.push(result.reason.message)
        }
    }
    if (failures.length) throw new Error(failures.join(', '))
    return pages.length
}
