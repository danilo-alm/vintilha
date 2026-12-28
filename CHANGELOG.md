# Changelog

## [0.1.0-beta.5](https://github.com/danilo-alm/vintilha/compare/v0.1.0-beta.4...v0.1.0-beta.5) (2026-12-28)


### ⚠ BREAKING CHANGES

* **ops:** scripts/production.mjs, the prod:* scripts and VINTILHA_ENV_FILE are gone. An installation needs POSTGRES_WEB_PASSWORD, POSTGRES_WORKER_PASSWORD and POSTGRES_MIGRATOR_PASSWORD, which scripts/new-env.sh generates.
* the gcp-kms key provider and its variables no longer exist.
* **connections:** OPEN_FINANCE_PROVIDER, PLUGGY_* and POLP_* no longer have any effect. Each person adds their own Pluggy keys in Connections, and Polp connections are removed.
* **ops:** with COMPOSE_PROFILES=bundled, set OBJECT_STORAGE_ENDPOINT=http://garage:3900 and use 64 hexadecimal digits in OBJECT_STORAGE_SECRET_ACCESS_KEY. Files in the RustFS volume are not migrated.

### What's New

* **categories:** match Pluggy subcategories and search the list ([#14](https://github.com/danilo-alm/vintilha/issues/14)) ([97f4fec](https://github.com/danilo-alm/vintilha/commit/97f4fec7f2c2756d6a8c2ffcbce650d39b4b379b))
* **connections:** let each person use their own Pluggy keys ([#24](https://github.com/danilo-alm/vintilha/issues/24)) ([23e1562](https://github.com/danilo-alm/vintilha/commit/23e1562f06075209ee66c6cec85459da952275a4))
* **connections:** redesign the connections screen ([#13](https://github.com/danilo-alm/vintilha/issues/13)) ([4cf47d9](https://github.com/danilo-alm/vintilha/commit/4cf47d9e6d106aaa7f5348a46c4a7b16afb5be07))
* **mobile:** add the iPhone and Android app ([#17](https://github.com/danilo-alm/vintilha/issues/17)) ([28481da](https://github.com/danilo-alm/vintilha/commit/28481da369225806ee0767b6942207495900a32b))
* **mobile:** attach receipts from the camera, photos or files ([#18](https://github.com/danilo-alm/vintilha/issues/18)) ([010d2b0](https://github.com/danilo-alm/vintilha/commit/010d2b0f969af83939aa365151fad33348457cfb))
* **mobile:** bring the simpler screens to the app ([#21](https://github.com/danilo-alm/vintilha/issues/21)) ([13b0b3e](https://github.com/danilo-alm/vintilha/commit/13b0b3e7dad50795223b4e0e4d94fe74b6dca0c7))
* **ops:** default the storage address to the bundled Garage ([#26](https://github.com/danilo-alm/vintilha/issues/26)) ([b6363a4](https://github.com/danilo-alm/vintilha/commit/b6363a4c4a7c351533b0c528a959bd0733d1bafb))
* **ops:** generate the whole installation with one command ([#33](https://github.com/danilo-alm/vintilha/issues/33)) ([31c7d73](https://github.com/danilo-alm/vintilha/commit/31c7d7365ac55e1bef5e50f95e3564fbc61dafc6))
* **ops:** install and migrate production with Docker Compose alone ([#41](https://github.com/danilo-alm/vintilha/issues/41)) ([85e4aa2](https://github.com/danilo-alm/vintilha/commit/85e4aa29702d87eaa65877e1f3b5abf098b93ded))
* **ops:** publish the bundled PostgreSQL on loopback only ([#40](https://github.com/danilo-alm/vintilha/issues/40)) ([f1f358e](https://github.com/danilo-alm/vintilha/commit/f1f358e59558a231072fdef0f2d2b27af0df715f))
* **ops:** store files in Garage instead of RustFS ([#23](https://github.com/danilo-alm/vintilha/issues/23)) ([57a01ce](https://github.com/danilo-alm/vintilha/commit/57a01ce4e504bcb98a98e7ea7b72addbf4503711))
* **web:** make six screens simpler to read ([#19](https://github.com/danilo-alm/vintilha/issues/19)) ([112f95e](https://github.com/danilo-alm/vintilha/commit/112f95e340170b764972ecd7de4fe8ab28f4cd25))
* **web:** shorten the home page on phones ([#22](https://github.com/danilo-alm/vintilha/issues/22)) ([f457ef5](https://github.com/danilo-alm/vintilha/commit/f457ef5a1a2c131eb5e37adab629f90a55bc9a84))
* **web:** show real unassigned money, explain the trail and share rules ([#16](https://github.com/danilo-alm/vintilha/issues/16)) ([5180ed9](https://github.com/danilo-alm/vintilha/commit/5180ed9f36e779ea833b3efd3c6565341f77d5cb))


### Fixes

* **deps:** patch Next.js and better-auth, move to Node 26 and add Dependabot ([#27](https://github.com/danilo-alm/vintilha/issues/27)) ([5bf653b](https://github.com/danilo-alm/vintilha/commit/5bf653b31f769f7e97f1d4a43c1ddf3cf5d4c45f))
* **mobile:** keep dollar amounts out of recurring items in reais ([#20](https://github.com/danilo-alm/vintilha/issues/20)) ([67f809d](https://github.com/danilo-alm/vintilha/commit/67f809d4787c3a8cc124a7124292276f3feca0a8))
* **open-finance:** import accounts that share transfers with another bank ([#12](https://github.com/danilo-alm/vintilha/issues/12)) ([94e9c43](https://github.com/danilo-alm/vintilha/commit/94e9c434a8a7b8d81c1e2c66f4bb016344eca976))


### Refactoring

* remove Google Cloud KMS ([#31](https://github.com/danilo-alm/vintilha/issues/31)) ([ce124ca](https://github.com/danilo-alm/vintilha/commit/ce124cae34fbd3de8c1b28a1e663944dbba7822e))

## [0.1.0-beta.4](https://github.com/danilo-alm/vintilha/compare/v0.1.0-beta.3...v0.1.0-beta.4) (2026-12-26)


### What's New

* **cards:** show purchase history and search statements ([#10](https://github.com/danilo-alm/vintilha/issues/10)) ([60975b7](https://github.com/danilo-alm/vintilha/commit/60975b75af675ee57df7502ec2a5e6be6c1228a7))
* **ops:** back up production to Cloudflare R2 every day ([b0a313c](https://github.com/danilo-alm/vintilha/commit/b0a313cc4d0e59eecc65659afa77a1ea3f55de0d))
* **web:** rebuild the landing page along the app's trail ([#9](https://github.com/danilo-alm/vintilha/issues/9)) ([b0a313c](https://github.com/danilo-alm/vintilha/commit/b0a313cc4d0e59eecc65659afa77a1ea3f55de0d))

## [0.1.0-beta.3](https://github.com/danilo-alm/vintilha/compare/v0.1.0-beta.2...v0.1.0-beta.3) (2026-12-26)


### What's New

* **accounts:** group the accounts by what they are for and keep each form in one screen ([9ca7dbf](https://github.com/danilo-alm/vintilha/commit/9ca7dbf893ab2fe11d0ab167464c70262f980bb5))
* **cards:** open each card on its statement and pay, buy and create in one screen ([7b59a40](https://github.com/danilo-alm/vintilha/commit/7b59a406ae7b46dd8affa1e6910a12781feb14d5))
* **cards:** start a card with what its current statement already has ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **investments:** move the money of a trade between accounts ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **overview:** open with what is free and the trail that leads there ([0748e7e](https://github.com/danilo-alm/vintilha/commit/0748e7e30a85a31d40c106d611d19675b16eff7e))
* **planning:** show what is ahead, what still fits and how each value is reached ([98e7e2b](https://github.com/danilo-alm/vintilha/commit/98e7e2b3ac40d4dce93f0f24f053e10a09b2dcb9))
* refund, group and filter from where the person is, and fill the phone ([bd51aa4](https://github.com/danilo-alm/vintilha/commit/bd51aa4ec46aba177888ff24d958a71dcd5dce13))
* **sharing:** split an expense with someone from its own form ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **transactions:** lay the movements out by day and month, with the payee beside them ([98547a2](https://github.com/danilo-alm/vintilha/commit/98547a23d03f6736aa8a21aafc3f39f006931fcc))
* **ui:** add the trail tokens, charts and roomier controls ([c1795ce](https://github.com/danilo-alm/vintilha/commit/c1795cee44b74ff4fb5131becb489959e6a8cd26))


### Fixes

* **app:** resolve what the personas found ([#7](https://github.com/danilo-alm/vintilha/issues/7)) ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **balances:** count only what happened until today in the current balance ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **planning:** announce the working day on which a closing invoice is due ([8017343](https://github.com/danilo-alm/vintilha/commit/801734350bbc4f1c4833279ab6d6fafe89b155ac))
* **reports:** show the result with the cards and name each figure ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))
* **ui:** fit values of billions on a phone and keep every target reachable ([34d3ee5](https://github.com/danilo-alm/vintilha/commit/34d3ee5e355547146abae33db821e7933c763530))
* **ui:** keep the confirmation off the values and the summary list valid ([94361bc](https://github.com/danilo-alm/vintilha/commit/94361bc158bf7f3c94931333b9995b67200a2862))
* **ui:** match the approved boards on buttons, fields and bars ([3521bb4](https://github.com/danilo-alm/vintilha/commit/3521bb4c78c4618598ac0c7cce7e690f9c897d18))
* **ui:** read a whole number typed in a money field as whole units ([f02c6b9](https://github.com/danilo-alm/vintilha/commit/f02c6b9bd5d5decea1b02386bdd05d353e04a122))

## [0.1.0-beta.2](https://github.com/danilo-alm/vintilha/compare/v0.1.0-beta.1...v0.1.0-beta.2) (2026-12-25)


### What's New

* **open-finance:** tell the person and the payment method apart from the bank's text ([998347b](https://github.com/danilo-alm/vintilha/commit/998347be9f6800f403ab2b6d6795f8be148d0622))


### Fixes

* **open-finance:** bring in a whole bank at once and record it for what it is ([89c1c4e](https://github.com/danilo-alm/vintilha/commit/89c1c4e9edee8b9193b3b1645732cdaa5e703a83))
* **transactions:** keep what is typed in a detail while its menu closes ([64e2925](https://github.com/danilo-alm/vintilha/commit/64e29257e279db6f95d95d3e362a97f878c5d4b5))

## [0.1.0-beta.1](https://github.com/danilo-alm/vintilha/compare/v0.1.0-beta...v0.1.0-beta.1) (2026-12-25)


### ⚠ BREAKING CHANGES

* /app/assistant, /api/external/ask, /api/external/suggest-category and the AI variables no longer exist.
* **provisioning:** the provision commands no longer accept a JSON document on standard input. They ask for e-mail, name and password; a script can pipe one answer per line.

### What's New

* **provisioning:** ask for the account in the terminal instead of reading JSON ([2d70714](https://github.com/danilo-alm/vintilha/commit/2d70714ec7c19e15d89943022f6182cfb17b00d8))


### Performance

* **deploy:** check the production stores rarely once they are up ([7865ffd](https://github.com/danilo-alm/vintilha/commit/7865ffd7f88baeba9cd3c3cd83c661e5551dee37))


### Refactoring

* remove the unused AI placeholder ([8893755](https://github.com/danilo-alm/vintilha/commit/88937551033c2cc994e1fcaed2dd3a02c80b8732))

## [0.1.0-beta](https://github.com/danilo-alm/vintilha/compare/v0.0.1...v0.1.0-beta) (2026-12-24)


### ⚠ BREAKING CHANGES

* **web:** development databases must be recreated, since the initial migrations changed, and the previous product captures were replaced.

### What's New

* **accounts:** compute the account detail from synced entities ([ad9c11d](https://github.com/danilo-alm/vintilha/commit/ad9c11d8c2f42c72228b657964b9b74db551c34c))
* **accounts:** read the accounts page from synced entities ([1b5a6bf](https://github.com/danilo-alm/vintilha/commit/1b5a6bf236295c2baaf99c5d6826c3edfc9100cd))
* **cache:** cache account and transaction queries in memory ([b277e75](https://github.com/danilo-alm/vintilha/commit/b277e7518d6b9c7447540276dfa7075ad8c902df))
* **cache:** cache card collections in memory ([0bf2d58](https://github.com/danilo-alm/vintilha/commit/0bf2d58a1c86ba7e28d08936763f8246f893882f))
* **cache:** cache import collections in memory ([637d0bf](https://github.com/danilo-alm/vintilha/commit/637d0bf3afc0525fbfde91c2b33da7709bf8213d))
* **cache:** cache remaining private screens in memory ([ccb003a](https://github.com/danilo-alm/vintilha/commit/ccb003a0b9159aad395b96dce081e836d05531f5))
* **cards:** compute the card and charge details from synced entities ([7db1718](https://github.com/danilo-alm/vintilha/commit/7db171878afc3e4f4cfcb1dc970533468339853f))
* **cards:** compute the cards collection from synced entities ([360dc90](https://github.com/danilo-alm/vintilha/commit/360dc909786adcba132bf1e37c58ebfd473f5ea1))
* **currencies:** show exchange rates from synced entities ([bda4634](https://github.com/danilo-alm/vintilha/commit/bda4634731793363f3ed1f60a35f457bbe6d2986))
* **deploy:** run the whole production stack on one server behind its own proxy ([7509c77](https://github.com/danilo-alm/vintilha/commit/7509c77508ee8925bb0dd3890e0a5428ecf1a007))
* **imports:** compute the batch detail from synced entities ([b28032c](https://github.com/danilo-alm/vintilha/commit/b28032cbbc7eafd06f9ee7cd205f31fe3e1464f1))
* **imports:** find the table of a CSV and remember its columns ([a17b104](https://github.com/danilo-alm/vintilha/commit/a17b104f4289d363724256bdceb67e9ad427f61d))
* **imports:** list import batches from synced entities ([c1bda82](https://github.com/danilo-alm/vintilha/commit/c1bda82f903f7ffb84e582e1390a75075b62036a))
* integrar brapi ([572e185](https://github.com/danilo-alm/vintilha/commit/572e1854804a7f45b156bb551cb4ec8d623d3ff0))
* **investments:** compute the asset detail from synced entities ([7fc3d8c](https://github.com/danilo-alm/vintilha/commit/7fc3d8cf46b3b77f03cb3aef72180c740164c912))
* **investments:** compute the portfolio and net worth from synced entities ([a07ce30](https://github.com/danilo-alm/vintilha/commit/a07ce309300a76343234b19725a92a5b2fa01492))
* **notifications:** show the notification center from synced entities ([b7ae559](https://github.com/danilo-alm/vintilha/commit/b7ae55950a2daa04513ba4387c2cab1e6df6b6ba))
* open finance integration ([40dc85b](https://github.com/danilo-alm/vintilha/commit/40dc85b201d62f4eabb80cfd7f3646c951f094e9))
* **open-finance:** choose Pluggy or Polp on the server and run production for the owner ([e12441f](https://github.com/danilo-alm/vintilha/commit/e12441f68ba92c20ce4fee63d97fbce872b17689))
* **organization:** compute the organization screen from synced entities ([d25ca9f](https://github.com/danilo-alm/vintilha/commit/d25ca9f3a1dc4b1aa4ec1df14a3d5c9d8f3dbd05))
* **organization:** widen the icon choice for categories and tags ([3256288](https://github.com/danilo-alm/vintilha/commit/3256288ad669cd623c28ac90a79f4e8e7d00c548))
* **overview:** compute the home from synced entities ([418256d](https://github.com/danilo-alm/vintilha/commit/418256d83efa8b15c4e2531774eeb67842f9cca9))
* pesquisa ticker ([165fc4a](https://github.com/danilo-alm/vintilha/commit/165fc4a21fe68d4916bf80755826b3931661b048))
* **planning:** compute the planning screens from synced entities ([7d9cc19](https://github.com/danilo-alm/vintilha/commit/7d9cc198b79480f556e9980e95802f52932e7aca))
* **reconciliation:** compute the reconciliation detail from synced entities ([126ee70](https://github.com/danilo-alm/vintilha/commit/126ee7082f95755ee40843f076f338936d012113))
* **reconciliation:** list reconciliations from synced entities ([d2792c6](https://github.com/danilo-alm/vintilha/commit/d2792c68c9f651844c838764d7f4b7c2ef7a58d9))
* **reports:** add PDF retention and ready alerts ([c7ce6f1](https://github.com/danilo-alm/vintilha/commit/c7ce6f1c6569154f2e13ead43f6f10b7ba7e00ec))
* sending emails ([6ed6c8a](https://github.com/danilo-alm/vintilha/commit/6ed6c8a81e2969da25de9de22b664cd19cde7f02))
* **sharing:** compute the split detail from synced entities ([ae0a2ff](https://github.com/danilo-alm/vintilha/commit/ae0a2ff4c45f8c7a0bb5a875756558fb5d5d9456))
* **sync:** accept entity ids generated by the client ([3a5fa99](https://github.com/danilo-alm/vintilha/commit/3a5fa990fb784a149b4a8a62ad25e24b2324ce77))
* **sync:** add snapshot, change feed and sync field on writes ([0838bad](https://github.com/danilo-alm/vintilha/commit/0838bad06127c02fa080b339bd5647687a9cc083))
* **sync:** add the in-memory entity store for the web ([4e72bf5](https://github.com/danilo-alm/vintilha/commit/4e72bf5841f3622d2211d9bc6250c2a9b9ddc861))
* **sync:** compact the change log after 90 days ([e456869](https://github.com/danilo-alm/vintilha/commit/e456869eb2f5cc56364b012f6dfee428cc5cd036))
* **sync:** preload every collection and cover the phase 4 acceptance ([f95177d](https://github.com/danilo-alm/vintilha/commit/f95177d8e8a9273b5700042c3f09224e7e10a21c))
* **sync:** record entity changes in a per-tenant log ([3a3a573](https://github.com/danilo-alm/vintilha/commit/3a3a573e9de5b5bfe3a2291643e74ab754c1110d))
* **transactions:** compute the movement detail from synced entities ([2ad815c](https://github.com/danilo-alm/vintilha/commit/2ad815cae23980f2739067613d21f2246c315c77))
* **transactions:** compute the movements screen from synced entities ([1fcb5b7](https://github.com/danilo-alm/vintilha/commit/1fcb5b7feb4d90fdf845f56ba6445b90efac4a40))
* **transactions:** record a movement in one short form for accounts and cards ([2797883](https://github.com/danilo-alm/vintilha/commit/2797883f0b72f62655ba3656dfdd7c66c8538bb4))
* **transactions:** suggest used payees and add a view by payee ([71b3125](https://github.com/danilo-alm/vintilha/commit/71b3125a954ef192cb0307e736ca51ccb4d515bb))
* usar img tools em prod ([3a1a934](https://github.com/danilo-alm/vintilha/commit/3a1a93438a82c2afd4a831dc421b3521be329df3))
* **web:** give the interface motion that answers each action ([ccd6056](https://github.com/danilo-alm/vintilha/commit/ccd60566aa9c54976c83e59aba7d853ce6e85069))
* **web:** open the landing page with the product's own screens ([6c0cdf3](https://github.com/danilo-alm/vintilha/commit/6c0cdf38ca57b3c8e775708da95e7ddcb51a50b4))
* **web:** redesign the app, landing and sign-in and open registration ([3609407](https://github.com/danilo-alm/vintilha/commit/360940785b6a229a9b6ee9e9d5dc6be0f61d00a1))
* **web:** register one question at a time and suggest the likely banks ([02c1580](https://github.com/danilo-alm/vintilha/commit/02c158068a55fbf0c7b2909e5c3e07ad87ff61c6))
* **web:** show the sharing and review screens from synced entities ([50896b5](https://github.com/danilo-alm/vintilha/commit/50896b57906f2168dc477294634a44c848f8fba8))
* worker process ([777994f](https://github.com/danilo-alm/vintilha/commit/777994f1ee0af0d3504eddaf6d70d715663f514c))


### Fixes

* atualiza contador de notificações ([f66ced9](https://github.com/danilo-alm/vintilha/commit/f66ced979b35ed21680ac4aac57549fc122cd19b))
* avoid selected action in block dialog ([1bf0870](https://github.com/danilo-alm/vintilha/commit/1bf0870dd0078459dcd54b8cfa22a7e482546516))
* **balances:** announce a saved reference once when in a dialog ([a07f92f](https://github.com/danilo-alm/vintilha/commit/a07f92fbf6d9619deac8835f76c29a63fc65a81f))
* **cache:** invalidate saved views, attachments and account archive ([a6d3300](https://github.com/danilo-alm/vintilha/commit/a6d330031f4cf62f4607f16ccc4ae10eebda2764))
* **ci:** allow Chromium sandbox in integration job ([bf4445c](https://github.com/danilo-alm/vintilha/commit/bf4445c1b9f45cf35ac7ad59b33119dc5ce771f5))
* error on admin creation ([72f4eac](https://github.com/danilo-alm/vintilha/commit/72f4eac2fc0e3a6627b0d7a3502faa9f2243bf91))
* **homolog:** run host CLI without npm dependencies ([caa8d11](https://github.com/danilo-alm/vintilha/commit/caa8d118d205bd61022dad503c43bf64be617008))
* **imports:** import files of up to 5,000 lines and match transfers by nearby dates ([703d0ae](https://github.com/danilo-alm/vintilha/commit/703d0aeab2b98a7d680324d1a82e05851ab7cb8b))
* **navigation:** suppress pointer-close focus ring ([dd916ae](https://github.com/danilo-alm/vintilha/commit/dd916ae74d12fba4a4fdcfbeaba53580c3470e4d))
* preserve transaction layout when opening filters ([377d3ea](https://github.com/danilo-alm/vintilha/commit/377d3ea460ae8a37377ff8ef5024ec3177dab398))
* **reconciliation:** answer a started reconciliation with 201 Created ([1c89eb6](https://github.com/danilo-alm/vintilha/commit/1c89eb65bbac32aeeb1499b91f64187570448d48))
* **shell:** keep the navigation drawer button disabled until hydrated ([48e7ce0](https://github.com/danilo-alm/vintilha/commit/48e7ce0452395912107cfac3fd0049d86df7a235))
* **sync:** return the committed changes whichever route started the services ([ed26a58](https://github.com/danilo-alm/vintilha/commit/ed26a5863dea17bff036696acb6e7ef28accbf55))
* **ui:** render the asset and reconciliation details on the client ([9360b6e](https://github.com/danilo-alm/vintilha/commit/9360b6ecfb301db5d3682c2a682d6e4a75bb8628))
* **web:** drop the technical limit from sign-in and sign-up ([eb3151a](https://github.com/danilo-alm/vintilha/commit/eb3151aa45789dbad4c9354cc27af7b53178c0a1))
* **web:** hydrate synced screens from the server's empty state ([43fe195](https://github.com/danilo-alm/vintilha/commit/43fe195ee34dcb5e01208fd12973a00f77123411))
* **web:** keep a dialog opened from an empty state aligned to the start ([d97b758](https://github.com/danilo-alm/vintilha/commit/d97b7586bd3f1c6eb8761858a592eedd17b1901d))
* **web:** show long names whole in choice menus ([89132ee](https://github.com/danilo-alm/vintilha/commit/89132ee8d21bb7b19003921aedd20deaea6c4737))
* **web:** size creation dialogs to their content and open choices at once ([b586535](https://github.com/danilo-alm/vintilha/commit/b5865358856694c84eb906dd77550776a4ccb07b))


### Performance

* **identity:** check the session at the edges of a request instead of around every read ([50355d4](https://github.com/danilo-alm/vintilha/commit/50355d4a8a0097e228fc1ba37aa66cdf07dbc46f))
* **ledger:** load only what each write command declares ([aa6594a](https://github.com/danilo-alm/vintilha/commit/aa6594a85b5b7d116b09831d65b59c3874c32674))
* **sync:** stop sending revisions and write new rows in blocks ([fde2900](https://github.com/danilo-alm/vintilha/commit/fde2900a052fc3a6c528d43f6f2089b32260d287))
* **worker:** recompute alerts only when something changed ([7b69fc6](https://github.com/danilo-alm/vintilha/commit/7b69fc6196cc7a20555336218a2bcc97796fbb9f))


### CI

* **release:** publish betas with release-please and deploy each release ([f22c2d9](https://github.com/danilo-alm/vintilha/commit/f22c2d94a34124bf49a885b02748481459b367a2))
