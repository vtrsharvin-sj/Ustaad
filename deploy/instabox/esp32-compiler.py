import base64, json, pathlib, re, subprocess, sys, os

try:
    pathlib.Path("/work/tmp").mkdir(exist_ok=True)
    os.environ["TMPDIR"] = "/work/tmp"
    data = json.load(sys.stdin)
    root = pathlib.Path("/work/Sketch")
    root.mkdir(parents=True)
    for f in data["files"]:
        if not re.fullmatch(r"[A-Za-z0-9_-]+\.(ino|h|hpp|c|cpp)", f["name"]):
            raise ValueError("Invalid filename")
        name = "Sketch.ino" if f["name"].endswith(".ino") else f["name"]
        (root / name).write_text(f["content"], encoding="utf8")
    result = subprocess.run(["arduino-cli","compile","--fqbn","esp32:esp32:esp32","--output-dir","/work/out",str(root)],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=240)
    log = result.stdout.decode("utf8", errors="replace")[-16000:]
    out = pathlib.Path("/work/out")
    bootapp = next(pathlib.Path("/opt/arduino/data/packages/esp32/hardware/esp32").glob("*/tools/partitions/boot_app0.bin"))
    paths = [(0x1000,out/"Sketch.ino.bootloader.bin"),(0x8000,out/"Sketch.ino.partitions.bin"),
             (0xe000,bootapp),(0x10000,out/"Sketch.ino.bin")]
    images = [{"address":addr,"data":base64.b64encode(path.read_bytes()).decode()} for addr,path in paths] if result.returncode == 0 else []
    print(json.dumps({"success":result.returncode==0,"images":images,"stdout":log,"stderr":"" if result.returncode==0 else log}))
except Exception as exc:
    print(json.dumps({"success":False,"stdout":"","stderr":str(exc)}))
