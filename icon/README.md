# Charm Studio app icon

A baby dragon asleep in a gold charm, its lost spark glowing above it. The charm's own palette: night #0e0b1a / #1a1530,
gold #f0c86e, star white #fff7cf, teal #4fd1b8, soft violet #a89fc9.

- `charm-studio-icon.svg`: the iOS icon (also the Play Store icon). `-dark` and `-tinted` are its iOS appearances.
- `android-background.svg`, `android-foreground.svg`, `android-monochrome.svg`: the adaptive icon's three layers on the
  108 dp canvas; the charm sits inside the 66 dp safe zone. The monochrome layer is a flat silhouette for themed icons.
- `tools/`: the Python that draws them (needs `resvg` and Pillow). `python3 tools/build.py OUT` rebuilds every PNG,
  the iOS `AppIcon.appiconset` and the Android `res/mipmap-*` folders; output is the same on every run.
- `charm-studio-logo.svg`: the iOS icon with rounded corners, for the README. Made by wrapping `charm-studio-icon.svg`
  in a clip path (rx 230); remake it the same way if the icon changes.
