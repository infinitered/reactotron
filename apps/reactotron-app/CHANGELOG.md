# Changelog

This file was generated using [@jscutlery/semver](https://github.com/jscutlery/semver).

### [4.2.6](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.5...reactotron-app@4.2.6) (2027-01-01)


### Bug Fixes

* **reactotron-app:** smoke test installers and declare deb libraries ([#1652](https://github.com/infinitered/reactotron/issues/1652)) ([4a00809](https://github.com/infinitered/reactotron/commit/4a00809eda3ca5d281ceb5d524b0326fcd3f964d))

### [4.2.5](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.4...reactotron-app@4.2.5) (2027-01-01)


### Bug Fixes

* **reactotron-app:** release a desktop build with Windows installers ([aeb327b](https://github.com/infinitered/reactotron/commit/aeb327bc93a79a07203e7060c505be08939a41de))

### [4.2.4](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.3...reactotron-app@4.2.4) (2026-12-31)

### Dependency Updates

* `reactotron-core-contract` updated to version `1.1.1`
* `reactotron-core-server` updated to version `4.1.3`
* `reactotron-core-ui` updated to version `3.2.1`
* `reactotron-mcp` updated to version `0.1.0`
### [4.2.3](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.2...reactotron-app@4.2.3) (2026-12-31)

### Dependency Updates

* `reactotron-mcp` updated to version `0.1.0`
### [4.2.2](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.1...reactotron-app@4.2.2) (2026-12-31)

### Dependency Updates

* `reactotron-core-server` updated to version `4.1.2`
* `reactotron-mcp` updated to version `0.1.0`
### [4.2.1](https://github.com/infinitered/reactotron/compare/reactotron-app@4.2.0...reactotron-app@4.2.1) (2026-12-30)

### Dependency Updates

* `reactotron-core-server` updated to version `4.1.1`
* `reactotron-mcp` updated to version `0.1.0`
## [4.2.0](https://github.com/infinitered/reactotron/compare/reactotron-app@4.1.2...reactotron-app@4.2.0) (2026-12-30)

### Dependency Updates

* `reactotron-core-contract` updated to version `1.1.0`
* `reactotron-core-server` updated to version `4.1.0`
* `reactotron-core-ui` updated to version `3.2.0`
* `reactotron-mcp` updated to version `0.1.0`

### Features

* **state:** copy subscription paths and values ([#1635](https://github.com/infinitered/reactotron/issues/1635)) ([eadae5d](https://github.com/infinitered/reactotron/commit/eadae5d06d6c1415dc630b28345cb958ee75c76c)), closes [#1113](https://github.com/infinitered/reactotron/issues/1113)

### [4.1.2](https://github.com/infinitered/reactotron/compare/reactotron-app@4.1.1...reactotron-app@4.1.2) (2026-12-30)

### Dependency Updates

* `reactotron-core-server` updated to version `4.0.1`
* `reactotron-core-ui` updated to version `3.1.2`
### [4.1.1](https://github.com/infinitered/reactotron/compare/reactotron-app@4.1.0...reactotron-app@4.1.1) (2026-12-29)

### Dependency Updates

* `reactotron-core-ui` updated to version `3.1.1`
## [4.1.0](https://github.com/infinitered/reactotron/compare/reactotron-app@4.0.0...reactotron-app@4.1.0) (2026-12-29)

### Dependency Updates

* `reactotron-core-ui` updated to version `3.1.0`

### Features

* add server diagnostics dialog to the desktop app ([#1366](https://github.com/infinitered/reactotron/issues/1366)) ([e895506](https://github.com/infinitered/reactotron/commit/e895506dfc0503ec6a45a785056474136cfd4cac)), closes [#1353](https://github.com/infinitered/reactotron/issues/1353)

## [4.0.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.11.1...reactotron-app@4.0.0) (2026-12-29)

### Dependency Updates

* `reactotron-core-contract` updated to version `1.0.0`
* `reactotron-core-server` updated to version `4.0.0`
* `reactotron-core-ui` updated to version `3.0.0`
* `reactotron-mcp` updated to version `0.1.0`

### ⚠ BREAKING CHANGES

* Remove the storybook export, useReactNative storybook option, and storybookSwitcher wrapper from reactotron-react-native. Remove the Storybook command from reactotron-core-contract. Apps can use Storybook's own entry point independently of Reactotron.

### Features

* **custom-commands:** add placeholder and sensitive options to command args ([#1456](https://github.com/infinitered/reactotron/issues/1456)) [skip ci] ([71aacf8](https://github.com/infinitered/reactotron/commit/71aacf816f80ad19da2f6fd877cec8940e611186))
* remove Storybook integration ([#1545](https://github.com/infinitered/reactotron/issues/1545)) [skip ci] ([98683df](https://github.com/infinitered/reactotron/commit/98683df490d517c2471d203791f8ffbc440afd93))


### Bug Fixes

* **deps:** update dependencies ([#1633](https://github.com/infinitered/reactotron/issues/1633)) [skip ci] ([9b36b95](https://github.com/infinitered/reactotron/commit/9b36b95ecdff3e24affa73678f658f39a1200637))

### [3.11.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.11.0...reactotron-app@3.11.1) (2026-12-28)

### Dependency Updates

* `reactotron-core-ui` updated to version `2.7.0`
* `reactotron-mcp` updated to version `0.1.0`

### Bug Fixes

* **ci:** release the desktop app when a shipped library changes ([#1631](https://github.com/infinitered/reactotron/issues/1631)) ([9473adf](https://github.com/infinitered/reactotron/commit/9473adf4aaa9962e2a6b64bfe346ba7b1dca797a))
* **reactotron-app:** filter custom commands by connection ([#1617](https://github.com/infinitered/reactotron/issues/1617)) [skip ci] ([1aa97b8](https://github.com/infinitered/reactotron/commit/1aa97b81e90675e14788f4631e9f196e57b9a5e8))
* **reactotron-app:** preserve wildcard and MCP subscription rows ([#1632](https://github.com/infinitered/reactotron/issues/1632)) ([02961c2](https://github.com/infinitered/reactotron/commit/02961c2f9e6d6fab71e377e96d532984fd747cf4))
* **reactotron-app:** remove stale subscription rows immediately ([#1626](https://github.com/infinitered/reactotron/issues/1626)) ([04b9318](https://github.com/infinitered/reactotron/commit/04b9318d798dd700bbbdd2f9696e7e75cf7ec5ea))
* **reactotron-app:** skip AppleDouble artifacts ([#1620](https://github.com/infinitered/reactotron/issues/1620)) [skip ci] ([6900604](https://github.com/infinitered/reactotron/commit/6900604e8b3644fe84506eaa250f573646bb8025)), closes [#1329](https://github.com/infinitered/reactotron/issues/1329)

## [3.11.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.10.0...reactotron-app@3.11.0) (2026-05-28)


### Features

* add MCP redaction filtering for sensitive data ([#1607](https://github.com/infinitered/reactotron/issues/1607)) ([c0a72de](https://github.com/infinitered/reactotron/commit/c0a72deabcf40fc2a80c2aed727f86abbb0c807a))

## [3.10.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.9.0...reactotron-app@3.10.0) (2026-04-06)


### Features

* **reactotron-app:** add copy button for nested objects in API response ([ab13fa4](https://github.com/infinitered/reactotron/commit/ab13fa4257a2f7a15e28cbda96c0da727fe17b12))

## [3.9.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.8.2...reactotron-app@3.9.0) (2026-03-30)


### Features

* add MCP server for Claude Code integration ([#1598](https://github.com/infinitered/reactotron/issues/1598)) ([5aba55f](https://github.com/infinitered/reactotron/commit/5aba55fb97d80a69e8176f4c46588937fb507848))


### Bug Fixes

* **reactotron-app:** give the package description a glow-up ([#1603](https://github.com/infinitered/reactotron/issues/1603)) ([0250737](https://github.com/infinitered/reactotron/commit/0250737e966c3ba090d47dc4d77acbc9f0b870e9))

### [3.8.2](https://github.com/infinitered/reactotron/compare/reactotron-app@3.8.1...reactotron-app@3.8.2) (2025-10-01)

### [3.8.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.8.0...reactotron-app@3.8.1) (2025-10-01)

## [3.8.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.8...reactotron-app@3.8.0) (2025-09-16)


### Features

* **reactotron-app:** add exports for timeline logs ([#1533](https://github.com/infinitered/reactotron/issues/1533) by [@denis-remitly](https://github.com/denis-remitly)) ([88be6b8](https://github.com/infinitered/reactotron/commit/88be6b839f9ff807a87a0fef4d9d31ccc3250f79))


### Bug Fixes

* **reactotron-core-ui:** Move commandListener callbacks outside of render cycle ([#1544](https://github.com/infinitered/reactotron/issues/1544) by [@jamonholmgren](https://github.com/jamonholmgren)) ([a4bbe6d](https://github.com/infinitered/reactotron/commit/a4bbe6dd302550d16a403d063f2cdd906f048303))

### [3.7.8](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.7...reactotron-app@3.7.8) (2025-03-17)


### Bug Fixes

* **reactotron-app:** fix unescaped regex symbols crash ([#1550](https://github.com/infinitered/reactotron/issues/1550) by [@camilossantos2809](https://github.com/camilossantos2809)) ([0ecaa1d](https://github.com/infinitered/reactotron/commit/0ecaa1dd0c89afa869bc80c05fd21356562bfc7b)), closes [#1541](https://github.com/infinitered/reactotron/issues/1541)

### [3.7.7](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.6...reactotron-app@3.7.7) (2025-03-01)

### [3.7.6](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.5...reactotron-app@3.7.6) (2025-02-12)

### [3.7.5](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.4...reactotron-app@3.7.5) (2025-02-03)

### [3.7.4](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.3...reactotron-app@3.7.4) (2024-11-14)


### Bug Fixes

* Removing react-native-flipper ([#1524](https://github.com/infinitered/reactotron/issues/1524)) ([b1e7022](https://github.com/infinitered/reactotron/commit/b1e7022f8dab52896bc0f058bc877ae767bf1aee)), closes [#1333](https://github.com/infinitered/reactotron/issues/1333)

### [3.7.3](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.2...reactotron-app@3.7.3) (2024-10-17)


### Bug Fixes

* **reactotron-app:** proper separators in view menu ([#1492](https://github.com/infinitered/reactotron/issues/1492) by @DIntriglia) ([39893d8](https://github.com/infinitered/reactotron/commit/39893d8f6ed8b614e83a414325233bf752074dbb))
* **reactotron-app:** Timeline empty state improvements ([#1395](https://github.com/infinitered/reactotron/issues/1395) by [@carlinisaacson](https://github.com/carlinisaacson)) ([f1472d7](https://github.com/infinitered/reactotron/commit/f1472d7863e9640efa74203608769b14b641deec))

### [3.7.2](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.1...reactotron-app@3.7.2) (2024-08-26)

### [3.7.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.7.0...reactotron-app@3.7.1) (2024-04-04)

## [3.7.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.6.2...reactotron-app@3.7.0) (2024-02-16)


### Features

* **reactotron-app:** Timeline deep-search ([#1417](https://github.com/infinitered/reactotron/issues/1417)) ([8d0e952](https://github.com/infinitered/reactotron/commit/8d0e9525ac30e895f38a0c2f99eeda155c14527f)), closes [#1181](https://github.com/infinitered/reactotron/issues/1181)

### [3.6.2](https://github.com/infinitered/reactotron/compare/reactotron-app@3.6.1...reactotron-app@3.6.2) (2024-02-14)

## [3.6.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.6.0...reactotron-app@3.6.1) (2024-02-14)


### Bug Fixes

* **reactotron-app:** added min width and height of electron window ([#1429](https://github.com/infinitered/reactotron/issues/1429)) ([a4467a2](https://github.com/infinitered/reactotron/commit/a4467a2d42a0532627d946578101379fe827436c))

## [3.6.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.5.1...reactotron-app@3.6.0) (2024-02-14)


### Features

* **example-app:** Add a LOT of functionality to the demo app ([#1424](https://github.com/infinitered/reactotron/issues/1424)) [skip ci] ([41a539c](https://github.com/infinitered/reactotron/commit/41a539c7e56e968a83ca61b100468f5267865ddd))
* **reactotron-app:** Added Electron BrowserWindow title for Linux users ([#1425](https://github.com/infinitered/reactotron/issues/1425)) ([726f255](https://github.com/infinitered/reactotron/commit/726f255412322598717f59f10d73ea7b4279f467))

### [3.5.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.5.0...reactotron-app@3.5.1) (2024-01-25)

## [3.5.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.4.0...reactotron-app@3.5.0) (2024-01-24)


### Features

* **reactotron-app:** Close the timeline search on 2nd “X” press ([#1418](https://github.com/infinitered/reactotron/issues/1418)) ([8e97074](https://github.com/infinitered/reactotron/commit/8e970743f50a54c6d3b411024e929b9a33dbcbe2)), closes [#1394](https://github.com/infinitered/reactotron/issues/1394)

## [3.4.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.3.1...reactotron-app@3.4.0) (2024-01-24)


### Features

* **reactotron-app:** Adds tooltips to state snapshot item commands. ([#1386](https://github.com/infinitered/reactotron/issues/1386)) ([96891ac](https://github.com/infinitered/reactotron/commit/96891ac1ef94b63e0e5b292da3b5ddaa0e87e363))

### [3.3.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.3.0...reactotron-app@3.3.1) (2024-01-23)

## [3.3.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.2.0...reactotron-app@3.3.0) (2024-01-17)


### Features

* make home screen default route when app starts up ([#1393](https://github.com/infinitered/reactotron/issues/1393)) ([b78afb8](https://github.com/infinitered/reactotron/commit/b78afb89ba8e5e4805f07c7bc4dd6d9e3dd9e989))

## [3.2.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.1.4...reactotron-app@3.2.0) (2024-01-15)


### Features

* **reactotron-app:** Move android devices from Help to Home ([#1396](https://github.com/infinitered/reactotron/issues/1396)) ([e7547c6](https://github.com/infinitered/reactotron/commit/e7547c6f36789e089bc2cfe1964e413268be2d05))

### [3.1.4](https://github.com/infinitered/reactotron/compare/reactotron-app@3.1.3...reactotron-app@3.1.4) (2023-12-22)


### Features

* Zoom font size with cmd+ and cmd- ([#1361](https://github.com/infinitered/reactotron/issues/1361)) ([51658ac](https://github.com/infinitered/reactotron/commit/51658ac8447acb56b7bbb0f64f14ebc59c21bae4))

### [3.1.3](https://github.com/infinitered/reactotron/compare/reactotron-app@3.1.2...reactotron-app@3.1.3) (2023-12-19)

### [3.1.2](https://github.com/infinitered/reactotron/compare/reactotron-app@3.1.1...reactotron-app@3.1.2) (2023-12-19)


### Bug Fixes

* **app:** docs link ([#1372](https://github.com/infinitered/reactotron/issues/1372) by [@frankcalise](https://github.com/frankcalise)) ([f3c75a6](https://github.com/infinitered/reactotron/commit/f3c75a6d6e7d5b8098987c09a28e5f0d9720b352))

### [3.1.1](https://github.com/infinitered/reactotron/compare/reactotron-app@3.1.0...reactotron-app@3.1.1) (2023-12-13)

## [3.1.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0...reactotron-app@3.1.0) (2023-12-08)


### Features

* **ui:** Display error if port is already in use ([#1335](https://github.com/infinitered/reactotron/issues/1335) by [@jamonholmgren](https://github.com/jamonholmgren)) ([e205e37](https://github.com/infinitered/reactotron/commit/e205e3704b5378b1807d781f7ba5ba3338dc7ff7))

## [3.0.0](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.39...reactotron-app@3.0.0) (2023-12-05)

## [3.0.0-beta.39](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.38...reactotron-app@3.0.0-beta.39) (2023-12-05)


### Bug Fixes

* **reactotron-app:** add --arm64 --x64 flags ([5015808](https://github.com/infinitered/reactotron/commit/5015808fce7c4f3eab5d087d3fb21c3dc3c0f5f0))


### Reverts

* Revert "feat(reactotron-app): add build_app_macos_arm64 build job" ([7be8f7f](https://github.com/infinitered/reactotron/commit/7be8f7f701728b1a77e57d4a7a5c11bc70554d27))

## [3.0.0-beta.38](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.37...reactotron-app@3.0.0-beta.38) (2023-12-05)


### Features

* **reactotron-app:** add build_app_macos_arm64 build job ([46409cf](https://github.com/infinitered/reactotron/commit/46409cf33217351562f3a342a882435c19a83ff5))


### Bug Fixes

* validate package.json lol ([3ac8b9c](https://github.com/infinitered/reactotron/commit/3ac8b9c6656b8999293bec01209bfa5dc6e839d5))

## [3.0.0-beta.37](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.36...reactotron-app@3.0.0-beta.37) (2023-12-05)


### Bug Fixes

* **reactotron-app:** fix notarize settings ([08320b4](https://github.com/infinitered/reactotron/commit/08320b4360bba07155deb70573a0048786477a13))

## [3.0.0-beta.36](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.35...reactotron-app@3.0.0-beta.36) (2023-12-01)


### Features

* validate workspace package.json, add export condition ([#1326](https://github.com/infinitered/reactotron/issues/1326)) ([ae95cd5](https://github.com/infinitered/reactotron/commit/ae95cd536de187ede034e5183ceeb812f356d273))

## [3.0.0-beta.35](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.34...reactotron-app@3.0.0-beta.35) (2023-11-30)


### Features

* **reactotron:** Add Android `adb` command interface to the Help page. ([#1320](https://github.com/infinitered/reactotron/issues/1320)) ([60c985e](https://github.com/infinitered/reactotron/commit/60c985ec0c3ef4e2d00c0a67fbc467f4903558b7))

## [3.0.0-beta.34](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.33...reactotron-app@3.0.0-beta.34) (2023-11-06)

## [3.0.0-beta.33](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.32...reactotron-app@3.0.0-beta.33) (2023-10-24)

## [3.0.0-beta.32](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.31...reactotron-app@3.0.0-beta.32) (2023-10-20)

## [3.0.0-beta.31](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.30...reactotron-app@3.0.0-beta.31) (2023-10-13)

## [3.0.0-beta.30](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.29...reactotron-app@3.0.0-beta.30) (2023-10-02)

## [3.0.0-beta.29](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.28...reactotron-app@3.0.0-beta.29) (2023-09-27)

## [3.0.0-beta.28](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.27...reactotron-app@3.0.0-beta.28) (2023-09-22)

## [3.0.0-beta.27](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.26...reactotron-app@3.0.0-beta.27) (2023-09-08)

## [3.0.0-beta.26](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.25...reactotron-app@3.0.0-beta.26) (2023-08-25)

## [3.0.0-beta.25](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.24...reactotron-app@3.0.0-beta.25) (2023-08-24)

## [3.0.0-beta.24](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.23...reactotron-app@3.0.0-beta.24) (2023-07-24)

## [3.0.0-beta.23](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.22...reactotron-app@3.0.0-beta.23) (2023-07-20)

## [3.0.0-beta.22](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.21...reactotron-app@3.0.0-beta.22) (2023-07-17)

## [3.0.0-beta.21](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.20...reactotron-app@3.0.0-beta.21) (2023-07-17)

## [3.0.0-beta.20](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.19...reactotron-app@3.0.0-beta.20) (2023-07-06)

## [3.0.0-beta.19](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.18...reactotron-app@3.0.0-beta.19) (2023-07-03)

## [3.0.0-beta.18](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.17...reactotron-app@3.0.0-beta.18) (2023-06-22)

## [3.0.0-beta.17](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.16...reactotron-app@3.0.0-beta.17) (2023-06-21)

## [3.0.0-beta.16](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.15...reactotron-app@3.0.0-beta.16) (2023-06-20)

## [3.0.0-beta.15](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.14...reactotron-app@3.0.0-beta.15) (2023-06-15)

## [3.0.0-beta.14](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.13...reactotron-app@3.0.0-beta.14) (2023-06-15)

## [3.0.0-beta.13](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.12...reactotron-app@3.0.0-beta.13) (2023-04-25)

## [3.0.0-beta.12](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.11...reactotron-app@3.0.0-beta.12) (2023-04-12)

## [3.0.0-beta.11](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-beta.10...reactotron-app@3.0.0-beta.11) (2023-04-12)


### Bug Fixes

* **reactotron-core-ui:** Fix draggable header eating all onClick events from child components ([1d24482](https://github.com/infinitered/reactotron/commit/1d24482c605014cc6d13a745c2432c9be3912cf6))

## [3.0.0-beta.10](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.21...reactotron-app@3.0.0-beta.10) (2023-04-06)

## [3.0.0-alpha.21](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.20...reactotron-app@3.0.0-alpha.21) (2023-03-21)

## [3.0.0-alpha.20](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.19...reactotron-app@3.0.0-alpha.20) (2023-03-06)


### Bug Fixes

* **release:** Pin electron correctly, allow building unsigned release builds locally ([#1275](https://github.com/infinitered/reactotron/issues/1275)) ([b4f04c3](https://github.com/infinitered/reactotron/commit/b4f04c375d858f3aad2f14911559fe895d8c9ebc))

## [3.0.0-alpha.19](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.18...reactotron-app@3.0.0-alpha.19) (2023-03-06)

## [3.0.0-alpha.18](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.17...reactotron-app@3.0.0-alpha.18) (2023-03-06)

## [3.0.0-alpha.17](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.16...reactotron-app@3.0.0-alpha.17) (2023-03-01)

## [3.0.0-alpha.16](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.15...reactotron-app@3.0.0-alpha.16) (2023-03-01)


### Features

* **reactotron-app:** map command+k to clear timeline ([#1269](https://github.com/infinitered/reactotron/issues/1269)) ([9a83b49](https://github.com/infinitered/reactotron/commit/9a83b49846f8b3b5ab3aeab13caa838a1621eb3e))

## [3.0.0-alpha.15](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.14...reactotron-app@3.0.0-alpha.15) (2023-02-17)

## [3.0.0-alpha.14](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.13...reactotron-app@3.0.0-alpha.14) (2023-02-14)

## [3.0.0-alpha.13](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.12...reactotron-app@3.0.0-alpha.13) (2023-02-13)


### Features

* **package.json:** update prettier, add format scripts, run format:write ([c330d81](https://github.com/infinitered/reactotron/commit/c330d81426c3f6f371a29a8a00ba9d1d6ce2d97a))

## [3.0.0-alpha.12](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.11...reactotron-app@3.0.0-alpha.12) (2023-02-01)


### Bug Fixes

* **nx:** handle clean in task pipeline ([f0d4f77](https://github.com/infinitered/reactotron/commit/f0d4f77c6e4e903836f2b32bd5234f7b611028d1))

## [3.0.0-alpha.11](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.10...reactotron-app@3.0.0-alpha.11) (2023-01-27)


### Bug Fixes

* **.circleci:** run jest tests in band ([bc9cf48](https://github.com/infinitered/reactotron/commit/bc9cf4806f9eb5dbe6eba3a7dfe918f67cd958f3))
* **eslint:** remove duplicate rules ([fe540f5](https://github.com/infinitered/reactotron/commit/fe540f55558b062ad664cd9baf5f609ff3e74d04))
* **reactotron-app:** add [@ts-ignore](https://github.com/ts-ignore) ([aabc188](https://github.com/infinitered/reactotron/commit/aabc188fe20148804714491da9492d63cee95ab1))
* **reactotron-app:** supress eslint warn ([c7e7148](https://github.com/infinitered/reactotron/commit/c7e71484693d543444a6a22e40c90791141d471a))

## [3.0.0-alpha.10](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.9...reactotron-app@3.0.0-alpha.10) (2023-01-26)

## [3.0.0-alpha.9](https://github.com/infinitered/reactotron/compare/reactotron-app@3.0.0-alpha.8...reactotron-app@3.0.0-alpha.9) (2023-01-26)


### Features

* **.circleci:** add manual reactotron-app release workflow ([ed02247](https://github.com/infinitered/reactotron/commit/ed02247c4b689693dc02e1474d7c465faa9dabdb))
* **.circleci:** create tags based workflow ([084374f](https://github.com/infinitered/reactotron/commit/084374fc856d08bfc92e359a074cea8407a4691c))
* **nx.json:** add common options ([b3a8edf](https://github.com/infinitered/reactotron/commit/b3a8edfb7e53ca4ac375a1fd1372e88569b63809))


### Bug Fixes

* **reactotron-app:** add comments to CSC_LINK file ([d982a8e](https://github.com/infinitered/reactotron/commit/d982a8ee52cff3055fa771f1179e72c1ecfedfdf))
* **reactotron-app:** add mime-types ([f50da1d](https://github.com/infinitered/reactotron/commit/f50da1d17f538b7a4854e38717f19a35137c2aed))
* **reactotron-app:** change default certificate_password ([43505ae](https://github.com/infinitered/reactotron/commit/43505ae7ab36b6cd2a599d48aa6bf506ffd97fc7))
