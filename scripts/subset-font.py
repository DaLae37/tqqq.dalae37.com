"""Regenerate the local UI font with fonttools==4.60.2 and brotli==1.2.0."""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

directory = Path(__file__).resolve().parents[1] / "src/app/fonts"
font = TTFont(directory / "noto-sans-kr.ttf", recalcTimestamp=False)

# KS X 1001 rows 16–40 contain 2,350 common Korean syllables. Keep
# conjoining Jamo in the full font so it also shapes uncommon syllables.
hangul = {
    ord(bytes((row, column)).decode("euc_kr"))
    for row in range(0xB0, 0xC9)
    for column in range(0xA1, 0xFF)
}
symbols = {
    code for code in font.getBestCmap()
    if code <= 0x036F or 0x2000 <= code <= 0x27FF or 0x3000 <= code <= 0x303F
    or 0x3130 <= code <= 0x318F or 0xFF00 <= code <= 0xFFEF
}

options = subset.Options()
options.layout_features = ["*"]
options.name_IDs = ["*"]
options.name_languages = ["*"]
options.name_legacy = True
options.notdef_outline = True
options.recommended_glyphs = True
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes=hangul | symbols)
subsetter.subset(font)
font.flavor = "woff2"
font.save(directory / "noto-sans-kr-ui.woff2")
