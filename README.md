# PastVuApp

[![Release](https://img.shields.io/github/v/release/pelixpng/PastVuApp?style=for-the-badge)](https://github.com/pelixpng/PastVuApp/releases/latest) <!-- :contentReference[oaicite:0]{index=0} -->
[![Stars](https://img.shields.io/github/stars/pelixpng/PastVuApp?style=for-the-badge)](https://github.com/pelixpng/PastVuApp/stargazers) <!-- :contentReference[oaicite:1]{index=1} -->
![Platform](https://img.shields.io/badge/platform-iOS_|_iPadOS_|_watchOS_|_Android-blue?style=for-the-badge)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-blue?style=for-the-badge&logo=expo)](https://expo.dev)

This application is a mobile version of the [PastVu
website](https://pastvu.com/), [here's its GitHub
page](https://github.com/PastVu/pastvu).

The app has been developed using ReactNative, TypeScript, and Expo, making it
compatible with both Android and iOS platforms. Available on [Google
Play](https://play.google.com/store/apps/details?id=com.pelixpng.PastVuApp) and [App Store](https://apps.apple.com/kz/app/pastvu-com/id6482482875).

PastVu is an online platform for gathering, geotagging, attributing and
discussing retro images. A look at the history of humanity habitat. The
platform's main goal is to make historical images more accessible to a wider
audience and to promote cultural heritage preservation. The platform is free to
use and allows users to explore historic images at location of interest, as
well as contribute images and information to the archive. You can read more
about the project [here](https://docs.pastvu.com/en/about). Platform source
[code](https://github.com/PastVu).

# Features

<p align="center">
  <img src="img/1.jpg" width="250" />
  <img src="img/2.jpg" width="250" />
  <img src="img/3.jpg" width="250" />
</p>

<p align="center">
  <img src="img/4.jpg" width="250" />
  <img src="img/5.jpg" width="250" />
  <img src="img/6.jpg" width="250" />
</p>

# Tablet UI

<p align="center">
  <img src="img/7.png" width="400" />
  <img src="img/8.png" width="400" />
  <img src="img/9.png" width="400" />
  <img src="img/10.png" width="400" />
  <img src="img/11.png" width="400" />
</p>

# System Requirements

- **Android:** 9.0 and up (ARM devices)
- **iOS:** 16.4 and up
- **watchOS:** 9.4 and up
- **macOS:** Mac with Apple silicon
- **visionOS:** 1.0 and up

# Resources Used

- [TaigaUI](https://taiga-ui.dev/) components were used in the design;
- [PastVu API](https://docs.pastvu.com/dev/api) provides photos and their
  metadata, comments, news, and public profile data;
- The map API is provided by the [Google Maps
  platform](https://developers.google.com/maps) and Apple Maps.

# PastVu API Integration

The app sends read-only requests to `https://api.pastvu.com/api2`. Four of the
methods it uses are described in the [public API
reference](https://docs.pastvu.com/dev/api):

| Method | Used for |
| --- | --- |
| `photo.giveNearestPhotos` | Photos around a point on the map and near the current photo or watch location |
| `photo.getByBounds` | Individual photos and clusters inside the visible map area |
| `photo.giveForPage` | Photo details shown in the viewer |
| `comment.giveForObj` | Comments under photos and news posts |

The PastVu server also currently exposes several methods used by the app but
not described in the public API reference:

| Method | Used for |
| --- | --- |
| `index.giveAllNews` | News posts |
| `photo.givePublicIndex` | Recently added photos |
| `profile.giveUser` | Public profile details |
| `photo.giveUserGallery` | Photos uploaded by a user |
| `comment.giveForUser` | Comments left by a user |

These additional methods are implementation dependencies rather than
documented external contracts and may be less stable. Original photos and
resized copies are loaded from `https://img.pastvu.com/<size>/<file>`.

# Project team

1. [**Semyon Kuzmin**](https://github.com/pelixpng) - Application creator, development, testing.
2. [**Artem Kostyuchenko**](https://t.me/ArtemWaves) - Designer.

# License

GNU Affero General Public License (AGPL) v3 or later.
See [LICENSE](https://github.com/pelixpng/PastVuApp/blob/master/LICENSE) for
the full license text.
