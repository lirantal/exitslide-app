import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

const appOrigin = 'https://app.exitslide.top'
export const socialWidth = 1200
export const socialHeight = 630

export const getSocialOrigin: () => Promise<string> = createServerFn({ method: 'GET' }).handler(() => {
  const url = new URL(getRequest().url)
  return import.meta.env.MODE === 'pr-preview' && url.protocol === 'https:' ? url.origin : appOrigin
})

export function socialMetadata(title: string, description: string, image: string, alt: string) {
  return [
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: 'ExitSlide' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:image', content: image },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: String(socialWidth) },
    { property: 'og:image:height', content: String(socialHeight) },
    { property: 'og:image:alt', content: alt },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}
