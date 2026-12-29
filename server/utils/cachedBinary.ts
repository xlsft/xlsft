import type { EventHandler, EventHandlerRequest, H3Event } from 'h3'

interface CachedPayload { body: unknown, contentType: string, disposition?: string }
type Entry = CachedPayload & { expiresAt: number }
type Serialized = Omit<Entry, 'body'> & { base64: string }

// горячий кэш воркера + дедупликация параллельных промахов
const memory = ((globalThis as any).__binaryCache ??= new Map<string, Entry>()) as Map<string, Entry>
const inflight = ((globalThis as any).__binaryInflight ??= new Map<string, Promise<CachedPayload>>()) as Map<string, Promise<CachedPayload>>

const toBase64 = async (body: any): Promise<string> => {
    if (typeof body === 'string') return Buffer.from(body, 'utf8').toString('base64')
    if (body instanceof Blob) return Buffer.from(await body.arrayBuffer()).toString('base64')
    return Buffer.from(body).toString('base64')
}

/**
 * Кэш для бинарных ответов (docx, png) со сроком хранения maxAge.
 * nitro defineCachedEventHandler JSON-сериализует тело и ломает Blob/Buffer,
 * поэтому тела храним в base64 через useStorage: при настроенном REDIS_URL
 * кэш общий для всех воркеров и переживает рестарты, для IPX также предусмотрено дисковое хранилище.
 * Поверх — быстрый Map на воркер и дедупликация параллельных рендеров.
 */
export const defineCachedBinaryHandler = (
    handler: (event: H3Event) => Promise<unknown>,
    options: {
        maxAge: number,
        getKey: (event: H3Event) => string
    }
): EventHandler<EventHandlerRequest, Promise<unknown>> => defineEventHandler(async (event) => {
    const key = options.getKey(event)
    const now = Date.now()

    function respond(payload: CachedPayload): unknown {
        setHeader(event, 'Content-Type', payload.contentType)
        if (payload.disposition) setHeader(event, 'Content-Disposition', payload.disposition)
        return payload.body
    }

    const hit = memory.get(key)
    if (hit && hit.expiresAt > now) return respond(hit)

    async function load(): Promise<CachedPayload> {
        const storage = useStorage('cache:binary')
        const stored = await storage.getItem<Serialized>(key).catch(() => undefined)
        let entry: Entry
        if (stored && stored.expiresAt > Date.now()) {
            entry = { body: Buffer.from(stored.base64, 'base64'), contentType: stored.contentType, disposition: stored.disposition, expiresAt: stored.expiresAt }
        } else {
            const body = await handler(event)
            const contentType = String(getResponseHeader(event, 'content-type') ?? 'application/octet-stream')
            const disposition = getResponseHeader(event, 'content-disposition')?.toString()
            const expiresAt = Date.now() + options.maxAge * 1000
            entry = { body, contentType, disposition, expiresAt }
            await storage.setItem(key, {
                base64: await toBase64(body), contentType, disposition, expiresAt
            } satisfies Serialized, { ttl: options.maxAge }).catch(() => undefined)
        }

        memory.delete(key)
        if (memory.size >= 500) memory.delete(memory.keys().next().value!)
        memory.set(key, entry)
        return entry
    }

    const pending = inflight.get(key) ?? load().finally(() => inflight.delete(key))
    inflight.set(key, pending)
    return respond(await pending)
})
