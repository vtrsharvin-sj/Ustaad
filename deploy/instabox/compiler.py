import json, pathlib, re, subprocess, sys

def main():
    data = json.load(sys.stdin)
    board = data["board"]
    if board not in {"arduino:avr:uno", "arduino:avr:nano:cpu=atmega328", "arduino:avr:mega"}:
        raise ValueError("Unsupported board")
    root = pathlib.Path("/work/Sketch")
    root.mkdir(parents=True)
    for f in data["files"]:
        name = f["name"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+\.(ino|h|hpp|c|cpp)", name):
            raise ValueError("Invalid filename")
        if name.endswith(".ino"):
            name = "Sketch.ino"
        (root / name).write_text(f["content"], encoding="utf8")
    result = subprocess.run(["arduino-cli","compile","--fqbn",board,"--output-dir","/work/out",str(root)],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=90)
    log = result.stdout.decode("utf8", errors="replace")[-16000:]
    hexfile = pathlib.Path("/work/out/Sketch.ino.hex")
    print(json.dumps({"success": result.returncode == 0 and hexfile.exists(),
                      "hex_content": hexfile.read_text() if hexfile.exists() else None,
                      "stdout": log, "stderr": "" if result.returncode == 0 else log}))
try:
    main()
except Exception as exc:
    print(json.dumps({"success":False,"stdout":"","stderr":str(exc)}))
