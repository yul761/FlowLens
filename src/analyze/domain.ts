import { getDomain } from "tldts";

export function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function etld1(hostname: string): string {
  if (!hostname) {
    return "";
  }
  return getDomain(hostname) ?? hostname;
}

export function isThirdParty(pageUrl: string, reqUrl: string): boolean {
  const pageHost = hostnameFromUrl(pageUrl);
  const reqHost = hostnameFromUrl(reqUrl);
  if (!pageHost || !reqHost) {
    return false;
  }

  return etld1(pageHost) !== etld1(reqHost);
}
