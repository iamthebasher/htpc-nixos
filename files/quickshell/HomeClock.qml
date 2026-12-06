import QtQuick
import Quickshell

// The home screen's clock: the time, and under it the date and weather on
// one line, centred.
// Weather location and unit are set in Settings.
// Sizes are PLACEHOLDERS, to tune on the TV.
Column {
    id: clockRoot
    spacing: Theme.px(12)

    SystemClock { id: clock; precision: SystemClock.Minutes }

    // --- weather (Open-Meteo, no API key; refreshed every 15 min) ---
    property string weather: ""
    // WMO weather codes -> a few words + an emoji (drawn with Noto Color Emoji)
    function weatherInfo(code, day) {
        if (code === 0)  return ["Clear",         day ? "☀️" : "🌙"];
        if (code <= 2)   return ["Partly cloudy", day ? "⛅" : "☁️"];
        if (code === 3)  return ["Cloudy",        "☁️"];
        if (code <= 48)  return ["Fog",           "🌫️"];
        if (code <= 57)  return ["Drizzle",       "🌦️"];
        if (code <= 67)  return ["Rain",          "🌧️"];
        if (code <= 77)  return ["Snow",          "❄️"];
        if (code <= 82)  return ["Showers",       "🌧️"];
        if (code <= 86)  return ["Snow showers",  "🌨️"];
        return ["Storms", "⛈️"];
    }
    function refreshWeather() {
        const loc = Prefs.weather;
        if (!loc) { weather = ""; return; }
        const xhr = new XMLHttpRequest();
        xhr.onreadystatechange = () => {
            if (xhr.readyState !== XMLHttpRequest.DONE || xhr.status !== 200) return;
            const c = JSON.parse(xhr.responseText).current;
            const [words, emoji] = weatherInfo(c.weather_code, c.is_day === 1);
            clockRoot.weather = `${emoji} ${Math.round(c.temperature_2m)}° ${words}`;
        };
        xhr.open("GET", `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}`
                 + `&current=temperature_2m,weather_code,is_day&temperature_unit=${Prefs.unit}`);
        xhr.send();
    }
    Timer { interval: 15 * 60 * 1000; running: true; repeat: true; triggeredOnStart: true; onTriggered: clockRoot.refreshWeather() }
    Connections {
        target: Prefs
        function onWeatherChanged() { clockRoot.refreshWeather(); }
        function onUnitChanged() { clockRoot.refreshWeather(); }
    }

    Text {
        id: time
        anchors.horizontalCenter: parent.horizontalCenter
        text: Qt.formatDateTime(clock.date, "h:mm")
        color: Theme.title
        font { family: Theme.font; pixelSize: Theme.fpx(280); weight: Font.Bold }
        style: Text.Raised
        styleColor: "#80000000"
    }
    // Date and weather on one line, exactly as wide as the time: the font
    // shrinks until the line fits, so the date starts where the time starts
    // and the weather ends where it ends.
    Text {
        anchors.horizontalCenter: parent.horizontalCenter
        width: time.contentWidth
        horizontalAlignment: Text.AlignHCenter
        fontSizeMode: Text.HorizontalFit
        minimumPixelSize: Theme.px(16)
        text: "📅 " + Qt.formatDateTime(clock.date, "dddd, MMMM d")
              + (clockRoot.weather !== "" ? "      " + clockRoot.weather : "")
        color: Theme.text
        font { family: Theme.font; pixelSize: Theme.fpx(120); weight: Font.Bold }
        style: Text.Raised
        styleColor: "#80000000"
    }
}
