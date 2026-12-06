import QtQuick
import Quickshell
import Quickshell.Widgets

// The app dock along the bottom of the screen, over a dimmed background.
// The same dock is used in two places:
//  - the home screen, always up: Settings first, then the apps
//    (home: true, items: Apps.homeDock)
//  - over an app, when Home is pressed: Home first, then the running apps,
//    then the rest (items: Apps.switcher). Back closes it.
//
// Up on some tiles shows a button above the tile (OK presses it, Down or
// Back cancels):
//  - on Home: Settings
//  - on a running app: Close. Del also closes it straight away. If the app
//    hasn't closed after a few seconds (hung), the button says Force quit
//    and closing again kills it (Apps.close).
FocusScope {
    id: dock
    property bool open: false
    property bool home: false          // the home screen's dock: never closes
    property var items: []
    signal closeRequested()
    // what the glass blurs; null on the TV overlay layer (Hyprland blurs there)
    property Item glassBackdrop: Theme.backdrop

    visible: opacity > 0
    opacity: open ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: Theme.anim } }

    // start on the first app, after Settings or Home
    function reset() { ribbon.currentIndex = Math.min(1, items.length - 1); ribbon.forceActiveFocus(); }
    onOpenChanged: if (open && !home) reset()
    // The home dock starts on the first app once the list has loaded (the
    // app list fills in after startup, so this can't be done at creation).
    property bool placed: false
    function place() { if (home && !placed && items.length > 1) { ribbon.currentIndex = 1; placed = true; } }
    onItemsChanged: place()
    Component.onCompleted: place()

    function closeApp(app) {
        Apps.close(app);
        ribbon.forceActiveFocus();
    }

    // What the button above the selected tile does, or null for none.
    readonly property var action: {
        const app = ribbon.currentApp;
        if (!open || !app) return null;
        if (app.kind === "home")
            return { label: "Settings", icon: "preferences-system", danger: false };
        if (app.running === true)
            return { label: Apps.isStuck(app) ? "Force quit" : "Close", icon: "window-close", danger: true };
        return null;
    }
    function runAction() {
        const app = ribbon.currentApp;
        if (!app) return;
        if (app.kind === "home") { ribbon.forceActiveFocus(); ShellState.settings(); }
        else if (app.running) closeApp(app);
    }

    Rectangle {   // over an app: dim it, darkest behind the dock
        anchors.fill: parent
        visible: !dock.home
        gradient: Gradient {
            GradientStop { position: 0.0; color: "#1a000000" }
            GradientStop { position: 0.55; color: "#66000000" }
            GradientStop { position: 1.0; color: "#cc000000" }
        }
    }

    // the floating bar the icons sit in. PLACEHOLDER sizes: the padding is
    // the ribbon's edge and vpad, the gap below is its bottomMargin.
    GlassPanel {
        id: bar
        x: ribbon.x + ribbon.outlineX
        y: ribbon.y
        width: ribbon.outlineWidth
        height: ribbon.height
        radius: Theme.px(30)
        backdrop: dock.glassBackdrop
        elevated: true
        shadowColor: "#e0000000"
        shadowSize: Theme.px(64)
        shadowOffset: Theme.px(14)
    }

    Ribbon {
        id: ribbon
        focus: true
        edge: Theme.px(16)
        vpad: Theme.px(16)
        divideFirst: true
        anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
        anchors.bottomMargin: dock.open ? Theme.px(40) : -Theme.px(240)
        Behavior on anchors.bottomMargin { NumberAnimation { duration: Theme.anim * 1.5; easing.type: Theme.easing; easing.overshoot: Theme.overshoot } }
        model: dock.items
        glassBackdrop: dock.glassBackdrop
        onActivated: app => {
            // Settings opens over the dock; anything else leaves it
            if (!dock.home && app.kind !== "settings") dock.closeRequested();
            Apps.activate(app);
        }
        onCloseRequested: app => dock.closeApp(app)
        Keys.onUpPressed: if (dock.action) actionButton.forceActiveFocus()
        Keys.onEscapePressed: if (!dock.home) dock.closeRequested()
        Keys.onBackPressed: if (!dock.home) dock.closeRequested()
    }

    // the button above the selected tile (Settings or Close)
    Item {
        id: actionButton
        readonly property bool shown: dock.action !== null
        readonly property bool danger: shown && dock.action.danger
        width: label.implicitWidth + Theme.px(90)
        height: Theme.px(52)
        x: ribbon.x + ribbon.currentCenterX - width / 2
        y: ribbon.y + ribbon.currentTop - height - Theme.px(14)
        visible: opacity > 0
        // a faint hint while the dock has focus, full when focused
        opacity: !shown ? 0 : (activeFocus ? 1 : 0.55)
        Behavior on opacity { NumberAnimation { duration: Theme.anim } }
        Behavior on x { NumberAnimation { duration: Theme.anim * 2; easing.type: Theme.easing; easing.overshoot: Theme.overshoot } }
        onShownChanged: if (!shown && activeFocus) ribbon.forceActiveFocus()

        GlassPanel {
            anchors.fill: parent
            radius: height / 2
            backdrop: dock.glassBackdrop
            active: actionButton.activeFocus
            elevated: actionButton.activeFocus
            // focused: lit, like a hovered button. Danger shows in the icon
            // only, never as a red fill.
            fill: actionButton.activeFocus ? Theme.glassLit : Theme.glassPill
        }
        Row {
            id: label
            anchors.centerIn: parent
            spacing: Theme.px(8)
            Text {
                anchors.verticalCenter: parent.verticalCenter
                visible: !actionButton.activeFocus
                text: "▲"
                color: Theme.dim
                font { family: Theme.font; pixelSize: Theme.fpx(16) }
            }
            SymbolIcon {
                anchors.verticalCenter: parent.verticalCenter
                visible: actionButton.activeFocus && actionButton.shown
                size: Theme.px(22)
                icon: actionButton.shown ? dock.action.icon : ""
                color: actionButton.danger ? Theme.danger : Theme.title
            }
            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: actionButton.shown ? dock.action.label : ""
                color: Theme.text
                font { family: Theme.font; pixelSize: Theme.fpx(22); weight: Font.Medium }
            }
        }

        Keys.onReturnPressed: dock.runAction()
        Keys.onEnterPressed: dock.runAction()
        Keys.onDownPressed: ribbon.forceActiveFocus()
        Keys.onEscapePressed: ribbon.forceActiveFocus()
        Keys.onBackPressed: ribbon.forceActiveFocus()
        Keys.onLeftPressed: { ribbon.forceActiveFocus(); ribbon.currentIndex = Math.max(0, ribbon.currentIndex - 1); }
        Keys.onRightPressed: { ribbon.forceActiveFocus(); ribbon.currentIndex = Math.min(ribbon.model.length - 1, ribbon.currentIndex + 1); }
    }
}
