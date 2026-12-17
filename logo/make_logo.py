# Gera o logo do Aegisub Tensho Edition (SVG) e, com --icons, os PNG/ICO em logo/build.
# Uso: python make_logo.py [--icons]
import math, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
INKSCAPE = r"C:\Program Files\Inkscape\bin\inkscape.exe"

RED, WHITE, CORE, INK = "#E11D38", "#F4F2EE", "#FFF4F0", "#0A0A0C"


def star4(x, y, r, rot=0.0, waist=0.22):
    pts = []
    for i in range(8):
        a = math.radians(rot + i * 45)
        rr = r if i % 2 == 0 else r * waist
        pts.append(f"{x + rr * math.cos(a):.1f},{y + rr * math.sin(a):.1f}")
    return " ".join(pts)


def halo(cx, cy, rx, ry, tilt, ring, thorn, small=False):
    """Anel de espinhos: elipse vermelha com linha branca no meio e espinhos de 4 pontas."""
    t = math.radians(tilt)
    out = [f'<g transform="rotate({tilt} {cx} {cy})">',
           f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="none" stroke="{RED}" stroke-width="{ring}"/>']
    if not small:
        out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="none" stroke="{CORE}" stroke-width="{ring * 0.28:.1f}"/>')
    out.append("</g>")
    angles = [195, 255, 315, 15, 80, 140] if not small else [205, 300, 20, 120]
    for a in angles:
        p = math.radians(a)
        ex, ey = rx * math.cos(p), ry * math.sin(p)
        x = cx + ex * math.cos(t) - ey * math.sin(t)
        y = cy + ex * math.sin(t) + ey * math.cos(t)
        rot = math.degrees(math.atan2(y - cy, x - cx)) + 45  # espinho na diagonal do anel
        out.append(f'<polygon points="{star4(x, y, thorn, rot)}" fill="{RED}"/>')
        if not small:
            out.append(f'<polygon points="{star4(x, y, thorn * 0.55, rot, 0.2)}" fill="{CORE}"/>')
    return "\n".join(out)


def sparkle(x, y, r, waist=0.16):
    """Brilho de 4 pontas com lados concavos (o dos olhos e do halo do logo Tensho)."""
    w = r * waist
    return (f"M {x},{y - r} Q {x + w},{y - w} {x + r},{y} Q {x + w},{y + w} {x},{y + r} "
            f"Q {x - w},{y + w} {x - r},{y} Q {x - w},{y - w} {x},{y - r} Z")


EYE = open(os.path.join(HERE, "eye_path.txt"), encoding="utf-8").read().strip()  # olho direito do favicon Tensho
EYE_BOX = (585.9, 840.9, 648.0, 883.3)


def logo_inner(small=False):
    """Esboco do usuario (2026-12-17): hexagono do Aegisub, olho do gato Tensho inclinado e preto
    com reflexo branco na borda direita, brilho branco contornado de vermelho, halo de 5 estrelas em linha."""
    cx, cy, R = 256, 290, 200
    V = [(cx + R * math.cos(math.radians(60 * k)), cy + R * math.sin(math.radians(60 * k))) for k in range(6)]
    hexpts = " ".join(f"{x:.1f},{y:.1f}" for x, y in V)
    gap = 26 if small else 16
    diag = "".join(f'<line x1="{V[k][0]:.1f}" y1="{V[k][1]:.1f}" x2="{V[k + 3][0]:.1f}" y2="{V[k + 3][1]:.1f}" '
                   f'stroke="#000" stroke-width="{gap}"/>' for k in range(3))
    ecx, ecy, k = 713.4, 765.65, 0.95  # centro da caixa do olho
    tf = f"translate({cx} {cy}) scale({k}) translate({-ecx} {-ecy})"
    rim = 18 if small else 13  # largura do reflexo branco
    eye = (f'<clipPath id="eyeclip"><path d="{EYE}" transform="{tf}"/></clipPath>'
           f'<path d="{EYE}" transform="{tf}" fill="{WHITE}"/>'
           f'<g clip-path="url(#eyeclip)"><path d="{EYE}" transform="translate({-rim} {rim * 0.45:.1f}) {tf}" fill="{INK}"/></g>')
    def star(x, y, r, waist):  # estrela vermelha com outra branca dentro (halo e brilho do olho)
        return (f'<path d="{sparkle(x, y, r, waist)}" fill="{RED}"/>'
                f'<path d="{sparkle(x, y, r * (0.5 if small else 0.55), waist)}" fill="{WHITE}"/>')
    sr = 46 if small else 38
    spark = star(cx - 58, cy + 72, sr, 0.24)
    # halo em arco (pontas mais baixas), encostando no topo do hexagono; onde sobrepoe, recorte em volta das estrelas
    if small:
        row, step, y0, arch = [(-1, 50), (0, 62), (1, 50)], 104, 78, 30
    else:
        row, step, y0, arch = [(-2, 36), (-1, 40), (0, 56), (1, 40), (2, 36)], 82, 82, 15
    pos = [(cx + i * step, y0 + i * i * arch, r) for i, r in row]
    stars = "".join(star(x, y, r, 0.2 if small else 0.16) for x, y, r in pos)
    halo_gap = "".join(f'<path d="{sparkle(x, y, r, 0.2 if small else 0.16)}" fill="#000" stroke="#000" '
                       f'stroke-width="{gap * 1.6:.0f}" stroke-linejoin="round"/>' for x, y, r in pos)
    return f'''<defs><mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
<rect width="512" height="512" fill="#fff"/>{diag}{halo_gap}</mask></defs>
{stars}
<polygon points="{hexpts}" fill="{RED}" mask="url(#cut)"/>
{eye}{spark}'''


def wrap(inner, w=512, h=512, extra=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{extra}{inner}</svg>'


def write(name, s):
    with open(name, "w", encoding="utf-8") as f:
        f.write(s)


SIZES_BIG = [48, 64, 128, 256]
SIZES_SMALL = [16, 20, 24, 32, 40]


def ass_doc(inner, label):
    page = ('<path d="M96,24 H330 L424,118 V472 a16,16 0 0 1 -16,16 H96 a16,16 0 0 1 -16,-16 V40 a16,16 0 0 1 16,-16 Z" '
            'fill="#F6F6FA" stroke="#8A8A99" stroke-width="12" stroke-linejoin="round"/>'
            '<path d="M330,24 V102 a16,16 0 0 0 16,16 H424" fill="#DADAE3" stroke="#8A8A99" stroke-width="12" stroke-linejoin="round"/>')
    lab = (f'<rect x="112" y="392" width="200" height="72" rx="10" fill="{RED}"/>'
           '<text x="212" y="448" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="900" font-size="58" fill="#fff">ASS</text>') if label else ''
    pos = "translate(96,64) scale(0.62)" if label else "translate(82,96) scale(0.66)"
    return wrap(f'{page}<g transform="{pos}">{inner}</g>{lab}')


def splash(inner):
    return wrap(f'<rect width="420" height="240" fill="#141418"/><g transform="translate(10,22) scale(0.38)">{inner}</g>'
                '<text x="212" y="116" font-family="Segoe UI, Arial" font-weight="700" font-size="44" fill="#F4F2EE">Aegisub</text>'
                f'<text x="214" y="146" font-family="Segoe UI, Arial" font-weight="600" font-size="17" letter-spacing="1.5" fill="{RED}">TENSHO EDITION</text>',
                420, 240)


def banner(inner):
    """Banner do README / prévia social do GitHub (1280x640)."""
    return wrap(f'''<defs><radialGradient id="glow" cx="0.27" cy="0.52" r="0.55">
<stop offset="0" stop-color="{RED}" stop-opacity="0.22"/><stop offset="1" stop-color="{RED}" stop-opacity="0"/></radialGradient></defs>
<rect width="1280" height="640" fill="#0A0A0C"/><rect width="1280" height="640" fill="url(#glow)"/>
<g transform="translate(96,96) scale(0.875)">{inner}</g>
<text x="620" y="300" font-family="Segoe UI, Arial" font-weight="700" font-size="112" fill="#F4F2EE">Aegisub</text>
<text x="626" y="368" font-family="Segoe UI, Arial" font-weight="600" font-size="40" letter-spacing="6" fill="{RED}">TENSHO EDITION</text>
<text x="626" y="440" font-family="Segoe UI, Arial" font-size="27" fill="#9A98A3">Made for YouTube edits, AMVs and nerdcore</text>
''', 1280, 640)


def render(svg_path, png_path, w, h=None):
    subprocess.run([INKSCAPE, svg_path, "--export-type=png", f"--export-filename={png_path}", "-w", str(w), "-h", str(h or w)],
                   check=True, capture_output=True)


def make_icons():
    from PIL import Image
    j = lambda *a: os.path.join(BUILD, *a)
    write(j("ass-big.svg"), ass_doc(logo_inner(), True))
    write(j("ass-small.svg"), ass_doc(logo_inner(small=True), False))
    write(os.path.join(HERE, "splash.svg"), splash(logo_inner()))
    for pre, big, small in (("logo", os.path.join(HERE, "logo-tensho.svg"), j("logo-tensho-small.svg")),
                            ("ass", j("ass-big.svg"), j("ass-small.svg"))):
        for n in SIZES_BIG:
            render(big, j(f"{pre}-{n}.png"), n)
        for n in SIZES_SMALL:
            render(small, j(f"{pre}-{n}.png"), n)
        sizes = SIZES_SMALL + SIZES_BIG
        ims = [Image.open(j(f"{pre}-{n}.png")).convert("RGBA") for n in sizes]
        ims[-1].save(j(f"{pre}.ico"), format="ICO", sizes=[(n, n) for n in sizes], append_images=ims[:-1])
    render(os.path.join(HERE, "splash.svg"), j("splash.png"), 420, 240)
    Image.open(j("splash.png")).convert("RGB").save(j("splash.png"))
    render(os.path.join(HERE, "logo-tensho.svg"), j("logo-1024.png"), 1024)
    write(os.path.join(HERE, "banner.svg"), banner(logo_inner()))
    render(os.path.join(HERE, "banner.svg"), os.path.join(HERE, "banner.png"), 1280, 640)


def main():
    os.makedirs(BUILD, exist_ok=True)
    write(os.path.join(HERE, "logo-tensho.svg"), wrap(logo_inner()))
    write(os.path.join(BUILD, "logo-tensho-small.svg"), wrap(logo_inner(small=True)))
    if "--icons" in sys.argv:
        make_icons()


if __name__ == "__main__":
    main()
