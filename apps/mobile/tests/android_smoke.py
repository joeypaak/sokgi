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


def find(label):
    deadline = time.monotonic() + 40
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/sokgi.xml")
            tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/sokgi.xml"))
        except (ET.ParseError, subprocess.CalledProcessError):
            continue
        for node in tree.iter("node"):
            if label in (node.get("text", "") + node.get("content-desc", "")):
                return node
    raise AssertionError(f"Missing UI element: {label}")


def tap(label):
    node = find(label)
    left, top, right, bottom = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


apk = Path(__file__).resolve().parents[1] / "android/app/build/outputs/apk/release/app-release.apk"
package = "com.sokgi.app"
adb("install", "-g", apk)
try:
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    find("Record session")
    find("Import audio")
    screen("library")
    tap("Record session")
    find("Stop and save")
    screen("recording")
    tap("Stop and save")
    find("Audio recording")
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    tap("Audio recording")
    find("Notes")
    screen("saved-session")
    width, height = map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size").decode())[-1])
    y = str(height // 2)
    adb("shell", "input", "swipe", "4", y, str(width // 2), y, "320")
    row = find("Audio recording")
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
    find("Audio recording")
    reveal_delete()
    dialog_button(1)  # Delete
    find("Record or import audio")
except Exception:
    screen("failure")
    (screens / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "500"))
    raise
