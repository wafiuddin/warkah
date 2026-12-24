# Reading and discovery

The front page follows the reader’s English or Bahasa Melayu preference. Without a database, or when the chosen edition has no stories, it still renders the letter from the editors. A database error shows a warning. Selecting Suria or Purnama and adjusting the text size on a story sets first-party preference cookies. Shared URLs do not include these preferences.

## Editorial choices

The newest featured article leads the edition. The newest story takes its place when no story is featured. A cover image uses the alt text and credit stored with the published copy. Breaking news shows up to three marked stories. The latest list omits the lead and shows up to seven additional articles. Trending ranks up to five stories with a positive view count, ordered by total views and then by publication date. Equal dates are ordered by slug.

The article byline links to an author’s public profile and recent work. Reading time uses 220 words per minute, rounded up to a minimum of one minute. Dates use the Asia/Kuala_Lumpur time zone. The reading progress bar follows the article and excludes comments and related links. Use **Copy link** to share the configured site URL, or the current site origin when none is configured. If clipboard access fails, copy the selected URL from the **Article link** field. Related stories are the three most recent other articles in the same category and language.

## Search

Open [the search page](http://127.0.0.1:3000/search) on a local installation. A search uses a GET form so its URL can be bookmarked, shared or revisited without JavaScript. The JSON endpoint at `/api/search` accepts the same parameters.

| Parameter                   | Meaning                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `q`                         | A literal, case-insensitive substring in the title or article text, up to 160 characters |
| `category`, `tag`, `author` | Public slugs shown in the filters                                                        |
| `locale`                    | `en` or `ms`. Leaving this empty includes both languages.                                |
| `page`                      | Positive page number starting at 1. Results contain up to ten stories, newest first.     |

All selected filters must match. If a bookmarked filter says **Unavailable**, choose **All** for that filter and search again. For example, after running the development seed, `/search?q=ferryman&locale=en&tag=river` returns the published story. Search ignores repeated whitespace, strips formatting and matches characters such as `&` as they appear to a reader. It scans the current published copy and does not rank results by relevance. Translation links, related articles, search results, filter choices, author profiles, images, feeds and the sitemap all require a published story whose publication time has arrived.

## Indexing and syndication

Set `WARKAH_SITE_URL` to the public origin of the site, including the scheme and any nonstandard port. It defaults to `http://127.0.0.1:3000`. Deploy the publication at the root of that origin. Canonical links, social previews and XML links use this configured origin.

- `/articles/<slug>` includes the body, author, date, canonical URL and Open Graph metadata in the server response. Set a description and cover for social previews. Without a description, the preview uses the beginning of the article.
- To link translations, set each story’s translation slug to its counterpart. The language link and alternate metadata appear only when the linked article is public and in the other language.
- `/rss.xml` lists the latest 20 stories across both languages. Use `/rss.xml?locale=ms` or `/rss.xml?locale=en` for one edition.
- `/robots.txt` points to `/sitemap.xml`, which contains the homepage and public article and author URLs. Search pages request no indexing. The sitemap currently uses a single document.

## Verification

Run `npm run check` to build and test the server. Install Chromium and WebKit with `npx --no-install playwright install chromium webkit`. With PostgreSQL running, run `npm run test:studio`. The publication suite inserts temporary stories in the disposable test database. It checks private and future content, multilingual links, HTML without JavaScript, cover credits, RSS, the sitemap, search filters, pagination and keyboard reading at 320 pixels. The database-free `npm run test:e2e` run also covers invalid searches and unavailable links.

### Production budgets

The quality tests exercise the production build using a published 40-paragraph article, a studio upload and a fresh editor session. They measure the JavaScript files requested by the browser up to the first interactive controls, then the additional files requested when the visual editor opens. Each distinct file is compressed with gzip independently so results are comparable even on a local server without compression. Playwright attaches the size measurements to the test result.

| Resource                                                |              Maximum test size |
| ------------------------------------------------------- | -----------------------------: |
| Server-rendered article HTML                            |                    64 KiB gzip |
| Article JavaScript                                      |                   160 KiB gzip |
| Initial studio JavaScript in HTML mode                  |                   180 KiB gzip |
| Additional JavaScript on first use of the visual editor |                   180 KiB gzip |
| WebP cover from the test’s 3072 × 1536 JPEG             | 128 KiB and 2048 × 1024 pixels |

The test also checks that the ProseMirror editor code loads only after the editor chooses visual mode. The cover measurement uses a synthetic image and checks the resize pipeline. Real photographs vary in size. These budgets cover the resources listed, excluding stylesheets, fonts and latency.

For both English and Bahasa Melayu, the suite uses a 320-pixel viewport to check the layout a 640-pixel window would have at 200% zoom. It tests keyboard focus, larger text and reduced motion. In Suria and Purnama it compares computed text and background colours for the body, headline, date and category against a minimum contrast ratio of 4.5 to 1. A full accessibility audit would also need to cover the remaining controls and user journeys.
