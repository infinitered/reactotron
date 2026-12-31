# Changelog

This file was generated using [@jscutlery/semver](https://github.com/jscutlery/semver).

### [3.2.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@3.2.0...reactotron-core-ui@3.2.1) (2026-12-31)


### Bug Fixes

* **reactotron-core-ui:** render nested values in the connection entry ([2c55ef0](https://github.com/infinitered/reactotron/commit/2c55ef0ab6750fd97be09b322ad7d5cb788329ea))

## [3.2.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@3.1.2...reactotron-core-ui@3.2.0) (2026-12-30)


### Features

* **state:** copy subscription paths and values ([#1635](https://github.com/infinitered/reactotron/issues/1635)) ([eadae5d](https://github.com/infinitered/reactotron/commit/eadae5d06d6c1415dc630b28345cb958ee75c76c)), closes [#1113](https://github.com/infinitered/reactotron/issues/1113)

### [3.1.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@3.1.1...reactotron-core-ui@3.1.2) (2026-12-30)


### Bug Fixes

* decode Infinity and -Infinity in repaired payloads ([#1636](https://github.com/infinitered/reactotron/issues/1636)) ([4f42e6c](https://github.com/infinitered/reactotron/commit/4f42e6c7306a2221d371168f8c97a57d735e5547))

### [3.1.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@3.1.0...reactotron-core-ui@3.1.1) (2026-12-29)


### Bug Fixes

* **reactotron-core-ui:** make "Copy as cURL" send the logged request ([#1634](https://github.com/infinitered/reactotron/issues/1634)) ([41d0309](https://github.com/infinitered/reactotron/commit/41d030910102d74490f1ea98fbad465dd19fb4d2))

## [3.1.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@3.0.0...reactotron-core-ui@3.1.0) (2026-12-29)


### Features

* add server diagnostics dialog to the desktop app ([#1366](https://github.com/infinitered/reactotron/issues/1366)) ([e895506](https://github.com/infinitered/reactotron/commit/e895506dfc0503ec6a45a785056474136cfd4cac)), closes [#1353](https://github.com/infinitered/reactotron/issues/1353)

## [3.0.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.7.0...reactotron-core-ui@3.0.0) (2026-12-29)


### ⚠ BREAKING CHANGES

* Remove the storybook export, useReactNative storybook option, and storybookSwitcher wrapper from reactotron-react-native. Remove the Storybook command from reactotron-core-contract. Apps can use Storybook's own entry point independently of Reactotron.

### Features

* **custom-commands:** add placeholder and sensitive options to command args ([#1456](https://github.com/infinitered/reactotron/issues/1456)) [skip ci] ([71aacf8](https://github.com/infinitered/reactotron/commit/71aacf816f80ad19da2f6fd877cec8940e611186))
* remove Storybook integration ([#1545](https://github.com/infinitered/reactotron/issues/1545)) [skip ci] ([98683df](https://github.com/infinitered/reactotron/commit/98683df490d517c2471d203791f8ffbc440afd93))


### Bug Fixes

* **reactotron-core-ui:** prevent duplicate action tooltips ([#1584](https://github.com/infinitered/reactotron/issues/1584)) [skip ci] ([dace6ff](https://github.com/infinitered/reactotron/commit/dace6ff8f74bfc95ad862a6b9244a722173f1faa))
* **ui:** handle unexpected timeline payloads ([#1618](https://github.com/infinitered/reactotron/issues/1618)) [skip ci] ([92b2541](https://github.com/infinitered/reactotron/commit/92b254181ec856195a1eeb0c216f8aba2b22ae47))

## [2.7.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.6.3...reactotron-core-ui@2.7.0) (2026-04-06)


### Features

* add MCP server for Claude Code integration ([#1598](https://github.com/infinitered/reactotron/issues/1598)) ([5aba55f](https://github.com/infinitered/reactotron/commit/5aba55fb97d80a69e8176f4c46588937fb507848))
* **reactotron-core-ui:** add copy button for nested objects in API response   ([#1597](https://github.com/infinitered/reactotron/issues/1597)) ([2ad8856](https://github.com/infinitered/reactotron/commit/2ad885683eeed4faf92d6b7728d243d68cb6a3f6))

### [2.6.3](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.6.2...reactotron-core-ui@2.6.3) (2025-10-06)

### [2.6.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.6.1...reactotron-core-ui@2.6.2) (2025-09-16)

### [2.6.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.6.0...reactotron-core-ui@2.6.1) (2025-03-17)


### Bug Fixes

* **reactotron-app:** fix unescaped regex symbols crash ([#1550](https://github.com/infinitered/reactotron/issues/1550) by [@camilossantos2809](https://github.com/camilossantos2809)) ([0ecaa1d](https://github.com/infinitered/reactotron/commit/0ecaa1dd0c89afa869bc80c05fd21356562bfc7b)), closes [#1541](https://github.com/infinitered/reactotron/issues/1541)

## [2.6.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.5.0...reactotron-core-ui@2.6.0) (2025-03-16)


### Features

* **reactotron-app:** show redux diffs in timeline ([#1531](https://github.com/infinitered/reactotron/issues/1531) by [@camilossantos2809](https://github.com/camilossantos2809)) ([77831ae](https://github.com/infinitered/reactotron/commit/77831aeb928d0e63c8828b90efa17caeab67f699)), closes [#496](https://github.com/infinitered/reactotron/issues/496)

## [2.5.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.4.0...reactotron-core-ui@2.5.0) (2025-03-13)


### Features

* **reactotron-app:** add auto light/dark mode switching ([#1547](https://github.com/infinitered/reactotron/issues/1547) by [@arkthur](https://github.com/arkthur)) ([6477628](https://github.com/infinitered/reactotron/commit/6477628979de4dc94a1086efdbbeef6b78cbf312))

## [2.4.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.6...reactotron-core-ui@2.4.0) (2025-01-28)


### Features

* show graphql operation name for graphql requests ([#1521](https://github.com/infinitered/reactotron/issues/1521) by [@yurik256](https://github.com/yurik256)) ([21b9759](https://github.com/infinitered/reactotron/commit/21b9759e03f893961e7eca5514b0cbc6b08941f9))

### [2.3.6](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.5...reactotron-core-ui@2.3.6) (2025-01-07)


### Bug Fixes

* **package.json:** remove "react-native" export condition ([#1530](https://github.com/infinitered/reactotron/issues/1530)) ([47be69f](https://github.com/infinitered/reactotron/commit/47be69fae1e410a22907893a69474857a3e5a854))

### [2.3.5](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.4...reactotron-core-ui@2.3.5) (2024-11-04)


### Bug Fixes

* Handling console.log(null) ([#1520](https://github.com/infinitered/reactotron/issues/1520)) ([98e4805](https://github.com/infinitered/reactotron/commit/98e48053d1d3ab430874b4710b38cb7cd35078bb)), closes [#1517](https://github.com/infinitered/reactotron/issues/1517)

### [2.3.4](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.3...reactotron-core-ui@2.3.4) (2024-10-17)


### Bug Fixes

* **reactotron-app:** Timeline empty state improvements ([#1395](https://github.com/infinitered/reactotron/issues/1395) by [@carlinisaacson](https://github.com/carlinisaacson)) ([f1472d7](https://github.com/infinitered/reactotron/commit/f1472d7863e9640efa74203608769b14b641deec))

### [2.3.3](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.2...reactotron-core-ui@2.3.3) (2024-04-04)

### [2.3.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.1...reactotron-core-ui@2.3.2) (2024-03-26)


### Bug Fixes

* **reactotron-core-ui:** Overlapping timeline layout ([#1457](https://github.com/infinitered/reactotron/issues/1457)) ([12a0215](https://github.com/infinitered/reactotron/commit/12a02152c7beca5518298dff82af24559e0dfb91))

### [2.3.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.3.0...reactotron-core-ui@2.3.1) (2024-03-26)

## [2.3.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.2.1...reactotron-core-ui@2.3.0) (2024-02-16)


### Features

* **reactotron-app:** Timeline deep-search ([#1417](https://github.com/infinitered/reactotron/issues/1417)) ([8d0e952](https://github.com/infinitered/reactotron/commit/8d0e9525ac30e895f38a0c2f99eeda155c14527f)), closes [#1181](https://github.com/infinitered/reactotron/issues/1181)

### [2.2.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.2.0...reactotron-core-ui@2.2.1) (2024-02-14)

## [2.2.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.1.1...reactotron-core-ui@2.2.0) (2024-02-14)


### Features

* **timeline:** Show network request response code in timeline ([#1434](https://github.com/infinitered/reactotron/issues/1434)) ([ff32aa5](https://github.com/infinitered/reactotron/commit/ff32aa5d65dd14d880b3835e5ad3df6fd9647638)), closes [#1282](https://github.com/infinitered/reactotron/issues/1282)

## [2.1.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.1.0...reactotron-core-ui@2.1.1) (2024-02-14)

## [2.1.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.5...reactotron-core-ui@2.1.0) (2024-01-25)


### Features

* **reactotron-app:** JSON view of `AsyncStorage` values ([#1419](https://github.com/infinitered/reactotron/issues/1419)) [skip ci] ([9bfdee4](https://github.com/infinitered/reactotron/commit/9bfdee4bf47c35ec73bf5b2a7bf18b05a18ac7d5)), closes [#947](https://github.com/infinitered/reactotron/issues/947)


### Bug Fixes

* **architecture:** Attempt to mitigate compiler error: `Error: Default condition should be last one` ([#1423](https://github.com/infinitered/reactotron/issues/1423)) ([2c7e678](https://github.com/infinitered/reactotron/commit/2c7e678e5afaea79cd01f4ab6e90bd67339fc80a))

### [2.0.5](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.4...reactotron-core-ui@2.0.5) (2024-01-23)

### [2.0.4](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.3...reactotron-core-ui@2.0.4) (2024-01-18)


### Bug Fixes

* **reactotron-app:** added fontFamily from useTheme to Modal component ([#1401](https://github.com/infinitered/reactotron/issues/1401)) ([af9a78c](https://github.com/infinitered/reactotron/commit/af9a78cb62feae9cdb455a92826eee5908bb99a1))

### [2.0.3](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2...reactotron-core-ui@2.0.3) (2023-12-22)


### Bug Fixes

* **timeline:** selectable api response url ([#1388](https://github.com/infinitered/reactotron/issues/1388) by [@frankcalise](https://github.com/frankcalise)) ([2de4b84](https://github.com/infinitered/reactotron/commit/2de4b84dda4bfd0ca792e4c68248017b8a93222d)), closes [#1375](https://github.com/infinitered/reactotron/issues/1375)

### [2.0.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.24...reactotron-core-ui@2.0.2) (2023-12-05)

### [2.0.2-beta.24](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.23...reactotron-core-ui@2.0.2-beta.24) (2023-12-01)


### Features

* validate workspace package.json, add export condition ([#1326](https://github.com/infinitered/reactotron/issues/1326)) ([ae95cd5](https://github.com/infinitered/reactotron/commit/ae95cd536de187ede034e5183ceeb812f356d273))

### [2.0.2-beta.23](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.22...reactotron-core-ui@2.0.2-beta.23) (2023-11-30)


### Features

* **reactotron:** Add Android `adb` command interface to the Help page. ([#1320](https://github.com/infinitered/reactotron/issues/1320)) ([60c985e](https://github.com/infinitered/reactotron/commit/60c985ec0c3ef4e2d00c0a67fbc467f4903558b7))

### [2.0.2-beta.22](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.21...reactotron-core-ui@2.0.2-beta.22) (2023-11-06)

### [2.0.2-beta.21](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.20...reactotron-core-ui@2.0.2-beta.21) (2023-10-24)


### Bug Fixes

* **display-cmd:** correct preview text ([#1319](https://github.com/infinitered/reactotron/issues/1319) by [@frankcalise](https://github.com/frankcalise)) ([9a5d1f3](https://github.com/infinitered/reactotron/commit/9a5d1f3b044896c4c5592289b6563aa56a3df30a))

### [2.0.2-beta.20](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.19...reactotron-core-ui@2.0.2-beta.20) (2023-10-20)


### Bug Fixes

* **content-view:** parse stringified object ([#1318](https://github.com/infinitered/reactotron/issues/1318) by [@frankcalise](https://github.com/frankcalise)) ([6f82b9b](https://github.com/infinitered/reactotron/commit/6f82b9bb7be1ce3806b41a31a48a943dd9bda845)), closes [#1317](https://github.com/infinitered/reactotron/issues/1317)

### [2.0.2-beta.19](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.18...reactotron-core-ui@2.0.2-beta.19) (2023-10-13)

### [2.0.2-beta.18](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.17...reactotron-core-ui@2.0.2-beta.18) (2023-10-02)

### [2.0.2-beta.17](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.16...reactotron-core-ui@2.0.2-beta.17) (2023-09-27)

### [2.0.2-beta.16](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.15...reactotron-core-ui@2.0.2-beta.16) (2023-09-22)

### [2.0.2-beta.15](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.14...reactotron-core-ui@2.0.2-beta.15) (2023-09-08)

### [2.0.2-beta.14](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.13...reactotron-core-ui@2.0.2-beta.14) (2023-08-25)

### [2.0.2-beta.13](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.12...reactotron-core-ui@2.0.2-beta.13) (2023-08-24)


### Bug Fixes

* **reactotron-core-ui:** make makeTable handle non-object handles ([4fad5fd](https://github.com/infinitered/reactotron/commit/4fad5fd64c95c9eac6e50abd621e990e5824e63a))

### [2.0.2-beta.12](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.11...reactotron-core-ui@2.0.2-beta.12) (2023-07-24)

### [2.0.2-beta.11](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.10...reactotron-core-ui@2.0.2-beta.11) (2023-07-20)

### [2.0.2-beta.10](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.9...reactotron-core-ui@2.0.2-beta.10) (2023-07-17)

### [2.0.2-beta.9](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.8...reactotron-core-ui@2.0.2-beta.9) (2023-07-17)


### Bug Fixes

* **reactotron-core-ui:** remove debug console.log lol ([296a96d](https://github.com/infinitered/reactotron/commit/296a96d2a9280c16d0f1e91b17c1dd1811d533e0))

### [2.0.2-beta.8](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.7...reactotron-core-ui@2.0.2-beta.8) (2023-07-06)

### [2.0.2-beta.7](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.6...reactotron-core-ui@2.0.2-beta.7) (2023-07-03)

### [2.0.2-beta.6](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.5...reactotron-core-ui@2.0.2-beta.6) (2023-06-22)


### Bug Fixes

* **reactotron-core-ui:** handle string error.stack properties ([137c8b9](https://github.com/infinitered/reactotron/commit/137c8b9da78b3cf437ee40383244c3af3d27b2ab))

### [2.0.2-beta.5](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.4...reactotron-core-ui@2.0.2-beta.5) (2023-06-21)

### [2.0.2-beta.4](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.3...reactotron-core-ui@2.0.2-beta.4) (2023-06-20)

### [2.0.2-beta.3](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.2...reactotron-core-ui@2.0.2-beta.3) (2023-06-15)

### [2.0.2-beta.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.1...reactotron-core-ui@2.0.2-beta.2) (2023-06-15)

### [2.0.2-beta.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-beta.0...reactotron-core-ui@2.0.2-beta.1) (2023-04-12)


### Bug Fixes

* **reactotron-core-ui:** Fix draggable header eating all onClick events from child components ([1d24482](https://github.com/infinitered/reactotron/commit/1d24482c605014cc6d13a745c2432c9be3912cf6))

### [2.0.2-beta.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.9...reactotron-core-ui@2.0.2-beta.0) (2023-04-06)

### [2.0.2-alpha.9](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.8...reactotron-core-ui@2.0.2-alpha.9) (2023-03-21)


### Bug Fixes

* **package.json:** Update package metadata ([#1276](https://github.com/infinitered/reactotron/issues/1276)) [skip ci] ([07a4020](https://github.com/infinitered/reactotron/commit/07a4020bf528de100a9191bd92a92d835d5ccaa7))

### [2.0.2-alpha.8](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.7...reactotron-core-ui@2.0.2-alpha.8) (2023-03-06)

### [2.0.2-alpha.7](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.6...reactotron-core-ui@2.0.2-alpha.7) (2023-03-06)

### [2.0.2-alpha.6](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.5...reactotron-core-ui@2.0.2-alpha.6) (2023-03-06)

### [2.0.2-alpha.5](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.4...reactotron-core-ui@2.0.2-alpha.5) (2023-03-01)

### [2.0.2-alpha.4](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.3...reactotron-core-ui@2.0.2-alpha.4) (2023-02-17)

### [2.0.2-alpha.3](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.2...reactotron-core-ui@2.0.2-alpha.3) (2023-02-13)


### Features

* **package.json:** update prettier, add format scripts, run format:write ([c330d81](https://github.com/infinitered/reactotron/commit/c330d81426c3f6f371a29a8a00ba9d1d6ce2d97a))


### Bug Fixes

* **config.yml:** remove unused circleci files ([5d40a4d](https://github.com/infinitered/reactotron/commit/5d40a4ddba0b5ac8759216152000f54158d32669))
* **nx:** handle clean in task pipeline ([f0d4f77](https://github.com/infinitered/reactotron/commit/f0d4f77c6e4e903836f2b32bd5234f7b611028d1))

### [2.0.2-alpha.2](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.1...reactotron-core-ui@2.0.2-alpha.2) (2023-01-27)


### Bug Fixes

* **.circleci:** run jest tests in band ([bc9cf48](https://github.com/infinitered/reactotron/commit/bc9cf4806f9eb5dbe6eba3a7dfe918f67cd958f3))
* **eslint:** remove duplicate rules ([fe540f5](https://github.com/infinitered/reactotron/commit/fe540f55558b062ad664cd9baf5f609ff3e74d04))
* **reactotron-core-ui:** add ./dist to clean script ([939c30e](https://github.com/infinitered/reactotron/commit/939c30e3e2b640de56d099b1a23cb4158099153d))
* **reactotron-core-ui:** wrap tests in act ([1f42392](https://github.com/infinitered/reactotron/commit/1f423925dc1a50278b0eb4d9d31ada8a3f0914f7))

### [2.0.2-alpha.1](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.2-alpha.0...reactotron-core-ui@2.0.2-alpha.1) (2023-01-26)


### Bug Fixes

* **reactotron-core-ui:** set publishConfig ([de2d7d6](https://github.com/infinitered/reactotron/commit/de2d7d6f9617901f0b276173cdd3047dc6b6d12c))

### [2.0.2-alpha.0](https://github.com/infinitered/reactotron/compare/reactotron-core-ui@2.0.1...reactotron-core-ui@2.0.2-alpha.0) (2023-01-26)


### Features

* **.circleci:** create tags based workflow ([084374f](https://github.com/infinitered/reactotron/commit/084374fc856d08bfc92e359a074cea8407a4691c))
* **nx.json:** add common options ([b3a8edf](https://github.com/infinitered/reactotron/commit/b3a8edfb7e53ca4ac375a1fd1372e88569b63809))


### Bug Fixes

* **reactotron-core-ui:** update peer deps to match devDeps ([e4d45c5](https://github.com/infinitered/reactotron/commit/e4d45c50fb2a6375bb279cd947b657eac01f4a86))
