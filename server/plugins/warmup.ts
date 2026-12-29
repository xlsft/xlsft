import cluster from 'node:cluster'
import { groq } from '@crumbleerp/clarity'
import { imagePaths, type ImageCatalog } from '../lib/images'
import { warmPages } from '../lib/warmup'

export default defineNitroPlugin((app) => {
    // Only one worker has to populate the container's shared cache.
    if (import.meta.dev || cluster.worker?.id !== 1) return
    const { cache, ipx, public: { locales } } = useRuntimeConfig()

    async function start(): Promise<void> {
        const count = await warmPages(path => app.localFetch(path, { signal: AbortSignal.timeout(10_000) }), locales)
        process.stdout.write(`[warmup] pages ready ${count}\n`)
    }

    async function images(): Promise<void> {
        const catalog = await useClarity().fetch<ImageCatalog>(groq`{
            "profile": *[_type == "summary"][0].image.asset->url,
            "companies": *[_type == "experience"]{ "dark": logo.dark.asset->url, "light": logo.light.asset->url },
            "projects": *[_type == "project"]{
                "logo": { "dark": logo.dark.asset->url, "light": logo.light.asset->url },
                "thumbnailVideo": thumbnailVideo.asset->url,
                "banner": { "dark": thumbnail.dark.asset->url, "light": thumbnail.light.asset->url },
                "images": ${galleryProjection}
            }
        }`)
        const paths = imagePaths(catalog, ipx.domains)
        let failed = 0
        // Keep only one Sharp job running alongside normal requests.
        for (const path of paths) {
            try {
                const response = await app.localFetch(path)
                await response.body?.cancel()
                if (!response.ok) throw new Error(`IPX returned ${response.status}`)
            } catch (error) {
                failed++
                console.warn('[warmup] image failed', path, error)
            }
        }
        process.stdout.write(`[warmup] images ready ${paths.size - failed} of ${paths.size}\n`)
    }

    async function documents(): Promise<void> {
        for (const locale of locales) {
            for (const format of ['docx', 'png', 'pdf', 'md']) {
                const path = `/api/public/${locale}/cv.${format}`
                try {
                    const response = await app.localFetch(path)
                    await response.body?.cancel()
                    if (!response.ok) throw new Error(`CV returned ${response.status}`)
                } catch (error) {
                    console.warn('[warmup] document failed', path, error)
                }
            }
        }
    }

    setImmediate(() => {
        if (cache.warmupOnly) {
            void start().then(() => process.exit(0), error => {
                console.error('[warmup] preflight failed', error)
                process.exit(1)
            })
            return
        }
        if (cache.cv) void documents()
        if (cache.pages) start().catch(error => console.warn('[warmup] pages failed', error))
        if (cache.ipx) images().catch(error => console.warn('[warmup] image catalog unavailable', error))
    })
})
