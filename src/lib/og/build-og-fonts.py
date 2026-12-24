#!/usr/bin/env python3
"""공유 이미지용 글꼴을 public/fonts/web/ 의 화면 글꼴에서 만든다.

화면 글꼴은 여러 조각의 woff2 인데 next/og 는 woff2 를 읽지 못한다. 필요한 굵기의 조각을 합쳐 woff 로 저장한다.
줄을 서버가 직접 나누므로 글자 폭도 font-widths.json 에 함께 적는다.
화면 글꼴을 다시 만들면 이 파일도 다시 실행한다.

준비: pip install fonttools brotli
실행: python3 src/lib/og/build-og-fonts.py
"""
import io
import json
from pathlib import Path

from fontTools import merge, subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[3]
WEB_DIR = ROOT / "public/fonts/web"
OG_DIR = ROOT / "public/fonts/og"
WIDTHS_FILE = Path(__file__).with_name("font-widths.json")

# (이름, 합칠 조각, 만들 파일)
FACES = [
    ("serif", "fos-serif-600-*.woff2", "fos-serif-700.woff"),
    ("sans", "fos-sans-500-*.woff2", "fos-sans-500.woff"),
]
HANGUL = range(0xAC00, 0xD7A4)


def plain(path: Path) -> io.BytesIO:
    """자간과 합자 표를 뺀다. 그래야 글자 폭의 합이 실제로 그려지는 폭과 같다."""
    font = TTFont(path)
    options = subset.Options(layout_features=[], hinting=False, name_IDs=[0, 1, 2, 4, 6, 13, 14], notdef_outline=True)
    options.drop_tables += ["GSUB", "GPOS", "GDEF", "BASE", "STAT", "gasp"]
    tool = subset.Subsetter(options)
    tool.populate(unicodes=font.getBestCmap())
    tool.subset(font)
    font.flavor = None
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    return buffer


def main() -> None:
    OG_DIR.mkdir(parents=True, exist_ok=True)
    widths = {}
    for name, pattern, output in FACES:
        slices = sorted(WEB_DIR.glob(pattern))
        font = merge.Merger().merge([plain(path) for path in slices])
        font.recalcTimestamp = False
        # 만든 시각을 원본에 맞춰 같은 입력이면 같은 파일이 나오게 한다
        font["head"].created = font["head"].modified = TTFont(slices[0])["head"].created
        font.flavor = "woff"
        font.save(OG_DIR / output)

        advance = {code: font["hmtx"][glyph][0] / font["head"].unitsPerEm for code, glyph in font.getBestCmap().items()}
        (hangul,) = {width for code, width in advance.items() if code in HANGUL}
        chars = {chr(code): width for code, width in sorted(advance.items()) if code not in HANGUL}
        widths[name] = {"hangul": hangul, "chars": chars}
        print(f"{output}: {len(advance)}자, {(OG_DIR / output).stat().st_size / 1024:.1f}KB")
    WIDTHS_FILE.write_text(json.dumps(widths, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
