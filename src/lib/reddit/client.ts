/**
 * Reddit API Client (Feature 3) — fetches reviews and discussions
 * about the brand and its competitors for audience research.
 * Only uses sources whose terms allow it.
 */

import { callClaudeJSON } from "@/lib/ai/claude";

const REDDIT_BASE = "https://www.reddit.com";

export interface RedditPost {
  id: string;
  title: string;
  selftext: string;
  subreddit: string;
  author: string;
  score: number;
  numComments: number;
  createdUtc: number;
  url: string;
  permalink: string;
}

export interface RedditComment {
  id: string;
  body: string;
  author: string;
  score: number;
  createdUtc: number;
  permalink: string;
}

/**
 * Get an access token using Reddit's script-type app credentials.
 */
async function getRedditToken(): Promise<string> {
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  const username = process.env.REDDIT_USERNAME;
  const password = process.env.REDDIT_PASSWORD;

  if (!clientId || !clientSecret) {
    throw new Error("Reddit API credentials not configured");
  }

  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const body = new URLSearchParams();
  if (username && password) {
    body.append("grant_type", "password");
    body.append("username", username);
    body.append("password", password);
  } else {
    body.append("grant_type", "client_credentials");
  }

  const response = await fetch(`${REDDIT_BASE}/api/v1/access_token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "User-Agent": process.env.REDDIT_USER_AGENT || "ai-ad-creative-platform/1.0",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`Reddit auth error: ${response.status}`);
  }

  const data = await response.json();
  return data.access_token;
}

/**
 * Search Reddit for posts mentioning a brand or keyword.
 */
export async function searchReddit(
  query: string,
  subreddit?: string,
  limit = 50,
): Promise<RedditPost[]> {
  const token = await getRedditToken();
  const endpoint = subreddit
    ? `${REDDIT_BASE}/r/${subreddit}/search.json`
    : `${REDDIT_BASE}/search.json`;

  const params = new URLSearchParams({
    q: query,
    sort: "relevance",
    t: "year",
    limit: String(limit),
    restrict_sr: subreddit ? "true" : "false",
  });

  const response = await fetch(`${endpoint}?${params}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": process.env.REDDIT_USER_AGENT || "ai-ad-creative-platform/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Reddit search error: ${response.status}`);
  }

  const data = await response.json();
  return (data.data?.children || []).map((c: { data: Record<string, unknown> }) => {
    const d = c.data;
    return {
      id: d.id as string,
      title: d.title as string,
      selftext: d.selftext as string,
      subreddit: d.subreddit as string,
      author: d.author as string,
      score: d.score as number,
      numComments: d.num_comments as number,
      createdUtc: d.created_utc as number,
      url: d.url as string,
      permalink: `https://reddit.com${d.permalink}`,
    } satisfies RedditPost;
  });
}

/**
 * Fetch top comments from a Reddit post.
 */
export async function getPostComments(
  postId: string,
  subreddit: string,
  limit = 20,
): Promise<RedditComment[]> {
  const token = await getRedditToken();
  const url = `${REDDIT_BASE}/r/${subreddit}/comments/${postId}.json?limit=${limit}`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": process.env.REDDIT_USER_AGENT || "ai-ad-creative-platform/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`Reddit comments error: ${response.status}`);
  }

  const data = await response.json();
  const comments = data[1]?.data?.children || [];

  return comments
    .filter((c: { kind: string }) => c.kind === "t1")
    .map((c: { data: Record<string, unknown> }) => {
      const d = c.data;
      return {
        id: d.id as string,
        body: d.body as string,
        author: d.author as string,
        score: d.score as number,
        createdUtc: d.created_utc as number,
        permalink: `https://reddit.com${d.permalink}`,
      } satisfies RedditComment;
    });
}

/**
 * Collect reviews and discussions about a brand and its competitors.
 */
export async function collectAudienceData(
  brandName: string,
  competitors: string[],
  subreddits: string[] = ["reviews", "ConsumerAdvice", "BuyItForLife"],
): Promise<{ posts: RedditPost[]; comments: RedditComment[] }> {
  const queries = [brandName, ...competitors];
  const allPosts: RedditPost[] = [];
  const allComments: RedditComment[] = [];

  for (const query of queries) {
    for (const sub of subreddits) {
      try {
        const posts = await searchReddit(query, sub, 25);
        allPosts.push(...posts);

        // Fetch comments from top 5 posts per search
        for (const post of posts.slice(0, 5)) {
          try {
            const comments = await getPostComments(post.id, post.subreddit, 15);
            allComments.push(...comments);
          } catch {
            // Skip posts with no comments or errors
          }
        }
      } catch {
        // Skip subreddits that fail
      }
    }
  }

  return { posts: allPosts, comments: allComments };
}
