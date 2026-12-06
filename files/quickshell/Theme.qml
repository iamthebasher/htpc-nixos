pragma Singleton
import QtQuick
import Quickshell

// Colours, fonts, sizes and motion: the Phosphor style (Asher's desktop
// theme; its spec is in the vault, projects/desktop-theme/desktop-theme-spec).
// The rules that matter most here:
//  - No accent on controls. Controls and keyboard focus are white. The HTPC
//    has no accent at all for now.
//  - Focus changes only the border and the shadow, never the surface
//    brightness.
//  - Danger is a red icon, never a red fill. Success has no colour.
//  - Glass windows: blur under a black tint. Menus are solid "Ink".
//
// Everything is designed for a 1920x1080 logical screen (the TV: 4K at
// scale 2). `s` scales that to the real window, so the same layout works in
// the small dev window on Balthasar.
Singleton {
    property real s: 1
    function px(v) { return Math.round(v * s) }
    // Text sizes: Libertinus is small for its size, so the spec sets every
    // size one point larger (about 10%).
    function fpx(v) { return Math.round(v * 1.1 * s) }

    // The item glass panels blur (the backdrop of the window they're in).
    // Set by Shell. Null = no in-window blur (e.g. over apps on the TV,
    // where Hyprland's layer blur does it).
    property Item backdrop: null

    // Libertinus Serif (the spec's body font) on the HTPC; Noto Serif when
    // prototyping on a machine without it
    readonly property string font: Qt.fontFamilies().indexOf("Libertinus Serif") >= 0 ? "Libertinus Serif" : "Noto Serif"

    readonly property color bg: "#000000"

    // text
    readonly property color title: "#ffffff"   // titles and the clock only
    readonly property color text:  "#d4d4d8"   // body
    readonly property color dim:   "#8a8a90"   // secondary
    readonly property color faint: "#606066"   // labels low in a stack

    // Ink: solid surfaces (QML colours are #AARRGGBB)
    readonly property color inkWell:    "#0c0c0e"   // text boxes
    readonly property color inkSurface: "#141416"   // menus, tooltips
    readonly property color inkPill:    "#1c1c1f"
    readonly property color inkHover:   "#26262a"
    readonly property color inkPressed: "#33333a"

    // glass: over blur
    readonly property color glass:      "#59000000"   // window tint, rgba(0,0,0,.35)
    readonly property color glassPill:  "#0bffffff"   // a pill on glass, .045 white
    readonly property color glassLit:   "#1affffff"   // hover/focus on glass, .10 white
    readonly property color glassTrail: "#0fffffff"   // the open path, .06 white

    // status: colour on icons only
    readonly property color danger:  "#e50000"
    readonly property color warning: "#e5e500"
    readonly property color success: "#f2f2f2"   // no colour: Asher can't tell yellow from green
    readonly property color running: success     // the "app is open" dot

    // keyboard focus: a white ring
    readonly property color ring: "#ffffff"
    readonly property real ringWidth: px(1)

    // window frame, as Hyprland's: rounding 8, a "sunlit" edge (white at the
    // top, cyan at the bottom when active), shadows from above
    readonly property real windowRadius: px(8)
    readonly property color edgeActiveTop:      "#ffffffff"
    readonly property color edgeActiveBottom:   "#7000a6b2"
    readonly property color edgeInactiveTop:    "#80ffffff"
    readonly property color edgeInactiveBottom: "#90000000"
    readonly property color shadowSubtle: "#44101010"   // inactive
    readonly property color shadowHeavy:  "#b0000000"   // active: 0 4px 14px

    // the hover "lift": a hard shadow under the item
    readonly property color liftShadow: "#e6000000"

    // motion: quick, with a small overshoot (about 4%)
    readonly property int animFast: 120
    readonly property int anim: 180
    readonly property int animSlow: 240
    readonly property int easing: Easing.OutBack
    readonly property real overshoot: 1.05
}
