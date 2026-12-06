import QtQuick
import QtQuick.Effects
import Quickshell
import Quickshell.Widgets

// An interface icon drawn in one colour. Phosphor's interface icons are
// white (danger ones red), but the Strata icon theme draws them in its own
// accent colour. This keeps only the icon's shape (its alpha) and fills it
// with `color`.
Item {
    id: sym
    property string icon: ""            // freedesktop icon name
    property color color: Theme.title
    property real size: Theme.px(24)
    implicitWidth: size
    implicitHeight: size

    IconImage {
        id: shape
        anchors.fill: parent
        implicitSize: sym.size
        source: sym.icon ? Quickshell.iconPath(sym.icon, true) : ""
        visible: false
        layer.enabled: true
    }
    Rectangle {
        id: paint
        anchors.fill: parent
        color: sym.color
        visible: false
        layer.enabled: true
    }
    MultiEffect {
        anchors.fill: parent
        source: paint
        maskEnabled: true
        maskSource: shape
        // pixels count by their alpha, with a soft ramp so edges stay smooth
        maskThresholdMin: 0.3
        maskSpreadAtMin: 0.3
    }
}
