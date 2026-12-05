/**
 * Builds a tiny, cookie-free analytics beacon injected into served HTML pages.
 * Uses navigator.sendBeacon (with fetch keepalive fallback) to POST to /api/track.
 */
export function buildTrackingSnippet(slug: string): string {
  const safeSlug = JSON.stringify(slug);
  return `<script data-cloudnest-analytics="1">(function(){try{var d=JSON.stringify({slug:${safeSlug},path:location.pathname,referrer:document.referrer||"",screenWidth:window.innerWidth||0});if(navigator.sendBeacon){navigator.sendBeacon("/api/track",new Blob([d],{type:"application/json"}));}else{fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},body:d,keepalive:true});}}catch(e){}})();</script>`;
}

/** Injects the CloudNest privacy-friendly analytics snippet cleanly before </body> (once). */
export function injectTrackingScript(html: string, slug: string): string {
  if (html.includes('data-cloudnest-analytics="1"')) {
    return html;
  }
  const snippet = buildTrackingSnippet(slug);
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${snippet}</body>`);
  }
  return `${html}${snippet}`;
}
