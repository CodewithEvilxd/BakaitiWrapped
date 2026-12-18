// Cloudflare Pages edge script: picks the link-preview image for the visitor's region.
// WhatsApp, iMessage and social apps read og:image from the HTML without running the page's scripts,
// so the region has to be chosen here, from the country Cloudflare already knows for each request.
// It only touches the home page HTML (see public/_routes.json), never sees chat data, stores nothing,
// and on any error sends the page unchanged. Delete this folder to switch the feature off.
import { regionOfCountry } from '../public/js/region.js';

// Points og:image and twitter:image at img/og/<region>.png.
export function regionalHtml(html, region) {
  return html.replace(/(<meta (?:property="og:image"|name="twitter:image") content="[^"]*?\/img\/)og\.png"/g, `$1og/${region}.png"`);
}

export async function onRequest({ request, next }) {
  const res = await next();
  try {
    if (request.method !== 'GET' || !(res.headers.get('content-type') || '').includes('text/html') || res.status !== 200) return res;
    const cc = (request.cf && request.cf.country) || request.headers.get('cf-ipcountry') || '';
    const html = regionalHtml(await res.clone().text(), regionOfCountry(cc));
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.set('Vary', 'CF-IPCountry');
    return new Response(html, { status: res.status, headers });
  } catch {
    return res;
  }
}
