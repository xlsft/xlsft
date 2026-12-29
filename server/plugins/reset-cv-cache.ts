import cluster from 'node:cluster'
import fsDriver from 'unstorage/drivers/fs'

export default defineNitroPlugin(async () => {
    const { redis, cache } = useRuntimeConfig()
    if (cache.warmupOnly) return
    if (import.meta.dev && redis.url) return
    if (!import.meta.dev && !redis.url) {
        useStorage().mount('cache:binary:cv', fsDriver({ base: './.data/cv' }))
    }
    if (!import.meta.dev && cluster.worker?.id !== 1) return
    const storage = useStorage('cache:binary:cv')
    try {
        const keys = await storage.getKeys()
        await Promise.all(keys.map(key => storage.removeItem(key)))
    } catch (error) {
        console.warn('[warmup] CV cache reset failed', error)
    }
})
