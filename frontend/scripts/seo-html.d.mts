interface PageMetadata {
  title: string;
  description: string;
  url: string;
  image?: string | { url: string; width?: number; height?: number; type?: string };
  noindex?: boolean;
  lang?: string;
  ogLocale?: string;
}
export function escapeHtml(text: string): string;
export function setPageHead(html: string, options: PageMetadata): string;
export function addToHead(html: string, block: string): string;
export function jsonLdTag(data: unknown): string;
export function replaceRootSeo(html: string, seoBody: string): string;
export function ownEntryPage(html: string, body: string, options: {head: string; foot?: string}): string;
export function linkToPages(html: string, isPage: (path: string) => boolean): string;
export function addExamplesToSitemap(xml: string, ids: string[]): { xml: string; added: number };
export function withSlash(url: string): string;
