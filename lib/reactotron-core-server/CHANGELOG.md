# Changelog

This file was generated using [@jscutlery/semver](https://github.com/jscutlery/semver).

### [4.1.3](https://github.com/infinitered/reactotron/compare/reactotron-core-server@4.1.2...reactotron-core-server@4.1.3) (2026-12-31)


### Bug Fixes

* keep state subscriptions per app and close gaps in bad input handling ([53b34c6](https://github.com/infinitered/reactotron/commit/53b34c6af1224c15ab5845350fb68ba73d41ec40))
* **reactotron-core-client:** limit the messages held while disconnected ([#1642](https://github.com/infinitered/reactotron/issues/1642)) ([c55900e](https://github.com/infinitered/reactotron/commit/c55900e312ddccf2b709e8a254a2457cb5c26f9e)), closes [#1175](https://github.com/infinitered/reactotron/issues/1175)
* **reactotron-core-server:** keep one app's subscriptions out of the shared list ([090030c](https://github.com/infinitered/reactotron/commit/090030cbd522871fc12f27992542681c5d2c661e))
* **reactotron-core-server:** send subscription changes through send ([bef4f14](https://github.com/infinitered/reactotron/commit/bef4f14f26d5729d948ef6e9147cf0b594937f0d))
* report real versions and survive bad input and reconnects ([eba0327](https://github.com/infinitered/reactotron/commit/eba0327ec90775847dfd0f662091a604a33d73e8))

### [4.1.2](https://github.com/infinitered/reactotron/compare/reactotron-core-server@4.1.1...reactotron-core-server@4.1.2) (2026-12-31)


### Bug Fixes

* **reactotron-core-server:** stop throwing when an app reconnects with the same clientId ([#1641](https://github.com/infinitered/reactotron/issues/1641)) ([f1eb6f1](https://github.com/infinitered/reactotron/commit/f1eb6f1fd5806672024b36654ae2072ce7f170a1))

### [4.1.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@4.1.0...reactotron-core-server@4.1.1) (2026-12-30)


### Bug Fixes

* **reactotron-mcp:** close redaction leaks and fix tool reply handling ([#1638](https://github.com/infinitered/reactotron/issues/1638)) ([6be92e7](https://github.com/infinitered/reactotron/commit/6be92e7cd34706da807a2056dde59de89193adbf)), closes [#1639](https://github.com/infinitered/reactotron/issues/1639)

## [4.1.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@4.0.1...reactotron-core-server@4.1.0) (2026-12-30)


### Features

* **state:** copy subscription paths and values ([#1635](https://github.com/infinitered/reactotron/issues/1635)) ([eadae5d](https://github.com/infinitered/reactotron/commit/eadae5d06d6c1415dc630b28345cb958ee75c76c)), closes [#1113](https://github.com/infinitered/reactotron/issues/1113)

### [4.0.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@4.0.0...reactotron-core-server@4.0.1) (2026-12-30)


### Bug Fixes

* decode Infinity and -Infinity in repaired payloads ([#1636](https://github.com/infinitered/reactotron/issues/1636)) ([4f42e6c](https://github.com/infinitered/reactotron/commit/4f42e6c7306a2221d371168f8c97a57d735e5547))

## [4.0.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.3.0...reactotron-core-server@4.0.0) (2026-12-29)


### ⚠ BREAKING CHANGES

* **reactotron-core-server:** Building or developing Reactotron and running the standalone reactotron-core-server CLI now require Node.js 22 or later.

### Features

* **reactotron-core-server:** add CLI ([#1585](https://github.com/infinitered/reactotron/issues/1585)) [skip ci] ([0065a0b](https://github.com/infinitered/reactotron/commit/0065a0b42b28ed80ce8150455350c12077e880a6))


### Bug Fixes

* **deps:** update dependencies ([#1633](https://github.com/infinitered/reactotron/issues/1633)) [skip ci] ([9b36b95](https://github.com/infinitered/reactotron/commit/9b36b95ecdff3e24affa73678f658f39a1200637))

## [3.3.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.2.1...reactotron-core-server@3.3.0) (2026-05-01)


### Features

* add MCP server for Claude Code integration ([#1598](https://github.com/infinitered/reactotron/issues/1598)) ([5aba55f](https://github.com/infinitered/reactotron/commit/5aba55fb97d80a69e8176f4c46588937fb507848))

### [3.2.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.2.0...reactotron-core-server@3.2.1) (2025-09-16)

## [3.2.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.5...reactotron-core-server@3.2.0) (2025-03-16)


### Features

* **reactotron-app:** show redux diffs in timeline ([#1531](https://github.com/infinitered/reactotron/issues/1531) by [@camilossantos2809](https://github.com/camilossantos2809)) ([77831ae](https://github.com/infinitered/reactotron/commit/77831aeb928d0e63c8828b90efa17caeab67f699)), closes [#496](https://github.com/infinitered/reactotron/issues/496)

### [3.1.5](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.4...reactotron-core-server@3.1.5) (2025-01-07)


### Bug Fixes

* **package.json:** remove "react-native" export condition ([#1530](https://github.com/infinitered/reactotron/issues/1530)) ([47be69f](https://github.com/infinitered/reactotron/commit/47be69fae1e410a22907893a69474857a3e5a854))

### [3.1.4](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.3...reactotron-core-server@3.1.4) (2024-08-26)

### [3.1.3](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.2...reactotron-core-server@3.1.3) (2024-02-14)

## [3.1.2](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.1...reactotron-core-server@3.1.2) (2024-02-14)

### [3.1.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.1.0...reactotron-core-server@3.1.1) (2024-01-25)


### Bug Fixes

* **architecture:** Attempt to mitigate compiler error: `Error: Default condition should be last one` ([#1423](https://github.com/infinitered/reactotron/issues/1423)) ([2c7e678](https://github.com/infinitered/reactotron/commit/2c7e678e5afaea79cd01f4ab6e90bd67339fc80a))

## [3.1.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6...reactotron-core-server@3.1.0) (2023-12-08)


### Features

* **ui:** Display error if port is already in use ([#1335](https://github.com/infinitered/reactotron/issues/1335) by [@jamonholmgren](https://github.com/jamonholmgren)) ([e205e37](https://github.com/infinitered/reactotron/commit/e205e3704b5378b1807d781f7ba5ba3338dc7ff7))

### [3.0.6](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.16...reactotron-core-server@3.0.6) (2023-12-05)

### [3.0.6-beta.16](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.15...reactotron-core-server@3.0.6-beta.16) (2023-12-01)


### Features

* validate workspace package.json, add export condition ([#1326](https://github.com/infinitered/reactotron/issues/1326)) ([ae95cd5](https://github.com/infinitered/reactotron/commit/ae95cd536de187ede034e5183ceeb812f356d273))

### [3.0.6-beta.15](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.14...reactotron-core-server@3.0.6-beta.15) (2023-11-06)

### [3.0.6-beta.14](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.13...reactotron-core-server@3.0.6-beta.14) (2023-10-13)

### [3.0.6-beta.13](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.12...reactotron-core-server@3.0.6-beta.13) (2023-10-02)

### [3.0.6-beta.12](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.11...reactotron-core-server@3.0.6-beta.12) (2023-09-27)

### [3.0.6-beta.11](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.10...reactotron-core-server@3.0.6-beta.11) (2023-09-22)

### [3.0.6-beta.10](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.9...reactotron-core-server@3.0.6-beta.10) (2023-09-08)

### [3.0.6-beta.9](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.8...reactotron-core-server@3.0.6-beta.9) (2023-08-25)

### [3.0.6-beta.8](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.7...reactotron-core-server@3.0.6-beta.8) (2023-08-24)

### [3.0.6-beta.7](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.6...reactotron-core-server@3.0.6-beta.7) (2023-07-24)

### [3.0.6-beta.6](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.5...reactotron-core-server@3.0.6-beta.6) (2023-07-20)

### [3.0.6-beta.5](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.4...reactotron-core-server@3.0.6-beta.5) (2023-07-17)

### [3.0.6-beta.4](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.3...reactotron-core-server@3.0.6-beta.4) (2023-07-06)

### [3.0.6-beta.3](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.2...reactotron-core-server@3.0.6-beta.3) (2023-07-03)

### [3.0.6-beta.2](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.1...reactotron-core-server@3.0.6-beta.2) (2023-06-15)

### [3.0.6-beta.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-beta.0...reactotron-core-server@3.0.6-beta.1) (2023-06-15)

### [3.0.6-beta.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.6...reactotron-core-server@3.0.6-beta.0) (2023-04-06)

### [3.0.6-alpha.6](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.5...reactotron-core-server@3.0.6-alpha.6) (2023-03-21)


### Bug Fixes

* **package.json:** Update package metadata ([#1276](https://github.com/infinitered/reactotron/issues/1276)) [skip ci] ([07a4020](https://github.com/infinitered/reactotron/commit/07a4020bf528de100a9191bd92a92d835d5ccaa7))

### [3.0.6-alpha.5](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.4...reactotron-core-server@3.0.6-alpha.5) (2023-03-06)

### [3.0.6-alpha.4](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.3...reactotron-core-server@3.0.6-alpha.4) (2023-03-06)

### [3.0.6-alpha.3](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.2...reactotron-core-server@3.0.6-alpha.3) (2023-03-06)

### [3.0.6-alpha.2](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.1...reactotron-core-server@3.0.6-alpha.2) (2023-02-17)

### [3.0.6-alpha.1](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.6-alpha.0...reactotron-core-server@3.0.6-alpha.1) (2023-02-13)


### Features

* **package.json:** update prettier, add format scripts, run format:write ([c330d81](https://github.com/infinitered/reactotron/commit/c330d81426c3f6f371a29a8a00ba9d1d6ce2d97a))


### Bug Fixes

* **config.yml:** remove unused circleci files ([5d40a4d](https://github.com/infinitered/reactotron/commit/5d40a4ddba0b5ac8759216152000f54158d32669))
* **lib:** add yarn test --runInBand ([4f7c49b](https://github.com/infinitered/reactotron/commit/4f7c49bc1ab8074fedbb3285f66d603aefa3d09f))

### [3.0.6-alpha.0](https://github.com/infinitered/reactotron/compare/reactotron-core-server@3.0.5...reactotron-core-server@3.0.6-alpha.0) (2023-02-01)


### Features

* **reactotron-core-server:** add workspace ([798429c](https://github.com/infinitered/reactotron/commit/798429ca5974162f4ebf5044c534fa999f2f075f))


### Bug Fixes

* **nx:** handle clean in task pipeline ([f0d4f77](https://github.com/infinitered/reactotron/commit/f0d4f77c6e4e903836f2b32bd5234f7b611028d1))
* **reactotron-core-server:** change mitt import ([150de3c](https://github.com/infinitered/reactotron/commit/150de3c5a6711605bced0903de2c4ac2723b4e2c))
* **reactotron-core-server:** fix tests by updating import ([b180f9f](https://github.com/infinitered/reactotron/commit/b180f9f70c2b1259c345ba78190eb0c927b6ec14))
* **reactotron-core-server:** fix types ([2df46ef](https://github.com/infinitered/reactotron/commit/2df46ef065e72e174fbac22cd76ac54d038cf50d))
