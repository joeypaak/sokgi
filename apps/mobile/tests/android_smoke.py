"""Exercise the actual release UI and save screenshots for review from iOS."""
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET

screens = Path("android-screens")
screens.mkdir(exist_ok=True)


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)


def screen(name):
    (screens / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def dump_ui():
    # uiautomator exits 0 even when it fails, so never leave a stale tree behind.
    adb("shell", "rm", "-f", "/sdcard/sokgi.xml")
    adb("shell", "uiautomator", "dump", "--compressed", "/sdcard/sokgi.xml")
    return ET.fromstring(adb("exec-out", "cat", "/sdcard/sokgi.xml"))


def bounds(node):
    left, top, right, bottom = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    return left, top, right, bottom


def tap_node(node):
    left, top, right, bottom = bounds(node)
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def dismiss_launcher_anr(tree):
    """Keep a flaky headless launcher from hiding the app under a system ANR."""
    nodes = list(tree.iter("node"))
    text = " ".join(node.get("text", "") + " " + node.get("content-desc", "") for node in nodes)
    if "responding" not in text:
        return False
    for node in nodes:
        if node.get("text", "").strip().lower() == "wait":
            tap_node(node)
            time.sleep(2)
            return True
    return False


def find(label, *, clickable=False):
    deadline = time.monotonic() + 60
    last_tree = None
    while time.monotonic() < deadline:
        try:
            tree = dump_ui()
            last_tree = tree
        except (ET.ParseError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            time.sleep(0.5)
            continue
        if dismiss_launcher_anr(tree):
            continue
        for node in tree.iter("node"):
            if clickable and node.get("clickable") != "true":
                continue
            if label in (node.get("text", "") + node.get("content-desc", "")):
                return node
        time.sleep(0.5)
    if last_tree is not None:
        (screens / "last-ui.xml").write_bytes(ET.tostring(last_tree))
    raise AssertionError(f"Missing UI element: {label}")


def tap(label):
    tap_node(find(label))


apk = Path(__file__).resolve().parents[1] / "android/app/build/outputs/apk/release/app-release.apk"
package = "com.sokgi.app"
adb("install", "-g", apk)
try:
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    # The first launch can race the emulator launcher on a cold CI boot.
    time.sleep(2)
    find("Record session")
    find("Import audio")
    screen("library")

    record_button = find("Record session")
    tap_node(record_button)
    # The recording timer and waveform keep the accessibility tree busy, so
    # uiautomator cannot dump this screen. The button stays in the same place.
    time.sleep(3)
    screen("recording")
    tap_node(record_button)

    title_node = find("Session title")
    session_title = title_node.get("text", "").strip()
    assert session_title, "Saved recording has an empty title"
    find("Notes")
    screen("saved-session")

    # Verify that the recording and its generated title survive a relaunch.
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    find("Record session")
    tap("Sessions")
    tap_node(find(session_title, clickable=True))
    find("Notes")
    screen("saved-session-reopened")

    # Reopen the drawer and exercise swipe-to-delete, including cancellation.
    tap("Sessions")
    row = find(session_title, clickable=True)
    left, top, right, bottom = bounds(row)
    y = str((top + bottom) // 2)

    def reveal_delete():
        adb("shell", "input", "swipe", str(right - 45), y, str(left + 45), y, "320")
        find("Delete")
        screen("swipe-to-delete")
        tap("Delete")
        find("Delete session?")

    def dialog_button(label):
        tree = dump_ui()
        for node in tree.iter("node"):
            if node.get("text", "").strip().casefold() == label.casefold():
                tap_node(node)
                return
        raise AssertionError(f"Missing dialog button: {label}")

    reveal_delete()
    dialog_button("Cancel")
    find(session_title, clickable=True)
    reveal_delete()
    dialog_button("Delete")
    find("No sessions yet")
    screen("deleted")
except Exception:
    screen("failure")
    # Keep enough logcat to include the app launch, not just the UI polling.
    (screens / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "5000"))
    for name, command in {
        "ui.xml": ("shell", "cat", "/sdcard/sokgi.xml"),
        "activity.txt": ("shell", "dumpsys", "activity", "activities"),
        "window.txt": ("shell", "dumpsys", "window"),
    }.items():
        try:
            (screens / name).write_bytes(adb(*command))
        except subprocess.CalledProcessError:
            pass
    raise
