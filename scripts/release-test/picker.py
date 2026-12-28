import subprocess as sp
import sys
import time
import re
import xml.etree.ElementTree as ET

def adb(*args):
    return sp.check_output(["adb", "shell", *args], text=True, timeout=12)

selected = False
for attempt in range(18):
    time.sleep(2)
    try:
        adb("uiautomator","dump","/sdcard/qa.xml")
        root = ET.fromstring(adb("cat","/sdcard/qa.xml"))
    except (ET.ParseError, sp.SubprocessError):
        continue
    targets = []
    wait = next((n for n in root.iter("node") if n.get("resource-id") == "android:id/aerr_wait"), None)
    if wait is not None:
        x,y,r,b = map(int,re.findall(r"\d+",wait.get("bounds")))
        adb("input","tap",str((x+r)//2),str((y+b)//2))
        print("Waited for emulator responsiveness")
        continue
    for node in root.iter("node"):
        attrs = node.attrib
        rid = attrs.get("resource-id","")
        text = attrs.get("text","") + attrs.get("content-desc","")
        if sys.argv[1] == "camera":
            if "permission_allow_foreground_only_button" in rid:
                targets.append(node)
        elif "calclab-math" in text.lower() or rid.endswith(("/icon_thumbnail","/icon_thumb","/photo_thumbnail","/thumbnail")):
            targets.append(node)
    if not targets:
        if selected and any(n.get("package") == "com.arko.calclab.live.publicapp" for n in root.iter("node")):
            break
        print("Picker",sorted({n.get("resource-id","") for n in root.iter("node")})[:40])
        continue
    x,y,r,b = map(int,re.findall(r"\d+",targets[0].get("bounds")))
    if sys.argv[1] == "gallery":
        # Let the Android picker finish animating and index the thumbnail.
        time.sleep(2)
    adb("input","tap",str((x+r)//2),str((y+b)//2))
    selected = True
    print("Selected", sys.argv[1],x,y,r,b)
    time.sleep(2)
    if not sp.check_output(["adb","shell","pidof com.arko.calclab.live.publicapp || true"],text=True).strip():
        break
    # An emulator responsiveness dialog can temporarily own focus.
    # Recheck the picker hierarchy instead of assuming the tap succeeded.
    if sys.argv[1] == "camera":
        break
else:
    sys.exit("No system dialog target")
