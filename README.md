# ZipScope

A small, offline tool for sending someone a working copy of a JavaScript or TypeScript project.

Say you leave `dist/` out of a ZIP to save space. One of your source files still imports `../dist/theme.js`. ZipScope spots that reference and lets you add just the missing file back.

[Download ZipScope.html](https://github.com/Ajel88/ZipScope/raw/refs/heads/main/ZipScope.html) and open it in Chrome or Edge. Everything runs in that one file.

[Try ZipScope in your browser](https://ajel88.github.io/ZipScope/). The size ring shows the share of bytes selected. Use Find a file to review individual entries across categories. All unflagged includes dependencies and local history, so review carefully before sharing.

Review selected opens a snapshot of the current file selection. Uncheck anything you want to leave out, close the dialog and reopen it to verify the final list.

## Try it with the sample project

The demo has a 2.9 MB bundle and a tiny theme script in the same folder. Click **Check local imports**, then **Include referenced build files**. Open **Build output** by clicking its size to see which file made the cut.

## Send a project

1. Choose the folder. The browser may call this an upload. ZipScope reads the files locally.
2. Click the size beside a group to search its files. Check the selection, especially if you keep source code in a folder called `build`, `out` or `vendor`.
3. Run **Check local imports**. Review the paths before restoring anything.
4. Download the ZIP. The optional setup note is separate so you can edit it before sending.

## What the checks miss

The privacy filter matches names and paths. It can miss a token inside source code or a private file with an ordinary name. It ignores `.gitignore` rules. Check the archive yourself before sharing it.

The import check looks for literal relative paths in JS and TS. It can pick up comments and miss aliases or computed imports. It reads up to 2,000 files, skips files over 1 MiB and stops at 20 MiB or 50 findings. It never runs your project.

The ZIP stores file contents without compression. Savings come from leaving files out. The preview excludes ZIP headers. Select up to 65,000 files and 512 MiB, subject to browser memory. Empty folders, permissions and symlink metadata aren't preserved. Extract into an empty directory.

## Development

Edit `core.js` for the file rules and ZIP writer, `ui.js` for browser interactions, and `template.html` for layout. Rebuild the standalone file before committing.

```sh
node build.js
node test.js
```

Tested with Node 24 and Python 3. The tests use Python's standard ZIP reader to verify the archive independently.

If a check misses an import, please open an issue with a small invented file tree, the import line and the expected result. Leave out client code and credentials.

## Privacy and deployment

Folder contents are read locally. A ZIP may contain sensitive data. Check the selection before you share it. The public app does not need a service API key. Never embed private tokens in the HTML or JavaScript. Use fictional examples for public issues. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) logs visitor IP addresses.
