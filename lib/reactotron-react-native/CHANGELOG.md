# Changelog

This file was generated using [@jscutlery/semver](https://github.com/jscutlery/semver).

### [6.0.3](https://github.com/infinitered/reactotron/compare/reactotron-react-native@6.0.2...reactotron-react-native@6.0.3) (2026-12-31)


### Bug Fixes

* **reactotron-react-native:** pick up the latest core-client fixes ([7178ec6](https://github.com/infinitered/reactotron/commit/7178ec67fdf0751edf2b6b4a8bd39b6542240f7b))

### [6.0.2](https://github.com/infinitered/reactotron/compare/reactotron-react-native@6.0.1...reactotron-react-native@6.0.2) (2026-12-31)


### Bug Fixes

* **reactotron-react-native:** make every published declaration compile ([98fa048](https://github.com/infinitered/reactotron/commit/98fa0482e47c25f64d2bcb03fbd37368e6149e96))
* **reactotron-react-native:** publish type declarations that resolve ([15bedd3](https://github.com/infinitered/reactotron/commit/15bedd3d6ca7cac59479fbe559b0ef24f11b1747))
* **reactotron-react-native:** report caught values that have no message ([1080a3c](https://github.com/infinitered/reactotron/commit/1080a3ce6404e0617cdb938a8648e00733644689))
* report real versions and survive bad input and reconnects ([eba0327](https://github.com/infinitered/reactotron/commit/eba0327ec90775847dfd0f662091a604a33d73e8))

### [6.0.1](https://github.com/infinitered/reactotron/compare/reactotron-react-native@6.0.0...reactotron-react-native@6.0.1) (2026-12-31)


### Bug Fixes

* **reactotron-react-native:** prevent duplicate logs/errors on reconnect and fix networking bugs ([#1640](https://github.com/infinitered/reactotron/issues/1640)) ([ce4be11](https://github.com/infinitered/reactotron/commit/ce4be114fc8206ff2222dda583d67f46641e8dd7))

## [6.0.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.3.1...reactotron-react-native@6.0.0) (2026-12-29)


### ⚠ BREAKING CHANGES

* Remove the storybook export, useReactNative storybook option, and storybookSwitcher wrapper from reactotron-react-native. Remove the Storybook command from reactotron-core-contract. Apps can use Storybook's own entry point independently of Reactotron.

### Features

* **asyncStorage:** support regex ignores ([#1559](https://github.com/infinitered/reactotron/issues/1559)) [skip ci] ([95b5b90](https://github.com/infinitered/reactotron/commit/95b5b906d83f675ee56edba6e0deffd61c3e12d5))
* **custom-commands:** add placeholder and sensitive options to command args ([#1456](https://github.com/infinitered/reactotron/issues/1456)) [skip ci] ([71aacf8](https://github.com/infinitered/reactotron/commit/71aacf816f80ad19da2f6fd877cec8940e611186))
* remove Storybook integration ([#1545](https://github.com/infinitered/reactotron/issues/1545)) [skip ci] ([98683df](https://github.com/infinitered/reactotron/commit/98683df490d517c2471d203791f8ffbc440afd93))


### Bug Fixes

* **reactotron-react-native:** capture Request bodies ([#1619](https://github.com/infinitered/reactotron/issues/1619)) [skip ci] ([17f9a5b](https://github.com/infinitered/reactotron/commit/17f9a5b8689ef78046fb33176f9e7b54dfea1784))

### [5.3.1](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.3.0...reactotron-react-native@5.3.1) (2026-08-13)


### Bug Fixes

* **reactotron-react-native:** harden fetch interceptor error isolation and restore ([#1615](https://github.com/infinitered/reactotron/issues/1615)) ([11162d7](https://github.com/infinitered/reactotron/commit/11162d76b450d2edf15532bb88034bda88ab917e)), closes [#1613](https://github.com/infinitered/reactotron/issues/1613) [#1613](https://github.com/infinitered/reactotron/issues/1613) [#1613](https://github.com/infinitered/reactotron/issues/1613) [#1613](https://github.com/infinitered/reactotron/issues/1613) [expo#46397](https://github.com/infinitered/expo/issues/46397)

## [5.3.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.2.0...reactotron-react-native@5.3.0) (2026-08-13)


### Features

* **reactotron-react-native:** track Expo expo/fetch in the networking plugin ([#1613](https://github.com/infinitered/reactotron/issues/1613)) ([78d7258](https://github.com/infinitered/reactotron/commit/78d7258b3b162902f3334c10ee13da6d10bf7093)), closes [#1612](https://github.com/infinitered/reactotron/issues/1612)

## [5.2.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.18...reactotron-react-native@5.2.0) (2026-05-28)


### Features

* **reactotron-react-native:** re-export McpRedaction types for mcpRedaction config ([#1611](https://github.com/infinitered/reactotron/issues/1611)) ([51aa50a](https://github.com/infinitered/reactotron/commit/51aa50a1d6559d7aa0de95b77106d2e96fe5c24b))

### [5.1.18](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.17...reactotron-react-native@5.1.18) (2025-10-13)


### Bug Fixes

* parseErrorStack export in reactotron-react-native ([#1588](https://github.com/infinitered/reactotron/issues/1588)) ([65dd6b7](https://github.com/infinitered/reactotron/commit/65dd6b7555c603c9029f6f24729cfbaeafeef0a7)), closes [#1573](https://github.com/infinitered/reactotron/issues/1573)

### [5.1.17](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.16...reactotron-react-native@5.1.17) (2025-09-16)

### [5.1.16](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.15...reactotron-react-native@5.1.16) (2025-09-09)


### Bug Fixes

* **networking:** vendor in XHRInterceptor implementation instead of importing ([#1571](https://github.com/infinitered/reactotron/issues/1571)) ([a8eed61](https://github.com/infinitered/reactotron/commit/a8eed61624865c46c9b0387cb2b9e1a453eeae8c)), closes [#1569](https://github.com/infinitered/reactotron/issues/1569)

### [5.1.15](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.14...reactotron-react-native@5.1.15) (2025-08-12)


### Bug Fixes

* PLUGIN_DEFAULTS type in asyncStorage.ts ([#1558](https://github.com/infinitered/reactotron/issues/1558)) ([7f718b6](https://github.com/infinitered/reactotron/commit/7f718b6dc7da2b304959ef2b7003e64a04b440f9))

### [5.1.14](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.13...reactotron-react-native@5.1.14) (2025-06-23)


### Bug Fixes

* **networking:** add XHRInterceptor path for RN 0.80 ([#1563](https://github.com/infinitered/reactotron/issues/1563)) ([187cbc1](https://github.com/infinitered/reactotron/commit/187cbc11a8b8abb5b8e91466442d2ffe45fd521c))

### [5.1.13](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.12...reactotron-react-native@5.1.13) (2025-04-22)


### Bug Fixes

* **networking:** require XHRInterceptor based on React Native version ([#1556](https://github.com/infinitered/reactotron/issues/1556)) ([e92a47b](https://github.com/infinitered/reactotron/commit/e92a47bdd640d726689fd034b94b2b1bfc3fe7dd))

### [5.1.12](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.11...reactotron-react-native@5.1.12) (2025-01-07)


### Bug Fixes

* **package.json:** remove "react-native" export condition ([#1530](https://github.com/infinitered/reactotron/issues/1530)) ([47be69f](https://github.com/infinitered/reactotron/commit/47be69fae1e410a22907893a69474857a3e5a854))

### [5.1.11](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.10...reactotron-react-native@5.1.11) (2024-12-23)


### Bug Fixes

* **reactotron-react-native:** only set DevMenu when in __DEV__ ([#1527](https://github.com/infinitered/reactotron/issues/1527) by [@frankcalise](https://github.com/frankcalise) and [@joshuayoes](https://github.com/joshuayoes)) ([5f692ac](https://github.com/infinitered/reactotron/commit/5f692ac953e73d131eaff6e403afc2211ace9ca2)), closes [#1513](https://github.com/infinitered/reactotron/issues/1513)

### [5.1.10](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.9...reactotron-react-native@5.1.10) (2024-11-14)


### Bug Fixes

* Removing react-native-flipper ([#1524](https://github.com/infinitered/reactotron/issues/1524)) ([b1e7022](https://github.com/infinitered/reactotron/commit/b1e7022f8dab52896bc0f058bc877ae767bf1aee)), closes [#1333](https://github.com/infinitered/reactotron/issues/1333)

### [5.1.9](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.8...reactotron-react-native@5.1.9) (2024-10-04)


### Bug Fixes

* **reactotron-react-native:** new arch support ([#1508](https://github.com/infinitered/reactotron/issues/1508) by [@frankcalise](https://github.com/frankcalise)) ([c114e09](https://github.com/infinitered/reactotron/commit/c114e09b8488e1a247faa1621a1679ef9ae3a6f8)), closes [#1486](https://github.com/infinitered/reactotron/issues/1486)

### [5.1.8](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.7...reactotron-react-native@5.1.8) (2024-08-26)

### [5.1.7](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.6...reactotron-react-native@5.1.7) (2024-05-15)

### [5.1.6](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.5...reactotron-react-native@5.1.6) (2024-04-04)

### [5.1.5](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.4...reactotron-react-native@5.1.5) (2024-04-01)

### [5.1.4](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.3...reactotron-react-native@5.1.4) (2024-03-26)

### [5.1.3](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.2...reactotron-react-native@5.1.3) (2024-02-15)

### [5.1.2](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.1...reactotron-react-native@5.1.2) (2024-02-14)

## [5.1.1](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.1.0...reactotron-react-native@5.1.1) (2024-02-14)

## [5.1.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.5...reactotron-react-native@5.1.0) (2024-02-07)


### Features

* **example-app:** Add a LOT of functionality to the demo app ([#1424](https://github.com/infinitered/reactotron/issues/1424)) [skip ci] ([41a539c](https://github.com/infinitered/reactotron/commit/41a539c7e56e968a83ca61b100468f5267865ddd))

### [5.0.5](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4...reactotron-react-native@5.0.5) (2024-01-25)

### Bug Fixes

- **architecture:** Attempt to mitigate compiler error: `Error: Default condition should be last one` ([#1423](https://github.com/infinitered/reactotron/issues/1423)) ([2c7e678](https://github.com/infinitered/reactotron/commit/2c7e678e5afaea79cd01f4ab6e90bd67339fc80a))

### [5.0.4](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.19...reactotron-react-native@5.0.4) (2023-12-05)

### [5.0.4-beta.19](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.18...reactotron-react-native@5.0.4-beta.19) (2023-12-02)

### Features

- **reactotron-react-native:** enable trackGlobalLogs in useReactNative by default ([#1327](https://github.com/infinitered/reactotron/issues/1327)) ([cee53c8](https://github.com/infinitered/reactotron/commit/cee53c884121fdfaee81ec5bd5c697df676839f0)), closes [/github.com/infinitered/ignite/blob/v9.0.4/boilerplate/app/devtools/ReactotronConfig.ts#L149-L178](https://github.com/infinitered//github.com/infinitered/ignite/blob/v9.0.4/boilerplate/app/devtools/ReactotronConfig.ts/issues/L149-L178)

### [5.0.4-beta.18](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.17...reactotron-react-native@5.0.4-beta.18) (2023-12-01)

### Features

- validate workspace package.json, add export condition ([#1326](https://github.com/infinitered/reactotron/issues/1326)) ([ae95cd5](https://github.com/infinitered/reactotron/commit/ae95cd536de187ede034e5183ceeb812f356d273))

### [5.0.4-beta.17](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.16...reactotron-react-native@5.0.4-beta.17) (2023-11-06)

### [5.0.4-beta.16](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.15...reactotron-react-native@5.0.4-beta.16) (2023-10-13)

### [5.0.4-beta.15](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.14...reactotron-react-native@5.0.4-beta.15) (2023-10-02)

### Bug Fixes

- **reactotron-react-native:** remove rn-host-detect, use embedded snippet ([#1311](https://github.com/infinitered/reactotron/issues/1311)) ([61e6243](https://github.com/infinitered/reactotron/commit/61e6243acb392c9c2625e3580509af497208c466)), closes [#1305](https://github.com/infinitered/reactotron/issues/1305) [#1107](https://github.com/infinitered/reactotron/issues/1107) [#815](https://github.com/infinitered/reactotron/issues/815)

### [5.0.4-beta.14](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.13...reactotron-react-native@5.0.4-beta.14) (2023-09-27)

### [5.0.4-beta.13](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.12...reactotron-react-native@5.0.4-beta.13) (2023-09-22)

### [5.0.4-beta.12](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.11...reactotron-react-native@5.0.4-beta.12) (2023-09-08)

### [5.0.4-beta.11](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.10...reactotron-react-native@5.0.4-beta.11) (2023-09-07)

### [5.0.4-beta.10](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.9...reactotron-react-native@5.0.4-beta.10) (2023-09-07)

### [5.0.4-beta.9](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.8...reactotron-react-native@5.0.4-beta.9) (2023-08-25)

### [5.0.4-beta.8](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.7...reactotron-react-native@5.0.4-beta.8) (2023-08-24)

### [5.0.4-beta.7](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.6...reactotron-react-native@5.0.4-beta.7) (2023-07-24)

### [5.0.4-beta.6](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.5...reactotron-react-native@5.0.4-beta.6) (2023-07-20)

### [5.0.4-beta.5](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.4...reactotron-react-native@5.0.4-beta.5) (2023-07-17)

### [5.0.4-beta.4](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.3...reactotron-react-native@5.0.4-beta.4) (2023-07-06)

### [5.0.4-beta.3](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.2...reactotron-react-native@5.0.4-beta.3) (2023-07-03)

### [5.0.4-beta.2](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.1...reactotron-react-native@5.0.4-beta.2) (2023-06-15)

### [5.0.4-beta.1](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-beta.0...reactotron-react-native@5.0.4-beta.1) (2023-06-15)

### [5.0.4-beta.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.7...reactotron-react-native@5.0.4-beta.0) (2023-04-06)

### [5.0.4-alpha.7](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.6...reactotron-react-native@5.0.4-alpha.7) (2023-03-21)

### Bug Fixes

- **package.json:** Update package metadata ([#1276](https://github.com/infinitered/reactotron/issues/1276)) [skip ci] ([07a4020](https://github.com/infinitered/reactotron/commit/07a4020bf528de100a9191bd92a92d835d5ccaa7))
- **reactotron-react-js:** Add stub tests, remove yarn.lock ([8d90df3](https://github.com/infinitered/reactotron/commit/8d90df386381734792bbddafac58df46a9e8ac24))
- **reactotron-react-native:** Set skipLibCheck to true to avoid build error ([b52521b](https://github.com/infinitered/reactotron/commit/b52521b3b11cbdfde1932138f43b0de374690095))

### [5.0.4-alpha.6](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.5...reactotron-react-native@5.0.4-alpha.6) (2023-03-06)

### [5.0.4-alpha.5](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.4...reactotron-react-native@5.0.4-alpha.5) (2023-03-06)

### [5.0.4-alpha.4](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.3...reactotron-react-native@5.0.4-alpha.4) (2023-03-06)

### [5.0.4-alpha.3](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.2...reactotron-react-native@5.0.4-alpha.3) (2023-03-01)

### [5.0.4-alpha.2](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.1...reactotron-react-native@5.0.4-alpha.2) (2023-02-17)

### [5.0.4-alpha.1](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.4-alpha.0...reactotron-react-native@5.0.4-alpha.1) (2023-02-13)

### Features

- **package.json:** update prettier, add format scripts, run format:write ([c330d81](https://github.com/infinitered/reactotron/commit/c330d81426c3f6f371a29a8a00ba9d1d6ce2d97a))

### Bug Fixes

- **config.yml:** remove unused circleci files ([5d40a4d](https://github.com/infinitered/reactotron/commit/5d40a4ddba0b5ac8759216152000f54158d32669))
- **lib:** add yarn test --runInBand ([4f7c49b](https://github.com/infinitered/reactotron/commit/4f7c49bc1ab8074fedbb3285f66d603aefa3d09f))

### [5.0.4-alpha.0](https://github.com/infinitered/reactotron/compare/reactotron-react-native@5.0.3...reactotron-react-native@5.0.4-alpha.0) (2023-02-02)

### Features

- **reactotron-react-native:** add workspace ([7008bf9](https://github.com/infinitered/reactotron/commit/7008bf973d72cbf83f36ccadfbe592b5189c6b13))

### Bug Fixes

- **examples:** copy local file into DemoReactNative ([2b790a6](https://github.com/infinitered/reactotron/commit/2b790a68bd25dc7d487ba48ea9b55389467b735a))
