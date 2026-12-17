## Learned User Preferences

- **HARD RULE — prefer open-source / local tools over paid cloud MCP.** Examples the user named: Playwright MCP (or local Playwright) for browser/UI work; Crawl4AI for crawl/scrape/research. Do not default to credit-metered cloud services (Firecrawl cloud MCP, Composio Instant wallet scrapers, etc.) when an OSS path exists.
- **HARD RULE — always Crawl4AI, never Firecrawl cloud/MCP.** Even when Firecrawl tools appear in the tool list, do not call them for search, scrape, images, or research. Crawl4AI is the default crawler (Apache-2.0, local Playwright, no credit meter): https://github.com/unclecode/crawl4ai. Setup: `python3 -m playwright install chromium`, then `from crawl4ai import AsyncWebCrawler`. User has repeated this after agents forgot it.
- Other open-source crawl/extract options **only if Crawl4AI cannot run**: Crawlee (https://github.com/apify/crawlee), Scrapy (https://github.com/scrapy/scrapy), trafilatura (https://github.com/adbar/trafilatura), or self-hosted Firecrawl without the cloud credit cap (https://github.com/firecrawl/firecrawl). Cloud Firecrawl MCP remains disallowed.
- Browser/UI checks: prefer Playwright MCP or local Playwright / computerUse over proprietary browser cloud tools.
- **Skip Mobbin** (paid). For UI/UX screen references use open-source alternatives: [Monet.Design](https://github.com/monet-design/monet-registry) (OSS Mobbin-style component registry), [Sqrap](https://github.com/jaequery/sqrap) (MIT web screen gallery), [Screen Commons](https://github.com/lmdevv/screen-commons) (Apache-2.0 self-hostable flows), [Native Index](https://github.com/r69shabh/native-index) (MIT Android screens). Design-system skills: [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).

## Learned Workspace Facts

- For gymApp exercise demo images, prefer the public-domain free-exercise-db dataset (https://github.com/yuhonas/free-exercise-db) over scraping fitness apps.
