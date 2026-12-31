# Changelog

## [0.22.0](https://github.com/useplunk/plunk/compare/v0.21.0...v0.22.0) (2026-12-31)


### Features

* **api:** keep the attachments of received emails ([b2d0aa7](https://github.com/useplunk/plunk/commit/b2d0aa7260a73ee2537d10730fcb48dca4853ca4))
* **api:** keep the attachments of received emails ([6ccaf4a](https://github.com/useplunk/plunk/commit/6ccaf4adab42d6e1ab07fb4db64be91e13cd1419))
* **api:** let templates, campaigns and single sends override the tracking mode ([5fdb69f](https://github.com/useplunk/plunk/commit/5fdb69f7b5748c0b437ca1842e97155a890352b5))
* **api:** receive emails up to 40 MB through S3 ([0d84b0b](https://github.com/useplunk/plunk/commit/0d84b0b6b933b1480ff7276c469d2df3dfc7e626))
* **api:** receive emails up to 40 MB through S3 ([df41373](https://github.com/useplunk/plunk/commit/df41373556baa723062f9ecf56dcb97f34afa2fc))
* guide new projects from adding a domain to their first send ([96fe8c2](https://github.com/useplunk/plunk/commit/96fe8c21aac6128dbe8c6fa50a1f0ddc7bdab6c6))
* **i18n:** 10 more languages, regional locales, right-to-left Arabic and a searchable picker ([56593f5](https://github.com/useplunk/plunk/commit/56593f538e35b4bcc8fff49b46813d475d6be1df))
* **i18n:** add 10 languages and a searchable language picker with SVG flags ([1dd8f4f](https://github.com/useplunk/plunk/commit/1dd8f4fd11e8a85b2f0f244fafbec6837f375b0f))
* lead a verified domain straight to the first send ([4caf64d](https://github.com/useplunk/plunk/commit/4caf64dd14b920c3e559d41951527685ed75383d))
* make Marketing only track by template and campaign type ([e158baf](https://github.com/useplunk/plunk/commit/e158baf7ce548d0e20d67bbc5a325ed90c432f6d))
* passkeys and security keys as a second factor ([22c7446](https://github.com/useplunk/plunk/commit/22c744689fd0053524275000f3da068dbeffca50))
* passkeys and security keys as a second factor ([2a7aab0](https://github.com/useplunk/plunk/commit/2a7aab0160d1d60bfa34379ddf4e31aca2e6b9d9))
* per-template, per-campaign and per-send tracking overrides ([d133284](https://github.com/useplunk/plunk/commit/d13328403d5f484aa46c24dcf5531c2de06c49e9))
* record whether each email was tracked and base open and click rates on it ([4808f29](https://github.com/useplunk/plunk/commit/4808f29f8c124d1a8f71184ccef2f5cdc906dacd))
* show which DNS records of a pending domain are in place ([c401cc7](https://github.com/useplunk/plunk/commit/c401cc7d76192cdce1b288d723661618b2ce0bfa))
* **web:** add the sending domain and its DNS records inside onboarding ([759490b](https://github.com/useplunk/plunk/commit/759490b58948fa39d51c02ab5316628ecd68a50d))
* **web:** have the AI app start with the sending domain ([24d7f8d](https://github.com/useplunk/plunk/commit/24d7f8d936ac260c63c70522fe1012dc98b13d49))
* **web:** open and click tracking select on the template and campaign editors ([1efddec](https://github.com/useplunk/plunk/commit/1efddec804dbac53811e03486c08df9187e0a0b7))
* **web:** set up a project through an AI app in the onboarding ([39dd744](https://github.com/useplunk/plunk/commit/39dd744e057fe1be629ecfba1f875100d296a2d5))
* **web:** turn the setup banner into a one-line guide ([7167f5d](https://github.com/useplunk/plunk/commit/7167f5d964dbf97ac159de79cbec769ba7b17311))


### Bug Fixes

* **api:** match email addresses literally ([55a30ed](https://github.com/useplunk/plunk/commit/55a30edf1a11770b70a0d3b3251e034c6aa4447e))
* **api:** match email addresses literally ([4039bab](https://github.com/useplunk/plunk/commit/4039babaf10e8e7961de4d178e5f035d1cd3fbee))
* **api:** validate date and cursor query params in activity and events controllers ([ae3d96d](https://github.com/useplunk/plunk/commit/ae3d96d9781b8350f521cef9da595532f14bfd06))
* **i18n:** lay out Arabic pages and email footers right to left ([1dd8f4f](https://github.com/useplunk/plunk/commit/1dd8f4fd11e8a85b2f0f244fafbec6837f375b0f))
* **i18n:** match regional locales such as fr-FR, and fall back to the project's language ([1dd8f4f](https://github.com/useplunk/plunk/commit/1dd8f4fd11e8a85b2f0f244fafbec6837f375b0f))
* **mcp:** find a contact by its exact email in one request ([c9199ce](https://github.com/useplunk/plunk/commit/c9199ce274c528bebac3336d675c02e32147dab7))
* **mcp:** find a contact by its exact email in one request ([068473c](https://github.com/useplunk/plunk/commit/068473c5804851dc55ccbb8fedfc2578c3506a2b)), refs [#690](https://github.com/useplunk/plunk/issues/690)
* resolve template fields with spaces in any language ([78af842](https://github.com/useplunk/plunk/commit/78af842a51f6e5c85a1a5773b8ae44aa352e2312))
* resolve template fields with spaces in any language ([bbd64ee](https://github.com/useplunk/plunk/commit/bbd64ee8348a923c38b5593b954e599b7f36de44))
* **web:** make searchable dropdowns look and behave like Select ([c528ec0](https://github.com/useplunk/plunk/commit/c528ec0c91e2362ea27326d58819df4fa89dec09))
* **web:** make searchable dropdowns look and behave like Select ([fbe1782](https://github.com/useplunk/plunk/commit/fbe17824a2c75cc904935b4fcf4d45c4de892cc6))


### Performance Improvements

* load the dashboard's figures without counting events ([2dbc348](https://github.com/useplunk/plunk/commit/2dbc348156939d4cfbbd9723eddb22a1d879ef8f))


### Code Refactoring

* **api:** move the cleanup of old job schedules out of registration ([c3e0288](https://github.com/useplunk/plunk/commit/c3e028857af77fdb83bb6cb73469d2dc2a749c9f))
* **api:** read route parameters through one helper, let Express 5 catch route errors ([016f076](https://github.com/useplunk/plunk/commit/016f0762db3d2d09721c65850e1d38f2e955b650))
* **api:** run on Express 5 with our own controller decorators ([88f7f9c](https://github.com/useplunk/plunk/commit/88f7f9cb117c953c61dc2f6490586cfef3287899))
* **api:** share date param parsing with analytics ([a0a47a6](https://github.com/useplunk/plunk/commit/a0a47a6b20bb708c4be5cfe1a71738e84ddd1b03))
* **db:** split the Prisma client setup into one file per concern ([8a9cd9d](https://github.com/useplunk/plunk/commit/8a9cd9d4d2526081980edcac43f7c8d1367d3e6a))
* **landing:** reuse the navbar's GitHub mark ([595f8dc](https://github.com/useplunk/plunk/commit/595f8dc09d4fddab71b6744a8ff933ee11e428b1))
* **web:** calm the type selector and warnings in the email form ([9c54721](https://github.com/useplunk/plunk/commit/9c5472172b04cbe4e436c000ea0e85fedfcd5366))
* **web:** give the list table types their own file, say what the canvas padding is ([7917b50](https://github.com/useplunk/plunk/commit/7917b502752615635f6fbc4a934e6cdc18d0b483))
* **web:** give the tracking override its own row in the email settings ([332ad71](https://github.com/useplunk/plunk/commit/332ad71e9273351067fb786ca5052795adb6631b))
* **web:** give two-factor authentication its own section on the account page ([2955c46](https://github.com/useplunk/plunk/commit/2955c46e9a76ec5f8901e4421bc94d753bcaf436))
* **wiki:** keep the code highlighting options in one file, tested as used ([8ba01e4](https://github.com/useplunk/plunk/commit/8ba01e483cdd0ae06db57a3acdd8338bc7946fc7))


### Documentation

* add larger inbound email, per-email tracking and AI app onboarding to the changelog ([3d008d6](https://github.com/useplunk/plunk/commit/3d008d6b28abbda0cf2edbaa51971a7c83a337ac))

## [0.21.0](https://github.com/useplunk/plunk/compare/v0.20.0...v0.21.0) (2026-12-23)


### Features

* add dark mode to the dashboard, landing site and docs ([ab723e8](https://github.com/useplunk/plunk/commit/ab723e819146cd3954814923248f276f147c554b))
* dark mode for the dashboard, landing site and docs ([9bd5dcc](https://github.com/useplunk/plunk/commit/9bd5dcc7030fa2d1b2c03227cdc574d87087f78a))
* hosted MCP server that AI apps connect to by signing in ([2a6108d](https://github.com/useplunk/plunk/commit/2a6108df539db1c6595c8baaf614c726fe4f5145))
* hosted MCP server that AI apps connect to by signing in ([d7f2cb7](https://github.com/useplunk/plunk/commit/d7f2cb7e5e2268daf1eea0e1893a492603e7aaaa))
* **landing:** competitor facts checked on live pricing pages ([b0f112c](https://github.com/useplunk/plunk/commit/b0f112c97ae4d04ff19fbf1425ddf8aba79fbbc2))
* **landing:** pricing cards and FAQ ([c374de2](https://github.com/useplunk/plunk/commit/c374de2adcfbd3fa9a33d4a21508406cb81594e4))
* **landing:** rework homepage and feature pages ([b3d66a9](https://github.com/useplunk/plunk/commit/b3d66a980e9acaddc21e0381b9b61c687875641a))
* **landing:** sign-in MCP setup, API key and delivery issue claims ([1d90910](https://github.com/useplunk/plunk/commit/1d9091063a6b7c43cbf8f7d85d1078790d73afed))
* **landing:** sourced guide benchmarks and tool fixes ([24a5067](https://github.com/useplunk/plunk/commit/24a5067f8b470628536b054ea0979d21346f7c6f))
* **web:** collapsible sidebar with a lighter header ([10c106b](https://github.com/useplunk/plunk/commit/10c106b5186b9ef2892daa385eb41ebeb90fa754))
* **web:** collapsible sidebar with a lighter header ([c0f2d37](https://github.com/useplunk/plunk/commit/c0f2d374fa5dad786d69640fe1dc09832d0888d1))
* **web:** switch theme from the command palette ([d44b80f](https://github.com/useplunk/plunk/commit/d44b80fd3c6ba2130877e3b27e6b93824d5df738))


### Bug Fixes

* **api:** clamp negative pagination query params to a minimum of 1 ([1c01a9d](https://github.com/useplunk/plunk/commit/1c01a9d04a482a45ba63f0d1e8c35831231f156b))
* **api:** clamp negative pagination query params to a minimum of 1 ([627775a](https://github.com/useplunk/plunk/commit/627775aea2d4036294a4381d94aa2093d798f967))
* **api:** limit how far referenced segments are expanded ([aed62b7](https://github.com/useplunk/plunk/commit/aed62b77783eadbf9ab476a9041e91285d043ef7))
* **api:** limit how far referenced segments are expanded ([32b4f88](https://github.com/useplunk/plunk/commit/32b4f8815c64b6187844e408eee55f1f0bf13953))
* **api:** only push signup, payment and fraud alerts to iPhones ([3d33db2](https://github.com/useplunk/plunk/commit/3d33db287ddc4cd32c6ddd60f09bb4af6badfa73))
* **api:** preserve unsafe integers as strings during CSV import ([921bace](https://github.com/useplunk/plunk/commit/921bacefdb4034797ae7917d76df6a94169410df))
* **api:** preserve unsafe integers as strings during CSV import ([9070ad4](https://github.com/useplunk/plunk/commit/9070ad4ca66ccad88f3b6391fa1e242dcbdfb7ae))
* **api:** return 422 for invalid requests instead of 500 ([fd7fe87](https://github.com/useplunk/plunk/commit/fd7fe87c9c89b62c8f25ab72a75677785ecdd56a))
* **api:** return 422 for invalid requests instead of 500 ([584234c](https://github.com/useplunk/plunk/commit/584234ccc0bf20929b9fff7719a3aefda270c134))
* **api:** space domain verification lookups to SES's 1 per second limit ([16e95d8](https://github.com/useplunk/plunk/commit/16e95d8a9d214b9267a9cbaa2622b354600d00b0))
* **api:** space domain verification lookups to SES's 1 per second limit ([7bf0b05](https://github.com/useplunk/plunk/commit/7bf0b05764ffd03675840feea1cb244ff6131012))
* **build:** keep the wiki's generated OpenAPI file when turbo replays a cached build ([7774f00](https://github.com/useplunk/plunk/commit/7774f003f4842e369075501d3ab47541e91a2d7b))
* **docker:** keep every app's .env out of the image, not only the root one ([923327b](https://github.com/useplunk/plunk/commit/923327b8cdfc77f82a21a08b4250f12a166a1673))
* **docker:** keep one copy of zod 3 for the API in the production image ([450c250](https://github.com/useplunk/plunk/commit/450c2504d4120cc397e97310fd5e3dde7b31a86a))
* **docker:** keep one copy of zod 3 for the API in the production image ([e6cde5d](https://github.com/useplunk/plunk/commit/e6cde5d8bf9c730e5103ce7c3ee41fafb979a12e))
* **docker:** pass the new content-check settings through docker-compose ([9526f36](https://github.com/useplunk/plunk/commit/9526f368427352e7f960e64217fb3d339e1ac59f))
* **docker:** put your own addresses in static files such as llms.txt too ([218b3ab](https://github.com/useplunk/plunk/commit/218b3ab2a11226fbb032f01272da011bcd130fe4))
* **docker:** strip trailing slashes from the URIs before any app reads them ([7073013](https://github.com/useplunk/plunk/commit/7073013025231401c479a87bcbd55a5d79ec3700))
* **landing:** show every section when reduced motion is on ([cecf157](https://github.com/useplunk/plunk/commit/cecf1573a44893daa6cb7c67293214cea1347016))
* **landing:** show the same icons as the dashboard ([a0469e6](https://github.com/useplunk/plunk/commit/a0469e634e78e6e585a1040899f732869df94509))
* **mcp:** let web apps connect, and only advertise sign-in steps that work ([a3677ad](https://github.com/useplunk/plunk/commit/a3677ad6b525df1a2b07dbe59ebc99d84cac313b))
* **mcp:** let web apps connect, and only advertise sign-in steps that work ([8c62c01](https://github.com/useplunk/plunk/commit/8c62c01a22230eb5713e908fe2fc142ef95cfba0))
* **mcp:** send the project ID when adding a domain ([82c6c01](https://github.com/useplunk/plunk/commit/82c6c019e11f423596d187f9bf8cac01fc303673))
* **mcp:** send the project ID when adding a domain ([cce0a04](https://github.com/useplunk/plunk/commit/cce0a04d039897a3ad194f87f05274891a4addc1))
* **mcp:** stop resubscribing contacts who opted out, and keep the copied rules in step ([1a1021a](https://github.com/useplunk/plunk/commit/1a1021a4843fdbe3e347b6fd34f7e648fa12d914))
* one attachment limit from SMTP to the API, and SMTP replies that say what went wrong ([d17b3ad](https://github.com/useplunk/plunk/commit/d17b3ad8352391755375b8fc861c38f9cfe6c9a6))
* **security:** an aged project in a volume spike counts as new for the content check ([8fa95cc](https://github.com/useplunk/plunk/commit/8fa95cc81c608d70b20185150800dbb37c233311))
* **security:** disable cold email as cold email, not as phishing ([7d49dfa](https://github.com/useplunk/plunk/commit/7d49dfaf0ef067e6083d3a0968542cc817455fcd))
* **security:** refuse another spelling of a Gmail inbox that already has an account ([92b0da3](https://github.com/useplunk/plunk/commit/92b0da35260aa62d49c96a3584d814aa0e9438a9))
* **security:** refuse another spelling of a Gmail inbox that already has an account ([89f307b](https://github.com/useplunk/plunk/commit/89f307b47f1b1249fca0c3032013ef2eeed48a19))
* **security:** stop the content check from disabling legitimate projects, and catch abuse on its first emails ([339bc51](https://github.com/useplunk/plunk/commit/339bc51d20ec5a7ad91721db7e1d16f0d7fd2ce5))
* **security:** stop the content check from disabling legitimate projects, and catch abuse on its first emails ([8e5d960](https://github.com/useplunk/plunk/commit/8e5d9601ab71ce5c3a6a296e40b8d83fed84216a))
* **self-host:** let every documented setting reach the container ([a14e247](https://github.com/useplunk/plunk/commit/a14e2474fc25f923329df83e5882e35e02730dac))
* **self-host:** start without Prisma's servers, and use your own addresses in the docs' Markdown copies ([cec4043](https://github.com/useplunk/plunk/commit/cec4043926a7395884682ae63d3dec5789619b08))
* **shared:** open a style on any element the visual editor drops as HTML ([cce3ef8](https://github.com/useplunk/plunk/commit/cce3ef87269efe626f3356a7f8fe20b631232762))
* **shared:** treat font-size and margin on paragraphs and links as custom HTML ([8c8fba4](https://github.com/useplunk/plunk/commit/8c8fba40c395e2c4e9aeeaa29a02817589e32f59))
* **smtp:** treat a setting compose leaves empty as unset, and refuse one that isn't a number ([f9d5d46](https://github.com/useplunk/plunk/commit/f9d5d460f2b8f4ee3f53258c837e2dc122beb8d8))
* strip trailing slashes from URI environment constants ([485744a](https://github.com/useplunk/plunk/commit/485744aaec28679f5d7001ae4b0677798a0b2a4a))
* strip trailing slashes from URI environment constants ([20fa4e9](https://github.com/useplunk/plunk/commit/20fa4e9b43c747b780783e87ed72fdce068a69f4))
* **web:** campaign dialogs say what cancelling does and who it goes to ([099ec11](https://github.com/useplunk/plunk/commit/099ec11dde7a8741583b7248e77538c52807f2da))
* **web:** give the project switcher its own row and name the account row ([f04af37](https://github.com/useplunk/plunk/commit/f04af37d7f96fc01e19bba8c2258d16b619e2c81))
* **web:** keep the page usable after sending a campaign ([0bca893](https://github.com/useplunk/plunk/commit/0bca893c0cef8ee783e5b9b2e3c7819e6aa04bd7))
* **web:** lists start over when their search changes, and step dialogs save what they show ([def4ec2](https://github.com/useplunk/plunk/commit/def4ec222e19059941ae88ec4bbae1c8e67a185e))
* **web:** make the project switcher look like one ([1078c08](https://github.com/useplunk/plunk/commit/1078c08848394c2ea33d34e8efcbcca0f9524049))
* **web:** mark external sidebar links like the rest of the dashboard ([795a4d2](https://github.com/useplunk/plunk/commit/795a4d23569cc5002aabf72f2dae18c0c1bb4bd9))
* **web:** one step-up prompt per wait, and a cache reset that really signs out ([a98a3a9](https://github.com/useplunk/plunk/commit/a98a3a99f495cb87c1f17f518a3842a164e716bb))
* **web:** only accept real request IDs on the consent page ([ae30646](https://github.com/useplunk/plunk/commit/ae306460419d1dbb098303b0eb204576a03ded80))
* **web:** replace hand-built overlays with the Radix components ([a6ae648](https://github.com/useplunk/plunk/commit/a6ae6482c246c38922975ae424adf4f6e3e163f3))
* **web:** replace hand-built overlays with the Radix components ([a3a5f10](https://github.com/useplunk/plunk/commit/a3a5f1095da3389f258db529ec3f4116f09d535d)), closes [#555](https://github.com/useplunk/plunk/issues/555)
* **web:** split assign tag only on first equals sign in template linter ([ce6fb48](https://github.com/useplunk/plunk/commit/ce6fb48317430e1bb50759f379f8d5a648a5e696))
* **web:** split assign tag only on first equals sign in template linter ([04450d5](https://github.com/useplunk/plunk/commit/04450d53890d621b69c92cbad41ef84d636c7bd1))
* **web:** stop the HTML email editor from crashing ([ff7ffe2](https://github.com/useplunk/plunk/commit/ff7ffe2debb6b68a3e8bd0980e7f58cf4b8acece))
* **web:** use one icon per concept across the dashboard ([fe805c0](https://github.com/useplunk/plunk/commit/fe805c046972344d4fcdd0a73ce6cac26898d953))
* **web:** use one icon per concept across the dashboard and landing site ([70ee588](https://github.com/useplunk/plunk/commit/70ee588996f55b8152aa7fbac648c61c0a41fe58))
* **web:** use one spinner, success and error icon ([81bb942](https://github.com/useplunk/plunk/commit/81bb942393d97967a6a23bdf91a258877de7ec0d))
* **wiki:** sitemap addresses that exist, and the local API address in development ([1511284](https://github.com/useplunk/plunk/commit/15112842cd2dd1c10cb032fe207f60c64d56335e))


### Performance Improvements

* let the bundler drop what a page doesn't use from the shared packages ([ee87c4b](https://github.com/useplunk/plunk/commit/ee87c4ba8592ca27a23c0d14d77e85823948ea4b))


### Code Refactoring

* **api:** check requests with the shared schemas the dashboard already sends against ([b7a07c0](https://github.com/useplunk/plunk/commit/b7a07c047048a3d0900bea6b717bbd3f168801f8))
* **api:** share one parser for numeric query params ([0ad1d36](https://github.com/useplunk/plunk/commit/0ad1d36fc26d32d8db1117787b7ee0b9aa7a8f5d))
* **landing:** look up DNS in one place, and drop colour tokens nothing uses ([b9ab694](https://github.com/useplunk/plunk/commit/b9ab694cb60b8572781ac4d4dd4d75708d36f298))
* **landing:** one list of features, and Markdown pages that match the site ([50ab970](https://github.com/useplunk/plunk/commit/50ab9707b2747a7016ff87a6a44a1a12b8351ca8))
* **landing:** untangle the landing site ([a8c0bf2](https://github.com/useplunk/plunk/commit/a8c0bf2fb49cbd6d137d2aea3b3b007318463072))
* **landing:** untangle the landing site ([5e30b80](https://github.com/useplunk/plunk/commit/5e30b804bf480af75643e21e527d8311a25fb793))
* one rule for the event names Plunk keeps for itself ([32f93ce](https://github.com/useplunk/plunk/commit/32f93ceb8327c5ffa7ac9840af45080148e18904))
* remove code and assets nothing uses ([994764d](https://github.com/useplunk/plunk/commit/994764d3be8d8f692a2f71c3878e36cf5afeaef0))
* the email editor previews what is sent ([a83feca](https://github.com/useplunk/plunk/commit/a83feca8e66023e3376a220462bc6b9dae02dd92))
* **types:** keep only the API's contract in @plunk/types, and use it on both sides ([a900587](https://github.com/useplunk/plunk/commit/a900587cc57c5113cd2a7534119ea8e4d8d0b009))
* **ui:** keep only what the apps use, with the right defaults ([3143f18](https://github.com/useplunk/plunk/commit/3143f188489bf4bafce0a08272d2c44f62a2a688))
* untangle how the apps and packages depend on each other ([8b71261](https://github.com/useplunk/plunk/commit/8b71261985ea0eeb9418d78ac22c7a2c129442d8))
* **web:** leave icon sizes to the button ([c4d1d2a](https://github.com/useplunk/plunk/commit/c4d1d2a151404d14debebb2102ded9f5ce95c2fa))
* **web:** one form dialog, and one component per settings tab ([38524fd](https://github.com/useplunk/plunk/commit/38524fda5171495d16c13fa5bcab527dee58b534))
* **web:** one hook and one type per endpoint ([69956d2](https://github.com/useplunk/plunk/commit/69956d2a812708d614ec7fb2278a5010eda8179c))
* **web:** one list of pages, one activity display, one onboarding definition ([55550de](https://github.com/useplunk/plunk/commit/55550de01c91ce130a1f9f2e096898a66f559d86))
* **web:** one model of a workflow's graph ([648e8e0](https://github.com/useplunk/plunk/commit/648e8e0a21262dbe7e238233cb009ccc6ebc1eb0))
* **web:** one owner each for the session, formatting and copying ([300549b](https://github.com/useplunk/plunk/commit/300549b6fd8c1a61e398501b2392df6bb1797955))
* **web:** one owner for conditions, segments and the recipient pages ([c832b8a](https://github.com/useplunk/plunk/commit/c832b8ace576f5d6cbe20a08e30505c642a437a6))
* **web:** one scaffold for lists, one form for emails ([c13455e](https://github.com/useplunk/plunk/commit/c13455e210d84fcc6e52322ec9f5827a47518964))
* **web:** untangle the dashboard and the design system ([d26b92a](https://github.com/useplunk/plunk/commit/d26b92a5784a70ad4ce2a1ca805bad93cb2133e7))


### Documentation

* add December's releases to the changelog and wiki ([8c2780b](https://github.com/useplunk/plunk/commit/8c2780ba6fbf1206526d9b024a97a5cea6aaf790))
* **api:** say when a second copy of zod can appear ([d77fd3f](https://github.com/useplunk/plunk/commit/d77fd3f8f22c9fce5e7cf9627f8401f81a86d1fa))
* December changelog, wiki and landing updates ([c67cafd](https://github.com/useplunk/plunk/commit/c67cafd29ec9ff72a11bd602ef01dbe5d8079313))
* describe the API as it works today, with a test that keeps the index complete ([5968313](https://github.com/useplunk/plunk/commit/5968313ac34707eb75bf3f17adf104bce6ddd295))
* **landing:** marketing context, landing playbook and feature-page audit ([c3f8323](https://github.com/useplunk/plunk/commit/c3f83233fc4ec5e2fcd2ab4bff31a4d6c49d89b6))
* **landing:** sync Markdown copies and llms.txt with the pages ([c2e36cf](https://github.com/useplunk/plunk/commit/c2e36cf55bfe37b4abee92a76035e8499dea17c9))
* make the setup instructions match the repository, and drop email props nothing reads ([5c6fbc8](https://github.com/useplunk/plunk/commit/5c6fbc8a4ef3f4942850347f618c27cedd6ff737))

## [0.20.0](https://github.com/useplunk/plunk/compare/v0.19.0...v0.20.0) (2026-12-12)


### Features

* **api-keys:** access templates and a lighter create dialog ([694952e](https://github.com/useplunk/plunk/commit/694952eef8d92d91c1d2916b4b8df522cd08ad58))
* **api-keys:** aligned columns in the keys list for scanning ([aee38e2](https://github.com/useplunk/plunk/commit/aee38e268992008e099a11766130596d56f9cbcb))
* **api-keys:** authenticate secret keys by hash ([6f7ec97](https://github.com/useplunk/plunk/commit/6f7ec97379cd7b041fc816862e96c6f331832e1b))
* **api-keys:** check SMTP AUTH and MAIL FROM against api_keys ([44b794e](https://github.com/useplunk/plunk/commit/44b794eb739a207a8fcc70fe0d5358060bd1fb8d))
* **api-keys:** dashboard key management, step-up prompt and reveal step ([75b506f](https://github.com/useplunk/plunk/commit/75b506f9663e15088afc46c39715266dd24282c1))
* **api-keys:** drop projects.secret (Release B) ([e9a1451](https://github.com/useplunk/plunk/commit/e9a14517a7fede80ac55f13cdb3330d8009a326d))
* **api-keys:** key details as permissions grid, domain tags, history timeline and actions ([f7e99fb](https://github.com/useplunk/plunk/commit/f7e99fb4a052d5bcf2eca99a3144c524d13a5400))
* **api-keys:** key details grouped by permission level, with three facts and actions ([5e25555](https://github.com/useplunk/plunk/commit/5e255558c425e9e643ea23e1462f6e54e08a4451))
* **api-keys:** key management endpoints, step-up and notices ([1e74d1b](https://github.com/useplunk/plunk/commit/1e74d1b1cc74e138fc7720150f62cdb16f485e4c))
* **api-keys:** key rows like the Domains tab, details in labelled columns ([d828647](https://github.com/useplunk/plunk/commit/d828647875142980ecf8840eb5433538153086f1))
* **api-keys:** lay the keys card out like Project settings ([857a7c0](https://github.com/useplunk/plunk/commit/857a7c00484a719dd633327e68b6de46fffd05c9))
* **api-keys:** one grid and even spacing in the key details ([59a8537](https://github.com/useplunk/plunk/commit/59a85377ad5ced085ee08bd9eb1c1a32a6cc28fc))
* **api-keys:** per-resource permissions and sending-domain limits ([a9b1662](https://github.com/useplunk/plunk/commit/a9b1662a6221b4edec3e7bcfbcbc880e7e1cccfe))
* **api-keys:** plain-text values and no duplicate actions in key details ([b2d4238](https://github.com/useplunk/plunk/commit/b2d4238bff00bbd8f37a5c416355025266723a5d))
* **api-keys:** redesign the keys table, details and dialogs ([c233d9a](https://github.com/useplunk/plunk/commit/c233d9a361d0e41f2603249a065197f4d9413203))
* **api-keys:** shared key helpers, api_keys tables and migrations ([43bfc09](https://github.com/useplunk/plunk/commit/43bfc09bb50c7862ef211c6aa9b7e52b00abeb6f))
* **api-keys:** tighter permissions after a route review ([1612fa8](https://github.com/useplunk/plunk/commit/1612fa8eaa94330b965a80ab1e8c8711d2ef3f8e))
* **auth:** add Authentik login ([7aeb97b](https://github.com/useplunk/plunk/commit/7aeb97b52b2633955792369f3c4a039070c06dfa))
* **auth:** add Authentik login ([e2c15a3](https://github.com/useplunk/plunk/commit/e2c15a3923bdf6a2d8518b00be1b4e34abc6d60e))
* **email:** replace coloured callout boxes with notes and detail rows ([e2df363](https://github.com/useplunk/plunk/commit/e2df363d65b28cc40f7e4ab48cecbe678ecfbaa0))
* **i18n:** add Arabic (ar) translation ([b1883df](https://github.com/useplunk/plunk/commit/b1883dfaf5422f0761f60b18381e35ecd685500a))
* **i18n:** add Arabic (ar) translation ([7455096](https://github.com/useplunk/plunk/commit/745509674a911a64205bf34aa8805790b3dd7574))
* **i18n:** add Turkish (tr) translation ([a4264f1](https://github.com/useplunk/plunk/commit/a4264f1bb311023a2dd82a27d17b40fa4c87dbdc))
* **i18n:** add Turkish (tr) translation ([e5b0d1c](https://github.com/useplunk/plunk/commit/e5b0d1cf11e34949ec0085f8c5fc502aa6103aef))
* **security:** refuse cards already used by projects disabled for abuse ([431dc68](https://github.com/useplunk/plunk/commit/431dc68dab76210d038411b51d0090d2f4558061))
* **security:** show why emails didn't arrive on the Security tab ([351f48d](https://github.com/useplunk/plunk/commit/351f48d0031c9a8ebc7176c931893f4d801c46dd))
* **settings:** redesign billing, domains, general and team settings ([e5e586b](https://github.com/useplunk/plunk/commit/e5e586bed641864db336bf38c292cfc96abebe4a))
* **web:** redesign domain setup and add zone file export ([#612](https://github.com/useplunk/plunk/issues/612)) ([7087702](https://github.com/useplunk/plunk/commit/7087702fa1a2236cb1becfdfe1ad7737df83931e))


### Bug Fixes

* **activity:** exclude inbound emails from activity stats ([d260a46](https://github.com/useplunk/plunk/commit/d260a46875872693b83af9027cb6e21c43af4407))
* **activity:** exclude inbound emails from activity stats ([40bb67b](https://github.com/useplunk/plunk/commit/40bb67b9ada596360070d0c14e6d99c05c4ec92a))
* **api-keys:** one rule for which actions a key allows ([ce1a797](https://github.com/useplunk/plunk/commit/ce1a797ffc2cea8e02668beb3f03c2a0bef9e25b))
* **api:** close the regressions found in verification ([407e8d8](https://github.com/useplunk/plunk/commit/407e8d805e673c133705a92e0d36a389282287fb))
* **api:** two gaps the review of the verification fixes found ([8af914e](https://github.com/useplunk/plunk/commit/8af914e5fd2640427024837b9bf122ac0a50a8aa))
* **email:** drop the container shadow that broke platform emails in Gmail ([8337758](https://github.com/useplunk/plunk/commit/833775847e0c96cb9743a12a18e4ce8dfecd9656))
* **security:** compare domains case-insensitively ([37cd9d7](https://github.com/useplunk/plunk/commit/37cd9d7f676e15b02c32521a8116a5c0bda81823))
* **security:** exclude inbound emails from bounce and complaint rates ([2eb24ac](https://github.com/useplunk/plunk/commit/2eb24ac0a2b548f097dd017ab4d0b24d3c4f0fe8))
* **security:** exclude inbound emails from bounce and complaint rates ([45ee6c3](https://github.com/useplunk/plunk/commit/45ee6c372bdcee72d757f80c04bb045e9032d878))
* **smtp:** relay List-* and Sender headers and inline images as sent ([0b07471](https://github.com/useplunk/plunk/commit/0b0747111f59f58516466f91b54fcbf7bdac0719))
* **smtp:** relay List-* and Sender headers and inline images as sent ([0c00255](https://github.com/useplunk/plunk/commit/0c0025571d21f5b0c8d3e78d2661fb61c2b97ec8)), closes [#635](https://github.com/useplunk/plunk/issues/635)
* **web:** encode search term in template selection dialog ([d4e1703](https://github.com/useplunk/plunk/commit/d4e1703886fba8d38ffdb00522c0faf5ae826186))
* **web:** encode search term in template selection dialog ([09a6347](https://github.com/useplunk/plunk/commit/09a6347c281908eac8e3e4f19374e236d9da8a80))
* **web:** onboarding says three DNS records ([3e89463](https://github.com/useplunk/plunk/commit/3e8946320a02934ec37072d1238e87c9633e818d))
* **web:** sandbox the email editor preview iframes ([8cf1f68](https://github.com/useplunk/plunk/commit/8cf1f685b36076a546f72a237ef25ba269499a00))


### Code Refactoring

* **activity:** use EmailSourceType enum for inbound filter ([632752d](https://github.com/useplunk/plunk/commit/632752dde72802cf34fe53d8508c9a153f643c89))
* **api-keys:** one function for a key's state ([53adac2](https://github.com/useplunk/plunk/commit/53adac2ce31c2ac4652f2332dccfe6ebc1eb07d4))
* **api:** build template variables in one place ([67c1384](https://github.com/useplunk/plunk/commit/67c1384460ae3d33df3b1156525899942802b214))
* **api:** controllers hand errors to one handler ([d01a643](https://github.com/useplunk/plunk/commit/d01a643e87123ac2dc9dc171be854cb847cc8d2d))
* **api:** define background jobs as data ([2f1b428](https://github.com/useplunk/plunk/commit/2f1b428aa9a77bb5b7079e4b4ff4250462062dce))
* **api:** one condition language for segments and workflows ([9e4dc58](https://github.com/useplunk/plunk/commit/9e4dc58443779df3baebb3dba0ee847a3f379c87))
* **api:** one error contract, shared with the dashboard ([dddec04](https://github.com/useplunk/plunk/commit/dddec04687017a32702dae3c9b74b55623ac041c))
* **api:** one guarded path for a campaign send ([5cd27e1](https://github.com/useplunk/plunk/commit/5cd27e1dbe14f535e08773177381cabcc7b3571d))
* **api:** one owner each for sessions, accounts and sign-in ([5c07681](https://github.com/useplunk/plunk/commit/5c0768170e0e5b37525ba839b8d689e0ccd65e3c))
* **api:** one owner for a project's disabled state ([6279c70](https://github.com/useplunk/plunk/commit/6279c70f65e8f9f456cc0c9f484fa348535fca4c))
* **api:** one owner for Stripe, out of the controllers ([c6d696e](https://github.com/useplunk/plunk/commit/c6d696e4e6a5b051ccdcc73738a539ecc0f61b23))
* **api:** one path for a domain's verification status ([c987ddb](https://github.com/useplunk/plunk/commit/c987ddb0367dbca04d82ebba5ccd8bef510738e6))
* **api:** one way in and one way through the email pipeline ([f47620c](https://github.com/useplunk/plunk/commit/f47620c59ac51be670e9507cbb8c78c7a31fae5e))
* **api:** one write path for a contact's subscription ([4fd08a4](https://github.com/useplunk/plunk/commit/4fd08a41194f967ef7125d75484d2ddf1b88a145))
* **api:** read every environment variable through constants ([47e4948](https://github.com/useplunk/plunk/commit/47e4948921eb789f5a2ddc712f370c10b8c3e203))
* **api:** remove duplicated key and upload rules ([f8303c7](https://github.com/useplunk/plunk/commit/f8303c73e8b1518d0b51c42d6552256a26735eab))
* **api:** SES webhook logic out of the controller ([b964bb2](https://github.com/useplunk/plunk/commit/b964bb293ffa49b14517e17b4a711dc1e433092e))
* **api:** split workflow triggering out of event recording ([8a5b920](https://github.com/useplunk/plunk/commit/8a5b9208ade92fda164b7845193779a50c40aea7))
* **api:** tests that state and prove behaviour ([3e0f6db](https://github.com/useplunk/plunk/commit/3e0f6db2f9375b84a6d8208018772ac5e9e196a5))
* **api:** untangle the API, one owner per concern ([5001a62](https://github.com/useplunk/plunk/commit/5001a62687c707290bac7b620f4276c29f23eaad))


### Documentation

* **api-keys:** access templates in the API keys page ([dd7760c](https://github.com/useplunk/plunk/commit/dd7760c6d248ae3dc90ab52d9521ee2fe629f288))
* **api-keys:** multiple keys, permissions, domain limits and rolling ([a2a5781](https://github.com/useplunk/plunk/commit/a2a5781e65db8e7ff9a1945d4fb858443aca9ba6))

## [0.19.0](https://github.com/useplunk/plunk/compare/v0.18.0...v0.19.0) (2026-12-04)


### Features

* add two-factor authentication and redesign the auth and account pages ([f96b4bb](https://github.com/useplunk/plunk/commit/f96b4bb7cc778a693f7149095772eb7fc2a67135))
* add two-factor authentication and redesign the auth and account pages ([f966d1f](https://github.com/useplunk/plunk/commit/f966d1fb80bc6105f41e043a47a0446f23b78a1b))
* **auth:** optional Cloudflare Turnstile captcha on login and signup ([d0491e2](https://github.com/useplunk/plunk/commit/d0491e2b3a4c737ca3a6f8ecc6ede3fb80e7c6c9))
* **auth:** Show the terms at signup and record which version was accepted ([84469ac](https://github.com/useplunk/plunk/commit/84469ac13938716b170a00bbf933c9f92ed192fe))
* **billing:** Bill new subscriptions in EUR with Adaptive Pricing ([a342440](https://github.com/useplunk/plunk/commit/a3424401680ae8c2bcd4b26d4b8a2852d5e130fc))
* **billing:** Let projects on an outdated price subscribe again ([7e18c17](https://github.com/useplunk/plunk/commit/7e18c178209c60b9fe130ba91b544871b91789d8))
* **i18n:** add Lithuanian, Latvian and Estonian translations ([571375a](https://github.com/useplunk/plunk/commit/571375a86129e2851bd21b3e8a421981ab463f60))
* **i18n:** add Lithuanian, Latvian and Estonian translations ([626c5bb](https://github.com/useplunk/plunk/commit/626c5bb857d124a46a2484341f2b5de410a765c8))
* **landing:** Advertise pricing in EUR ([94ffa96](https://github.com/useplunk/plunk/commit/94ffa9675cdb2b429b891d1bdd58497a2690acd7))
* **mcp:** serve the MCP server over Streamable HTTP with --http ([098c9d9](https://github.com/useplunk/plunk/commit/098c9d9360be2e3ea9fb0badd4a777a8ae581fa5))
* **mcp:** serve the MCP server over Streamable HTTP with --http ([5f06fe2](https://github.com/useplunk/plunk/commit/5f06fe204a6aa41debde487136ae69235f78157f)), closes [#595](https://github.com/useplunk/plunk/issues/595)
* Store additional details on bounce and complaint events ([2bda149](https://github.com/useplunk/plunk/commit/2bda149c13f81c3c291e216dcb10d4161bb9bd35))
* **web:** regroup the sidebar and fold the footer into the account menu ([4b0c782](https://github.com/useplunk/plunk/commit/4b0c782d588907cdfefb83dd39de6d707fb99a05))
* **web:** smooth out dashboard motion ([1cc72de](https://github.com/useplunk/plunk/commit/1cc72de494daf1a429b4d5bf0d3c2867d000d2b9))
* **wiki:** rebuild the docs on Fumadocs 16.19 with Plunk's own layout ([b2047fa](https://github.com/useplunk/plunk/commit/b2047fa5929aab9be65d15b117f619f9c4ea36d4))
* **wiki:** redesign the docs with Plunk's own layout and brand ([763bef2](https://github.com/useplunk/plunk/commit/763bef28274a492253d3b6c99f316458ac3c6855))
* **wiki:** section search, sentence-case API labels, generated llms.txt ([59f09a4](https://github.com/useplunk/plunk/commit/59f09a45559cfe584f85425b5a636dac51fa3506))


### Bug Fixes

* **activity:** Keep an explicit startDate on every cursor page ([6b4f2aa](https://github.com/useplunk/plunk/commit/6b4f2aad32fe879801ac2f3e1d0a1d4eac3a2c21)), closes [#597](https://github.com/useplunk/plunk/issues/597)
* **api:** Explain why /v1/track rejects secret keys, and fix docs that used one ([c47eda7](https://github.com/useplunk/plunk/commit/c47eda7d1b653a16ed45584ffada4ed839e0cf8a))
* **api:** Explain why /v1/track rejects secret keys, and fix docs that used one ([4952870](https://github.com/useplunk/plunk/commit/4952870007edab4235e122beff1cff893f99de20)), closes [#596](https://github.com/useplunk/plunk/issues/596)
* **api:** Stop the import email check from backtracking on long runs of dots ([1a67c78](https://github.com/useplunk/plunk/commit/1a67c78b73462b6733944f8b78ccfe31b4ecdc83))
* **api:** Stop the import email check from backtracking on long runs of dots ([8e70b5f](https://github.com/useplunk/plunk/commit/8e70b5fb636efedff3764f4eb54a5b9533d3b299))
* correct inbound email activity and address direction ([37e5f81](https://github.com/useplunk/plunk/commit/37e5f818e8087fc5947ecdc399b7f59efed0b342))
* correct inbound email activity and addresses ([84c2dac](https://github.com/useplunk/plunk/commit/84c2dace4519c93abab1aaf35f37aaa740b5bbd9))
* **docker:** run the renamed wiki docs generator with node ([db774d9](https://github.com/useplunk/plunk/commit/db774d936cf210e9cc41b533e6b8dacb482f132a))
* **email:** share custom HTML detection between preview and send ([17c59df](https://github.com/useplunk/plunk/commit/17c59df619b5bf1ce6284970ab55a6c94f88a79b))
* exclude inbound emails before delivered activity pagination ([43e0951](https://github.com/useplunk/plunk/commit/43e09515dcbae46be2757c92a10a9a3e5634f363))
* **mcp:** Guard send confirmation on the HTTP transport ([9f438f5](https://github.com/useplunk/plunk/commit/9f438f5d5830e469d9dca0185ea81256c6b9da52))
* preserve inbound addresses in email preview ([c2ccc3a](https://github.com/useplunk/plunk/commit/c2ccc3aa68199a56c7ea105d88d2b863018822d8))
* **privacy:** Self-host Inter on the dashboard and docs ([2dcc01b](https://github.com/useplunk/plunk/commit/2dcc01b345897a6441501cb16f7ce4a4fac8686c))
* **retention:** clear email attachments with bodies after 90 days ([797dd7a](https://github.com/useplunk/plunk/commit/797dd7aa8b2a937e9708f7deaa8b963723c271b0))
* **retention:** Clear received email bodies after 90 days ([9c2d92c](https://github.com/useplunk/plunk/commit/9c2d92c5ced958bcf341b8544ec4482cd737f7ea))
* **security:** analyse the visible email text in phishing checks ([30dd39a](https://github.com/useplunk/plunk/commit/30dd39a121ec2175240b8f758685267a5e6b46c8))
* **security:** keep quota and abuse counts when sent emails are deleted ([06c8f4b](https://github.com/useplunk/plunk/commit/06c8f4bded56bbe29d19435d90ef55d14e23037b))
* **security:** Name the rule and offer a review when phishing disables a project ([73c45d0](https://github.com/useplunk/plunk/commit/73c45d089efb91778b707ec2f67129d3ece4f879))
* **security:** reject line breaks in attachment content types ([b7eafde](https://github.com/useplunk/plunk/commit/b7eafdef4f7569ad6bbe7617a9a8dee756fba8c4))
* **security:** stop treating domain verification as proof of legitimacy ([dac0c7b](https://github.com/useplunk/plunk/commit/dac0c7bafce04756bb27474b811637e13191aa3f))
* **web:** add noopener,noreferrer to window.open calls ([876179a](https://github.com/useplunk/plunk/commit/876179a575c4ae453f4fbd189a2f90bd77b4b9c8))
* **web:** add noopener,noreferrer to window.open calls ([2dbd3a2](https://github.com/useplunk/plunk/commit/2dbd3a2f3e05e2f174a3e061dff79e9f21282d68))
* **web:** treat spans with unsupported inline styles as custom HTML ([4c782b0](https://github.com/useplunk/plunk/commit/4c782b031e028d2628cbf1af22fb65e0c888b519))
* **web:** treat spans with unsupported inline styles as custom HTML ([2be11cc](https://github.com/useplunk/plunk/commit/2be11ccd1c1f1c1f5e3113fb76f6adf982b81a5c))
* **wiki:** build without git history ([a770d40](https://github.com/useplunk/plunk/commit/a770d4045bcee26b32141f68414a4466fc35d9f6))
* **workflows:** Connect webhooks to the address that passed the SSRF check ([208c781](https://github.com/useplunk/plunk/commit/208c781db6ba383e5da126ddd0c35e155e820e31))
* **workflows:** Honour the requested address family in the webhook DNS lookup ([94783af](https://github.com/useplunk/plunk/commit/94783af204eae05f5d5ad246cb57b60247b62b32))
* **workflows:** Honour the requested address family in the webhook DNS lookup ([73e33be](https://github.com/useplunk/plunk/commit/73e33bee2511ae1cdf9fc865332292dadbe5c7bb))
* **workflows:** Release redirect response bodies in safeFetch ([1b7b21f](https://github.com/useplunk/plunk/commit/1b7b21fc629dd221308c7c1abbdf108310c59196))
* **workflows:** Release redirect response bodies in safeFetch ([b4853b6](https://github.com/useplunk/plunk/commit/b4853b639b503ac9d345d565f05cff192ed8d728))


### Documentation

* Add two-factor authentication and recent releases to the changelog ([f5dd66f](https://github.com/useplunk/plunk/commit/f5dd66f7775271ccec018676af39cc8085972954))
* **wiki:** document two-factor authentication ([1cfba34](https://github.com/useplunk/plunk/commit/1cfba34d8c2813d66aa871adbd2bdac8e480d60b))

## [0.18.0](https://github.com/useplunk/plunk/compare/v0.17.0...v0.18.0) (2026-10-28)


### Features

* Add throttle for transactional emails and workflows ([f228961](https://github.com/useplunk/plunk/commit/f228961320d802ef20cd6eb101cd6891b9eaca04))
* **api:** let headless senders point List-Unsubscribe at their own one-click link ([50be3c9](https://github.com/useplunk/plunk/commit/50be3c9fa322511519301ce1965c079faf9fbcb1))
* let headless senders point List-Unsubscribe at their own one-click link ([d5c5f89](https://github.com/useplunk/plunk/commit/d5c5f8905133c54e8ad8ddb79eef6f937e117e8d))
* Verify SES configuration sets on startup ([2f3cb50](https://github.com/useplunk/plunk/commit/2f3cb509080b98e34165fb7f49895a0ab97283b5))


### Bug Fixes

* **api:** encode non-ASCII headers and attachment filenames ([ea3e7ae](https://github.com/useplunk/plunk/commit/ea3e7aee93200e42804fef6207d3cfa44b55e59d))
* **api:** encode non-ASCII headers and attachment filenames ([de90dae](https://github.com/useplunk/plunk/commit/de90dae23aa5955d228c856ede777c9bdb1a21cf))
* **api:** honour data-plunk-one-click for headless sends only ([6f9cebf](https://github.com/useplunk/plunk/commit/6f9cebf0a6cc5477f5534a8f75761cca2c1d0486))
* **api:** verify request origin on session-authenticated routes ([00177cc](https://github.com/useplunk/plunk/commit/00177ccf819d6efa10ea21c4ad5574091665d813))
* **api:** verify request origin on session-authenticated routes ([6eacbfc](https://github.com/useplunk/plunk/commit/6eacbfcead400135986dbe8519252ef281b43e7a))
* Cancel workflow executions and scheduled campaigns when a project is disabled ([cf2d384](https://github.com/useplunk/plunk/commit/cf2d3844d9b90ab94681b53399580d09cc1f5c12))
* **contacts:** honour the status filter in select-all bulk actions ([0fe3b07](https://github.com/useplunk/plunk/commit/0fe3b07a58b56da4d0e7703e14917784666f569c))
* **contacts:** honour the status filter in select-all bulk actions ([d794c5a](https://github.com/useplunk/plunk/commit/d794c5a67280ba0ff05ad02bfe452f0592d817f5))
* Correctly end job if last step of workflow is delay ([18f18c1](https://github.com/useplunk/plunk/commit/18f18c11cbef8ba37f329af63359cbc8a17771ec))
* **landing:** Remove inbound attachment and threading claims ([beac2e3](https://github.com/useplunk/plunk/commit/beac2e3bba4c3bd50d7f7e1392516058e225a6f2))
* **mcp:** page through campaigns and templates with page/pageSize ([e720913](https://github.com/useplunk/plunk/commit/e72091387ba5f52e2f7f7994b6eab8bab0941d5b))
* **mcp:** page through campaigns and templates with page/pageSize ([28e0aa4](https://github.com/useplunk/plunk/commit/28e0aa4c018882c6b8f6e145e207fec378c24f04))
* **mcp:** read the bare array GET /segments returns in plunk_list_segments ([3de3369](https://github.com/useplunk/plunk/commit/3de3369baba82703de15da19d879b131035bcbbc))
* **mcp:** read the bare array GET /segments returns in plunk_list_segments ([674c2f5](https://github.com/useplunk/plunk/commit/674c2f5e6ed8cb904c642b278daa8e6498b65317))
* Only accept SNS messages from topics in our own AWS account ([4c84f64](https://github.com/useplunk/plunk/commit/4c84f64b4ee4fd6fd99ba2f9946504b53df75ec3))
* **segments:** filter by segment membership without loading members ([5848c60](https://github.com/useplunk/plunk/commit/5848c600e071510ea896d38d33c5728fedc9d4aa))
* **segments:** filter by segment membership without loading members ([d44788f](https://github.com/useplunk/plunk/commit/d44788f5c21cf2f3d8941f654b7539bb2801c04f))
* **segments:** scope referenced segments to the project ([ce58df5](https://github.com/useplunk/plunk/commit/ce58df59e2b9e70b9cf24315e2b650230948a599))
* **templates:** only accept filters that keep the unsubscribe URL intact ([6f2508c](https://github.com/useplunk/plunk/commit/6f2508cfcfba81d7b4e2be40da8859ac187acdfd))
* **templates:** recognise spaced unsubscribe placeholders in the headless warning ([3e7ee20](https://github.com/useplunk/plunk/commit/3e7ee20d6a6587221da2219068ee968441c6c3e4))
* **templates:** recognise spaced unsubscribe variables in the headless warning ([dd2c6c0](https://github.com/useplunk/plunk/commit/dd2c6c09c2a1e87a38da372016dded1df41b471b))
* **webhooks:** ignore opens SES marks as automated ([3c1af34](https://github.com/useplunk/plunk/commit/3c1af34b614da4a1e0aebf014e8f0ebddbbd51b0))
* **webhooks:** ignore opens SES marks as automated ([032b868](https://github.com/useplunk/plunk/commit/032b868cf738005a0e3ddc9a541edcdd00d8970f)), closes [#531](https://github.com/useplunk/plunk/issues/531)
* **web:** refetch project data once the active project is known ([537d5a4](https://github.com/useplunk/plunk/commit/537d5a489fcb7be4a7bc168fd3f02539ab184393))
* **web:** refetch project data once the active project is known ([b7e1265](https://github.com/useplunk/plunk/commit/b7e1265bf2077fa95bedf94e02f07c3055c9f5b4))
* **web:** start from an empty cache after signing out ([1097f0c](https://github.com/useplunk/plunk/commit/1097f0c00a54e4553af9eaa51075371d6c3f96b4))
* **workflows:** keep cancelled executions from resuming ([189b907](https://github.com/useplunk/plunk/commit/189b9070577f8202db010d66dc467c0d7043c2b8))
* **workflows:** keep cancelled executions from resuming ([7792d6b](https://github.com/useplunk/plunk/commit/7792d6b28e4bb3702cb393f6dc66fb1f1ff70ff6))
* **workflows:** mark only the step that failed ([2c11c81](https://github.com/useplunk/plunk/commit/2c11c81eb8a32d5bc680b6a97b3d79925f692082))
* **workflows:** mark only the step that failed ([ee8db3f](https://github.com/useplunk/plunk/commit/ee8db3f5ff0bf20cfd445cdcc2b436f5e40054cc))
* **workflows:** resume a waiting step once ([d0f5471](https://github.com/useplunk/plunk/commit/d0f5471744996f10ff8e677fcb84a340b55ac0c7))
* **workflows:** resume a waiting step once ([9c333bb](https://github.com/useplunk/plunk/commit/9c333bb046ca37e701418820e54a7fc84311317c))
* **workflows:** treat a zero wait timeout as no limit ([0ab8bf9](https://github.com/useplunk/plunk/commit/0ab8bf94f300f3bb82eedb44b545588beb288bcd))
* **workflows:** treat a zero wait timeout as no limit ([006cc4c](https://github.com/useplunk/plunk/commit/006cc4c7c8f0015105a89303b9a3cc5784ab7073))


### Performance Improvements

* **contacts:** serve the contact field list from Redis ([627f7e9](https://github.com/useplunk/plunk/commit/627f7e9cf3ed71ce7a6b2bab7bebf6ce1a2941e3))
* **contacts:** serve the contact field list from Redis ([af0007f](https://github.com/useplunk/plunk/commit/af0007fd9ea0f3e33af6226adddb4b040f4167d1))


### Code Refactoring

* **web:** correct comments around the active project choice ([df2f38b](https://github.com/useplunk/plunk/commit/df2f38b3569f3cb85b07f066f1cf033b0670dcc8))


### Documentation

* Add open tracking and workflow improvements to the changelog ([1fe84b5](https://github.com/useplunk/plunk/commit/1fe84b5b23eac5b7dd426fdd87ace0a2b1c1813f))
* document data-plunk-one-click for sender-hosted one-click unsubscribe ([77e85b8](https://github.com/useplunk/plunk/commit/77e85b8e3db6b03f1e68e88709c1c859ab806078))
* **tracking:** explain how automatic opens are left out ([9805c18](https://github.com/useplunk/plunk/commit/9805c188ec4e9ffc44918cb1052dc0c754b74796)), closes [#531](https://github.com/useplunk/plunk/issues/531)
* **workflows:** say what cancelling an execution stops ([cf264fa](https://github.com/useplunk/plunk/commit/cf264fa4b1f5d0fba977da44827c0daf8d1afec1))
* **workflows:** suggest the email event names workflows receive ([bf6a6ef](https://github.com/useplunk/plunk/commit/bf6a6ef705673d80d8a07b644ab4267098ac7eb8))
* **workflows:** suggest the email event names workflows receive ([2eac0dd](https://github.com/useplunk/plunk/commit/2eac0dd1ab99eb98a0ae47bc1bd9fdd52da56a47))

## [0.17.0](https://github.com/useplunk/plunk/compare/v0.16.0...v0.17.0) (2026-10-21)


### Features

* add S3_PREFIX to store uploads under a folder in the bucket ([fb0363f](https://github.com/useplunk/plunk/commit/fb0363f8e7a185b818d38cb57dd0fd9904c4f5a1))
* Add unsubscribedAt on email ([0cbd5cb](https://github.com/useplunk/plunk/commit/0cbd5cb7b1fcd86f52281bcb0542b25a6ba035df))
* Add upgrade analytics dashboard ([f9ba5e5](https://github.com/useplunk/plunk/commit/f9ba5e5e597e125a2c4e55f940f76b3d49dae71d))
* Allow multiple projects under one MCP install ([dbd77d1](https://github.com/useplunk/plunk/commit/dbd77d13c845d27c87cbbb1f442c4bbe0bbc6160))
* Correctly identify rejection statuses on verification ([d4621a9](https://github.com/useplunk/plunk/commit/d4621a98c7cae9dd91b27c99c74d943cd5ba5090))
* Enhanced campaign display ([44b4b10](https://github.com/useplunk/plunk/commit/44b4b108fbfb7c7f83f16213ffeafd7fb06a301e))
* Enhanced segment display ([4774e38](https://github.com/useplunk/plunk/commit/4774e38ec87d254fb943e874242b9633ff39302f))
* Enhanced templates display ([c70cacf](https://github.com/useplunk/plunk/commit/c70cacf1e9b4f02b93c466a3d68e1597917d9927))
* Enhanced workflow display ([3d5bcb6](https://github.com/useplunk/plunk/commit/3d5bcb6e924e0e93e9f17e5c3f67c69a0f67906a))
* Remove in-flow verification fee and default to off-session flow ([b91ae18](https://github.com/useplunk/plunk/commit/b91ae188b45867839588ae3ca156e09de9a80db8))
* Show maximum 1 banner on home with additional details ([209baee](https://github.com/useplunk/plunk/commit/209baeea5516528e56a5746d6ac0144bf6371bca))


### Bug Fixes

* Add additional indexes to speed up analytics and search ([ded0e3b](https://github.com/useplunk/plunk/commit/ded0e3b2f831318848b14dd0075936fa8f3e605c))
* Add invoice for verification charges ([756d9f0](https://github.com/useplunk/plunk/commit/756d9f036d887fb9a7994ef4de9033e9fab5743b))
* Add lazy loading of email bodies to speed up activity feed ([76b4efb](https://github.com/useplunk/plunk/commit/76b4efbd9f1c2db4b0260407f6c97c19b2182518))
* **api:** keep username and TLS when parsing REDIS_URL for queues ([d163865](https://github.com/useplunk/plunk/commit/d163865cb2eb878eaad15148917f4aa4eb4d74d2))
* Harmonize deletion and confirmation modals ([12f9f20](https://github.com/useplunk/plunk/commit/12f9f20f7c991b94063c51b7ad03c875e08d90c9))
* Harmonize UI across various pages ([8c8cbda](https://github.com/useplunk/plunk/commit/8c8cbdafc1df4c74fd68fab289eb4a3202918744))
* release please configuration for MCP server ([71969bd](https://github.com/useplunk/plunk/commit/71969bd0e59fbfae20cc657aee0598f01adfc2c6))
* **smtp:** hot-reload renewed TLS certificates without restart ([bc84b4a](https://github.com/useplunk/plunk/commit/bc84b4ada0482f84f9226e3a1afb08900d5d39fe))
* **smtp:** hot-reload renewed TLS certificates without restart ([30a04a4](https://github.com/useplunk/plunk/commit/30a04a445f3a321d7c3400240a01d45860e9176b))
* **smtp:** pick up certificates issued after startup and harden reloads ([873849c](https://github.com/useplunk/plunk/commit/873849cd5542061be840cd4b6073224a0e9fa49b))


### Documentation

* warn that setting S3_PREFIX on an existing install breaks old uploads ([a9350e5](https://github.com/useplunk/plunk/commit/a9350e57d2b56ae2cee555d697462bf095d800ec))

## [0.16.0](https://github.com/useplunk/plunk/compare/v0.15.0...v0.16.0) (2026-10-08)


### Features

* Add automatic conversion to text/plain ([17e840b](https://github.com/useplunk/plunk/commit/17e840b6d039af8b85217ed8c1de3267b75fd615))
* **mcp:** add workflow tools ([68a2c9b](https://github.com/useplunk/plunk/commit/68a2c9b7fdcbdca7b9aef348f1868ceca70babb9))
* **mcp:** add workflow tools ([e509745](https://github.com/useplunk/plunk/commit/e50974557211fb57b4f56450d2bd1c3bbf51f5dd))
* **mcp:** build complete workflows through the MCP server ([70c97b8](https://github.com/useplunk/plunk/commit/70c97b81e2b352d817e054a652cfa64de45670ea))
* **mcp:** build complete workflows through the MCP server ([60ca091](https://github.com/useplunk/plunk/commit/60ca091669c592fcbed18a46a7a7c4a5c4125739))
* Security email templates based on stats ([e2ab14c](https://github.com/useplunk/plunk/commit/e2ab14c747c24e1c7ce0d78c1e97597799e2c63a))


### Bug Fixes

* Accept both data.key and key as valid ([02ea46e](https://github.com/useplunk/plunk/commit/02ea46ed0c2d1eb82bbf1fe22f5846f2b78de059))
* Correctly validate Regex expressions ([f3cd82c](https://github.com/useplunk/plunk/commit/f3cd82cc059ad3842bb659def033f9b61c87f1d8))
* derive cookie and root domains from the Public Suffix List ([b200433](https://github.com/useplunk/plunk/commit/b20043308f45b5352acb92e08214fa4d3acbf344))
* derive cookie and root domains from the Public Suffix List ([0cb966b](https://github.com/useplunk/plunk/commit/0cb966b5244aa04597c1a4aad9c9e36f2773c4bc)), closes [#501](https://github.com/useplunk/plunk/issues/501)
* honor NGINX_PORT in container healthchecks ([70f72e3](https://github.com/useplunk/plunk/commit/70f72e3504326b9719d1045027e8b72edfd8b17d))
* honor NGINX_PORT in container healthchecks ([bb24bee](https://github.com/useplunk/plunk/commit/bb24bee65bf9173656e7d7ac5b049fe255fe22da))
* Minio version in workflows ([cc77d5f](https://github.com/useplunk/plunk/commit/cc77d5f085a58c061b5a3877b77fa861f8292054))
* Only let the metric that moved disable a project ([7b4cd32](https://github.com/useplunk/plunk/commit/7b4cd323770fd747d40a2b36897fc3f289658ee5))
* Only let the metric that moved disable a project ([f9a8184](https://github.com/useplunk/plunk/commit/f9a818489dbc3b0f40e5336ebff09c0cc662bf6b))

## [0.15.0](https://github.com/useplunk/plunk/compare/v0.14.0...v0.15.0) (2026-09-20)


### Features

* Add ability to snooze contacts instead of unsubscribing ([787d200](https://github.com/useplunk/plunk/commit/787d200acd47d4be6b447a6649fc602f59d49e5a))
* Add ability to snooze contacts instead of unsubscribing ([04dab0c](https://github.com/useplunk/plunk/commit/04dab0cd814168b64dca8020b156703e0d93172c))
* Add dedicated events for contact.subscribe and contact.unsubscribe ([ab4a48b](https://github.com/useplunk/plunk/commit/ab4a48b347ab196d5af4655e3aa7d75e1a06e580))
* Add improved tracking for unsubscribes and complaints ([37626cb](https://github.com/useplunk/plunk/commit/37626cb5d5a0a208ed0bc6a2ab1bd4d3be2731ef))
* Add sponsor link in navbar ([32142c3](https://github.com/useplunk/plunk/commit/32142c3d4d76e504ef52dca14e84557cfd8d7175))
* add Welsh translations ([9457556](https://github.com/useplunk/plunk/commit/94575561b88180a8500912cc5a1471b411da6fa3))
* add Welsh translations ([53a655c](https://github.com/useplunk/plunk/commit/53a655c4640f1c6298d6fd02b1e5eaf5b9158df6))
* Archive campaigns ([ea1fb5a](https://github.com/useplunk/plunk/commit/ea1fb5a5b3d7b913b89196c8c3a47385b24932c5))
* Delete account ([93fa1bf](https://github.com/useplunk/plunk/commit/93fa1bf751d9da59b2d90b4a64bcdcd659825764))
* Handle simulated AWS addresses. ([0d502da](https://github.com/useplunk/plunk/commit/0d502da15c33c29ed18cfccff64be30b8bff3298)), closes [#491](https://github.com/useplunk/plunk/issues/491)
* Improved bounce and complaint stats for campaigns ([9b11de5](https://github.com/useplunk/plunk/commit/9b11de581f1bc4bebce134cc0ed9d66589e09733))
* Use campaigns after cancel ([541aca6](https://github.com/useplunk/plunk/commit/541aca613071bf85d6446a0c5bda966414c463f6))


### Bug Fixes

* avoid hidden Unicode warning for Welsh flag ([e3bb563](https://github.com/useplunk/plunk/commit/e3bb563c0bb615a1453eabcf5369289bcf29b0fc))
* Correctly hide email verification banner if features is toggled off ([9d3b600](https://github.com/useplunk/plunk/commit/9d3b6004b91fece20bdc86736e3fd4647153b67c))
* Historical backfill of campaign data and improvements to handling ([2211b25](https://github.com/useplunk/plunk/commit/2211b25c7b8f2586e84bcdd3dae1e9a5ad5c8dff))
* Ignore failed emails to calculate billing limits ([a9532dd](https://github.com/useplunk/plunk/commit/a9532dd049a7d7eda6f29cd866afa619e8dd22f0))
* Incrementation on send for stats ([319cee9](https://github.com/useplunk/plunk/commit/319cee92ca8ba448be7d41e1c46714d1a48a351e))
* Move Minio from Docker Hub to Quay ([1df7bfb](https://github.com/useplunk/plunk/commit/1df7bfb3a5c6bb5bf99301daa5dda1e8a80d2655))
* Move Minio from Docker Hub to Quay ([7215b5f](https://github.com/useplunk/plunk/commit/7215b5f0a27c631745b8a53e6c511dd7eccbd54d))
* Prevent double delivery of bounce and complaint events ([6bb4351](https://github.com/useplunk/plunk/commit/6bb4351c15d8d10366098595fb8d2c667ef6f5b7))
* Remove lock_timeout from migration ([df7afd8](https://github.com/useplunk/plunk/commit/df7afd8d04b78b71193239a7a3356eeda5bd698c))
* use literal Welsh flag emoji ([6acfe33](https://github.com/useplunk/plunk/commit/6acfe338e6940cffb824b6a531b79bf2637d9cf1))
* use Welsh flag emoji ([20361ed](https://github.com/useplunk/plunk/commit/20361ed1f579c6858adf9a37b8ccfd40f0f26f3c))
* **workflows:** validate template ownership ([bb4f544](https://github.com/useplunk/plunk/commit/bb4f5440d4a3374fd8cd2b59d8f7c1e5b49311aa))
* **workflows:** validate template ownership ([9836930](https://github.com/useplunk/plunk/commit/98369303db8fd3bc83f4552edd186446d783ddbd))


### Code Refactoring

* Redesign domain settings for clearer and smoother setup ([2e90539](https://github.com/useplunk/plunk/commit/2e9053949568e25b26613d3fc6fb59104d19d338))


### Documentation

* Add changelog page ([641283b](https://github.com/useplunk/plunk/commit/641283b94ef17a002f92728ce8e53c99da6066c1))

## [0.14.0](https://github.com/useplunk/plunk/compare/v0.13.0...v0.14.0) (2026-08-17)


### Features

* Add additional card verification in worker ([33cc815](https://github.com/useplunk/plunk/commit/33cc81547c2d2d936f2977680239429ef025c6eb))
* Add additional tools to MCP for contacts and campaigns ([24b48cb](https://github.com/useplunk/plunk/commit/24b48cbfbde3cc15b784a3aca1701194305dd9f0))
* Add event context to send email step ([4fa6379](https://github.com/useplunk/plunk/commit/4fa63795a07afea5740bccf7d55c2976d4e0e1b8))
* Add foundations for Plunk MCP Server ([5828309](https://github.com/useplunk/plunk/commit/5828309ce41794bf39d35df49639c5cfe8e3b7fc))
* Add foundations for Plunk MCP Server ([00b0a92](https://github.com/useplunk/plunk/commit/00b0a92bf9dd883f05bd5d44e5fde026e1a35ca2))
* Add foundations for Plunk MCP Server ([7167a0a](https://github.com/useplunk/plunk/commit/7167a0a2bba5992f230292240ef9d582511ec775))
* Add optional rate limiting for track, send and contact endpoints ([05080e7](https://github.com/useplunk/plunk/commit/05080e71714edaa5d13875e313504c748315d39f))
* **web:** highlight Liquid logic tags in the visual editor ([556167d](https://github.com/useplunk/plunk/commit/556167da9085f053fc703abf42be626df0381042))
* **web:** insert logic blocks across lines when starting a fresh line ([bfa3ee9](https://github.com/useplunk/plunk/commit/bfa3ee94c4783e8398e753d5ad3c2a834b46a932))
* **web:** offer case, contains, for/else, comment and raw blocks ([54c8f30](https://github.com/useplunk/plunk/commit/54c8f302fe898a1176c937296d3eff586429aa09))
* **web:** offer ready-made Liquid blocks, and rebuild both suggestion menus ([7c3b2ca](https://github.com/useplunk/plunk/commit/7c3b2ca8fa267261d1950fc18bf6af5edea225ef))
* **web:** report template syntax errors while editing ([c48401b](https://github.com/useplunk/plunk/commit/c48401bd79ea3558f3772dbcd58fac27caf59b02))
* **web:** warn about field references that will never resolve ([066470c](https://github.com/useplunk/plunk/commit/066470c77bcc1a1139d3e5a8ad764b682ad6ae16))


### Bug Fixes

* improve performance tests to work on CI and fix test config ([a3de94d](https://github.com/useplunk/plunk/commit/a3de94d78954129ced8b673fb327712caba318c2))
* **smtp:** preserve Reply-To when relaying to /v1/send ([ce3bcf0](https://github.com/useplunk/plunk/commit/ce3bcf05afb97ab37be944b9b6037d5c60ef8d31))
* **smtp:** preserve Reply-To when relaying to /v1/send ([73d0d5a](https://github.com/useplunk/plunk/commit/73d0d5a6726539e65edbcdb5d5956be6a850d839))
* **templates:** stop rejecting inline bodies on /v1/send ([474034d](https://github.com/useplunk/plunk/commit/474034df9b521a600ca25147b616dcccbba48624))
* **web:** don't warn about the workflow event payload ([1fac3a8](https://github.com/useplunk/plunk/commit/1fac3a883d9b7ec2ca3bc1c9021759333177f08a))


### Performance Improvements

* **templates:** stop re-rendering a template that blew a runtime limit ([e78abb7](https://github.com/useplunk/plunk/commit/e78abb70ce07a9807dc19a420b4fbf9980aed375))


### Code Refactoring

* Remove md documents ([df936f3](https://github.com/useplunk/plunk/commit/df936f342dce295e0ffd31bdc5e76f7740186527))
* **web:** rewrite UX copy for clarity and consistency ([15ecf58](https://github.com/useplunk/plunk/commit/15ecf583c5fa747fbd2e13845f1caf588a879feb))
* **web:** rewrite UX copy for clarity and consistency ([a62001e](https://github.com/useplunk/plunk/commit/a62001e23c78bf512526d35b495e71f51686ffd7))

## [0.13.0](https://github.com/useplunk/plunk/compare/v0.12.0...v0.13.0) (2026-08-09)


### Features

* add email body cleanup job to remove old email content after 90 days ([cef8ce0](https://github.com/useplunk/plunk/commit/cef8ce0b419ae29d3527c8038318bf4be9f62f5d))
* **api:** insert steps mid-transition and validate connections ([6343ef5](https://github.com/useplunk/plunk/commit/6343ef50a9abbeb2e350b611b9c746ba4d5e5c65))
* classify emails and build headers based on email type ([8f23d8a](https://github.com/useplunk/plunk/commit/8f23d8aac479ae4e7d9926965f090c75afd3f6d5)), closes [#411](https://github.com/useplunk/plunk/issues/411)
* hide signup link from login when DISABLE_SIGNUPS is set ([21ea0b8](https://github.com/useplunk/plunk/commit/21ea0b80d63b8897bb74323820e6dacae5ab1feb))
* **i18n:** add Swedish (sv) translations ([1fbaccc](https://github.com/useplunk/plunk/commit/1fbaccccb06f5d94e4e6a65b84f4c03178d10356))
* **i18n:** add Swedish (sv) translations ([bdd5ab7](https://github.com/useplunk/plunk/commit/bdd5ab777befececce5350dfb3755046296beb11))
* implement idempotency for POST /v1/track and POST /v1/send with cleanup job ([94c85ac](https://github.com/useplunk/plunk/commit/94c85acf2441049b866a520d7e083e1b65aa4944))
* insert, disconnect and reconnect steps in the workflow editor ([aa4b011](https://github.com/useplunk/plunk/commit/aa4b011678418e28987ec360db1c196c89a1f759))
* One post click unsubscribe links for Plunk hosted emails ([64b51df](https://github.com/useplunk/plunk/commit/64b51df8301182aa44b47855b1eb15a06cd3ffaa))
* **web:** insert, disconnect and reconnect steps in the workflow editor ([68cd243](https://github.com/useplunk/plunk/commit/68cd2439bd3151eadc85d35a88b1ad582374208c))
* **web:** scope email editor 'Preview as' to the campaign's segment ([abef349](https://github.com/useplunk/plunk/commit/abef34949d8d3106f67211d446e97bb91b2fac5c))
* **web:** scope email editor 'Preview as' to the campaign's segment ([184f019](https://github.com/useplunk/plunk/commit/184f0197238fac37baa4a2536d7cc5519a472bad))


### Bug Fixes

* **api:** close SSRF bypass via IPv6 transition addresses in webhooks ([a60ce6b](https://github.com/useplunk/plunk/commit/a60ce6b87c3b88b23365b6cb2367ca4afcb6f772))
* **api:** close SSRF bypass via IPv6 transition addresses in webhooks ([e71c747](https://github.com/useplunk/plunk/commit/e71c747a84f0858a2861aef9d3034d5bb5f54d87))
* **events:** reject cross-tenant contact and email IDs on event tracking ([7aad5de](https://github.com/useplunk/plunk/commit/7aad5deb3d03895a0a0c7877edc91aaebb389f8f))
* **events:** reject cross-tenant contact and email IDs on event tracking ([6ff7ad0](https://github.com/useplunk/plunk/commit/6ff7ad07b8e6b55e4cc5421fb3d351826aef4f0f))
* refine date filtering logic for activity feeds and pagination ([3b86873](https://github.com/useplunk/plunk/commit/3b868734dafad4453c10667d65b34853aaaf1bba))


### Documentation

* Update OpenAPI spec to reflect implementation ([ff609f8](https://github.com/useplunk/plunk/commit/ff609f8de1f6c08720a977116ac9b75f759e7dc9))

## [0.12.0](https://github.com/useplunk/plunk/compare/v0.11.0...v0.12.0) (2026-06-21)


### Features

* add composite index on campaignId and status for efficient campaign completion checks ([4b752a5](https://github.com/useplunk/plunk/commit/4b752a527b1c4da1cd211869ac33ba124bf8aa66)), closes [#400](https://github.com/useplunk/plunk/issues/400)
* add disabledReason field to projects for better tracking of disable reasons ([94ceadb](https://github.com/useplunk/plunk/commit/94ceadbbe417f0cb3ab72c66bfad9428bdce2d11))
* **api:** allow API key authentication for domain endpoints ([d2496bc](https://github.com/useplunk/plunk/commit/d2496bc51d17657380160dbfc20e099d3f4eadba))
* bulk delete for workflows and campaigns ([a05034e](https://github.com/useplunk/plunk/commit/a05034e517d8811aa941bc6be111fa94491e881a))
* **Contacts:** add subscription status filter and enhance query capabilities ([8564016](https://github.com/useplunk/plunk/commit/85640162ce8461f76df9f125db6119f5eed26e87))
* **contacts:** make email cell a link to the contact detail page ([6759bff](https://github.com/useplunk/plunk/commit/6759bffd2a1f0bfb09b754bb0efdfe5c347ea2b3))
* **contacts:** make email cell a link to the contact detail page ([6d98d51](https://github.com/useplunk/plunk/commit/6d98d512222ffb422bc2a4bef4284a644558b39d))
* **EmailService:** add worker concurrency settings and improve email queue prioritization ([80beb2b](https://github.com/useplunk/plunk/commit/80beb2bb9937101d1723f2d54648060fdcbe6cef))
* extend table view to workflows and campaigns list pages ([e932b2d](https://github.com/useplunk/plunk/commit/e932b2dccb685e46d9a6ff82babd488a5e068e53))
* **i18n:** add Japanese (ja) translations ([e399d0c](https://github.com/useplunk/plunk/commit/e399d0c0bc24e08991c9839a0604cdff4985a995))
* **i18n:** add Japanese (ja) translations ([f34c0e1](https://github.com/useplunk/plunk/commit/f34c0e13dd1146c3310f74c49090f9db1a9ee8ec))
* implement deterministic avatar gradient generation for user accounts ([e0e79cc](https://github.com/useplunk/plunk/commit/e0e79cc8e7bce6f63e871e4630bcf6ed36a36ca0))
* introduce DataTableFilter and FacetedFilterMenu for unified filtering experience ([44e4e45](https://github.com/useplunk/plunk/commit/44e4e454c0ecde66b4881a5831def7bee82d0862))
* make detectCustomHtmlPatterns aware of TipTap's actual capabilities ([9797aed](https://github.com/useplunk/plunk/commit/9797aed47f520aba51bec4e09c9bc4b7762e02f8))
* make detectCustomHtmlPatterns aware of TipTap's actual capabilities ([ba3813e](https://github.com/useplunk/plunk/commit/ba3813e2422d9fe4e252a90242393cada65644dc))
* normalize email addresses for contacts to handle case-variants and whitespace ([05c8041](https://github.com/useplunk/plunk/commit/05c8041a312aaf1328d09ee5b31fb4dbc9ed6e6b)), closes [#403](https://github.com/useplunk/plunk/issues/403)
* refactor DashboardLayout to use DropdownMenu for project and user menus ([9cbd5c0](https://github.com/useplunk/plunk/commit/9cbd5c050eb43a123f1b9f06090aa829796c3a0a))
* render template variables in WEBHOOK step url, headers and body ([bfecf04](https://github.com/useplunk/plunk/commit/bfecf04fa38309804ee19e99b9908caf51c5e039))
* render template variables in WEBHOOK step url, headers and body ([c484da8](https://github.com/useplunk/plunk/commit/c484da88ab7b4635987868e2e3c6fdded68ade8c))
* **SecurityService:** enhance phishing detection by verifying sender domains and institutional TLDs ([6ab4d77](https://github.com/useplunk/plunk/commit/6ab4d77ca9bebd01f75d8799dad23fdec7768b52))
* **SecurityService:** enhance phishing detection by verifying sender domains and institutional TLDs ([edfc399](https://github.com/useplunk/plunk/commit/edfc399061cb7fd079b7f11167a2796df766d8ac))
* table view with sorting, faceted filters, and bulk delete  for templates, workflows, and campaigns ([4ccb3d2](https://github.com/useplunk/plunk/commit/4ccb3d20b1fcfe21f8781777154d05571f3f19c6))
* tanstack table view with sorting, faceted filter, and bulk delete for templates ([55a0c4f](https://github.com/useplunk/plunk/commit/55a0c4fe239f415b54784270365ee0a3b2b312e2))
* **tests:** enhance test database setup and cleanup for improved isolation and performance ([32dd7bb](https://github.com/useplunk/plunk/commit/32dd7bba462a6f4a13d59b8fb03708f971d1eff0))


### Bug Fixes

* coerce boolean and numeric values in custom CSV columns ([4a145f3](https://github.com/useplunk/plunk/commit/4a145f3488bee63c2d82a4a477f6dfaaaaede64b))
* **dashboard:** table empty-state recovery, bulk button sizing, workflow status+steps, header casing ([157ff34](https://github.com/useplunk/plunk/commit/157ff34486a5cd4d716cb7176f6e3e86d7109320))
* **filters:** land templates/workflows/campaigns search inputs at 32px to match filter buttons ([283f402](https://github.com/useplunk/plunk/commit/283f40239dcc81e78d35b39cb9b31f97b435b8d7))
* make email templates, campaigns and workflow search inputs same height as the rest of the app ([8b3657d](https://github.com/useplunk/plunk/commit/8b3657d056938b17f0634c0fe8d664ae1e07cd73))
* safeguard JSON data handling in contacts migration to ensure proper object types ([55a5e4d](https://github.com/useplunk/plunk/commit/55a5e4d31b666bcef65c6de118ad7564d624f2cd))


### Code Refactoring

* **database:** increase Prisma connection pool limits for improved test performance ([71e2277](https://github.com/useplunk/plunk/commit/71e227764319e6fc732aefdebd11f3e844257ef6))
* **SecurityService:** update absolute count ceilings for new projects to improve spam detection ([4de40f4](https://github.com/useplunk/plunk/commit/4de40f40fa300c9e9ed2ed35f367ca4cd601f309))


### Documentation

* add env-var sync rule to CLAUDE.md ([a348d37](https://github.com/useplunk/plunk/commit/a348d37c21ecf1d57845f31210f66a8113fadb8d))
* add new recipe pages for waitlist and sync unsubscribes ([01ec34a](https://github.com/useplunk/plunk/commit/01ec34a8cbbe0f4a158398c0eb8300d847bc29ab))
* correct PHISHING_CONFIDENCE_THRESHOLD default in CLAUDE.md ([5c16679](https://github.com/useplunk/plunk/commit/5c166797b57f2e7b714957824ee1acdcb22c05f2))
* **env:** add wiki-documented vars to apps/api/.env.example ([81315ea](https://github.com/useplunk/plunk/commit/81315eac8eb32a7d2e61617c6a84f349afaf7860))
* **env:** sync .env.self-host.example with missing variables ([1c1c95d](https://github.com/useplunk/plunk/commit/1c1c95d332fb9ab6c2f926f6d51071cfb245ed86))
* **env:** sync env example files, fix CLAUDE.md drift, add process rule ([6ebbb50](https://github.com/useplunk/plunk/commit/6ebbb50f6817f1354f26cc7734631d3b6ded32ed))
* **wiki:** document MAIL_FROM_SUBDOMAIN and NGINX_PORT env vars ([971b98a](https://github.com/useplunk/plunk/commit/971b98a4cc6145571204f5a4ad794aa3d09ea71c))

## [0.11.0](https://github.com/useplunk/plunk/compare/v0.10.0...v0.11.0) (2026-05-13)


### Features

* Ability to change subscription status in workflows ([fadc19d](https://github.com/useplunk/plunk/commit/fadc19d139084550eb442a8b8368edcd6075cad0))
* add 'notTriggeredWithin' operator to segment filters for enhanced event tracking ([0f00ca1](https://github.com/useplunk/plunk/commit/0f00ca1b8c9bd95f2158af845218ef432ab0d498))
* add external link to edit email templates in SendEmailStepDialog and WorkflowBuilder ([4ba43dd](https://github.com/useplunk/plunk/commit/4ba43dd3b64776413f813e091f527aa3e56bfc84))
* add Markdown cut link to footer and page for improved accessibility ([ccd516e](https://github.com/useplunk/plunk/commit/ccd516e4e882921fb1a8a3e87c47710e51e35311))
* add project switching functionality to command palette ([5724ab9](https://github.com/useplunk/plunk/commit/5724ab9536ea4e3bb4e916e963b1f39ba51bb7f3))
* add sanitize-html for improved email content sanitization ([735acff](https://github.com/useplunk/plunk/commit/735acff45423cb537f7aa636b9a9d31830775f93))
* add search functionality to campaigns list with debounce effect ([d114950](https://github.com/useplunk/plunk/commit/d11495061d907bcee699d56987784fa7ebe31bf6))
* add segment membership operators and enhance segment filter functionality ([a3cc622](https://github.com/useplunk/plunk/commit/a3cc62213f40f6a9341113b73b52852292fb9a10))
* add SwitchOffer component to promote switching from competitors for enhanced user engagement ([6195b39](https://github.com/useplunk/plunk/commit/6195b39f3dbdd9fe783b79f9ae7f7942509a49a0))
* add workflow duplication functionality with API endpoint and UI button ([c6340a1](https://github.com/useplunk/plunk/commit/c6340a1dc7385723d4ec30779340218935d814e6))
* enhance campaign scheduling and audience settings UI for better clarity and usability ([7658a59](https://github.com/useplunk/plunk/commit/7658a59b5df4e325ad9eca37356cad3cbb70e942))
* implement bulk contact action selector for improved flexibility in bulk operations ([de6335e](https://github.com/useplunk/plunk/commit/de6335e99999242f81e9eda9a20aeccab80a2de4))
* implement caching for recent activity count to optimize performance and reduce database load ([f22da4a](https://github.com/useplunk/plunk/commit/f22da4add1e455678f380aba8c2fd02012ef6457))
* implement early fraud warning handling in webhooks ([48425d1](https://github.com/useplunk/plunk/commit/48425d1df160a3fd5edb4cbdcc9e6725628db319))
* make MAIL FROM subdomain configurable via MAIL_FROM_SUBDOMAIN env ([463301b](https://github.com/useplunk/plunk/commit/463301b5db27b08b483db3c56a992ac62d6653b8))
* make MAIL FROM subdomain configurable via MAIL_FROM_SUBDOMAIN env var ([e0bf0f6](https://github.com/useplunk/plunk/commit/e0bf0f628af2a155ca3bbc38ef5c2f4ecc0455e6))
* refactor template editing layout for improved usability and clarity ([aaf5ac6](https://github.com/useplunk/plunk/commit/aaf5ac65307266a4d9deb02986b610757e929b49))


### Bug Fixes

* enhance campaign finalization process to handle pending emails and ensure accurate status updates ([2529c9b](https://github.com/useplunk/plunk/commit/2529c9b4282b003a94013259119e98654ae22b46))
* enhance email content parsing and logging for better debugging ([4587e9d](https://github.com/useplunk/plunk/commit/4587e9d670fa3a27fbc1ca7669c8fc75d804e85e))
* enhance project name validation to exclude invisible and decorative characters ([29883ff](https://github.com/useplunk/plunk/commit/29883ffc7104d4beb13965bfa65ea609367ede69))
* enhance Quick Start card layout for improved responsiveness and usability ([649bbf6](https://github.com/useplunk/plunk/commit/649bbf6d6b9db5139295a455c69425a5565d4323))
* handle undefined path in footer component for improved stability ([715961c](https://github.com/useplunk/plunk/commit/715961c007e450731434e5f343acff0debd6a851))
* implement mergeContactData method for efficient contact data updates ([a27d564](https://github.com/useplunk/plunk/commit/a27d564e1af6e5cf72c9ef405650f2475bfd0c86))
* improve iframe height adjustment logic in EmailEditor component ([9e4aa94](https://github.com/useplunk/plunk/commit/9e4aa9443b53ef38a3af1b269f4a949dd57e758f))
* pass DISABLE_SIGNUPS and EMAIL_RATE_LIMIT_PER_SECOND through compose; trim .env.self-host.example ([8a26d60](https://github.com/useplunk/plunk/commit/8a26d605b4aa5fdea0e02a17159c1cae478a7e47))
* pass missing env variables from .env.self-host.example to plunk service ([f178c59](https://github.com/useplunk/plunk/commit/f178c59b5bc461f9ba57dc6f0bac9617feaab4a3))
* replace font loading method with utility function for improved performance ([ba23a1c](https://github.com/useplunk/plunk/commit/ba23a1c6fa70ca6fa0343391fa8d642155ad45c2))
* update activity item colors and backgrounds for improved visual distinction ([e43f70d](https://github.com/useplunk/plunk/commit/e43f70d8a135b048d4e9ed013ffa25f1b2f89687))
* update middleware matcher to exclude webmanifest files ([cbb3bff](https://github.com/useplunk/plunk/commit/cbb3bffcf4f789e9c36912c9b0ce0ba9f6a1d4dd))
* update not found handling in GET route to return 404 response ([7615b62](https://github.com/useplunk/plunk/commit/7615b62945aa1939bf6a5b3638c232509090de60))
* update segment filter logic to retain value and unit, enhance activity name mapping ([d1f357c](https://github.com/useplunk/plunk/commit/d1f357c300c7798d5c8d521e1219e39e7da821dd))
* update segment filter logic to retain value and unit, enhance activity name mapping ([a126563](https://github.com/useplunk/plunk/commit/a1265635420e66b7cdef02a7136fdf9c3aec4418))
* update TemplateSearchPicker to maintain selected template name on change ([2ea1802](https://github.com/useplunk/plunk/commit/2ea1802290a4378d68e3878a44e502ea8541b301))


### Code Refactoring

* convert forwardRef components to function components for consistency ([361ec0b](https://github.com/useplunk/plunk/commit/361ec0b1eb17647696656c6a6d4cddd5b9348b45))
* implement step dialog components for workflow editing ([ed9027b](https://github.com/useplunk/plunk/commit/ed9027b4ef9c37e91c69ed5a90d5b74c08c7a054))
* remove unused .png files ([2d05c3f](https://github.com/useplunk/plunk/commit/2d05c3fbc1ded87880a307943bb93106b18cd406))


### Documentation

* expand documentation with new sections on importing contacts, unsubscribe pages, and API key management ([4ddafdc](https://github.com/useplunk/plunk/commit/4ddafdc0419389818de7e45eb4a0c82c2e9382eb))
* update README to clarify self-hosted alternative and add inbound emails feature ([80ef65e](https://github.com/useplunk/plunk/commit/80ef65e04b8c362f05ae5b7d5710b398a150cce5))

## [0.10.0](https://github.com/useplunk/plunk/compare/v0.9.0...v0.10.0) (2026-05-01)


### Features

* add className prop to EmptyState component for custom styling ([c278a0f](https://github.com/useplunk/plunk/commit/c278a0fd944977d4ea3a0c5a4a43ff4cc0a13aa3))
* add configurable attachment limits for email service ([2eb4079](https://github.com/useplunk/plunk/commit/2eb407993bd5fed3e74be73445185e517c18b994)), closes [#358](https://github.com/useplunk/plunk/issues/358)
* add middleware support for .md file rewrites ([0b3aa28](https://github.com/useplunk/plunk/commit/0b3aa28101d50a734945ce19b924f9aa30631c64))
* add updateActiveProject function for in-place project updates ([6f31fa2](https://github.com/useplunk/plunk/commit/6f31fa2503b11e3a9a37d753086bbb74b42f7bc4))
* enhance contact addition with bulk email lookup and subscription options ([bb72911](https://github.com/useplunk/plunk/commit/bb72911fa25e3a204095e74c07efbc261154ac30))
* enhance contact data handling by filtering empty strings and allowing null to delete fields ([1094651](https://github.com/useplunk/plunk/commit/10946511b019ff76ce5f785a39cc0db4ea9ce820))
* Enhance ease of use of workflow editor ([c910d20](https://github.com/useplunk/plunk/commit/c910d20bb71ff5de4abf95f3f96be9c435342cb4))
* implement CommandPalette for enhanced navigation and recent pages tracking ([1c89ed0](https://github.com/useplunk/plunk/commit/1c89ed083e49148967713e9a9c2f7f8833db07c4))
* implement meter event processing with queue for Stripe billing ([e048fc1](https://github.com/useplunk/plunk/commit/e048fc157080b36f40fbfc4440db51367a2d374b))
* implement phishing detection using OpenRouter API with configurable sampling rate ([2da8b06](https://github.com/useplunk/plunk/commit/2da8b065d08438aa2adea397d8ab2a560e996af6))


### Bug Fixes

* Add in-memory cache for lower-confidence phishing checks ([208c809](https://github.com/useplunk/plunk/commit/208c809a90d0721261e643523b338d05e23e2bf9))
* add new configuration options for phishing detection thresholds ([c0e0ad8](https://github.com/useplunk/plunk/commit/c0e0ad8bc6bfdddea5193191156d18aad440c2b0))
* add project name and sender email parameters to phishing content check ([1637d54](https://github.com/useplunk/plunk/commit/1637d54e1b132dd6864fb1c50d23a388c1c47bf5))
* add project name and sender email parameters to phishing content check ([15294a4](https://github.com/useplunk/plunk/commit/15294a40d88289fa8fd876c9e7c201eb1e2ca956))
* Consistency across buttons and labels ([c1bcd35](https://github.com/useplunk/plunk/commit/c1bcd358cc611594d851414687c04bf7a03759a1))
* Consistency across cards ([517753c](https://github.com/useplunk/plunk/commit/517753c420204510e06decec01db7749894a9265))
* Content negotiation for xml and txt ([c8190b9](https://github.com/useplunk/plunk/commit/c8190b953f9f2e28e6cfa98e72d8dcfbba7e251b))
* Harmonize rings and hover states ([f40cc86](https://github.com/useplunk/plunk/commit/f40cc86cec661899fb862b56ce3e35bf70b33e54))
* improve layout and accessibility of workflow header and buttons ([ab3edd7](https://github.com/useplunk/plunk/commit/ab3edd7dc9030eeb770ffd64087476adf10d2d06))
* log message for projects passing phishing checks ([8628754](https://github.com/useplunk/plunk/commit/862875428d21de03643e8e51126cc59abef95ccb))
* prevent unnecessary state updates in search input effect ([98f1e80](https://github.com/useplunk/plunk/commit/98f1e80fca8253c125ba24c4d84c5be86841e1fa))
* reconcile totalRecipients in CampaignService to prevent stuck campaigns ([4322de9](https://github.com/useplunk/plunk/commit/4322de929a84279370bedcbb4f6b7dcd81145aea)), closes [#348](https://github.com/useplunk/plunk/issues/348)
* **ses:** emit List-Unsubscribe inside the header section, not the body ([11c428d](https://github.com/useplunk/plunk/commit/11c428d4ffe7c8aa87aac4d24148aaa95e01507a))
* standardize step type labels and update visual styles in workflow components ([bdc9b30](https://github.com/useplunk/plunk/commit/bdc9b30ef29396870aa42515b8e688485a4673e8))
* Sync display name in TemplateSearchPicker when initialName changes ([3649392](https://github.com/useplunk/plunk/commit/3649392b475271198cd61295091e8acf708efa25))
* Sync display name in TemplateSearchPicker when initialName changes ([cbde3cc](https://github.com/useplunk/plunk/commit/cbde3cce3fcee382dae04e79a9480e67ad896725))
* turn warning into success log ([b7eb254](https://github.com/useplunk/plunk/commit/b7eb2549d433552f32783b6fb8c192f5afb48ecd))
* update phishing confidence threshold to 95% ([bb78c86](https://github.com/useplunk/plunk/commit/bb78c86c400b60fb0e84c7872e20ad6f7c43c199))
* update project disabled messages for clarity and consistency ([d7eb85f](https://github.com/useplunk/plunk/commit/d7eb85ffdd99177c5e27104779281f5a08fe36a7))
* update project icon colors for improved visibility and consistency ([5f741c6](https://github.com/useplunk/plunk/commit/5f741c66c7f0c9c25c45b26917ff68529d15f958))
* update response format for phishing analysis and improve JSON parsing comment ([91d0d2d](https://github.com/useplunk/plunk/commit/91d0d2d297cb38fe0dfdfd7f73df355e2f51096a))

## [0.9.0](https://github.com/useplunk/plunk/compare/v0.8.0...v0.9.0) (2026-04-20)


### Features

* Add accept/markdown to apps/landing ([df76be1](https://github.com/useplunk/plunk/commit/df76be1b87de14769a219ae0e6c99711edf993a1))
* Add emailId field to webhook events for better correlation with send requests ([ae64c2d](https://github.com/useplunk/plunk/commit/ae64c2dbb5b76f16b562641953f262d76ea0d8e8)), closes [#344](https://github.com/useplunk/plunk/issues/344)
* Add headless template type ([fb5aa87](https://github.com/useplunk/plunk/commit/fb5aa8796a8550be7a70fdd91616c9a41ed3047d))
* Add onboarding flow ([bd5a085](https://github.com/useplunk/plunk/commit/bd5a0858021b9d74fae07cca5d2a0b8c10deabd7))
* Add type to campaign ([d24259e](https://github.com/useplunk/plunk/commit/d24259e8d202edd1b8c7771a63cc212c982b52e1))
* Block domain changes for disabled projects with appropriate error handling ([44c8657](https://github.com/useplunk/plunk/commit/44c86572c275221b5068605c64958f43a1f96ff4))
* Disable projects on failed payment ([3343e89](https://github.com/useplunk/plunk/commit/3343e891bdbcfee7d17d73a0d7fb181652e7c262))
* Enhance email processing to include parsed HTML body content in inbound email records ([e339508](https://github.com/useplunk/plunk/commit/e3395083db11fdb4b6cfdbace46518792ec132a3)), closes [#342](https://github.com/useplunk/plunk/issues/342)
* Enhance login forms with last used authentication method ([f2ebce0](https://github.com/useplunk/plunk/commit/f2ebce0ef2ac9c9c4e994cb754f67f6fa8a3f465))
* Enhance security metrics handling with new thresholds and improved messaging ([c0b2aba](https://github.com/useplunk/plunk/commit/c0b2abaeca5656743e189f975ab82ff9b25b577b))
* implement AWS SNS signature verification in SecurityService ([b79d416](https://github.com/useplunk/plunk/commit/b79d4166671cc04cc1458d2c24af262af0e16c9e))
* integrate DOMPurify for sanitizing HTML content ([bf12392](https://github.com/useplunk/plunk/commit/bf12392b88fc92b0760333e1b568e3d6d1b6ed74))
* Update new project bounce thresholds for stricter email handling ([5e62f51](https://github.com/useplunk/plunk/commit/5e62f517fc896849c270e795cd31a110b83707cc))


### Bug Fixes

* Enhance email processing to support campaign types and improve unsubscribe logic ([9e2400c](https://github.com/useplunk/plunk/commit/9e2400c6de6f13c498f02c489f956ebf89de36b0))
* Hint custom event names in combobox when no matches are found ([3214f6c](https://github.com/useplunk/plunk/commit/3214f6c42d4ca6ab628e905ac69ed82648ccf47c))
* Implement content negotiation for markdown and html in middleware ([37ed1e4](https://github.com/useplunk/plunk/commit/37ed1e49b78eb9339e7b62fd2fd5b60d451707d6))
* Implement SSRF protection in webhook handling with safeFetch method ([2c5a715](https://github.com/useplunk/plunk/commit/2c5a71518da358927bd5e41035b85fd278790b47))
* Refactor date filtering logic for pagination in ActivityFeed and ActivityService ([52cb2b6](https://github.com/useplunk/plunk/commit/52cb2b6c77bc3912b356887bdd48e9c8b9b1728a))
* Update language validation regex to support locale variants ([7834b9e](https://github.com/useplunk/plunk/commit/7834b9e7ef615ba029a1a091b0c37c8f40eb543c))


### Documentation

* Add content negotiation to apps/wiki ([545d733](https://github.com/useplunk/plunk/commit/545d7337948f41f006f9cb0270b4bfff2b08ed2c))

## [0.8.0](https://github.com/useplunk/plunk/compare/v0.7.1...v0.8.0) (2026-03-31)


### Features

* Add multi-branch workflow conditions (switch/case) ([92949b7](https://github.com/useplunk/plunk/commit/92949b7596740b73d04c30e0e2bcc6305bbdf4a7))
* **i18n:** add Chinese translations (zh-TW, zh-HK, zh-CN) ([33df563](https://github.com/useplunk/plunk/commit/33df5632a3d4068e641687c8d404a6eef4aa4d0e))
* **i18n:** add Italian translation ([7b6872c](https://github.com/useplunk/plunk/commit/7b6872c4b79b0fde4491f02851a2049c846c83d6))


### Bug Fixes

* Adapt SNS Webhook validation regex pattern to also support AWS eusc partition ([7b6540a](https://github.com/useplunk/plunk/commit/7b6540a748a90c10f41b931450ac809e7ae23c01))
* add alt text to email badge image ([3b39d84](https://github.com/useplunk/plunk/commit/3b39d847cd278317723b4b226434c26c49becebe))
* broken links to next-wiki.useplunk.com ([e3ea5fb](https://github.com/useplunk/plunk/commit/e3ea5fb6dcea95b5028f140b77e54d5938497223))
* Connect branches smoothly to original node ([2c3e897](https://github.com/useplunk/plunk/commit/2c3e8970cbc4ad2eb39fd505a4292345c6cae1c0))
* Enhance email step configuration validation and recipient handling ([b50b5af](https://github.com/useplunk/plunk/commit/b50b5af763d8a44b09c7022e1d9135bfca7907f6))
* Enhance email step configuration validation and recipient handling ([a99cde8](https://github.com/useplunk/plunk/commit/a99cde88392450bf719112cb94cc1b9e7c7c1478))
* normalize field references and handle undefined values in JSON ([b9d692c](https://github.com/useplunk/plunk/commit/b9d692cf5b491ab22a40ec69e77ff7bdc62eec63))
* Prevent switching if nodes are attached to multi-branch ([c32b54f](https://github.com/useplunk/plunk/commit/c32b54f588db79a501db456e6075a337dee8ed26))
* update old references to next.useplunk.com ([44987d2](https://github.com/useplunk/plunk/commit/44987d2b5e8028c6f8f26c39e9dec386e1ccf6e1))
* visual editor preview ([4451e92](https://github.com/useplunk/plunk/commit/4451e921caff45dab126006ba103d91816bed696))


### Documentation

* Fix broken links on api overview page ([dc2ce02](https://github.com/useplunk/plunk/commit/dc2ce02d1a4e4d1641728b720ca856cedba719a7))
* Improve self-hosting env variable documentation ([f0ef346](https://github.com/useplunk/plunk/commit/f0ef34646e7593f07a780141e14d6d2b735c1101))

## [0.7.1](https://github.com/useplunk/plunk/compare/v0.7.0...v0.7.1) (2026-03-10)


### Bug Fixes

* Align preview and actual email for templates and campaigns ([cc7fcdb](https://github.com/useplunk/plunk/commit/cc7fcdb4ef31e9dfb4f7403aa93479b6df56719d))


### Documentation

* Add inbound to docs ([6c4cc29](https://github.com/useplunk/plunk/commit/6c4cc295b88db6da8d9edcf23064a3fc8e9f5c36))
* Improve webhook documentation ([f6a32ce](https://github.com/useplunk/plunk/commit/f6a32ce610559050c1ca9978607bd57ac51e906f))

## [0.7.0](https://github.com/useplunk/plunk/compare/v0.6.0...v0.7.0) (2026-03-05)


### Features

* **api:** support inline images in emails using Content-ID ([9b15b93](https://github.com/useplunk/plunk/commit/9b15b93b96344f811d869d103b3b6d344b531811))
* Sort projects alphabetically in the dashboard and fix layout ([64bd094](https://github.com/useplunk/plunk/commit/64bd094b47abbc4feaeb93d97915df57763b3907))
* Static segments ([4b51e38](https://github.com/useplunk/plunk/commit/4b51e386e39ae38d6ea52eb87858de36fa45ab46))


### Bug Fixes

* Add support for STATIC segment type in CampaignService ([7bd098b](https://github.com/useplunk/plunk/commit/7bd098bdd01a8af0dd41ec515880289b1795e5af))
* correct cookie domain for .local TLD hostnames ([59aa784](https://github.com/useplunk/plunk/commit/59aa7845bad69a1768bb88f83cfcea607c447538))
* Correctly set domain status on manual verify ([21af8fe](https://github.com/useplunk/plunk/commit/21af8fe05e0450e8d826a3a01224511a337ca072))
* Do not unsubscribe existing contacts ([2c4d95e](https://github.com/useplunk/plunk/commit/2c4d95e604cbed9189f7ee07c24b1f236fce7990))
* Support any locale on creation ([ec1f4c9](https://github.com/useplunk/plunk/commit/ec1f4c9374e06e3defed3c728be603c10e4e7baa))
* Verify SNS URL before sending fetch request ([b8f1ad9](https://github.com/useplunk/plunk/commit/b8f1ad9ab53c78f8ef063fdc125f397c8bfc7652))


### Documentation

* Static segments ([e8a247f](https://github.com/useplunk/plunk/commit/e8a247fe12b79ae8a25a74485179e93081fe2002))

## [0.6.0](https://github.com/useplunk/plunk/compare/v0.5.0...v0.6.0) (2026-02-19)


### Features

* Ability to change workflow trigger ([eec37ec](https://github.com/useplunk/plunk/commit/eec37ecb31c63888879a1933dba4fd0c6243018b))
* Add billing for inbound ([3330d83](https://github.com/useplunk/plunk/commit/3330d83d08904bc547740bfc9fdcbc5ff214d977))
* Add billing for inbound ([de7ed84](https://github.com/useplunk/plunk/commit/de7ed84fcfddde16a9297c947048e9876712f6fa))
* Add dedicated received type ([f947ee6](https://github.com/useplunk/plunk/commit/f947ee6f22371055801fa9cfc62e15df7851986c))
* **i18n:** Add Spanish language ([9c69c7a](https://github.com/useplunk/plunk/commit/9c69c7a36edd86fdc02b8d0d3e3f8d64ed8ecfa6))


### Bug Fixes

* Enhance email bounce notification with latest bounce details ([e639c72](https://github.com/useplunk/plunk/commit/e639c72e8b940ba1da472d355f930359da7c868b))


### Documentation

* Add receiving emails functionality and update DNS records documentation ([b426986](https://github.com/useplunk/plunk/commit/b42698616a3f7bb079a092375ac886f2a9d7405d))

## [0.5.0](https://github.com/useplunk/plunk/compare/v0.4.0...v0.5.0) (2026-02-17)


### Features

* Ability to disable signups and disable email verification for self-hosters ([9316564](https://github.com/useplunk/plunk/commit/93165644af1ebcd7d5eb1900b13e5e38c1af0262))
* add "olderThan" segment filter operator ([b5fa21a](https://github.com/useplunk/plunk/commit/b5fa21a57cbf491e0438eb29fc9419063fa2aea7))
* Add additional checks for website, NS records and personal emails ([0a67a82](https://github.com/useplunk/plunk/commit/0a67a8278f45d89b1abdf55be1cf251a470595cf))
* Add advanced DNS configuration ([7964563](https://github.com/useplunk/plunk/commit/7964563b620868279f5fb6baab0d7499c41f51ed))
* Add bounce and complaint filter to activity feed ([c85df75](https://github.com/useplunk/plunk/commit/c85df75d539f7e5500a9a109966b0e6d654d4022))
* add documentation link and redirect to WIKI_URI ([4c81d9e](https://github.com/useplunk/plunk/commit/4c81d9ec04003550b140d884f37ebbf13137166d))
* Add inbound handling ([d050b55](https://github.com/useplunk/plunk/commit/d050b55baaf46306be3fb6e5ad683205e158bd65))
* Add initial handling in webhook for inbound ([e01dc40](https://github.com/useplunk/plunk/commit/e01dc4066c5e5eb5e0e69ef92f8a5bb7786e5a91))
* Add initial handling in webhook for inbound ([c286f49](https://github.com/useplunk/plunk/commit/c286f490974d8dfe9c94695c63e6b48216b8052d))
* add minimum thresholds for bounce and complaint rates ([d55dda3](https://github.com/useplunk/plunk/commit/d55dda312718890231d1a428448e607792799c84))
* Add support for custom email recipients in workflow steps ([78d3d22](https://github.com/useplunk/plunk/commit/78d3d224af60cf5b58c6b18fdd0921320912fb09))
* **i18n:** Add Bulgarian translations ([663bc2b](https://github.com/useplunk/plunk/commit/663bc2be8da69733d2bbc53c6b1bfcc36ff55cf8))
* **i18n:** add Czech locale translations ([14c471e](https://github.com/useplunk/plunk/commit/14c471e4cadbe1bbf90e53522134fad3d81ff107))
* **i18n:** add Polish locale translations ([7a6df77](https://github.com/useplunk/plunk/commit/7a6df7760bc73dfe80dcf2d37612e320f6de1d30))
* **i18n:** add Polish locale translations ([d2d779c](https://github.com/useplunk/plunk/commit/d2d779c68f958a6ac0e77b7588e92a5c705a8fd4)), closes [#246](https://github.com/useplunk/plunk/issues/246)
* **i18n:** Add Portuguese translations ([c2afb2d](https://github.com/useplunk/plunk/commit/c2afb2dfab977ae74f3b694601a1f2d0353660a8))
* Integrate NuqsAdapter for improved state management and query handling ([0cf0a26](https://github.com/useplunk/plunk/commit/0cf0a26a97e608f654ed3046c1a46d414557e3ee))
* Remove domain from AWS if no longer in use by other projects ([e6baace](https://github.com/useplunk/plunk/commit/e6baace00d5f7a109e717b8a996bc2cda52cc9fa))


### Bug Fixes

* added missing services:down script, added "win32" to supportedArchitectures for yarn package installation, added missing required WIKI_URI to .env.example of api ([ddbe523](https://github.com/useplunk/plunk/commit/ddbe5237fe7012e197e3b398aebc8e2921a4328a))
* Center "Add Step" nodes below parent nodes and update positions on drag ([e4e334c](https://github.com/useplunk/plunk/commit/e4e334c77a7ba41e5a60b69b9c64fa3bb72f1e74))
* Enhance email activity filtering by adding date range checks ([ad0c17d](https://github.com/useplunk/plunk/commit/ad0c17da566a26a296229c05d9b4e18cf7d401ad))
* Ensure template type is loaded before rendering Select ([8a38766](https://github.com/useplunk/plunk/commit/8a38766c025afd5ef15fee4b7c5baea97a45ec48))
* Implement merging for activity updates to preserve component state ([0d4b694](https://github.com/useplunk/plunk/commit/0d4b694208fd8e516e1f50f7384d1ac5bd6561e0))
* Improve bounce handling logic to differentiate between permanent and transient bounces ([7df43d8](https://github.com/useplunk/plunk/commit/7df43d8553eca93b601915ea4deaf59233e848c7))
* Improve email verification logic by prioritizing MX record checks and clarifying domain existence validation ([26800a8](https://github.com/useplunk/plunk/commit/26800a85538fc90aa05fc43b1cc33cef95d8fb32))
* Refactor Redis keys to prevent multiple messages on concurrent requests ([4db1ccc](https://github.com/useplunk/plunk/commit/4db1ccc3fc59edb0187d8e2223f45bb0bce6deb5))
* Remove 'Optional' label from MAIL FROM Domain and Inbound Email headings ([f9b1354](https://github.com/useplunk/plunk/commit/f9b135446040de099484db66139560f43bbf027e))
* Update contact subscription logic for upsert operations ([a928666](https://github.com/useplunk/plunk/commit/a928666dfcdc65c90602051c79b3c008282674aa))
* Update URL replacement logic to handle runtime paths and add warnings for missing files ([c07816c](https://github.com/useplunk/plunk/commit/c07816c2a1b029d83400128f4720263e975214ad))


### Code Refactoring

* remove unnecessary logging for segment processing ([42ceb6e](https://github.com/useplunk/plunk/commit/42ceb6edc03ebc6f14c6d399e859914ac09f1ab6))


### Documentation

* add webhooks documentation for real-time event handling ([5bce1d7](https://github.com/useplunk/plunk/commit/5bce1d74fffb927bcbb2c7df624fde089101efc8))
* update contacts documentation to include subscription state and email delivery rules ([b4404f6](https://github.com/useplunk/plunk/commit/b4404f698ec28a59f32d728c15c59c8b7765d377))

## [0.4.0](https://github.com/useplunk/plunk/compare/v0.3.0...v0.4.0) (2026-01-08)


### Features

* Add cooldown to resend verification email ([457c829](https://github.com/useplunk/plunk/commit/457c829b2d59debc41ac69f907f758dd5ded1c1a))
* Add email verification on signup ([fb02051](https://github.com/useplunk/plunk/commit/fb02051538029d8a6b806ce69b25fb9e75622693))
* Add forwarding domains as verification check ([e732c76](https://github.com/useplunk/plunk/commit/e732c76490e015b87a9165a98f1f1b5084552f84))
* Add id as reserved field in templates, campaigns and workflows ([7386441](https://github.com/useplunk/plunk/commit/7386441e6137ac9f059a3818895f1b1059e2d99d))
* Add platform emails for domain verification and expiration ([19554e6](https://github.com/useplunk/plunk/commit/19554e6e8f94fbcf74006017454aa83a707617ea))


### Bug Fixes

* Add better validation for sender email ([e75e07f](https://github.com/useplunk/plunk/commit/e75e07f73f5928ded281d2704b0fd06fedeb9077))
* Catch unknown content-type headers ([a5c5754](https://github.com/useplunk/plunk/commit/a5c575444ba698624b3932b4d6414c5ad9df282a))
* Check email volume for 7-day window ([492beb0](https://github.com/useplunk/plunk/commit/492beb095fd7be0cfd3de9761420d7ce1170d56f))
* Copy types build files ([49824af](https://github.com/useplunk/plunk/commit/49824aff93c7ce09caa0cb57cfef68ae296f6626))
* Enhance CORS handling to allow requests with rejection logging ([718251c](https://github.com/useplunk/plunk/commit/718251c67c876352a5dfca7592613e33f6713061))
* Migrate over to new pagination format in dashboard ([8790c45](https://github.com/useplunk/plunk/commit/8790c45edc1374f9649b8438563fc8844a645367))
* Reentry into segment not working after exit ([4dce71a](https://github.com/useplunk/plunk/commit/4dce71a1fe22774391bf0d0e87f1564c3b93b496))
* Refactor CORS handling to allow unrestricted access for public API endpoints ([940c893](https://github.com/useplunk/plunk/commit/940c8938f163879da5be205bcc8bb82ecd69279a))
* Update sentCount on campaign sent for correct overview stats ([ee00eb3](https://github.com/useplunk/plunk/commit/ee00eb34811270473d1f79729853eaada883a477))
* Update template fetching to use Template type and simplify body access ([b6c5471](https://github.com/useplunk/plunk/commit/b6c5471d272e8ba835282691946a418385896c98))
* Update templates data fetching to use PaginatedResponse type ([fa22b82](https://github.com/useplunk/plunk/commit/fa22b8220a909e7234948aeeb2a6734ae51aeec9))


### Documentation

* Add more details about personalisation ([940a4d2](https://github.com/useplunk/plunk/commit/940a4d225b86ba5af5377851ab758a43b3aa71ff))

## [0.3.0](https://github.com/useplunk/plunk/compare/v0.2.0...v0.3.0) (2025-12-29)


### Features

* Ability to overwrite locale on contact level with locale key on data ([7615523](https://github.com/useplunk/plunk/commit/76155232a3383e75e8c7b44a498454b07472852a))
* Add additional banner and information about security metrics ([bc8611a](https://github.com/useplunk/plunk/commit/bc8611a66250eb7747e7acd6e882a740c0028ba1))
* Add bulk actions to contact overview ([726f667](https://github.com/useplunk/plunk/commit/726f66762b890c73041139432524d6c85d6bd709))
* Add email verification and password reset ([1a5607f](https://github.com/useplunk/plunk/commit/1a5607f2780d5a4692492032dd0cd2e7521362d9))
* Add email verification endpoint at /v1/verify ([6a9f6aa](https://github.com/useplunk/plunk/commit/6a9f6aa65a3219c5d4d6f33253cdcf145c3ff20b))
* Add plus address check to /v1/verify ([afc405e](https://github.com/useplunk/plunk/commit/afc405ec028ac9d7333a7817c49f1232278fc28b))
* Add project-scoped language for unsubscribe footer and contact-facing pages ([e1f8263](https://github.com/useplunk/plunk/commit/e1f826357d1e8cff7bd3c2811698734f578836f5))
* Allow to pick currency when starting subscription ([8a136dd](https://github.com/useplunk/plunk/commit/8a136dde55fd1fae1f2a2e285019beb35fc75977))
* Email preview in contact and activity feed ([72dffe1](https://github.com/useplunk/plunk/commit/72dffe12e53ff9d74ef43da2cf653d31e7a4df25))
* **i18n:** add German translations and update supported languages ([a6bd2e7](https://github.com/useplunk/plunk/commit/a6bd2e7dba261a858eab6ab1f782ddc9efb136a5))
* **i18n:** add Hindi translations for contact-facing pages ([ddc14ae](https://github.com/useplunk/plunk/commit/ddc14ae8534eda2e1368f148e0434388008bb7b5)), closes [#246](https://github.com/useplunk/plunk/issues/246)


### Bug Fixes

* Add styling for visual editor emails in preview ([5993b84](https://github.com/useplunk/plunk/commit/5993b842a0f17d66644aaa3057602ae8f3daebc2))
* Correctly reserve fields from being set on contact ([61cea95](https://github.com/useplunk/plunk/commit/61cea95697ccb56c525002b08f76bf57da896837))
* Date filtering not working properly for custom contact data ([97ab0a2](https://github.com/useplunk/plunk/commit/97ab0a2c2c811ac1b8a2b9039ab835e837a3f3be))
* Do not check verification if platform emails are not enabled ([9567144](https://github.com/useplunk/plunk/commit/9567144390512173f7f615db71368c1cd26d9f4d))
* Import no longer case-sensitive about email column ([451dd03](https://github.com/useplunk/plunk/commit/451dd0327f4866fd27343407a84a6c979cfcd70d))
* Pass through email verification if auth type is apiKey ([d7b5d3f](https://github.com/useplunk/plunk/commit/d7b5d3f60ed1af6ca9bf8e2a659204a01ca3acb0))
* Persistence of subscription state for existing contacts ([007a908](https://github.com/useplunk/plunk/commit/007a908e833cdd1b229f485c34c17c6510a55f9c))
* Properly tag events in SegmentFilterBuilder.tsx ([8f725c7](https://github.com/useplunk/plunk/commit/8f725c7c84749eca5647fdbd19d41260f6998d6e))
* Redirect verification link to dashboard instead of landing ([35f5275](https://github.com/useplunk/plunk/commit/35f5275d889b167e0fe75246b29a4ffa632bad46))
* Set auth type before disable check ([862babb](https://github.com/useplunk/plunk/commit/862babb8f5ab47599ce6a841fc988fafa1ec0bbe))
* Variable substitution in transactional emails ([8c03042](https://github.com/useplunk/plunk/commit/8c0304273c2bd1a64718ec56838632aa63447ef8))


### Documentation

* Add locale overwrite to project documentation ([1fc1e23](https://github.com/useplunk/plunk/commit/1fc1e23fce69a870ccf95faf2fff644733de7145))
* Add plus address check to /v1/verify ([0d54b1a](https://github.com/useplunk/plunk/commit/0d54b1a631415a15e504ff5bd4573ddb12cc421a))
* Improve docs with core-concept and guides ([2ddfcec](https://github.com/useplunk/plunk/commit/2ddfceca3606b0d4d832f83fce14c7277b5eaa35))
* Update openapi.json to match actual API outputs ([dc9b88d](https://github.com/useplunk/plunk/commit/dc9b88dedb75535814239b4bc73f62375570998b))

## [0.2.0](https://github.com/useplunk/plunk/compare/v0.1.1...v0.2.0) (2025-12-16)


### Features

* ability to create new campaigns based on templates or previous campaigns ([6b25bbe](https://github.com/useplunk/plunk/commit/6b25bbe2f86e5dd6946ea38a9f34e9c7bdb5fb0f))
* Add improved html editor using CodeMirror ([672f1e6](https://github.com/useplunk/plunk/commit/672f1e6657293860554be1f86167cf4f4403b0ff))
* Add security center and warning for exceeding bounce/complaint rates ([fbd3038](https://github.com/useplunk/plunk/commit/fbd303801f9f1c260c5f8201bf218c9f277fe4d1))
* Added platform emails for billing limits and disabled projects ([2485d2f](https://github.com/useplunk/plunk/commit/2485d2ff1db652e87f8f1307c8ef770edd19bbd1))
* Automatically detect rate limit from AWS with ability to override in .env ([3225c50](https://github.com/useplunk/plunk/commit/3225c5005be42f1443fdca0f8233193ce029c890))
* Improved createdAt and updatedAt visualisation ([1019ba0](https://github.com/useplunk/plunk/commit/1019ba0d82c7cb6a0d4cef5989841ccc28dae776))


### Bug Fixes

* ability to clear reply-to and from name from templates and campaigns ([badb035](https://github.com/useplunk/plunk/commit/badb035585561b276b6e82a363693918810c8214))
* Add additional checks for disabled projects ([863e784](https://github.com/useplunk/plunk/commit/863e784e1c806118204acb3ba489322fe51498ad))
* Add additional checks for disabled projects ([780741e](https://github.com/useplunk/plunk/commit/780741e37f7fec5b822b91c329ebe98428077ba0))
* add additional indexes on event model ([1cd89d1](https://github.com/useplunk/plunk/commit/1cd89d137511ed4a8ae932a10f4f21487fbcee7c))
* Allow changing audience type after creation of campaign ([85b9d7a](https://github.com/useplunk/plunk/commit/85b9d7afe718c803be147475d5fbe13dafd677bf))
* Better highlight warnings in SecurityWarningBanner.tsx ([91eb0f3](https://github.com/useplunk/plunk/commit/91eb0f3a699eb7a51e87addfa122107ce74b4a39))
* Clear notification cache keys when changing billing limits ([e50c33a](https://github.com/useplunk/plunk/commit/e50c33ae4b2d5144a1bfce72ae97d8ede0187d17))
* Correctly show recipient count during creation and edit ([d0191be](https://github.com/useplunk/plunk/commit/d0191be31da8fc894269851a247746ce39a958b2))
* custom relative time to shorten strings for better UI fit ([5e4adb7](https://github.com/useplunk/plunk/commit/5e4adb71ade38cf53e67776ae3524a381641fcfd))
* display email progress instead of scheduling progress for campaigns ([07f875c](https://github.com/useplunk/plunk/commit/07f875c18c03a8d1766040bc40034c1023715fcd))
* Hide upsell banner if billing is not configured ([433e796](https://github.com/useplunk/plunk/commit/433e796c041e8d65068084d5c7729c397956098e))
* Increase z-index of color picker ([769e374](https://github.com/useplunk/plunk/commit/769e3748a0bbbcafdb1f79c9aea22d282e39b513))
* Move react and react-dom to dependencies instead of peerDependency for API ([a555a12](https://github.com/useplunk/plunk/commit/a555a127366f753130c765f9eb4700dc44a8cb7c))
* Move react and react-dom to dependencies instead of peerDependency for API ([f37bfcc](https://github.com/useplunk/plunk/commit/f37bfccbc22a0c2672971ff0e174f49f31301876))
* Only check free tier limits if billing is enabled ([1713b23](https://github.com/useplunk/plunk/commit/1713b2398d5c238058639ac5a0d5cef916a7a1e8))
* Only fetch project members if project Id is defined ([5a0a41c](https://github.com/useplunk/plunk/commit/5a0a41c6bbbb9bd4eefd5ed62e02c0a7c00c1022))
* Overflow of inputs in email editor ([3336fa1](https://github.com/useplunk/plunk/commit/3336fa1e38a29d9c1f69c62259662b1ff2ba6e61))
* Prevent manual tracking of internal events that are automatically tracked ([f34052e](https://github.com/useplunk/plunk/commit/f34052ed73cd78db4e4bf39cab8740ce0b78e93c))
* prevent scheduling of campaign if billing limit reached ([a3bbb1e](https://github.com/useplunk/plunk/commit/a3bbb1ed64ba461cb2f7170c1929f68f22b5bb4d))
* show correct default value for placeholder ([04275e3](https://github.com/useplunk/plunk/commit/04275e3cf59f902d50acb84e756f1c7425171726))
* Unauthenticated users are redirected to login on subscribe/unsubscribe/manage pages ([11ef47b](https://github.com/useplunk/plunk/commit/11ef47b576ec39209f2b9726c1027d06f8bbc03a))
* Update recipient count on create/update of campaign ([ff5c79c](https://github.com/useplunk/plunk/commit/ff5c79cfcf0ac6b351af20345ec639110f206f4b))
* Verify if sending without tracking is possible in SESService ([68f9979](https://github.com/useplunk/plunk/commit/68f99798f8c5944c18b438329b961fdec955ecef))

## [0.1.1](https://github.com/useplunk/plunk/compare/v0.1.0...v0.1.1) (2025-12-08)


### Bug Fixes

* Add additional verification in Oauth controllers ([53ecda9](https://github.com/useplunk/plunk/commit/53ecda9f7a34111785ac3ea3af18cb33460a44af))
* add clear cache button on full-screen loader ([60804c1](https://github.com/useplunk/plunk/commit/60804c12b0b4c4c3ef97e730e4857d41fa1fd021))
* Dedicated token name for next version ([fc535a5](https://github.com/useplunk/plunk/commit/fc535a558fab28045dae9ce978f483e58c72a24f))
* only mark releases as latest ([9d8b4a5](https://github.com/useplunk/plunk/commit/9d8b4a59fbd42420bb595d2a44df93a29214121a))


### Documentation

* dynamic link to Docker Compose for self-hosting ([90f8170](https://github.com/useplunk/plunk/commit/90f8170efbad0cec981a24e7831840aac65d8d70))
* Update AWS setup docs ([f7ac25f](https://github.com/useplunk/plunk/commit/f7ac25f91f4e1dcce301fb325801a67f2a9dee07))

## [0.1.0](https://github.com/useplunk/plunk/compare/v0.0.1...v0.1.0) (2025-12-08)


### Features

* Added ability to overwrite sender mail and name for templates and campaigns ([f1d4d50](https://github.com/useplunk/plunk/commit/f1d4d5073ccd7ddceabfdbd268c5ff142480fb75))
* basic health-checks ([2e69173](https://github.com/useplunk/plunk/commit/2e69173d1378bec8296ce556499f71990ee92375))
* **dashboard:** add status filter for contacts ([45697cf](https://github.com/useplunk/plunk/commit/45697cf6b122266ec3ab35e51e064db48517448d))
* Email attachment support ([0e718d4](https://github.com/useplunk/plunk/commit/0e718d4dba1c8a258eb949cc0590ee14046c080a))
* Increase pagination limits to improve data display and update version to 1.2.1 ([4fe90ad](https://github.com/useplunk/plunk/commit/4fe90adf1e97c85afddeae0ad9e1ecc11dd0609b))
* Optimize data retrieval and add new indexes for performance improvements ([51b40cc](https://github.com/useplunk/plunk/commit/51b40cc06962ad98333a50ac7b4dbd82d8a3fe10))


### Bug Fixes

* Add fixed yarn version ([daa8285](https://github.com/useplunk/plunk/commit/daa8285af59c54c302b805e1d5afa0106567bbf4))
* Add fixed yarn version to Docker build ([ff5c6af](https://github.com/useplunk/plunk/commit/ff5c6af9d730a80d037a84454074dedda5709862))
* Add ref ([4c25a28](https://github.com/useplunk/plunk/commit/4c25a28d69f7f3719b1180924ef1c26958757ba5))
* Add target ([8ca5aea](https://github.com/useplunk/plunk/commit/8ca5aea0ea34f530595c7ec4e1f9b7514ba4e1a9))
* Added Migration ([e2d0d0e](https://github.com/useplunk/plunk/commit/e2d0d0eb0d2989e2668506c48fe55c0e41b29da3))
* Added try/catch to CRON ([c96a007](https://github.com/useplunk/plunk/commit/c96a0074f87f084801289cc9852f27221e4720e9))
* Check if APP_URI has https ([bad18ae](https://github.com/useplunk/plunk/commit/bad18ae559d582181d8c298f3c537c50b4b08851))
* clear Redis key on event deletion ([0ef39ce](https://github.com/useplunk/plunk/commit/0ef39ce3d2ad90be8e83ab97d5076f90642f3cc6))
* Correctly duplicate from ([111e054](https://github.com/useplunk/plunk/commit/111e054fe88997201ebf012602223c92f65d21a6))
* Force node-20 ([0b79bef](https://github.com/useplunk/plunk/commit/0b79bef2cb79cd3f8073884c9b84df733a696bad))
* incorrect domain verification records ([4bb38b9](https://github.com/useplunk/plunk/commit/4bb38b9f43cf495cf08ec6d95466e1b8cea409ce))
* incorrect schema in dashboard ([d69a57d](https://github.com/useplunk/plunk/commit/d69a57d71150e52e12cd1ed475dd16353d5ff9c1))
* move updating the contact to contacts controller ([7c8d3bb](https://github.com/useplunk/plunk/commit/7c8d3bb050fb0c35e0296eeb71d516f0c37329a2))
* Proper reset of contact ([7879e66](https://github.com/useplunk/plunk/commit/7879e6631e8a06020753d7a78583d4a1404b7684))
* refetch contact after awaiting triggers ([7202606](https://github.com/useplunk/plunk/commit/7202606aef0081a1e68f91df3b2e94e67e44ca39))
* refetch contact after awaiting triggers ([3f70be9](https://github.com/useplunk/plunk/commit/3f70be95dde80c04611089f66b1fcaa8eb30655e))
* Remove openssl install ([605a5a0](https://github.com/useplunk/plunk/commit/605a5a0abfbf0d11076440afc07d2f9b2d1ee071))
* return updated contact info ([115ac5f](https://github.com/useplunk/plunk/commit/115ac5fe6c87181fe33de367d88d01ef872ed2af))
* server crash in self-hosted instances ([ccb832d](https://github.com/useplunk/plunk/commit/ccb832d095de7d7b65ee07743ba8cf8025b86948))
* Show project `from` and `name` as backup ([d4bdcbf](https://github.com/useplunk/plunk/commit/d4bdcbf78ecfe7913128f8c5c90e36ee60eb6dca))
* Unlink domain properly executes ([f58149a](https://github.com/useplunk/plunk/commit/f58149a1b168cf931c2a2768345f2a8213fe27a1))
* Update yarn.lock ([ee1651e](https://github.com/useplunk/plunk/commit/ee1651e3902d879047082864a459ff63f7bee57d))
* Version ([5ca4567](https://github.com/useplunk/plunk/commit/5ca45677ffa181b9d288e42f69dc90a2498342af))
* Version ([3a5d05a](https://github.com/useplunk/plunk/commit/3a5d05a65ba38d4abe5f70be4fe1bd195290e055))
* Version ([42e865c](https://github.com/useplunk/plunk/commit/42e865ccbab7799c535a3c18ade4caddffd88f72))
* Version ([b742ab1](https://github.com/useplunk/plunk/commit/b742ab10eb34c52fbd9b9af32e36e3784c2d6fc8))


### Code Refactoring

* remove recipients from campaign data structure ([c40189e](https://github.com/useplunk/plunk/commit/c40189ebbdb80c7e24881191cb1b750d9faffbc1))
