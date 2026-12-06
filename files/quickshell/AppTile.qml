import QtQuick
import Quickshell
import Quickshell.Widgets

// One app on the dock: a rounded square. The selected tile grows and gets
// the sunlit "active" edge; a dot marks apps that are running.
//
// The picture, in order:
//  1. A full-bleed square image from Config.iconsDir named after the app
//     ("YouTube.png"), cut to the rounded square. This is how the dock gets
//     Android-style icons: Android app icons are full squares that the
//     launcher cuts to one shape, so every tile matches. They are the apps'
//     logos, so they stay on the machine, not in the repo.
//  2. Otherwise the app's normal icon on a glass plate.
// Sizes are PLACEHOLDERS, to tune on the TV.
Item {
    id: tile
    required property var app
    property bool selected: false
    property var track: 0   // the dock's scroll position, for the glass blur
    // what the glass blurs; null on the TV overlay layer (Hyprland blurs there)
    property Item glassBackdrop: Theme.backdrop

    readonly property real size: Theme.px(112)
    readonly property real radius: Theme.px(26)
    width: size
    height: size
    z: selected ? 1 : 0

    readonly property string iconSource: app.icon ? Quickshell.iconPath(app.icon, true) : ""
    readonly property string squareSource: `file://${Config.iconsDir}/${app.name}.png`
    readonly property bool hasSquare: square.status === Image.Ready

    GlassPanel {
        id: plate
        anchors.fill: parent
        radius: tile.radius
        backdrop: tile.glassBackdrop
        active: tile.selected
        elevated: tile.selected
        fill: Theme.glass   // focus changes the edge and shadow only, never the fill
        track: [tile.track, scale, tile.x]
        opacity: tile.app.installed === false ? 0.5 : 1
        scale: tile.selected ? 1.12 : 1
        Behavior on scale { NumberAnimation { duration: Theme.anim; easing.type: Theme.easing; easing.overshoot: Theme.overshoot } }

        // 1. the full-bleed square icon, cut to the plate's shape
        ClippingRectangle {
            anchors.fill: parent
            radius: tile.radius
            color: "transparent"
            visible: tile.hasSquare
            Image {
                id: square
                anchors.fill: parent
                source: tile.squareSource
                fillMode: Image.PreserveAspectCrop
                sourceSize: Qt.size(tile.size * 2.5, tile.size * 2.5)   // sharp at 4K with the grow
                smooth: true
                asynchronous: true
            }
        }

        // 2. the normal icon on the glass plate
        // Settings and Home are interface icons: white, as Phosphor's are
        readonly property bool symbolic: tile.app.kind === "settings" || tile.app.kind === "home"
        IconImage {
            anchors.centerIn: parent
            implicitSize: tile.app.iconFill ? tile.size : tile.size * 0.62
            source: tile.iconSource
            visible: !plate.symbolic && !tile.hasSquare && tile.iconSource !== ""
        }
        SymbolIcon {
            anchors.centerIn: parent
            size: tile.size * 0.5
            icon: tile.app.icon || ""
            visible: plate.symbolic && !tile.hasSquare
        }
        Text {   // no icon at all: the first letter
            anchors.centerIn: parent
            visible: !tile.hasSquare && tile.iconSource === ""
            text: tile.app.name.charAt(0)
            color: Theme.text
            font { family: Theme.font; pixelSize: tile.size * 0.45; weight: Font.DemiBold }
        }

        Rectangle {
            visible: tile.app.running
            width: Theme.px(12); height: width; radius: width / 2
            color: Theme.running
            border.width: Theme.px(2)
            border.color: "#80000000"
            anchors { top: parent.top; right: parent.right; margins: Theme.px(6) }
        }
    }
}
