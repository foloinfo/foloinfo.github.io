import { watch } from "node:fs";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import {
  escapeHtml,
  layout,
  renderDateLabel,
  renderPostList,
  siteDescription,
} from "./template.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const contentDir = path.join(rootDir, "content");
const publicDir = path.join(rootDir, "public");
const srcDir = path.join(rootDir, "src");
const distDir = path.join(rootDir, "dist");

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

function parseFrontmatter(source) {
  const match = source.match(
    /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/,
  );
  if (!match) {
    return { data: {}, content: source };
  }

  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const colon = trimmed.indexOf(":");
    if (colon === -1) continue;

    const key = trimmed.slice(0, colon).trim();
    let value = trimmed.slice(colon + 1).trim();

    if (value.length >= 2) {
      const quote = value[0];
      if ((quote === "'" || quote === '"') && value.endsWith(quote)) {
        value = value.slice(1, -1);
        if (quote === "'") {
          value = value.replaceAll("''", "'");
        } else {
          value = value.replaceAll('\\"', '"').replaceAll("\\\\", "\\");
        }
      }
    }

    data[key] = value;
  }

  return { data, content: source.slice(match[0].length) };
}

function decodeEntities(text) {
  const entities = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    "#39": "'",
    "#x27": "'",
    nbsp: " ",
  };

  return text.replace(
    /&(amp|lt|gt|quot|#39|#x27|nbsp);/gi,
    (_, entity) => entities[entity.toLowerCase()] ?? `&${entity};`,
  );
}

function htmlToText(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstParagraph(html) {
  const match = html.match(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/i);
  return htmlToText(match ? match[1] : html);
}

async function loadCollection(dirName) {
  const dir = path.join(contentDir, dirName);
  const entries = await readdir(dir);
  const docs = [];

  for (const filename of entries) {
    if (!filename.endsWith(".md")) continue;

    const slug = filename.slice(0, -3);
    const source = await readFile(path.join(dir, filename), "utf8");
    const { data, content } = parseFrontmatter(source);

    docs.push({
      slug,
      data,
      html: marked.parse(content),
    });
  }

  return docs;
}

function parsePostDate(value, slug) {
  const date = new Date(value ?? "");
  if (Number.isNaN(date.getTime())) {
    throw new Error(
      `Invalid or missing date in content/post/${slug}.md (got: ${value})`,
    );
  }
  return date;
}

async function copyDirectory(sourceDir, destinationDir) {
  await mkdir(destinationDir, { recursive: true });

  const entries = await readdir(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".gitignore") continue;

    const source = path.join(sourceDir, entry.name);
    const destination = path.join(destinationDir, entry.name);

    if (entry.isDirectory()) {
      await copyDirectory(source, destination);
    } else if (entry.isFile()) {
      await copyFile(source, destination);
    }
  }
}

async function writeRoute(relativePath, html) {
  const fullPath = path.join(distDir, relativePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, html, "utf8");
}

export async function build() {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  const pageDocs = await loadCollection("page");
  const postDocs = await loadCollection("post");

  const posts = postDocs
    .map((doc) => {
      const date = parsePostDate(doc.data.date, doc.slug);
      return {
        slug: doc.slug,
        title: doc.data.title || doc.slug,
        date,
        dateIso: date.toISOString(),
        dateLabel: dateFormatter.format(date),
        html: doc.html,
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const homePage = pageDocs.find((page) => page.slug === "home");
  if (!homePage) {
    throw new Error("Missing content/page/home.md");
  }

  await writeRoute(
    "index.html",
    layout({
      title: "blog.folo.info",
      description: siteDescription,
      body: `${homePage.html}
${renderPostList(posts)}`,
    }),
  );

  await writeRoute(
    "posts/index.html",
    layout({
      title: "Posts | blog.folo.info",
      description: siteDescription,
      body: `<h1>Posts</h1>
${renderPostList(posts)}`,
    }),
  );

  for (const post of posts) {
    const firstBlock = extractFirstParagraph(post.html) || post.title;

    await writeRoute(
      `posts/${post.slug}/index.html`,
      layout({
        title: post.title,
        description: `${post.title} --- ${firstBlock}`,
        ogTitle: post.title,
        ogDescription: firstBlock,
        twitter: {
          card: "summary",
          creator: "@foloinfo",
        },
        body: `<h1>${escapeHtml(post.title)}</h1>
${renderDateLabel(post.dateIso, post.dateLabel)}
<article>
  <div>
    ${post.html}
  </div>
</article>`,
      }),
    );
  }

  for (const page of pageDocs) {
    if (page.slug === "home") continue;

    const title = page.data.title || page.slug;
    await writeRoute(
      `${page.slug}/index.html`,
      layout({
        title: `${title} | blog.folo.info`,
        description: extractFirstParagraph(page.html) || siteDescription,
        body: page.html,
      }),
    );
  }

  await writeRoute(
    "404.html",
    layout({
      title: "404 | blog.folo.info",
      description: siteDescription,
      body: `<h1>404</h1>
<p>Page not found. <a href="/">Return home</a>.</p>`,
    }),
  );

  await copyFile(
    path.join(srcDir, "styles.css"),
    path.join(distDir, "styles.css"),
  );
  await copyDirectory(publicDir, distDir);

  return {
    posts: posts.length,
    pages: pageDocs.length - 1,
  };
}

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

function startServer(port) {
  const server = createServer(async (request, response) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Method Not Allowed");
        return;
      }

      const requestUrl = new URL(
        request.url ?? "/",
        `http://localhost:${port}`,
      );

      let pathname;
      try {
        pathname = decodeURIComponent(requestUrl.pathname);
      } catch {
        response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Bad Request");
        return;
      }

      const safePath = path.resolve(
        distDir,
        pathname.replace(/^\/+/, ""),
      );
      if (safePath !== distDir && !safePath.startsWith(distDir + path.sep)) {
        response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Forbidden");
        return;
      }

      let filePath = safePath;
      let fileInfo = null;
      try {
        fileInfo = await stat(filePath);
      } catch {
        fileInfo = null;
      }

      if (fileInfo?.isDirectory()) {
        if (!pathname.endsWith("/")) {
          response.writeHead(301, {
            Location: `${pathname}/${requestUrl.search}`,
          });
          response.end();
          return;
        }
        filePath = path.join(filePath, "index.html");
      }

      let content;
      let status = 200;
      try {
        content = await readFile(filePath);
      } catch {
        status = 404;
        try {
          content = await readFile(path.join(distDir, "404.html"));
        } catch {
          content = Buffer.from("Not Found");
        }
      }

      const contentType =
        MIME_TYPES[path.extname(filePath).toLowerCase()] ??
        "application/octet-stream";

      response.writeHead(status, {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      if (request.method === "HEAD") {
        response.end();
      } else {
        response.end(content);
      }
    } catch (error) {
      console.error(error);
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Internal Server Error");
    }
  });

  server.listen(port, () => {
    console.log(`Dev server running at http://localhost:${port}`);
  });
}

function watchForChanges() {
  let timer;

  const scheduleRebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const result = await build();
        console.log(
          `[watch] rebuilt ${result.posts} posts and ${result.pages} pages`,
        );
      } catch (error) {
        console.error("[watch] build failed:", error.message);
      }
    }, 100);
  };

  watch(contentDir, { recursive: true }, scheduleRebuild);
  watch(publicDir, { recursive: true }, scheduleRebuild);
  watch(path.join(srcDir, "styles.css"), scheduleRebuild);

  console.log(
    "[watch] watching content/, public/ and src/styles.css (restart after editing JS files)",
  );
}

async function main() {
  const flags = new Set(process.argv.slice(2));
  const shouldServe = flags.has("--serve");
  const shouldWatch = flags.has("--watch");

  const result = await build();
  console.log(`Built ${result.posts} posts and ${result.pages} pages into dist/`);

  if (shouldWatch) {
    watchForChanges();
  }

  if (shouldServe) {
    const port = Number(process.env.PORT || 3000);
    startServer(port);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
