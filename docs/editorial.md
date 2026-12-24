# Writing and publishing in Warkah

Sign in at `/account` with a writer, editor or administrator account. For a new installation the owner can sign in at `/studio` using the configured studio password. The owner can assign staff roles at `/admin`. Role changes end existing sessions, so sign in again after a promotion.

## Write an article

1. Choose **New article**, enter a title, check the suggested slug and select English or Bahasa Melayu. Slugs are unique across both languages and use lowercase letters, numbers and single hyphens.
2. Write in **HTML source** or select **Visual editor**. The server sanitizes markup before visual editing, preview and storage. Opening visual mode preserves your source. Making a visual edit lets Tiptap normalize the markup. Keep advanced markup in source mode when the editor asks you to. The visual editor pastes plain text.
3. Use the toolbar for headings, emphasis, quotes, lists, code blocks and tables. In visual mode select a table cell to add a row or column or remove the table. **Link** inserts an HTTPS link. **Media card** puts an HTTPS link in a callout that opens the media at its source. Arbitrary scripts, inline event handlers and embedded frames are removed.
4. Choose **Insert image**. Upload a JPEG, PNG or WebP of at most 5 MiB and 25 megapixels, or choose an existing library image. Add alternative text, a caption and a credit. New uploads keep the description and credit in the library. The caption stays with the article. The server converts uploads to WebP. HTML authors can also reference HTTPS images hosted elsewhere. Readers fetch those images from the external host.
5. Expand **Cover and search details**. Choose an uploaded image from the library and check its description and credit. Supply a search description of up to 300 characters. For a bilingual pair, enter the other article's slug in **Translation URL segment** on each article.
6. Select **Preview** to read a sanitized rendering. Select **Edit HTML** to return to the source. Choose **Save draft** to store a private revision. The source and its sanitized result must each fit within 100,000 characters. A story can reference up to 60 distinct uploads including its cover. Submission and publication require visible text or an image in the body.

## Recover and compare revisions

The studio attempts to autosave eligible edits after 3.5 seconds of inactivity when the title, slug and body are present. An autosave only saves a draft. Check the save message before closing the tab. Reopen the story from the article list after a refresh. The listed view count belongs to the article, across its revisions.

If saving fails, the studio keeps one recovery copy for this account in the current tab's session storage, when browser storage is available. Sign in again if necessary and choose **Recover unsaved changes** in that tab. Save again after fixing the error. Saving the recovered draft or signing out of the studio clears the copy. A failed save on another article can replace it. Closing the tab may lose it.

Concurrent changes return a conflict. Use **Copy to a new draft** to preserve your edits with a separate slug. Refresh the list and open the current revision to reconcile the differences. The **History** list shows authors, decisions, notes and timestamps. Restore a prior revision to make a new draft. Restoring preserves the current public version. Articles created before version history was introduced receive an imported baseline on their first editorial change.

## Review and release

- Writers can see and change their own work. Choose **Submit for review** to hand the draft to an editor. Submitted and approved revisions are locked for the writer until an editor returns or publishes them.
- Editors and administrators can review all stories. Choose **Refresh list** to fetch recent submissions. The open story updates if there are no unsaved edits. A version conflict lets you keep local edits in a new draft. Use **Review note** and **Request changes** to return it, or **Approve** to accept it. Editing the working copy creates a new draft that can be submitted again.
- After approval, choose **Publish** or enter a future **Publication time** in the displayed local time zone and choose **Schedule**. The server stores an absolute timestamp. A scheduled update must retain the live slug. Use **Cancel schedule** before editing a queued revision.
- Editors and administrators can also publish drafts directly. **Update publication** replaces the public copy immediately. **Unpublish** removes the public copy even when an image is missing. A pending revision remains in history for restoration.

While a replacement is in review or scheduled, readers still see the existing published version. Scheduled publication runs on server startup and every 30 seconds in batches of 50. The site must be running for the job to execute. Overdue work resumes after a restart. Each worker locks eligible articles and only the latest scheduled revision can take effect. An imported or legacy article with only a scheduled status stays private until an editor cancels the old schedule and actively submits, approves and schedules it again.

## Verify the workflow

After configuring PostgreSQL and installing Chromium and WebKit, run `npm run build` and `npm run test:studio`. The suite uses disposable databases and temporary uploads. It exercises writer isolation, editorial handoff, concurrent decisions, scheduled updates, overdue jobs after a restart, restore and recovery from a failed save. The database role running the suite needs permission to create disposable databases.
