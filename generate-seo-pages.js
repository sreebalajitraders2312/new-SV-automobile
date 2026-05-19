const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = __dirname;
const SITE_URL = process.env.SITE_URL || "https://new-sv-auto-test.web.app";
const INDEX_FILE = path.join(ROOT, "index.html");

const categorySlugOverrides = {
  automobile: {},
  industrial: {
    "Hydraulic Parts": "hydraulic-hoses"
  }
};

const productSlugOverrides = {
  automobile: {},
  industrial: {
    Bearings: {
      "Deep Groove Bearing": "skf-6205"
    }
  }
};

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function categorySlug(mode, category) {
  return categorySlugOverrides[mode]?.[category] || slugify(category);
}

function productSlug(mode, category, product) {
  return productSlugOverrides[mode]?.[category]?.[product.name] || slugify(product.name);
}

function categoryUrl(mode, category) {
  return `/${mode}/${categorySlug(mode, category)}/`;
}

function productUrl(mode, category, product) {
  return `${categoryUrl(mode, category)}${productSlug(mode, category, product)}/`;
}

function absoluteUrl(urlPath) {
  return SITE_URL.replace(/\/$/, "") + urlPath;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function readSiteModes(html) {
  const match = html.match(/const siteModes = ([\s\S]*?);\s*let currentProduct = null;/);
  if (!match) throw new Error("Could not find siteModes in index.html");
  return vm.runInNewContext(`(${match[1]})`, {}, { timeout: 1000 });
}

function seoTitle(route) {
  if (route.product) {
    return `${route.product.name} ${route.product.oem || ""}`.trim() + ` | ${route.category} Bangalore | SV Enterprises`;
  }
  if (route.category) {
    const name = route.mode === "industrial" && route.category === "Hydraulic Parts" ? "Hydraulic Hoses & Hydraulic Parts" : route.category;
    return `${name} Wholesale Dealer in Bangalore | SV Enterprises`;
  }
  return "SV Enterprises - Automobile Spare Parts and Industrial Products Bangalore";
}

function seoDescription(route, siteModes) {
  if (route.product) {
    return `Enquire for ${route.product.name} (${route.product.oem || "standard specification"}) from SV Enterprises, Bangalore wholesale dealer for ${route.category.toLowerCase()}.`;
  }
  if (route.category) {
    const copy = siteModes[route.mode].catalog[route.category].copy;
    const business = route.mode === "industrial" ? "industrial products" : "automobile spare parts";
    return `${copy} Available from SV Enterprises, Bangalore wholesale dealer for ${business}.`;
  }
  return "SV Enterprises is a Bangalore wholesale dealer for automobile spare parts and industrial products with category-wise product enquiry support.";
}

function structuredData(route, siteModes) {
  const graph = [
    {
      "@type": "LocalBusiness",
      "@id": absoluteUrl("/") + "#business",
      name: "SV Enterprises",
      url: absoluteUrl("/"),
      telephone: "+91 80 2345 6789",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Bangalore",
        addressRegion: "Karnataka",
        addressCountry: "IN"
      }
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") }]
    }
  ];

  if (route.category) {
    graph[1].itemListElement.push({
      "@type": "ListItem",
      position: 2,
      name: route.category,
      item: absoluteUrl(categoryUrl(route.mode, route.category))
    });
  }

  if (route.product) {
    graph[1].itemListElement.push({
      "@type": "ListItem",
      position: 3,
      name: route.product.name,
      item: absoluteUrl(route.path)
    });
    graph.push({
      "@type": "Product",
      name: route.product.name,
      brand: route.product.brand || "SV Enterprises",
      sku: route.product.oem || productSlug(route.mode, route.category, route.product),
      description: route.product.description || route.product.desc,
      category: route.category,
      url: absoluteUrl(route.path)
    });
  } else if (route.category) {
    graph.push({
      "@type": "ItemList",
      name: `${route.category} products`,
      url: absoluteUrl(route.path),
      itemListElement: siteModes[route.mode].catalog[route.category].products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: product.name,
        url: absoluteUrl(productUrl(route.mode, route.category, product))
      }))
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}

function staticSummary(route, siteModes) {
  if (!route.category) return "";
  const products = route.product ? [route.product] : siteModes[route.mode].catalog[route.category].products;
  const title = route.product ? route.product.name : route.category;
  const list = products
    .map((product) => `<li><a href="${productUrl(route.mode, route.category, product)}">${escapeHtml(product.name)}</a> - ${escapeHtml(product.desc || product.oem || "")}</li>`)
    .join("");
  return `<noscript><section><h1>${escapeHtml(title)}</h1><p>${escapeHtml(seoDescription(route, siteModes))}</p><ul>${list}</ul></section></noscript>`;
}

function renderPage(template, route, siteModes) {
  const title = seoTitle(route);
  const description = seoDescription(route, siteModes);
  const canonical = absoluteUrl(route.path);
  const keywords = [route.category, route.product?.name, route.mode === "industrial" ? "industrial products Bangalore" : "automobile spare parts Bangalore", "SV Enterprises"]
    .filter(Boolean)
    .join(", ");

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${escapeHtml(description)}" />`)
    .replace(/<meta name="keywords" content="[^"]*" \/>/, `<meta name="keywords" content="${escapeHtml(keywords)}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${escapeHtml(canonical)}" />`)
    .replace(/<script type="application\/ld\+json" id="structured-data">[\s\S]*?<\/script>/, `<script type="application/ld+json" id="structured-data">${JSON.stringify(structuredData(route, siteModes))}</script>`);

  html = html.replace("</main>", `${staticSummary(route, siteModes)}\n    </main>`);
  return html;
}

function routesFor(siteModes) {
  const routes = [{ path: "/", mode: "automobile" }];
  for (const mode of Object.keys(siteModes)) {
    for (const category of Object.keys(siteModes[mode].catalog)) {
      routes.push({ path: categoryUrl(mode, category), mode, category });
      for (const product of siteModes[mode].catalog[category].products) {
        routes.push({ path: productUrl(mode, category, product), mode, category, product });
      }
    }
  }
  return routes;
}

function writeRoute(route, html) {
  if (route.path === "/") return;
  const dir = path.join(ROOT, ...route.path.split("/").filter(Boolean));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
}

function main() {
  const template = fs.readFileSync(INDEX_FILE, "utf8");
  const siteModes = readSiteModes(template);
  const routes = routesFor(siteModes);

  for (const route of routes) {
    writeRoute(route, renderPage(template, route, siteModes));
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes
    .map((route) => `  <url><loc>${escapeHtml(absoluteUrl(route.path))}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);
  fs.writeFileSync(path.join(ROOT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${absoluteUrl("/sitemap.xml")}\n`);
  console.log(`Generated ${routes.length - 1} SEO pages plus sitemap.xml and robots.txt`);
}

main();
