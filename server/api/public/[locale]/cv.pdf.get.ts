export default defineCachedBinaryHandler(async (event) => {
    const docx = await useCvDocx(event).cached()
    const name = cvDownloadName(docx.headers.get('content-disposition'))
    setHeader(event, 'Content-Disposition', cvDisposition(name?.replace(/\.docx$/, '') ?? 'cv', 'pdf'))
    const pdf = await useLibreoffice().convert(Buffer.from(await docx.arrayBuffer()), 'pdf')
    setHeader(event, 'Content-Type', 'application/pdf')
    return pdf
}, {
    maxAge: useRuntimeConfig().cache.cv,
    getKey: (event) => `cv:pdf:${getRouterParam(event, 'locale') ?? 'unknown'}`,
})
