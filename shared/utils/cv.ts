export function cvIdentity(title: string): { role: string, user?: string } {
    const normalized = title.replace(/\s+/g, ' ').trim()
    const match = /^(.+?) +\/ +(.+)$/.exec(normalized)
    return { role: match?.[1] ?? normalized, user: match?.[2] }
}

export function cvFileStem(title: string): string {
    const { role, user } = cvIdentity(title)
    return (user ? `${user} - ${role}` : role)
        .replace(/[<>:"/\\|?*]|\p{Cc}/gu, ' ')
        .replace(/\s+/g, ' ').trim().replace(/^\.+|[. ]+$/g, '').trim() || 'cv'
}

export function cvDisposition(stem: string, format: 'pdf' | 'docx' | 'md'): string {
    const mode = format === 'pdf' ? 'inline' : 'attachment'
    const encoded = encodeURIComponent(stem).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    return `${mode}; filename="cv.${format}"; filename*=UTF-8''${encoded}.${format}`
}

export function cvDownloadName(disposition: string | null): string | undefined {
    const encoded = disposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
    if (!encoded) return
    try {
        return decodeURIComponent(encoded)
    } catch {
        return
    }
}
