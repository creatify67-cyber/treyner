"""Throwaway: builds index.html comparing exercise art. Run: python3 build.py"""
import html, io, json, re, tarfile, urllib.request, zipfile
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE / "assets"
WG = "https://raw.githubusercontent.com/bryllim/workout-guide/main/packages/workout-guide/assets/"
FDB = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"
MMJS = "https://raw.githubusercontent.com/abdofallah/musclemapjs/main/screenshots/"
REPDB = "https://cdn.repdb.co/repdb-assets/site/repdb-free.zip"

# name, Workout Guide slug, RepDB (stem, note), free-exercise-db (id, note)
ROWS = [
    ("Push-up", "push-up", ("push-up", ""), ("Pushups", "")),
    ("Squat", "bodyweight-squat", ("bodyweight-squat", ""), ("Bodyweight_Squat", "")),
    ("Plank", "plank", ("plank", ""), ("Plank", "")),
    ("Lunge", "forward-lunge", ("lunge", ""), ("Bodyweight_Walking_Lunge", "Closest match: walking lunge")),
    ("Burpee", "burpee", ("burpees", ""), (None, "")),
    ("Crunch", "crunch", ("crunches", ""), ("Crunches", "")),
    ("Mountain climber", "mountain-climber", ("mountain-climbers", ""), ("Mountain_Climbers", "")),
    ("Glute bridge", "glute-bridge", ("glute-bridge", ""), ("Butt_Lift_Bridge", "Closest match: butt lift")),
    ("Jumping jack", "jumping-jack", ("jumping-jacks", ""), (None, "")),
    ("Bench dip", "bench-dip", ("bench-dips", ""), ("Bench_Dips", "")),
]
# Held, not repeated: show one still frame.
HOLDS = {"Plank"}
# Sources disagree on frame order; these run effort-to-rest and are reversed.
WG_REVERSED = {"Squat", "Lunge", "Burpee", "Crunch", "Glute bridge", "Jumping jack"}
REPDB_REVERSED = {"Push-up"}
PHOTO_REVERSED = {"Plank"}  # frame 0 is the kneeling setup
LIFT = "Lift,Hold,Lower"
PHASES = {"Crunch": LIFT, "Glute bridge": LIFT, "Burpee": "Drop,Plank,Jump",
          "Mountain climber": "Switch,Hold,Switch", "Jumping jack": "Out,Hold,In"}


def fetch(url, name):
    path = OUT / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "art-spike"})
        with urllib.request.urlopen(req, timeout=90) as r:
            path.write_bytes(r.read())
    return path


def figure(frames, alt, note, hold, phases):
    if not frames:
        return '<div class="cell"><div class="stage empty">No picture in this source</div></div>'
    if hold:
        frames = frames[:1]
    caption = "Still hold" if hold else ("One frame only" if len(frames) == 1 else "")
    layers = "".join(f'<div class="frame">{f}</div>' for f in frames)
    return (f'<div class="cell"><div class="stage" data-phases="{phases}" role="img" aria-label="{html.escape(alt)}">{layers}</div>'
            f'<p class="cap">{caption}</p><p class="note">{html.escape(note)}</p></div>')


def main():
    repdb = zipfile.ZipFile(fetch(REPDB, "repdb/free.zip"))
    names = set(repdb.namelist())
    body = []
    for name, wg, (rs, rnote), (fid, fnote) in ROWS:
        svgs = []
        for i in (1, 2, 3):
            svg = fetch(f"{WG}{wg}/frame-{i}.svg", f"workout-guide/{wg}-{i}.svg").read_text()
            svgs.append(re.sub(r'fill="#fff(?:fff)?"', 'fill="currentColor"', svg))
        imgs = []
        for part in ("start", "peak", "main"):
            member = f"images/flat/{rs}-{part}.webp"
            if member in names:
                target = OUT / "repdb" / f"{rs}-{part}.webp"
                target.write_bytes(repdb.read(member))
                imgs.append(f'<img alt="" src="assets/repdb/{target.name}">')
        photos = []
        if fid:
            for i in (0, 1):
                fetch(f"{FDB}{fid}/{i}.jpg", f"free-exercise-db/{fid}-{i}.jpg")
                photos.append(f'<img alt="" src="assets/free-exercise-db/{fid}-{i}.jpg">')
        if name in WG_REVERSED:
            svgs.reverse()
        if name in REPDB_REVERSED:
            imgs.reverse()
        if name in PHOTO_REVERSED:
            photos.reverse()
        hold, phases = name in HOLDS, PHASES.get(name, "Lower,Hold,Push")
        body.append(f'<section><h2>{name}</h2><div class="row">'
                    + figure(svgs, f"{name}, Workout Guide", "", hold, phases)
                    + figure(imgs, f"{name}, RepDB", rnote, hold, phases)
                    + figure(photos, f"{name}, photo", fnote, hold, phases) + "</div></section>")

    meta = json.loads(fetch("https://registry.npmjs.org/body-muscles/1.0.0", "body-muscles.json").read_text())
    tgz = fetch(meta["dist"]["tarball"], "body-muscles.tgz")
    with tarfile.open(fileobj=io.BytesIO(tgz.read_bytes())) as t:
        js = t.extractfile("package/dist/umd/body-muscles.umd.min.js").read()
    (OUT / "body-muscles.js").write_bytes(js)
    for shot in ("male_front_default", "male_back_medical", "male_heatmap_workout"):
        fetch(f"{MMJS}{shot}.png", f"musclemapjs/{shot}.png")

    page = (HERE / "template.html").read_text().replace("<!--ROWS-->", "\n".join(body))
    (HERE / "index.html").write_text(page)
    print("Built", HERE / "index.html")


if __name__ == "__main__":
    main()
