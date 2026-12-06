import QtQuick

// The home screen's controls: the clock in the middle, and the dock along
// the bottom with Settings first. (The backdrop they sit on is drawn by
// Shell or TvShell, so the glass can blur it.)
FocusScope {
    id: home

    Dock {
        id: dock
        focus: true
        anchors.fill: parent
        open: true
        home: true
        items: Apps.homeDock
    }

    // after the dock, so its dimmed background doesn't cover the clock
    HomeClock {
        anchors.centerIn: parent
    }
}
