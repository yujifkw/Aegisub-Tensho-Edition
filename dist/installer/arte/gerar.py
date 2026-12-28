"""Gera as imagens e a fonte do instalador (rodar só ao mudar a arte): python dist/installer/arte/gerar.py
Precisa de Pillow e fonttools. Saídas versionadas: lateral-*.png, topo-*.png, fundo.png, titulo.ttf."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

here = Path(__file__).parent
root = here.parents[2]
BG = (10, 10, 12)

# título: Montserrat Bold só com o alfabeto latino; nome próprio para não disputar com uma Montserrat instalada
font = instancer.instantiateVariableFont(TTFont(root / "renderer/src/fonts/Montserrat-Variable.ttf"), {"wght": 700})
opt = subset.Options(); opt.name_IDs = ["*"]; opt.layout_features = ["kern", "mark", "mkmk"]
s = subset.Subsetter(opt); s.populate(unicodes=[*range(0x20, 0x180), *range(0x2010, 0x2027)]); s.subset(font)
for rec in list(font["name"].names):
    if rec.nameID in (16, 17, 21, 22, 25): font["name"].removeNames(nameID=rec.nameID)
for nid, txt in ((1, "Tensho Titulo"), (2, "Regular"), (3, "TenshoTitulo-1"), (4, "Tensho Titulo"), (6, "TenshoTitulo")):
    font["name"].setName(txt, nid, 3, 1, 0x409); font["name"].setName(txt, nid, 1, 0, 0)
font["OS/2"].usWeightClass = 400                 # o GDI pede "Regular": o negrito já está no desenho
font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0x21) | 0x40
font["head"].macStyle = 0
font.save(here / "titulo.ttf")

# painel lateral (Bem-vindo e Conclusão): vai até o pé da janela, então são duas fatias da mesma arte.
# A de cima é a imagem do assistente (164x314); a de baixo cobre a faixa dos botões (164x38, colocada pelo [Code]).
art = Image.open(here / "mascote.jpg").convert("RGB")
TOP, FOOT = 314, 38
h = 1000; w = round(h * 164 / (TOP + FOOT))
panel = art.crop((178, 0, 178 + w, h))
for pw in (164, 246, 328, 492):
    k = pw / 164
    full = panel.resize((pw, round((TOP + FOOT) * k)), Image.LANCZOS)
    ImageDraw.Draw(full).line([(pw - 1, 0), (pw - 1, full.height)], fill=(44, 44, 54))   # fio da borda, como na página de aprovação
    full.crop((0, 0, pw, round(TOP * k))).save(here / f"lateral-{pw}.png", optimize=True)
    if pw == 492: full.crop((0, round(TOP * k), pw, full.height)).save(here / "lateral-pe.png", optimize=True)

# logo do canto nas outras páginas
logo = Image.open(root / "logo/build/logo-1024.png").convert("RGBA")
pad = Image.new("RGBA", (1280, 1280)); pad.paste(logo, (128, 170))   # respiro: a imagem encosta no canto da janela
for px in (58, 87, 116, 174): pad.resize((px, px), Image.LANCZOS).save(here / f"topo-{px}.png", optimize=True)

# fundo: quase preto, com brilho carmesim no canto de baixo e o grão da arte
W, H = 1200, 800
glow = Image.new("L", (W, H), 0); ImageDraw.Draw(glow).ellipse((W * .55, H * .62, W * 1.25, H * 1.5), fill=70)
glow = glow.filter(ImageFilter.GaussianBlur(150))
bg = Image.composite(Image.new("RGB", (W, H), (150, 18, 38)), Image.new("RGB", (W, H), BG), glow)
grain = Image.effect_noise((W, H), 16).convert("L")
bg = Image.blend(bg, Image.merge("RGB", [grain] * 3), .035)
bg.save(here / "fundo.png", optimize=True)
for f in sorted(here.iterdir()): print(f.name, f.stat().st_size // 1024, "KB")
