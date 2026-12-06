pragma Singleton
import QtQuick
import Quickshell

// What's on the dock, and other per-machine settings. Later generated from
// Nix (services.htpc.desktop.shell.*); hand-written while prototyping.
Singleton {
    // The dock's app lineup, in order.
    //  desktop:  desktop entry id (file name without .desktop), used for the
    //            icon and to launch it
    //  command:  fallback launch command if there's no desktop entry
    //  match:    regex on the window class, to find it when it's running
    //  quit:     optional command run by Close instead of closing the window
    //            (for apps that only hide to the tray when their window closes)
    //  iconFill: draw the normal icon at full tile size, for an app with no
    //            square icon in iconsDir whose own icon is already a square
    //  launch:   optional command used instead of the desktop entry to start
    //            the app (the entry still gives the icon), e.g. for a TV mode
    readonly property var apps: [
        { name: "Stremio",   desktop: "io.github.revenge977.StremioLinuxShellEnhanced", match: "StremioLinuxShellEnhanced", command: [] },
        { name: "Jellyfin",  desktop: "org.jellyfin.JellyfinDesktop",                   match: "JellyfinDesktop",            command: [], launch: ["jellyfin-desktop", "--fullscreen", "--tv"] },
        { name: "YouTube",   desktop: "rocks.shy.VacuumTube",                           match: "vacuumtube",                 command: [] },
        { name: "Live TV",   desktop: "dev.fredol.open-tv",                             match: "open-tv",                    command: [], iconFill: true },
        { name: "Steam",     desktop: "steam",                                          match: "^steam$",                    command: ["steam", "-gamepadui"], quit: ["steam", "-shutdown"] },
        { name: "Moonlight", desktop: "com.moonlight_stream.Moonlight",                 match: "moonlight",                  command: [] },
        { name: "Roblox",    desktop: "org.vinegarhq.Sober",                            match: "sober",                      command: [] }
    ]

    // Android-style dock icons: full-bleed square PNGs named after the app
    // ("Stremio.png", "Settings.png", "Home.png"), cut to the dock's rounded
    // square. Copy them here on the HTPC; nothing ships in the repo.
    readonly property string iconsDir: Quickshell.env("HOME") + "/Pictures/htpc-icons"

    // Weather location and units are set from the shell's Settings screen
    // (Prefs.qml, saved on the machine), not here: this file is public.
}
