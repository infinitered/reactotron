# Changelog

This file was generated using [@jscutlery/semver](https://github.com/jscutlery/semver).

### [2.12.1](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.12.0...reactotron-core-client@2.12.1) (2026-12-31)


### Bug Fixes

* keep state subscriptions per app and close gaps in bad input handling ([53b34c6](https://github.com/infinitered/reactotron/commit/53b34c6af1224c15ab5845350fb68ba73d41ec40))
* **reactotron-core-client:** limit the messages held while disconnected ([#1642](https://github.com/infinitered/reactotron/issues/1642)) ([c55900e](https://github.com/infinitered/reactotron/commit/c55900e312ddccf2b709e8a254a2457cb5c26f9e)), closes [#1175](https://github.com/infinitered/reactotron/issues/1175)
* read each logged iterable once and harden the package smoke test ([caa258a](https://github.com/infinitered/reactotron/commit/caa258a03d98dd0933b0bf966763f8ecb20d9dca))
* report real versions and survive bad input and reconnects ([eba0327](https://github.com/infinitered/reactotron/commit/eba0327ec90775847dfd0f662091a604a33d73e8))

## [2.12.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.11.0...reactotron-core-client@2.12.0) (2026-12-30)


### Features

* **state:** copy subscription paths and values ([#1635](https://github.com/infinitered/reactotron/issues/1635)) ([eadae5d](https://github.com/infinitered/reactotron/commit/eadae5d06d6c1415dc630b28345cb958ee75c76c)), closes [#1113](https://github.com/infinitered/reactotron/issues/1113)

## [2.11.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.10.0...reactotron-core-client@2.11.0) (2026-12-29)


### Features

* **custom-commands:** add placeholder and sensitive options to command args ([#1456](https://github.com/infinitered/reactotron/issues/1456)) [skip ci] ([71aacf8](https://github.com/infinitered/reactotron/commit/71aacf816f80ad19da2f6fd877cec8940e611186))

## [2.10.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.9...reactotron-core-client@2.10.0) (2026-05-28)


### Features

* add MCP redaction filtering for sensitive data ([#1607](https://github.com/infinitered/reactotron/issues/1607)) ([c0a72de](https://github.com/infinitered/reactotron/commit/c0a72deabcf40fc2a80c2aed727f86abbb0c807a))

### [2.9.9](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.8...reactotron-core-client@2.9.9) (2025-10-06)

### [2.9.8](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.7...reactotron-core-client@2.9.8) (2025-09-16)

### [2.9.7](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.6...reactotron-core-client@2.9.7) (2025-01-07)


### Bug Fixes

* **package.json:** remove "react-native" export condition ([#1530](https://github.com/infinitered/reactotron/issues/1530)) ([47be69f](https://github.com/infinitered/reactotron/commit/47be69fae1e410a22907893a69474857a3e5a854))

### [2.9.6](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.5...reactotron-core-client@2.9.6) (2024-10-30)


### Bug Fixes

* BigInts on hermes android were crashing during serialization for reactotron ([#1498](https://github.com/infinitered/reactotron/issues/1498) by [@markrickert](https://github.com/markrickert)) ([3b64afb](https://github.com/infinitered/reactotron/commit/3b64afb23a5f9ee177af8649703b7e139a32db9a)), closes [#1436](https://github.com/infinitered/reactotron/issues/1436)

### [2.9.5](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.4...reactotron-core-client@2.9.5) (2024-10-29)


### Bug Fixes

* enable strict mode for TS types ([#1466](https://github.com/infinitered/reactotron/issues/1466)) ([fd8cf47](https://github.com/infinitered/reactotron/commit/fd8cf47cb32d6477f2b24f154a97ad78902c1f74))

### [2.9.4](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.3...reactotron-core-client@2.9.4) (2024-08-26)

### [2.9.3](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.2...reactotron-core-client@2.9.3) (2024-04-01)

### [2.9.2](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.1...reactotron-core-client@2.9.2) (2024-02-14)

## [2.9.1](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.9.0...reactotron-core-client@2.9.1) (2024-02-14)

## [2.9.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.13...reactotron-core-client@2.9.0) (2024-02-07)


### Features

* **example-app:** Add a LOT of functionality to the demo app ([#1424](https://github.com/infinitered/reactotron/issues/1424)) [skip ci] ([41a539c](https://github.com/infinitered/reactotron/commit/41a539c7e56e968a83ca61b100468f5267865ddd))


### Bug Fixes

* **reactotron-core-client:** Fixes `BigInt()` serialization ([#1437](https://github.com/infinitered/reactotron/issues/1437)) ([8f15acd](https://github.com/infinitered/reactotron/commit/8f15acd1475fab3042a6054f6f9114e82235b1af)), closes [#1436](https://github.com/infinitered/reactotron/issues/1436)

### [2.8.13](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.12...reactotron-core-client@2.8.13) (2024-01-25)


### Bug Fixes

* **architecture:** Attempt to mitigate compiler error: `Error: Default condition should be last one` ([#1423](https://github.com/infinitered/reactotron/issues/1423)) ([2c7e678](https://github.com/infinitered/reactotron/commit/2c7e678e5afaea79cd01f4ab6e90bd67339fc80a))

### [2.8.12](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11...reactotron-core-client@2.8.12) (2024-01-23)

### [2.8.11](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.17...reactotron-core-client@2.8.11) (2023-12-05)

### [2.8.11-beta.17](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.16...reactotron-core-client@2.8.11-beta.17) (2023-12-01)


### Features

* validate workspace package.json, add export condition ([#1326](https://github.com/infinitered/reactotron/issues/1326)) ([ae95cd5](https://github.com/infinitered/reactotron/commit/ae95cd536de187ede034e5183ceeb812f356d273))

### [2.8.11-beta.16](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.15...reactotron-core-client@2.8.11-beta.16) (2023-11-06)

### [2.8.11-beta.15](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.14...reactotron-core-client@2.8.11-beta.15) (2023-10-13)

### [2.8.11-beta.14](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.13...reactotron-core-client@2.8.11-beta.14) (2023-10-02)

### [2.8.11-beta.13](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.12...reactotron-core-client@2.8.11-beta.13) (2023-09-27)

### [2.8.11-beta.12](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.11...reactotron-core-client@2.8.11-beta.12) (2023-09-22)

### [2.8.11-beta.11](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.10...reactotron-core-client@2.8.11-beta.11) (2023-09-08)

### [2.8.11-beta.10](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.9...reactotron-core-client@2.8.11-beta.10) (2023-09-07)

### [2.8.11-beta.9](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.8...reactotron-core-client@2.8.11-beta.9) (2023-08-25)

### [2.8.11-beta.8](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.7...reactotron-core-client@2.8.11-beta.8) (2023-08-24)

### [2.8.11-beta.7](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.6...reactotron-core-client@2.8.11-beta.7) (2023-07-24)

### [2.8.11-beta.6](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.5...reactotron-core-client@2.8.11-beta.6) (2023-07-20)

### [2.8.11-beta.5](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.4...reactotron-core-client@2.8.11-beta.5) (2023-07-17)

### [2.8.11-beta.4](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.3...reactotron-core-client@2.8.11-beta.4) (2023-07-06)

### [2.8.11-beta.3](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.2...reactotron-core-client@2.8.11-beta.3) (2023-07-03)

### [2.8.11-beta.2](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.1...reactotron-core-client@2.8.11-beta.2) (2023-06-15)

### [2.8.11-beta.1](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-beta.0...reactotron-core-client@2.8.11-beta.1) (2023-06-15)

### [2.8.11-beta.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.6...reactotron-core-client@2.8.11-beta.0) (2023-04-06)

### [2.8.11-alpha.6](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.5...reactotron-core-client@2.8.11-alpha.6) (2023-03-21)


### Bug Fixes

* **package.json:** Update package metadata ([#1276](https://github.com/infinitered/reactotron/issues/1276)) [skip ci] ([07a4020](https://github.com/infinitered/reactotron/commit/07a4020bf528de100a9191bd92a92d835d5ccaa7))

### [2.8.11-alpha.5](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.4...reactotron-core-client@2.8.11-alpha.5) (2023-03-06)

### [2.8.11-alpha.4](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.3...reactotron-core-client@2.8.11-alpha.4) (2023-03-06)

### [2.8.11-alpha.3](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.2...reactotron-core-client@2.8.11-alpha.3) (2023-03-06)

### [2.8.11-alpha.2](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.1...reactotron-core-client@2.8.11-alpha.2) (2023-02-17)

### [2.8.11-alpha.1](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.11-alpha.0...reactotron-core-client@2.8.11-alpha.1) (2023-02-13)


### Features

* **package.json:** update prettier, add format scripts, run format:write ([c330d81](https://github.com/infinitered/reactotron/commit/c330d81426c3f6f371a29a8a00ba9d1d6ce2d97a))


### Bug Fixes

* **config.yml:** remove unused circleci files ([5d40a4d](https://github.com/infinitered/reactotron/commit/5d40a4ddba0b5ac8759216152000f54158d32669))
* **nx:** handle clean in task pipeline ([f0d4f77](https://github.com/infinitered/reactotron/commit/f0d4f77c6e4e903836f2b32bd5234f7b611028d1))
* **reactotron-core-client:** update type output ([f430cdd](https://github.com/infinitered/reactotron/commit/f430cdda70deb3bc02a767c91da39a014b18c631))

### [2.8.11-alpha.0](https://github.com/infinitered/reactotron/compare/reactotron-core-client@2.8.10...reactotron-core-client@2.8.11-alpha.0) (2023-01-27)


### Features

* **reactotron-core-client:** add project.json ([a95eca1](https://github.com/infinitered/reactotron/commit/a95eca18228f4ceebb740fe60b335760db6bb66a))


### Bug Fixes

* **.circleci:** run jest tests in band ([bc9cf48](https://github.com/infinitered/reactotron/commit/bc9cf4806f9eb5dbe6eba3a7dfe918f67cd958f3))
* **reactotron-core-client:** close clients in createClosingServer ([7655bdf](https://github.com/infinitered/reactotron/commit/7655bdffb7493ac8acf908dd7bb339607ff20990))
* **reactotron-core-client:** close ws connections in tests ([e7cfc54](https://github.com/infinitered/reactotron/commit/e7cfc54d831fd99b5d9d46bc19bf7ea41c733e4b))
* **reactotron-core-client:** fix linting, types, remove yarn.lock ([94f99b5](https://github.com/infinitered/reactotron/commit/94f99b54b5073f822681baa53e7ba44cb1ac89f0))
* **reactotron-core-client:** handle buffer decode ([8f2ad81](https://github.com/infinitered/reactotron/commit/8f2ad81b1b2405d3762bea15682991f7007b93bd))
* **reactotron-core-client:** update relative path ([496c214](https://github.com/infinitered/reactotron/commit/496c2140bfd3127f536e7673a88006736a53c402))
