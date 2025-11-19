import { Actor } from "apify";
import { CheerioCrawler, log } from "crawlee";
import axios from "axios";
import url from "url";

function absoluteUrl(base, href) {
  try {
    return new url.URL(href, base).toString();
  } catch {
    return null;
  }
}

function extractHexColorsFromCss(cssText) {
  const set = new Set();
  const regex = /#([a-fA-F0-9]{6}|[a-fA-F0-9]{3})/g;
  let match;
  while ((match = regex.exec(cssText)) !== null) {
    let hex = match[0];
    if (hex.length === 4) {
      hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    }
    set.add(hex.toUpperCase());
  }
  return set;
}

await Actor.init();
try {
  const input = await Actor.getInput();
  const { targetUrl, auditId, webhookUrl } = input;

  if (!targetUrl || !auditId || !webhookUrl) {
    throw new Error("targetUrl, auditId, and webhookUrl are required.");
  }

  const found = new Set();

  const crawler = new CheerioCrawler({
    maxRequestsPerCrawl: 20,
    maxConcurrency: 5,
    requestHandlerTimeoutSecs: 60,
    requestHandler: async ({ request, $, enqueueLinks }) => {
      log.info(`Scanning: ${request.url}`);
      // Extract inline <style> tags
      $("style").each((_, el) => {
        const css = $(el).text() || "";
        for (const hex of extractHexColorsFromCss(css)) found.add(hex);
      });

      // Extract linked stylesheets
      const links = $('link[rel="stylesheet"]');
      for (let i = 0; i < links.length; i++) {
        const href = $(links[i]).attr("href");
        const abs = absoluteUrl(request.url, href);
        if (!abs) continue;
        try {
          const res = await axios.get(abs, { timeout: 15000 });
          const css = typeof res.data === "string" ? res.data : "";
          for (const hex of extractHexColorsFromCss(css)) found.add(hex);
        } catch (e) {
          log.warning(`Failed to fetch CSS ${abs}: ${e.message}`);
        }
      }

      // Optional: scan inline style attributes
      $('[style]').each((_, el) => {
        const cssInline = $(el).attr("style") || "";
        for (const hex of extractHexColorsFromCss(cssInline)) found.add(hex);
      });

      // Enqueue same-origin links
      await enqueueLinks({
        strategy: "same-domain",
        transformRequestFunction: (reqOpts) => {
          // Limit depth lightly via uniqueKey includes path
          return reqOpts;
        },
      });
    },
  });

  await crawler.run([targetUrl]);

  const foundColors = Array.from(found);

  // Post results to backend webhook
  await axios.post(webhookUrl, {
    auditId,
    foundColors,
  });

  log.info(`Crawl complete. Found ${foundColors.length} unique colors.`);
} catch (err) {
  log.error(`Actor failed: ${err.message}`);
  throw err;
} finally {
  await Actor.exit();
}


