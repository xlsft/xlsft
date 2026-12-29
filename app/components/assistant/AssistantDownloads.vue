<script setup lang="ts">
    import { ASSISTANT_FORMATS, useAssistantStore } from '~/stores/assistant'

    type CvFile = typeof ASSISTANT_FORMATS[number] & { to: string }

    const props = defineProps<{
        input?: unknown
        output?: unknown
        loading?: boolean
        status?: string
    }>()

    const { t, locale } = useI18n()
    const assistantStore = useAssistantStore()

    const sheet = 'absolute inset-0 origin-top-left border border-default bg-white transition-transform duration-200 ease-out motion-reduce:transition-none'

    const state = ref<{ preview?: string, unavailable?: string, failed?: string }>({})

    async function download(file: CvFile): Promise<void> {
        if (assistantStore.downloads[file.to]) return
        assistantStore.downloads[file.to] = true
        state.value.failed = undefined
        const started = performance.now()
        try {
            const response = await fetch(file.to)
            if (!response.ok) throw new Error(response.statusText)
            const url = URL.createObjectURL(await response.blob())
            const link = document.createElement('a')
            link.href = url
            link.download = cvDownloadName(response.headers.get('content-disposition')) ?? `cv.${file.format}`
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 60_000)
        } catch {
            state.value.failed = file.label
        } finally {
            // A cache hit can finish before the second click of a double-click.
            setTimeout(() => { delete assistantStore.downloads[file.to] }, Math.max(0, 600 - (performance.now() - started)))
        }
    }

    const result = computed<{ locale?: string } | undefined>(() => props.loading ? undefined : assistantStore.parse<{ locale?: string }>(props.output))
    const preview = computed<string>(() => `/api/public/${result.value?.locale ?? locale.value}/cv.png`)
    const files = computed<CvFile[]>(() => ASSISTANT_FORMATS.map((file) => ({ ...file, to: `/api/public/${result.value?.locale ?? locale.value}/cv.${file.format}` })))
</script>

<template>
    <AssistantShell class="@container" :command="`\0ols \0scv/`" :loading="props.loading" :status="props.status">
        <div v-if="result" class="flex w-full min-w-0 gap-2 @sm:gap-4">
            <a
                :href="files[0]?.to"
                target="_blank"
                :aria-label="t('ai.blocks.cv_open')"
                :title="t('ai.blocks.cv_open')"
                class="group/deck relative w-5/9 min-w-0 max-w-44 overflow-clip @xs:w-1/2 border-b hover:opacity-100! focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
                <span class="absolute inset-x-0 top-2 mr-4 ml-1 aspect-a4 @xs:mr-8">
                    <span aria-hidden="true" :class="sheet" class="translate-x-3 translate-y-1 rotate-3 @xs:translate-x-6 @xs:rotate-6 motion-safe:group-hover/deck:translate-y-0"/>
                    <span aria-hidden="true" :class="sheet" class="translate-x-1.5 translate-y-0.5 rotate-2 @xs:translate-x-3 @xs:rotate-3 motion-safe:group-hover/deck:translate-y-0"/>
                    <span :class="sheet" class="grid place-items-center group-hover/deck:border-primary motion-safe:group-hover/deck:-translate-y-1">
                        <NuxtIcon v-if="state.unavailable === preview" name="mingcute:pdf-line" class="size-8 text-black"/>
                        <template v-else>
                            <span v-if="state.preview !== preview" class="absolute inset-0 animate-skeleton bg-elevated motion-reduce:animate-none"/>
                            <img :key="preview" :src="preview" alt="" class="absolute inset-0 size-full object-contain" @load="state.preview = preview" @error="state.unavailable = preview">
                        </template>
                    </span>
                </span>
            </a>
            <div class="fetch-rows grid min-w-28 flex-1 grid-cols-fetch-sm gap-x-ch">
                <button
                    v-for="file in files"
                    :key="file.to"
                    type="button"
                    :disabled="assistantStore.downloads[file.to]"
                    :aria-busy="assistantStore.downloads[file.to]"
                    :aria-label="t('ai.blocks.cv_download', { format: file.label })"
                    class="group/file col-span-full grid min-h-8 grid-cols-subgrid items-center text-left hover:opacity-100! focus-visible:outline-1 focus-visible:outline-current pointer-coarse:min-h-11"
                    @click="download(file)"
                >
                    <NuxtIcon :name="file.icon" class="size-3.5"/>
                    <span>cv.{{ file.format }}</span>
                    <span class="flex items-center gap-ch text-comment group-hover/file:text-inherit group-focus-visible/file:text-inherit group-disabled/file:text-inherit">
                        <span v-if="assistantStore.downloads[file.to]" class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"/>
                        <NuxtIcon v-else name="mingcute:download-2-line" class="size-3.5"/>
                        <span class="hidden @sm:inline">{{ t('ai.blocks.download') }}</span>
                    </span>
                </button>
            </div>
        </div>
        <span v-if="state.failed" role="alert" class="text-error">{{ t('ai.blocks.cv_error', { format: state.failed }) }}</span>
    </AssistantShell>
</template>
