// Starter blogs for the app. Users can also add their own by URL (Feeds → Add).

// Feeds added automatically the first time the app is launched (fresh install only).
// They are placed in the DEFAULT_FOLDER below. Edit this list to change the starter set.
export const DEFAULT_FOLDER = 'Engineering Blogs';

export const DEFAULT_FEEDS = [
  // Anthropic has no native RSS, so these point at community-generated feeds (Olshansk/rss-feeds on GitHub).
  { title: 'Anthropic Engineering', url: 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_engineering.xml', siteUrl: 'https://www.anthropic.com/engineering' },
  { title: 'Anthropic News', url: 'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml', siteUrl: 'https://www.anthropic.com/news' },
  { title: 'Netflix TechBlog', url: 'https://netflixtechblog.com/feed', siteUrl: 'https://netflixtechblog.com' },
  { title: 'GitHub Engineering', url: 'https://github.blog/engineering/feed/', siteUrl: 'https://github.blog/engineering/' },
  { title: 'The Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/', siteUrl: 'https://blog.cloudflare.com' },
  { title: 'Engineering at Meta', url: 'https://engineering.fb.com/feed/', siteUrl: 'https://engineering.fb.com' },
  { title: 'Stripe Blog', url: 'https://stripe.com/blog/feed.rss', siteUrl: 'https://stripe.com/blog' },
];
