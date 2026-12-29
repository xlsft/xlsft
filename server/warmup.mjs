import cluster from 'node:cluster'

// Start the built Nitro worker once, without the normal supervisor restarting it on exit.
cluster.setupPrimary({ exec: '.output/server/index.mjs' })
const worker = cluster.fork({ NUXT_CACHE_WARMUP_ONLY: 'true' })
const deadline = setTimeout(() => {
    console.error('[warmup] timed out after 90 seconds')
    worker.process.kill('SIGKILL')
}, 90_000)
worker.once('exit', (code) => {
    clearTimeout(deadline)
    process.exitCode = code ?? 1
})
