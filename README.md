<p align="center"><img src="icons/icon128.png" width="68" alt=""></p>
<h1 align="center">Local Translator</h1>
<p align="center"><strong>Read in two languages. Write back in your own words.</strong></p>
<p align="center">Chrome &amp; Edge · Manifest V3 · <a href="LICENSE">MIT</a> · <a href="https://thethirdcup.github.io/">The Third Cup</a></p>
<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a>　|　<a href="https://github.com/TheThirdCup/local-translator/releases/tag/v1.5.10">Download v1.5.10</a> · <a href="CHANGELOG.md">What's new</a></p>

![English and Chinese text together, with the reply helper showing both sides of an edited reply](docs/images/reading-en.webp)

You're halfway through an article and want to check a sentence. Select it, or translate the page starting where you're reading. When you're ready to comment, draft a reply in your own language and compare both versions before copying it.

*Chrome demo using an excerpt from [The Third Cup: Less Is More](https://dev.to/thethirdcup/the-third-cup-less-is-more-2005). The two views are cropped together. The demo used real model responses with simulated browser extension messaging.*

## Get started

You'll need a **Chat Completions endpoint**, an API key and a model ID supported by your provider. Local Translator doesn't include a model subscription. [Check what leaves your browser](#privacy) before translating private pages.

1. [Download the extension ZIP](https://github.com/TheThirdCup/local-translator/releases/download/v1.5.10/Local-Translator-1.5.10.zip) and extract it to a folder you'll keep. Choose the named ZIP, not GitHub's source archive.
2. Open `chrome://extensions` or `edge://extensions`. Turn on **Developer mode**, choose **Load unpacked**, then select the folder containing `manifest.json`.
3. Open Local Translator from the toolbar. Choose **EN** if needed. In **Connection**, enter the full endpoint, for example `https://example.com/v1/chat/completions`, and your API key. Replace `gpt-6.3-astra` if your provider uses a different model ID.
4. Click **Test connection**, choose a target language under **Translation**, then **Save settings**. Reload an ordinary web page and press <kbd>Alt</kbd> + <kbd>T</kbd>.

**Upgrading?** Back up your unpacked folder, replace its contents with the new release, then click **Reload** on the extensions page. Refresh open tabs. Loading a different directory can create a second installation with separate settings.

## Reading and replying

| What you want | What to do |
| :--- | :--- |
| Keep the original in view | Click **T** on the right edge. Translations appear inline. Turn on **Translation only** to replace the text instead. |
| Stop or restore | Click the spinner to stop new batches. Completed translations stay visible. Click the orange **↩** to restore. <kbd>Alt</kbd> + <kbd>T</kbd> performs the same actions. |
| Translate a phrase | Select text, then use the floating button or right-click menu. |
| Write a reply | Enable **Reply helper** under **Translation**. Click the blue **A**, pick a language pair, type, then translate. **AI polish** revises both versions. Copy the translation before closing the panel; closing clears the draft. |

The interface language, page target and reply language pair are independent. You can read in Chinese and reply in French without changing the interface.

## Settings

| Translation | Connection | Advanced |
| :---: | :---: | :---: |
| ![Page and reply preferences](docs/images/general-en.webp) | ![Example API and model settings](docs/images/connection-en.webp) | ![On-device translation and exclusions in dark mode](docs/images/advanced-en.webp) |

*Screenshots use sample settings. The popup follows the system light or dark theme.*

- **Translation:** bilingual by default. Auto-translate and the reply helper start off. Local caching is on; page translations can be reused across visits.
- **Connection:** enter a model manually or use **Probe models**. Probing sends short requests to listed models and may incur charges. Start with 3 concurrent batches (range 1–8).
- **Advanced:** try on-device translation for short interface labels, clear the cache, or customize the prompt with `{targetLang}`. To leave prices and statistics alone, enable **Skip elements** and enter `.price` and `.stat-card` on separate lines.

## Privacy

**Local storage is not the same as offline translation.** Settings, the key and cached translations use `chrome.storage.local` in the current browser profile. Local Translator does not run a relay. Model requests send your key and the text being processed directly to the service you configure. Polishing sends both the original and the translation. Use a trusted endpoint and check its retention policy.

The extension requests site access on `<all_urls>` so it can show the controls and work across sites. Restrict site access in the browser if needed. Keep automatic translation off on sensitive pages. **Skip elements** is a reading preference, not a privacy boundary. Turn caching off to prevent new cache entries; use **Clear translation cache** to remove existing ones.

On supported browser builds, short labels can use a local language pack. If the browser, language pair or pack isn't available, they fall back to the configured model. Article text still uses that model unless served from cache.

## Troubleshooting

- **No floating button?** Refresh the tab and check site access. Browser settings, extension stores and some PDF viewers restrict extensions.
- **Rate limited?** Reduce concurrent batches and wait for the provider's reset. A 429 stops new batches; requests already sent may finish. A transient batch failure can be retried once, with a 22-second timeout per attempt.
- **A phrase looks odd?** Translation follows text nodes to preserve links and markup. A sentence split across elements may lose context. Select the whole sentence and translate it together. Attributes such as tooltips show only the translation, even in bilingual mode.

## Contribute

No build step. Load this checkout as an unpacked extension. With a recent Node.js version, run:

```sh
node test-collect.js
node --test tests/regression.cjs
```

[Report an issue](https://github.com/TheThirdCup/local-translator/issues/new) with your browser version, display mode, expected result and a public example. Remove credentials and private text first.

[Release checklist](docs/RELEASING.md) · [Version history](CHANGELOG.md) · [How this started](https://dev.to/thethirdcup/i-just-wanted-a-browser-translator-that-felt-right-4dki)
