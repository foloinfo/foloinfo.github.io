const GA_ID = "G-CPXMG3ZDCC";
const OG_IMAGE = "https://blog.folo.info/git.png";

export const siteDescription =
  "blog @foloinfo - a blog about web development, programming, and other things";

export function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function layout({
  title,
  description = siteDescription,
  body,
  ogTitle = title,
  ogDescription = description,
  ogImage = OG_IMAGE,
  twitter = null,
}) {
  const meta = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(ogDescription)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
  ];

  if (twitter) {
    meta.push(
      `<meta name="twitter:card" content="${escapeHtml(twitter.card ?? "summary")}" />`,
    );
    if (twitter.creator) {
      meta.push(
        `<meta name="twitter:creator" content="${escapeHtml(twitter.creator)}" />`,
      );
    }
  }

  return `<!DOCTYPE html>
<html lang="en" prefix="og: http://ogp.me/ns#">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    ${meta.join("\n    ")}
    <link rel="icon" href="/favicon.ico" />
    <link rel="stylesheet" href="/styles.css" />
    <script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${GA_ID}');
    </script>
  </head>
  <body>
    <div style="margin: 5vw">
      <header>
        <a href="/">Home</a>
        |
        <a href="/posts/">Posts</a>
      </header>
      <main>
        <div style="display: flex; justify-content: center">
          <div style="max-width: 800px; width: -webkit-fill-available">
            ${body}
          </div>
        </div>
      </main>
    </div>
  </body>
</html>
`;
}

export function renderDateLabel(datetime, label) {
  return `<div style="text-align: right; color: #454545; font-size: 0.9rem; margin-right: 0.5rem;">
  <time datetime="${escapeHtml(datetime)}">${escapeHtml(label)}</time>
</div>`;
}

export function renderPostList(posts) {
  const items = posts
    .map(
      (post) => `<div style="margin-bottom: 1rem;">
  <a href="/posts/${encodeURIComponent(post.slug)}/" style="font-size: 1.2rem; font-weight: bold;">
    ${escapeHtml(post.title)}
  </a>
  ${renderDateLabel(post.dateIso, post.dateLabel)}
</div>`,
    )
    .join("\n");

  return `<div>
${items}
</div>`;
}
