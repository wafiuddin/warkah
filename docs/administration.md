# Running the publication

Open `/admin` after signing in. Editors and administrators can see the overview, arrange stories, edit library details and moderate comments. Administrators also manage sections, people, settings and activity. Server routes check access on each request.

## Launch a new edition

1. Go to **Settings** to set the name on the masthead and RSS channel, update the description and decide whether to allow registration. Registration starts open. Reload the page to refresh the masthead after a name change.
2. In **Sections**, create a category and any tags. Use short lowercase slugs such as `field-notes`. Renaming changes the display label and preserves the slug so existing search URLs still work.
3. Have contributors register at `/account`. Verify identities separately before granting a staff role in **Users**. See [Accounts and permissions](accounts.md).
4. Create or review a story in the [studio](editorial.md). Use **Images** to adjust the library's default description and credit for reuse. Existing article copies keep the text chosen when the image was inserted.
5. In **Stories**, select the article and its category, tags and homepage placement. Saving a placement changes the current public edition immediately for a live story. A draft stays private. See [Reading and discovery](reading.md) for lead story selection and ordering.

## Discussion and saved stories

Members can save stories, like them, post plain-text comments of up to 1,500 characters and report another member's comment. The article shows up to 100 visible comments, newest first. A like or bookmark belongs to one account and one article. Repeating a request to like the same article adds no extra vote. Saved stories appear at `/saved` while the articles are public.

**Comments** lists up to 200 recent comments with reports first. A new comment is visible immediately. A report hides it from the public while staff review it. Choose **Remove** to keep the comment out of the discussion or **Restore** to make it visible. Removal retains the text for review. Withdrawing an article hides its discussion and bookmarks. They return with the same article if it is republished.

## Understand the numbers

Each time the public article component mounts, it sends one view request. The server counts accepted requests for visible stories only. Reloads and repeat readers count again. JavaScript-free visits, blocked requests and requests over the rate limit are missed. Automated requests can count. Use the numbers as a reading activity indicator. They cannot identify or count unique people.

The server increments the per-story total and the daily count in a single transaction. The daily table stores a date, article ID and count, without visitor identifiers. A chart shows the top five live stories by lifetime views and a table lists all live stories. The seven-day chart and table cover today and the preceding six calendar days in Malaysia, including zeroes. Withdrawing a story removes its contribution from both reports. Publishing it again restores the accumulated counts. The studio shows the total for the article across revisions. The homepage ranks trending stories by lifetime views within each edition.

**Activity** shows administrators the 100 most recent recorded actions, including role changes, editorial decisions, media updates and moderation. Times are displayed in Malaysia time. The log is stored with the site data. It has no automatic retention policy. Protect database backups and restrict access to staff who need it.
