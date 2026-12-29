type Environment = {
  ASSETS: { fetch(request: Request): Promise<Response> }
}

export default {
  async fetch(request: Request, env: Environment): Promise<Response> {
    const url = new URL(request.url)
    if (url.hostname === 'www.exitslide.top') {
      url.protocol = 'https:'
      url.hostname = 'exitslide.top'
      url.port = ''
      return Response.redirect(url, 308)
    }

    const response = await env.ASSETS.fetch(request)
    if (import.meta.env.MODE === 'pr-preview' && response.headers.get('Content-Type')?.includes('text/html')) {
      return new HTMLRewriter().on('meta[property="og:image"]', {
        element(element) { element.setAttribute('content', new URL('/social-website.png', url.origin).href) },
      }).transform(response)
    }
    return response
  },
}
