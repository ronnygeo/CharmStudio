# Releasing the apps

The apps are not in the Play Store or the App Store. A release is a GitHub release with two files: the
Android APK, which anyone can install, and an iPhone IPA for sideloading tools.

## One time: the Android signing key

Every update must be signed with the same key, or phones refuse to install it over the old one. **Losing the key
means every user has to uninstall and start again.** Keep two backups on separate machines.

```bash
keytool -genkeypair -keystore ~/charm-release.jks -alias charm -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Charm Studio"
```

`keytool` comes with JDK 17. It asks for a password. Then create `apps/android/keystore.properties`, which git
ignores:

```properties
storeFile=/path/to/charm-release.jks
storePassword=...
keyAlias=charm
keyPassword=...
```

For the GitHub workflow, add four repository secrets (Settings > Secrets and variables > Actions):

| Secret | Value |
|---|---|
| `CHARM_KEYSTORE_BASE64` | the output of `base64 -i ~/charm-release.jks` |
| `CHARM_KEYSTORE_PASSWORD` | the store password |
| `CHARM_KEY_ALIAS` | `charm` |
| `CHARM_KEY_PASSWORD` | the key password |

## Each release

1. In `apps/android/app/build.gradle.kts`, raise `versionCode` by one and set `versionName` (say `1.1`). The
   iPhone IPA takes both from there; the first release is `1.0`, tag `v1.0`.
2. Write `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`: what changed, at most 500 characters.
3. Build the Android APK, either way:
   - push a tag `v<versionName>`. `.github/workflows/android-release.yml` builds, tests and signs it and opens a
     **draft** release with the APK and its checksum; or
   - locally, `apps/android/Scripts/release-apk.sh`, which writes `out/release/`.
4. Build the iPhone IPA on a Mac: `apps/ios/Scripts/build-ipa.sh`. Add `out/release/*.ipa` and its `.sha256`
   to the draft release.
5. Package the charm's firmware with the sample tour, and the playable demo: `firmware/package.sh` and
   `demo/package.sh`. Add both zips and their `.sha256` files to the draft release.
6. In the release notes, give the **signing certificate SHA-256** that `release-apk.sh` prints. It never changes,
   so users and catalogues can check that an APK really comes from you.
7. Publish the draft.

## Android catalogues

- **IzzyOnDroid** (an F-Droid repository) takes APKs straight from GitHub releases and reads the listing from
  `fastlane/metadata/android/`. Ask for inclusion on its GitLab issue tracker, with the repository link. It scans
  the APK's native libraries, and the build already leaves out Google's encrypted dependency block, which it
  rejects.
- **The main F-Droid repository** builds every app from source on its own servers, so it would also need sherpa-onnx
  and ONNX Runtime built from source. That is a larger job.
- **Screenshots** are still missing: add PNGs to `fastlane/metadata/android/en-US/images/phoneScreenshots/`.

## iPhone

Apple allows no plain download. The options, from no cost to most:

| Route | What it takes | Limits |
|---|---|---|
| Build from source | Xcode and a free Apple ID: `apps/ios/Scripts/install-iphone.sh` | free-account apps stop opening after 7 days until reinstalled |
| Sideload the IPA | AltStore or SideStore (or Sideloadly) on the user's side, with their own Apple ID | the same 7-day refresh (the tools do it), at most 3 such apps on a free account |
| TestFlight public link | the paid Apple Developer Program, an App Store Connect record, Apple's beta review | builds expire after 90 days; your name or organisation is shown as the developer |
| App Store, or an EU alternative marketplace | the paid programme and Apple's review or notarization | see the licence note below |

Not yet tested: whether a sideloading tool signing with a **free** Apple ID keeps the Hotspot Configuration
entitlement. Without it the charm's direct Wi-Fi link fails, but home Wi-Fi and Bluetooth still work.

## Licences

Both apps include espeak-ng (GPL-3.0-or-later) inside the sherpa-onnx voice engine, so each app **as
distributed** is under GPL-3.0-or-later terms, while the source here stays Apache-2.0. For a GitHub release
that means: keep the source of every tagged version available (GitHub's tag archives do that) and point the
release notes to it and to [THIRD_PARTY.md](../THIRD_PARTY.md). The App Store's terms and the GPL are widely held
to conflict; get advice before going that way.
