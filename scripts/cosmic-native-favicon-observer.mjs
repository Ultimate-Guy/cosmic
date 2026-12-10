// Test-only: read Chrome's browser-side tab state, not the document's icon link.
import fs from 'node:fs/promises';
import path from 'node:path';

export async function openNativeFaviconObserver(context, directory) {
  const extension = path.join(directory, 'extension');
  await fs.mkdir(extension);
  await fs.writeFile(path.join(extension, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'Local favicon fixture', version: '1.0', permissions: ['tabs'],
  }));
  await fs.writeFile(path.join(extension, 'probe.html'), '<!doctype html><title>Favicon observer</title>');
  const session = await context.browser().newBrowserCDPSession();
  let id;
  try {
    ({id} = await session.send('Extensions.loadUnpacked', {path: extension}));
  } finally {
    await session.detach();
  }
  const observer = await context.newPage();
  await observer.goto(`chrome-extension://${id}/probe.html`);
  return async (page, expected, timeout = 3000) => {
    const target = {url: page.url(), title: await page.title()};
    const deadline = Date.now() + timeout;
    let result;
    do {
      result = await observer.evaluate(async ({target, expected}) => {
        const tab = (await chrome.tabs.query({})).find(tab => tab.url === target.url && tab.title === target.title);
        return tab ? {tabFound: true, hasIcon: !!tab.favIconUrl, matches: tab.favIconUrl === expected}
          : {tabFound: false, hasIcon: false, matches: false};
      }, {target, expected});
      if (result.matches) return result;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    return result;
  };
}
