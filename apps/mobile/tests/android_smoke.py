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
    adb("shell", "uiautomator", "dump", "/sdcard/sokgi.xml")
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


def find(label):
    deadline = time.monotonic() + 60
    last_tree = None
    while time.monotonic() < deadline:
        try:
            tree = dump_ui()
            last_tree = tree
        except (ET.ParseError, subprocess.CalledProcessError):
            time.sleep(0.5)
            continue
        if dismiss_launcher_anr(tree):
            continue
        for node in tree.iter("node"):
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
    tap("Record session")
    find("Stop and save")
    screen("recording")
    tap("Stop and save")
    title_node = find("Session title")
    session_title = title_node.get("text", "").strip()
    assert session_title, "Saved recording has an empty title"
    find("Notes")
    screen("saved-session")
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    tap(session_title)
    find("Notes")
    screen("saved-session-reopened")
    width, height = map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size").decode())[-1])
    y = str(height // 2)
    adb("shell", "input", "swipe", "4", y, str(width // 2), y, "320")
    row = find(session_title)
    left, top, right, bottom = map(int, re.findall(r"\d+", row.attrib["bounds"]))
    y = str((top + bottom) // 2)

    def reveal_delete():
        adb("shell", "input", "swipe", str(right - 45), y, str(left + 45), y, "320")
        find("Delete")
        screen("swipe-to-delete")
        tap("Delete")
        find("Delete session?")

    def dialog_button(number):
        tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/sokgi.xml"))
        button = tree.find(f".//node[@resource-id='android:id/button{number}']")
        assert button is not None
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", button.attrib["bounds"]))
        adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))

    reveal_delete()
    dialog_button(2)  # Cancel
    find(session_title)
    reveal_delete()
    dialog_button(1)  # Delete
    find("Record or import audio")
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
