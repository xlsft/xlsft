import { expect, it } from 'vitest'
import { warmPages } from '../server/lib/warmup'

const projects = [{ loc: '/en/projects/flow' }, { loc: '/ru/projects/flow' }]
const html = '<h1>CV</h1><script id="__NUXT_DATA__"></script>'

it('checks the cached copy of each public page in both languages', async () => {
    const seen = new Map<string, number>()
    const count = await warmPages(async path => {
        if (path === '/api/sitemap') return Response.json([...projects, ...projects])
        const hits = seen.get(path) ?? 0
        seen.set(path, hits + 1)
        return new Response(html, { headers: { 'server-timing': hits ? 'page;desc="hit"' : 'page;desc="miss"' } })
    }, ['ru', 'en'])
    expect(count).toBe(8)
    for (const locale of ['ru', 'en']) {
        for (const suffix of ['', '/projects/flow', '/legal/privacy', '/legal/processing']) {
            expect(seen.get(`/${locale}${suffix}`)).toBe(2)
        }
    }
})

it('rejects empty and unexpected sitemap entries before following them', async () => {
    for (const entries of [[], [{ loc: '/api/admin' }], [{ loc: '/ru/projects/../private' }]]) {
        await expect(warmPages(async path => {
            expect(path).toBe('/api/sitemap')
            return Response.json(entries)
        }, ['ru'])).rejects.toThrow(/Missing projects|Unexpected sitemap path/)
    }
})

it('fails if the SSR payload or cache hit is missing', async () => {
    for (const body of ['<h1>Not hydrated</h1>', html]) {
        await expect(warmPages(async path => path === '/api/sitemap'
            ? Response.json(projects)
            : new Response(body, { headers: { 'server-timing': 'page;desc="stale"' } }), ['en']))
            .rejects.toThrow(body === html ? 'Cache miss' : 'Invalid page')
    }
})
