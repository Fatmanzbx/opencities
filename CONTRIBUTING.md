# Contributing

English | [简体中文](docs/contributing/zh.md) | [Español](docs/contributing/es.md) | [Français](docs/contributing/fr.md) | [日本語](docs/contributing/ja.md) | [Deutsch](docs/contributing/de.md) | [Português (Brasil)](docs/contributing/pt.md) | [Italiano](docs/contributing/it.md) | [한국어](docs/contributing/ko.md) | [हिन्दी](docs/contributing/hi.md) | [Polski](docs/contributing/pl.md) | [Русский](docs/contributing/ru.md) | [עברית](docs/contributing/he.md) | [Suomi](docs/contributing/fi.md) | [العربية](docs/contributing/ar.md) | [Bahasa Indonesia](docs/contributing/id.md) | [Türkçe](docs/contributing/tr.md) | [Tiếng Việt](docs/contributing/vi.md) | [नेपाली](docs/contributing/ne.md)

The easiest way is to let your AI do the setup. Copy a prompt from [opencities.dev](https://opencities.dev), or tell your coding agent to read [AGENTS.md](AGENTS.md). For a new city, it starts with [seven steps](AGENTS.md#add-a-city-in-seven-steps), and `npm run ready` checks the result before you send it.

## What happens to your pull request

1. **Automatic checks** look at the format, position, size and sources.
2. **A person** looks at the result in 3D. Small mistakes don't hold it up, because anyone can fix them later.
3. Once it is merged, it goes live on opencities.dev, and your GitHub username goes on the contributors page.

## Good first contributions

- Click a building you know on the site, then "Refine this building".
- Add your hometown. Every new place follows [the same rules](AGENTS.md#the-rules-for-every-new-place).
- Build a landmark in [as much detail as you like](AGENTS.md#add-a-building-or-improve-one). People see it up close, and a simple version from far away.
- Fix a height or a roof that looks wrong.
- Fix a translation, or add a language, in [`site/src/i18n`](site/src/i18n).

You don't have to write facts or history. [Exa finds them live](AGENTS.md#what-a-buildings-page-says) when someone opens a building, in their language.

## Maintaining a city

If you know a city well, you can become its maintainer and review changes to it. Open an issue to ask.

## Your work and licenses

By contributing, you agree that your code is shared under the [MIT License](LICENSE) and your city data under the [ODbL](DATA-LICENSE.md). Only add what you have the right to share.

Be kind, and assume good intent.
