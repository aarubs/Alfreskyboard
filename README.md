# AlfreSkyBoard — live flights overhead, LED-board style

AlfreSkyBoard finds your location, then shows the nearest aircraft flying over you on a dot-matrix display. It shows the airline logo, airline name, callsign, route, aircraft type, departure time, ETA and distance to go, plus a green progress bar for the trip. It switches between nearby flights every few seconds.

The app logo and a 1280×720 banner are in `logo/`.

One web app (`www/`) runs in three wrappers:

| Folder | Target |
|---|---|
| `tizen/` | Samsung Smart TVs (Tizen 3.0 / 2017 models and newer) |
| `android/` | Android phones, tablets and Android TV boxes |
| `www/` | Any browser. Host it on HTTPS and it can be installed as a PWA |

## Live data sources (free, no API key)
- **Positions:** adsb.lol → airplanes.live → OpenSky (automatic fallback)
- **Route, airline and aircraft type:** adsbdb.com (adsb.lol route database as fallback)
- **Airline logos:** pics.avs.io, then images.kiwi.com, then flightaware.com. If none of these has the logo, the airline code is drawn in a ring.
- **Location:** device GPS. Samsung TVs have no GPS, so the app falls back to your internet connection's location. You can also set it manually in Settings, which is the most accurate option for a TV.

**About the times:** free live feeds don't include schedules. *Dep* and *ETA* are estimated from the aircraft's live position, its speed and the airports on its route, so expect them to be within roughly 10–20 minutes. They're shown in the device's local time.

## Controls
- **TV remote:** ◀ ▶ switch flights · OK/Enter opens Settings · Back exits
- **Phone/tablet:** swipe or tap the board to switch flights · ⚙ opens Settings · in portrait, tap a flight in the list to pin it
- **Settings:** search radius, minimum altitude, switch interval, km/mi/nm, 12/24-hour clock, automatic or manual location

## Build the Android APK (easiest: no software needed)
1. Create a GitHub repository and upload this whole folder, including the `.github` folder.
2. Open the **Actions** tab. The "Build Android APK" workflow runs by itself, in about 4 minutes.
3. Download **AlfreSkyBoard-apk** from the finished run, unzip it, copy the `.apk` to your phone or tablet and open it. Android will ask you to allow installing from that source.

Or use Android Studio: *Open* the `android/` folder, then *Build → Build APK(s)*.

## Install on a Samsung Smart TV
Samsung only allows sideloading through developer mode, signed with your own (free) Samsung certificate:
1. Install **Tizen Studio** on a PC. In its Package Manager, add *Tizen SDK tools*, *TV Extensions* and the *Samsung Certificate Extension*.
2. On the TV: **Apps** → press **1 2 3 4 5** on the remote → turn **Developer mode ON** → enter your PC's IP → restart the TV.
3. In Tizen Studio, open **Certificate Manager** and create a **Samsung** certificate profile named `AlfreSkyBoardProfile`, type *TV*. Sign in with a Samsung account and add the TV's DUID (Device Manager shows it after you connect).
4. Run `./tizen/build.sh <TV-IP-address>`. It builds `AlfreSkyBoard.wgt`, installs it and launches it.
   Alternatively, in Tizen Studio: *File → Import → Tizen → Tizen Project*, copy `www/*` plus `tizen/config.xml` and `tizen/icon.png` into one folder, then *Run As → Tizen Web Application*.

## Use it as a web app (PWA)
Upload the `www/` folder to any HTTPS host, such as GitHub Pages or Netlify. Open it on the phone, then choose *Add to Home screen*.
