# Owned-content migration

This migration uses only material already present in the `hancyran.github.io`
repository. The source-of-truth inventory is
[`source-inventory.yaml`](./source-inventory.yaml). It records each owned source,
its destination, the five legacy publication URLs, every authorized local media
input, and each intentional omission.

## Result

- 1 profile, 5 publications with their original Markdown bodies, 2 education
  records, 4 experience records, 4 awards, 2 reviewer-service records, 1 invited
  talk, and 2 examination records are represented by the strict content contract.
- The custom domain remains `haoxiran.com` through `public/CNAME`.
- Every existing Jekyll publication address has a statically generated
  compatibility page whose canonical link is the matching Astro publication.
- Ten owned images are converted deterministically to AVIF, WebP, and PNG. The
  derived files remove source metadata and never replace the originals. The CV and
  locally stored publication PDF are copied byte-for-byte below `public/media`.
- There are no owned video inputs. The media tool supports H.264 MP4 and poster
  generation through an existing `ffmpeg` binary when a video is later added; no
  video tool is downloaded by this migration.

Run `npm run media:prepare` to create missing or stale derivatives. Run
`npm run media:prepare -- --check` for a read-only exact-byte check. Both commands
validate normalized paths, source containment, regular-file status, supported
formats, and nonempty alternative text.

## Source fidelity decisions

The LiDAR Diffusion post's frontmatter author list differs from its Markdown
`Authors` section in the current repository. Both are retained exactly in their
respective destinations; no external source was consulted to reconcile them.
Similarly, spelling and wording in publication bodies remain unchanged.

The old RPNet frontmatter references `/assets/posts/rpnet.jpg`, which is absent.
That broken reference is not invented or downloaded. Two existing, clearly named
RPNet result images are used instead and the decision is recorded in the inventory.
Unbound but usable owned images are still prepared and catalogued without being
attached to an unrelated record.
