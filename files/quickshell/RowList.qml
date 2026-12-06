import QtQuick

// A settings-style list: title on the left, current value on the right.
// rows: [{ title, value }]. OK emits picked(index), Back emits backRequested().
// The ListView's model is just the row count, so changing a value (a setting
// toggled, a status updating) doesn't reset the selection to the top.
ListView {
    id: rl
    signal picked(int index)
    signal backRequested()
    property var rows: []
    model: rows.length

    clip: true
    spacing: Theme.px(8)
    highlightMoveDuration: Theme.anim
    highlight: Rectangle { radius: Theme.px(18); color: Theme.glassLit; border.width: Theme.ringWidth; border.color: Theme.ring }

    delegate: Item {
        id: row
        readonly property var modelData: rl.rows[row.index] || ({ title: "", value: "" })
        required property int index
        width: ListView.view.width
        height: Theme.px(80)
        Text {
            anchors { left: parent.left; leftMargin: Theme.px(24); verticalCenter: parent.verticalCenter }
            text: row.modelData.title
            color: Theme.text
            font { family: Theme.font; pixelSize: Theme.fpx(28) }
        }
        Text {
            anchors { right: parent.right; rightMargin: Theme.px(24); verticalCenter: parent.verticalCenter }
            text: row.modelData.value
            color: Theme.dim
            font { family: Theme.font; pixelSize: Theme.fpx(24) }
        }
        MouseArea { anchors.fill: parent; onClicked: { rl.currentIndex = row.index; rl.picked(row.index); } }
    }

    Keys.onReturnPressed: picked(currentIndex)
    Keys.onEnterPressed: picked(currentIndex)
    Keys.onEscapePressed: backRequested()
    Keys.onBackPressed: backRequested()
}
