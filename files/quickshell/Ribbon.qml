import QtQuick

// The dock's row of AppTiles, driven by the remote: Left/Right to move,
// OK (Enter) to open, Del on a running app to close it.
// Fits on screen: centred. Too many apps: full width, scrolls to keep the
// selection in view, and the edges fade out to show there's more.
FocusScope {
    id: ribbon
    property var model: []
    property alias currentIndex: list.currentIndex
    signal activated(var app)
    signal closeRequested(var app)                 // Del on a running app
    property Item glassBackdrop: Theme.backdrop   // passed to the tiles

    readonly property var currentApp: model[list.currentIndex] || null
    // where the selected tile is, in the ribbon's coordinates (for things
    // drawn above it, like the overlay's Close button)
    readonly property real currentCenterX: list.currentItem
        ? holder.x + list.currentItem.x - list.contentX + tileW / 2 : width / 2
    readonly property real currentTop: (holder.height - tileH * 1.12) / 2   // the grown tile's top edge

    Keys.onPressed: event => {
        if ((event.key === Qt.Key_Backspace || event.key === Qt.Key_Delete) && currentApp && currentApp.running) {
            closeRequested(currentApp);
            event.accepted = true;
        }
    }

    // PLACEHOLDER sizes, to tune on the TV (tileW/H match AppTile.size)
    readonly property real tileW: Theme.px(112)
    readonly property real tileH: Theme.px(112)
    readonly property real gap: Theme.px(20)
    property real edge: Theme.px(96)   // side margin, and the fade width
    property real vpad: tileH * 0.2    // space above and below the tiles
    // A thin line after the first tile (Settings on the home screen, Home
    // over an app) sets it apart from the apps. The first slot is wider by
    // one gap plus the line, so the line has a gap on each side.
    property bool divideFirst: false
    readonly property real lineW: Theme.px(2)
    readonly property real dividerExtra: divideFirst && model.length > 1 ? gap + lineW : 0
    readonly property real rowWidth: model.length * tileW + Math.max(0, model.length - 1) * gap + dividerExtra
    readonly property bool overflows: rowWidth + 2 * edge > width

    implicitHeight: holder.height
    // the row's outline, in the ribbon's coordinates (the Dock draws its
    // bar there)
    readonly property real outlineX: holder.x
    readonly property real outlineWidth: holder.width

    Item {
        id: holder
        // room above/below (also for the selected tile's grow)
        height: ribbon.tileH + 2 * ribbon.vpad
        width: ribbon.overflows ? ribbon.width : ribbon.rowWidth + 2 * ribbon.edge
        anchors.horizontalCenter: parent.horizontalCenter

        ListView {
            id: list
            anchors.fill: parent
            focus: true
            orientation: ListView.Horizontal
            spacing: ribbon.gap
            // The model is the item count, not the array: the app list is rebuilt
            // whenever windows change (and every 3 s, Apps.qml), and a new array
            // would reset the selection to the first tile.
            model: ribbon.model.length
            interactive: ribbon.overflows       // mouse/touch dragging
            keyNavigationEnabled: true          // defaults to `interactive`: keep arrows working
            keyNavigationWraps: false
            highlightMoveDuration: Theme.anim * 2
            leftMargin: ribbon.edge
            rightMargin: ribbon.edge
            preferredHighlightBegin: ribbon.edge * 1.5
            preferredHighlightEnd: width - ribbon.edge * 1.5
            highlightRangeMode: ribbon.overflows ? ListView.ApplyRange : ListView.NoHighlightRange

            // a full-height slot per tile, so the tile centres itself
            // vertically (ListView only manages x for a horizontal list)
            delegate: Item {
                id: slot
                required property int index
                readonly property var modelData: ribbon.model[index]
                readonly property bool divided: index === 0 && ribbon.dividerExtra > 0
                width: ribbon.tileW + (divided ? ribbon.dividerExtra : 0)
                height: list.height
                // edge fade when the row scrolls: tiles near or past the
                // screen edge fade out, hinting there's more that way
                readonly property real onScreenX: x - list.contentX
                readonly property real edgeRoom: Math.min(onScreenX, list.width - onScreenX - width)
                opacity: ribbon.overflows ? Math.max(0.08, Math.min(1, (edgeRoom + width * 0.25) / ribbon.edge)) : 1
                AppTile {
                    anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                    app: slot.modelData
                    selected: ribbon.activeFocus && slot.ListView.isCurrentItem
                    track: [list.contentX, slot.x]
                    glassBackdrop: ribbon.glassBackdrop
                }
                Rectangle {   // the divider (PLACEHOLDER look)
                    visible: slot.divided
                    x: ribbon.tileW + ribbon.gap
                    width: ribbon.lineW
                    height: ribbon.tileH * 0.6
                    anchors.verticalCenter: parent.verticalCenter
                    radius: width / 2
                    color: "#59ffffff"
                }
            }

            Keys.onReturnPressed: ribbon.activated(ribbon.model[currentIndex])
            Keys.onEnterPressed: ribbon.activated(ribbon.model[currentIndex])
            Keys.onSelectPressed: ribbon.activated(ribbon.model[currentIndex])
        }
    }
}
