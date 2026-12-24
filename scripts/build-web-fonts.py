#!/usr/bin/env python3
"""화면 글꼴을 잘라 public/fonts/web/ 의 woff2 와 src/app/fonts/ 의 CSS, 미리 받을 목록을 만든다.

자주 쓰는 글자를 첫 조각에 모아 그 조각만 미리 받는다. 빈도는 콘텐츠 저장소의 글로 센다.
KS X 1001 밖의 한글은 넣지 않는다. 그런 글자는 크기를 맞춘 대체 글꼴로 보인다.
IBM Plex 의 라이선스는 고친 글꼴에 예약 이름(Plex)을 쓰지 못하게 해, 셋 다 FOS 로 이름을 바꾼다.

준비: pip install fonttools brotli
원본(github.com/google/fonts 의 ofl/): NotoSerifKR[wght].ttf, IBMPlexSansKR-{Regular,Medium,SemiBold}.ttf,
IBMPlexMono-{Regular,Medium}.ttf
실행: python3 scripts/build-web-fonts.py --fonts <원본 폴더> --content <콘텐츠 저장소>
대체 글꼴의 폭은 macOS 의 기기 글꼴로 재므로 macOS 에서 실행한다.
"""
import argparse
import hashlib
import io
import re
import subprocess
from collections import Counter
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "public/fonts/web"
CSS_FILE = ROOT / "src/app/fonts/fonts.css"
PRELOAD_FILE = ROOT / "src/app/fonts/preload.ts"

KS_HANGUL = {bytes([a, b]).decode("euc-kr") for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)}
LATIN = {chr(c) for c in [*range(0x20, 0x7F), *range(0xA0, 0x100)]}
SYMBOLS = set("–—‘’“”•…′″※₩€™←↑→↓↔⇒⇔−×÷±≈≠≤≥∞√·○●◎△▲▽▼□■◇◆☆★✓✗、。「」『』《》〈〉【】〜①②③④⑤⑥⑦⑧⑨⑩")
JAMO = {chr(c) for c in range(0x3131, 0x3164)}
BOX = {chr(c) for c in [*range(0x2190, 0x2200), *range(0x2500, 0x2600)]}

# 첫 조각에 넣을 한글 수와 그 뒤 조각의 크기
SANS_CORE, SERIF_CORE, SLICE = 600, 450, 130

# (이름, CSS 굵기, 원본 파일, 고정할 wght, 글자 묶음, 첫 조각을 미리 받는가)
FACES = [
    ("FOS Serif", "600 800", "NotoSerifKR[wght].ttf", 700, "serif", True),
    ("FOS Sans", "400", "IBMPlexSansKR-Regular.ttf", None, "sans", True),
    ("FOS Sans", "500", "IBMPlexSansKR-Medium.ttf", None, "sans", False),
    ("FOS Sans", "600", "IBMPlexSansKR-SemiBold.ttf", None, "sans", False),
    ("FOS Mono", "400", "IBMPlexMono-Regular.ttf", None, "mono", False),
    ("FOS Mono", "500", "IBMPlexMono-Medium.ttf", None, "mono", False),
]

# 글꼴을 받는 동안 보일 기기 글꼴. 폭과 높이를 맞춰 글꼴이 바뀔 때 줄이 다시 나뉘지 않게 한다.
# 폭 비율은 콘텐츠의 글자 빈도로 잰 평균 글자 폭의 비다. 원본 파일로 재지 못한 글꼴은 높이만 맞춘다.
FALLBACKS = {
    "FOS Sans": [
        ("FOS Sans Apple", ["Apple SD Gothic Neo", "AppleSDGothicNeo-Regular"], "/System/Library/Fonts/AppleSDGothicNeo.ttc"),
        ("FOS Sans Windows", ["Malgun Gothic"], None),
    ],
    "FOS Serif": [
        ("FOS Serif Apple", ["AppleMyungjo"], "/System/Library/Fonts/Supplemental/AppleMyungjo.ttf"),
        ("FOS Serif Windows", ["Batang"], None),
    ],
}


def read_content(repo: Path) -> list[str]:
    listed = subprocess.run(
        ["git", "-C", repo, "ls-files", "-z", "*.md"], check=True, capture_output=True, text=True
    ).stdout
    return [(repo / n).read_text(errors="ignore") for n in listed.split("\0") if n and (repo / n).is_file()]


def make_slices(texts: list[str], core: int) -> list[set[str]]:
    """글 하나에 나오면 1로 센 순서로 나눈다. 수가 같으면 코드 순서로 고정한다."""
    count = Counter(c for text in texts for c in set(text) if c in KS_HANGUL)
    order = sorted(KS_HANGUL, key=lambda c: (-count[c], c))
    used = [c for c in order[core:] if count[c]]
    unused = {c for c in order[core:] if not count[c]}
    middle = [set(used[i : i + SLICE]) for i in range(0, len(used), SLICE)]
    return [set(order[:core]) | LATIN | SYMBOLS, *middle, unused | JAMO]


def unicode_range(chars: set[str]) -> str:
    runs: list[list[int]] = []
    for code in sorted(map(ord, chars)):
        if runs and code == runs[-1][1] + 1:
            runs[-1][1] = code
        else:
            runs.append([code, code])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in runs)


def cut(source: Path, family: str, chars: set[str], wght: int | None) -> tuple[bytes, set[str]]:
    font = TTFont(source, recalcTimestamp=False)
    cmap = font.getBestCmap()
    have = {c for c in chars if ord(c) in cmap}
    # 저작권(0)과 라이선스(13, 14)는 남긴다
    options = subset.Options(
        layout_features=["kern", "liga", "tnum", "ccmp"], hinting=False, name_IDs=[0, 13, 14], notdef_outline=True
    )
    tool = subset.Subsetter(options)
    tool.populate(unicodes=[ord(c) for c in have])
    tool.subset(font)
    if wght:
        font = instantiateVariableFont(font, {"wght": wght})
    style = {500: "Medium", 600: "SemiBold", 700: "Bold"}.get(wght or font["OS/2"].usWeightClass, "Regular")
    names = {1: f"{family} {style}", 2: "Regular", 4: f"{family} {style}", 6: f"{family}-{style}".replace(" ", "")}
    for name_id, value in names.items():
        font["name"].setName(value, name_id, 3, 1, 0x409)
    font.flavor = "woff2"
    buffer = io.BytesIO()
    font.save(buffer)
    return buffer.getvalue(), have


def average_width(path: Path, letters: Counter) -> float:
    font = TTFont(path, fontNumber=0)
    cmap, advance = font.getBestCmap(), font["hmtx"]
    known = {c: n for c, n in letters.items() if ord(c) in cmap}
    total = sum(advance[cmap[ord(c)]][0] * n for c, n in known.items())
    return total / sum(known.values()) / font["head"].unitsPerEm


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fonts", type=Path, required=True)
    parser.add_argument("--content", type=Path, required=True)
    args = parser.parse_args()

    bodies = read_content(args.content)
    titles = ["\n".join(re.findall(r"^#{1,3} .+$|^title:.+$", text, re.M)) for text in bodies]
    groups = {
        "sans": make_slices(bodies, SANS_CORE),
        "serif": make_slices(titles, SERIF_CORE),
        "mono": [LATIN | SYMBOLS | BOX],
    }
    texts = {"FOS Sans": bodies, "FOS Serif": titles}

    WEB_DIR.mkdir(parents=True, exist_ok=True)
    CSS_FILE.parent.mkdir(parents=True, exist_ok=True)
    for old in WEB_DIR.glob("*.woff2"):
        old.unlink()

    css = ["/* scripts/build-web-fonts.py 가 만든 파일이다. 직접 고치지 않는다. */"]
    preload = []
    for family, weight, file, wght, group, wanted in FACES:
        for index, chars in enumerate(groups[group]):
            data, have = cut(args.fonts / file, family, chars, wght)
            slug = f"{family.lower().replace(' ', '-')}-{weight.split()[0]}-{index}"
            name = f"{slug}.{hashlib.sha256(data).hexdigest()[:10]}.woff2"
            (WEB_DIR / name).write_bytes(data)
            if wanted and index == 0:
                preload.append(f"/fonts/web/{name}")
            css.append(
                f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
                f'src:url("/fonts/web/{name}") format("woff2");unicode-range:{unicode_range(have)}}}'
            )
            print(f"{name}: {len(have)}자, {len(data) / 1024:.1f}KB")

    for family, faces in FALLBACKS.items():
        source = args.fonts / next(face[2] for face in FACES if face[0] == family)
        height = TTFont(source)["hhea"]
        letters = Counter("".join(texts[family]))
        for name, locals_, path in faces:
            ratio = average_width(source, letters) / average_width(Path(path), letters) if path else 1
            sources = ",".join(f'local("{n}")' for n in locals_)
            css.append(
                f'@font-face{{font-family:"{name}";src:{sources};size-adjust:{ratio:.2%};'
                f"ascent-override:{height.ascent / 1000 / ratio:.2%};"
                f"descent-override:{-height.descent / 1000 / ratio:.2%};line-gap-override:0%}}"
            )
            print(f"{name}: size-adjust {ratio:.2%}")

    CSS_FILE.write_text("\n".join(css) + "\n")
    items = "".join(f'  "{path}",\n' for path in preload)
    PRELOAD_FILE.write_text(
        "// scripts/build-web-fonts.py 가 만든 파일이다. 직접 고치지 않는다.\n"
        "/** 첫 화면의 글자를 그리는 데 필요해 미리 받는 조각 */\n"
        f"export const PRELOAD_FONTS = [\n{items}] as const;\n"
    )


if __name__ == "__main__":
    main()
