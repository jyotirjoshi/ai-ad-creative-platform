/**
 * Crawl4AI Integration — crawls a brand's website and extracts
 * text content, product images, and colour palette.
 * Crawl4AI runs as a separate service (see docker-compose.yml).
 */

export interface CrawlResult {
  url: string;
  title: string;
  textContent: string;
  links: string[];
  images: CrawlImage[];
  colors: string[];
  metadata: {
    description?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImage?: string;
    favicon?: string;
  };
}

export interface CrawlImage {
  url: string;
  alt: string;
  width?: number;
  height?: number;
}

export async function crawlSite(
  startUrl: string,
  opts?: { maxPages?: number; maxDepth?: number },
): Promise<CrawlResult[]> {
  const apiUrl = process.env.CRAWL4AI_API_URL || "http://localhost:8000";
  const maxPages = opts?.maxPages ?? 10;
  const maxDepth = opts?.maxDepth ?? 2;

  const response = await fetch(`${apiUrl}/crawl`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      urls: [startUrl],
      crawler_params: {
        max_pages: maxPages,
        max_depth: maxDepth,
        extract_images: true,
        extract_colors: true,
        word_count_threshold: 50,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Crawl4AI error: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  return data.results as CrawlResult[];
}

/**
 * Extract dominant colors from a page's CSS/inline styles.
 */
export function extractColors(html: string): string[] {
  const hexPattern = /#([0-9a-fA-F]{6})\b/g;
  const matches = [...html.matchAll(hexPattern)].map((m) => `#${m[1]}`);
  const rgbPattern = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/g;
  const rgbMatches = [...html.matchAll(rgbPattern)].map((m) => {
    const r = parseInt(m[1]);
    const g = parseInt(m[2]);
    const b = parseInt(m[3]);
    return rgbToHex(r, g, b);
  });

  const all = [...matches, ...rgbMatches];
  // Deduplicate and count frequency
  const freq: Record<string, number> = {};
  for (const c of all) {
    freq[c] = (freq[c] || 0) + 1;
  }
  // Return top colors, filtering out pure black/white
  return Object.entries(freq)
    .filter(([c]) => c !== "#000000" && c !== "#ffffff")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([c]) => c);
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Fetch product images from crawl results, filtering for likely product shots.
 */
export function extractProductImages(crawlResults: CrawlResult[]): string[] {
  const productKeywords = ["product", "item", "shop", "buy", "gallery", "image"];
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const result of crawlResults) {
    for (const img of result.images) {
      if (seen.has(img.url)) continue;
      // Heuristic: product images often have product-related keywords in alt or URL
      const combined = `${img.alt} ${img.url}`.toLowerCase();
      if (
        productKeywords.some((kw) => combined.includes(kw)) ||
        /\.(jpg|jpeg|png|webp)$/i.test(img.url)
      ) {
        if (img.width && img.height && img.width >= 200 && img.height >= 200) {
          seen.add(img.url);
          urls.push(img.url);
        }
      }
    }
  }

  return urls.slice(0, 20);
}
