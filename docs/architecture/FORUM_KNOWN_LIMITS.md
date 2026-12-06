# Forum: known limits

Deliberate simplifications accepted with forum package PR #349. Each one is a
later task, not a defect to patch in place.

## File downloads

- A download count means a short-lived link was issued. It does not confirm
  that the file was transferred.
- The counter leaves out the file owner (Media's owner, not the post author).
- The list of downloaders returns the newest 200 members; `total` counts all.
  Pagination is needed when a file passes that.
- Records stay when a file leaves a post. They are not readable until the same
  file is in the post again.

## Thanks

- `ForumPost.thanks` returns every member who thanked the post. Before posts
  collect large numbers of thanks it needs a count, a short preview and a
  paged list.
