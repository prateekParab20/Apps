## Learned User Preferences

- **HARD RULE — always Crawl4AI, never Firecrawl cloud/MCP.** Even when Firecrawl tools appear in the tool list, do not call them for search, scrape, images, or research. Crawl4AI is the default crawler (Apache-2.0, local Playwright, no credit meter): https://github.com/unclecode/crawl4ai. Setup: `python3 -m playwright install chromium`, then `from crawl4ai import AsyncWebCrawler`. User has repeated this after agents forgot it.
- Other open-source crawl/extract options **only if Crawl4AI cannot run**: Crawlee (https://github.com/apify/crawlee), Scrapy (https://github.com/scrapy/scrapy), trafilatura (https://github.com/adbar/trafilatura), or self-hosted Firecrawl without the cloud credit cap (https://github.com/firecrawl/firecrawl). Cloud Firecrawl MCP remains disallowed.

## Learned Workspace Facts

- For gymApp exercise demo images, prefer the public-domain free-exercise-db dataset (https://github.com/yuhonas/free-exercise-db) over scraping fitness apps.
