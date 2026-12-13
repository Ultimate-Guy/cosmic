// Launch links are explicit URL requests, never omnibox search phrases.
export function parseLaunchDestination(value) {
  if (typeof value !== 'string' || !/^https?:\/\/[^/?#\s]/i.test(value) ||
      /[\\\u0000-\u001f\u007f]|%(?![\da-f]{2})/i.test(value)) return null;
  try {
    const url=new URL(value);
    // Reject even empty URL userinfo (https://@host/).
    const authority=value.slice(value.indexOf('://')+3).split(/[/?#]/,1)[0];
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || authority.includes('@')) return null;
    return url.href;
  } catch { return null; }
}

export function readLaunchRequest(page) {
  const params=new URL(page).searchParams;
  if (!params.has('url')) return {present:false,destination:null};
  const values=params.getAll('url');
  return {present:true,destination:values.length===1 ? parseLaunchDestination(values[0]) : null};
}
