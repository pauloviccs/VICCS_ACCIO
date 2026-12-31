#!/usr/bin/env python3
"""
VICCS Accio — Builder Prop Real Icon Mapper (Hogwarts Legacy FModel PNGs)

Indexa PNGs reais exportados do Hogwarts Legacy via FModel em:
  C:\\Ferramentas\\FModel\\Output\\Exports\\Phoenix\\Content\\UI\\Icons\\
    {Generated, Transfiguration/Items, Items, Ingredients, Plants, Potions, Books, Misc, QuestItems}

Aplica correspondência CONSERVADORA (qualidade > falso positivo) contra o catálogo
de props em `server/data/viccs-builder-catalog.json` (id, label e basename do model).

Copia SOMENTE os PNGs efetivamente referenciados para:
  server/resources/viccs-builder/ui/assets/hl-props/<nome-raw>.png

Gera:
  server/resources/viccs-builder/ui/assets/prop-icon-map.json (UTF-8 sem BOM)
  mapeando `propId -> rawFilename`.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore

SCRIPT_DIR = Path(__file__).resolve().parent
BUILDER_DIR = SCRIPT_DIR.parent
REPO_ROOT = BUILDER_DIR.parents[2]
CATALOG_PATH = REPO_ROOT / "server" / "data" / "viccs-builder-catalog.json"
ASSETS_DIR = BUILDER_DIR / "ui" / "assets"
OUT_ICONS_DIR = ASSETS_DIR / "hl-props"
OUT_MAP_PATH = ASSETS_DIR / "prop-icon-map.json"

FMODEL_ICONS_ROOT = Path(
    os.environ.get(
        "FMODEL_ICONS_ROOT",
        r"C:\Ferramentas\FModel\Output\Exports\Phoenix\Content\UI\Icons",
    )
)

# Pastas de renders 3D transparentes limpos (exclui Lore pentagonal, Collections desenho e Categories PB).
ICON_SOURCES: List[Tuple[str, int]] = [
    ("Generated", 100),
    ("Transfiguration/Items", 90),
    ("Items", 80),
    ("Ingredients", 78),
    ("Plants", 76),
    ("Potions", 76),
    ("Books", 75),
    ("QuestItems", 70),
    ("Misc", 60),
]

# Prefixos/arquivos explicitamente descartados (ruído de UI, clay, bloqueio, cor, silhueta).
EXCLUDED_NAME_RE = re.compile(
    r"(?:^UI_T_(?:Error|ButtonEmpty|Empty_|LockItem_|GearSlot|Source_|Cur_|BiomeGroundSurfaces|BiomeCosmetic|NB_|Diamond|ScrollBar|AmountFrame|GoldCircle|House_.*_Small))",
    re.IGNORECASE,
)

# Tokens de ruído/tema usados apenas para normalização de stem.
NOISE_PREFIX_RE = re.compile(
    r"^(?:UI_T_|SM_|BP_|HW_|SANC_|HM_|DAO_|OL_|PC_|BC_?PROPS_|L_|SD_|RT_|HB_|CT_|CAMP[A-Z]_)",
    re.IGNORECASE,
)
VARIANT_SUFFIX_RE = re.compile(
    r"(?:_(?:Dwiz|Hbgst|Mzoo|Potnr|0?\d+[A-Z]?|[A-G]|C|Small|Med|Large|Wall|FreeStanding|Breakable))+$",
    re.IGNORECASE,
)


def extract_model_base(model_path: str) -> str:
    raw = (model_path or "").strip()
    if not raw:
        return ""
    tail = raw.split("/")[-1]
    return tail.split(".")[0] or tail


def strip_prefixes(text: str) -> str:
    s = text.strip()
    while True:
        nxt = NOISE_PREFIX_RE.sub("", s, count=1)
        if nxt == s:
            break
        s = nxt
    return s


def normalize_stem(text: str) -> str:
    s = strip_prefixes(text)
    s = VARIANT_SUFFIX_RE.sub("", s)
    s = re.sub(r"[^a-z0-9]", "", s.lower())
    return s


def normalize_exact_key(text: str) -> str:
    s = strip_prefixes(text)
    s = re.sub(r"[^a-z0-9]", "", s.lower())
    return s


def measure_image_quality(path: Path) -> Tuple[int, int, float, float]:
    """Retorna (width, height, mean_luma, mean_saturation) usando PIL se disponível."""
    if Image is None:
        return (256, 256, 90.0, 30.0)
    try:
        with Image.open(path) as im:
            rgba = im.convert("RGBA")
            w, h = rgba.size
            # Amostra enxuta para velocidade.
            small = rgba.resize((min(64, w), min(64, h)))
            px = [p for p in small.getdata() if p[3] > 128]
            if not px:
                return (w, h, 0.0, 0.0)
            luma = sum(0.299 * r + 0.587 * g + 0.114 * b for r, g, b, _ in px) / len(px)
            sat = sum(max(r, g, b) - min(r, g, b) for r, g, b, _ in px) / len(px)
            return (w, h, luma, sat)
    except Exception:
        return (0, 0, 0.0, 0.0)


def is_clean_render(entry: dict) -> bool:
    w, h, luma, sat = entry["quality"]
    if w < 128 or h < 128:
        return False
    # Rejeita renders completamente pretos, clay branco estourado ou silhuetas monocromáticas.
    if luma < 12.0:
        return False
    if luma > 180.0 and sat < 14.0:
        return False
    if sat < 4.5:
        return False
    return True


def index_fmodel_icons() -> Tuple[Dict[str, dict], Dict[str, List[dict]], Dict[str, dict]]:
    """Indexa PNGs reais por nome raw, por stem exato e por stem normalizado."""
    by_name: Dict[str, dict] = {}
    by_exact: Dict[str, List[dict]] = {}
    by_norm: Dict[str, List[dict]] = {}

    if not FMODEL_ICONS_ROOT.is_dir():
        raise FileNotFoundError(f"Diretório FModel não encontrado: {FMODEL_ICONS_ROOT}")

    for rel_dir, priority in ICON_SOURCES:
        folder = FMODEL_ICONS_ROOT / rel_dir
        if not folder.is_dir():
            continue
        for p in sorted(folder.rglob("*.png")):
            fname = p.name
            if EXCLUDED_NAME_RE.search(fname):
                continue
            # Evita sobrescrever nome idêntico de pasta mais prioritária.
            if fname in by_name:
                continue
            stem = fname[:-4]
            entry = {
                "filename": fname,
                "path": p,
                "source": rel_dir,
                "priority": priority,
                "exact_key": normalize_exact_key(stem),
                "norm_key": normalize_stem(stem),
                "quality": measure_image_quality(p),
            }
            by_name[fname] = entry
            by_exact.setdefault(entry["exact_key"], []).append(entry)
            by_norm.setdefault(entry["norm_key"], []).append(entry)

    # Seleciona o melhor candidato por stem normalizado (preferindo 256x256, cor e prioridade).
    best_by_norm: Dict[str, dict] = {}
    for key, items in by_norm.items():
        if not key or len(key) < 4:
            continue
        clean = [it for it in items if is_clean_render(it)]
        if not clean:
            continue
        clean.sort(
            key=lambda it: (
                1 if it["quality"][0] >= 256 else 0,
                it["priority"],
                it["quality"][3],
                it["filename"],
            ),
            reverse=True,
        )
        best_by_norm[key] = clean[0]

    return by_name, by_exact, best_by_norm


# Mapa de overrides 1:1 / famílias estritas (auditado manualmente contra renders reais do FModel).
# Cada nome de arquivo é validado contra o índice real do FModel antes de ser aceito.
def pick_variant(by_name: Dict[str, dict], candidates: List[str], seed_text: str = "") -> Optional[str]:
    valid = [c for c in candidates if c in by_name and is_clean_render(by_name[c])]
    if not valid:
        valid = [c for c in candidates if c in by_name]
    if not valid:
        return None
    if len(valid) == 1:
        return valid[0]
    s = seed_text.lower()
    if any(k in s for k in ("rav", "corvinal", "ravenclaw", "potnr")):
        for c in valid:
            if "potnr" in c.lower():
                return c
    if any(k in s for k in ("sly", "sonserina", "slytherin", "mzoo")):
        for c in valid:
            if "mzoo" in c.lower():
                return c
    if any(k in s for k in ("huf", "lufa", "hufflepuff", "hbgst")):
        for c in valid:
            if "hbgst" in c.lower():
                return c
    if any(k in s for k in ("grf", "grifinoria", "gryffindor", "dwiz")):
        for c in valid:
            if "dwiz" in c.lower():
                return c
    # Distribuição determinística estável para variações (evita grid visualmente repetitivo quando há 2-4 variantes reais).
    h = sum(ord(ch) for ch in s)
    return valid[h % len(valid)]


EXACT_ID_MAP: Dict[str, str] = {
    # Esferas, ornamentos e peças da Sala Precisa (1:1 real!)
    "sm_sanc_armilarysphere": "UI_T_Sanc_ArmilarySphere_01.png",
    "sm_sanc_astroglobe_01c": "UI_T_Sanc_Globe_02.png",
    "sm_sanc_bookcase_dwiz": "UI_T_Sanc_Bookcase_01_Dwiz.png",
    "sm_sanc_cabinet_potnr": "UI_T_Sanc_Cabinet_01_Potnr.png",
    "sm_sanc_quidditchdiagrams": "UI_T_Sanc_QuidditchDiagram_Wall_01.png",
    "sm_sanc_rug_large_mzoo": "UI_T_Sanc_RugLarge_01_Mzoo.png",
    "sm_sanc_rug_med_dwiz": "UI_T_Sanc_RugMedium_01_Dwiz.png",
    "sm_sanc_skull_dwiz_01a": "UI_T_Skull.png",
    "sm_sanc_walldisplayerumpenthorn": "UI_T_Sanc_ErumpentHorn_Wall_01.png",
    "sm_sanc_beasttoy_quidditchquaffle": "UI_T_QuaffleBallToy.png",
    "sm_sanc_potiontabledecorativebranch_01": "UI_T_Sanc_PotionStationMedium_01_Dwiz.png",
    "sm_sanc_cauldronplatinum_01a": "UI_T_Sanc_BooksAndCauldronsShelve_Wall.png",
    # Recursos & Colheita (1:1 real!)
    "bp_ashwinderegg_nest_c": "UI_T_AshwinderEggs.png",
    "bp_horklump_c": "UI_T_HorklumpJuice.png",
    "bp_lacewingfly_c": "UI_T_LacewingFlies.png",
    "bp_leechforagable_c": "UI_T_LeechJuice.png",
    "bp_moonstone_l_c": "UI_T_Moonstone.png",
    "bp_moonstone_m_c": "UI_T_Moonstone.png",
    "bp_moonstone_s_c": "UI_T_RarefiedMoonStone.png",
    "bp_leapingtoadstool_c": "UI_T_LeapingToadstool.png",
    # Itens icônicos de Hogwarts Legacy (1:1 real!)
    "sm_hw_crestplaque_b": "UI_T_SM_HW_CrestPlaque_A.png",
    "sm_hw_plaque_b": "UI_T_SM_HW_CrestPlaque_A.png",
    "sm_gobstones_2s": "UI_T_Quest_ZenobiasGobstone.png",
    "sm_hw_openbook_a": "UI_T_Quest_COM_04_FlyingBook.png",
    "sm_hw_l_book_small_potion": "UI_T_Quest_COM_37_RecipeBook.png",
    "sm_hw_l_book_small_craft": "UI_T_Quest_COM_37_RecipeBook.png",
    "sm_hw_l_book_small_redleather": "UI_T_Quest_HER_FawleyPoetryBook.png",
    "sm_hw_dao_skullhorns05": "UI_T_Sanc_SkullAndCandles_Wall_01.png",
    "sm_hw_cauldron_a": "UI_T_Sanc_BooksAndCauldronsShelve_Wall.png",
    "bp_container_hw_chest_a_c": "UI_T_Large_Enchanted_Chest.png",
    "sm_hm_quidditch_trophya": "UI_T_Gift_Trophy.png",
    "sm_hw_trophyplaque_a": "UI_T_Gift_Trophy.png",
    "sm_hw_trophyplaque_d": "UI_T_Gift_Trophy.png",
    "sm_hw_trophyplaque_e": "UI_T_Gift_Trophy.png",
    "sm_hw_trophyplaque_f": "UI_T_Gift_Trophy.png",
    "sm_hw_dao_creepyframe_a": "UI_T_FerdinandsPortraitFrame.png",
    "sm_hw_smallclock_a": "UI_T_Sanc_FreeStandingClock_01_Dwiz.png",
    "sm_hw_potiontablebasic1": "UI_T_Sanc_PotionStationSmall_01_Dwiz.png",
    "sm_hw_ct_entrance_lamp": "UI_T_Sanc_LightFixtureFreeStanding_01_Dwiz.png",
    "sm_hw_dao_horn_a": "UI_T_Sanc_ErumpentHorn_01.png",
}

ARMCHAIRS = [
    "UI_T_ArmChair_01_Dwiz.png",
    "UI_T_ArmChair_01_Hbgst.png",
    "UI_T_ArmChair_01_Mzoo.png",
    "UI_T_ArmChair_01_Potnr.png",
]
CHAIRS = [
    "UI_T_Sanc_Chair_01_Dwiz.png",
    "UI_T_Sanc_Chair_01_Hbgst.png",
    "UI_T_Sanc_Chair_01_Mzoo.png",
    "UI_T_Sanc_Chair_01_Potnr.png",
]
BENCHES = [
    "UI_T_Biome_Bench_01.png",
    "UI_T_Biome_Bench_02.png",
    "UI_T_Biome_Bench_03.png",
]
STOOLS = [
    "UI_T_Sanc_Footstool_01.png",
    "UI_T_Sanc_Footstool_02.png",
]
SOFAS = [
    "UI_T_Sanc_3SeaterSofa_01_Dwiz.png",
    "UI_T_Sanc_3SeaterSofa_01_Hbgst.png",
    "UI_T_Sanc_3SeaterSofa_01_Mzoo.png",
    "UI_T_Sanc_3SeaterSofa_01_Potnr.png",
]
BEDS = [
    "UI_T_TransfigureBed1.png",
    "UI_T_TransfigureBed2.png",
    "UI_T_TransfigureBed3.png",
    "UI_T_TransfigureBed4.png",
]
BOOKCASES = [
    "UI_T_Sanc_Bookcase_01_Dwiz.png",
    "UI_T_Sanc_Bookcase_01_Hbgst.png",
    "UI_T_Sanc_Bookcase_01_Mzoo.png",
    "UI_T_Sanc_Bookcase_01_Potnr.png",
]
BOOKSHELVES = [
    "UI_T_Sanc_WallBookshelfLrg_3x2_01_Dwiz.png",
    "UI_T_Sanc_WallBookshelfSml_3x2_01_Dwiz.png",
    "UI_T_Sanc_FloatingBookshelf_01_Dwiz.png",
    "UI_T_Sanc_Bookcase_01_Dwiz.png",
]
BOOKS_SINGLE = [
    "UI_T_AesopsSilverBook.png",
    "UI_T_Quest_HER_FawleyPoetryBook.png",
    "UI_T_Quest_COM_37_RecipeBook.png",
]
DESKS = [
    "UI_T_Sanc_Desk_01_Dwiz.png",
    "UI_T_Sanc_Desk_01_Hbgst.png",
    "UI_T_Sanc_Desk_01_Mzoo.png",
    "UI_T_Sanc_Desk_01_Potnr.png",
]
TABLES_LARGE = [
    "UI_T_Sanc_LargeTable_01_Dwiz.png",
    "UI_T_Sanc_LargeTable_01_Hbgst.png",
    "UI_T_Sanc_LargeTable_01_Mzoo.png",
    "UI_T_Sanc_LargeTable_01_Potnr.png",
]
TABLES_MEDIUM = [
    "UI_T_Sanc_MediumTable_01_Dwiz.png",
    "UI_T_Sanc_MediumTable_01_Hbgst.png",
    "UI_T_Sanc_MediumTable_01_Mzoo.png",
    "UI_T_Sanc_MediumTable_01_Potnr.png",
]
TABLES_SMALL = [
    "UI_T_Sanc_SmallTable_01_Dwiz.png",
    "UI_T_Sanc_SmallTable_01_Hbgst.png",
    "UI_T_Sanc_SmallTable_01_Mzoo.png",
    "UI_T_Sanc_SmallTable_01_Potnr.png",
]
CABINETS = [
    "UI_T_Sanc_Cabinet_01_Dwiz.png",
    "UI_T_Sanc_Cabinet_01_Hbgst.png",
    "UI_T_Sanc_Cabinet_01_Mzoo.png",
    "UI_T_Sanc_Cabinet_01_Potnr.png",
]
RUGS = [
    "UI_T_Sanc_RugMedium_01_Dwiz.png",
    "UI_T_Sanc_RugMedium_01_Hbgst.png",
    "UI_T_Sanc_RugMedium_01_Mzoo.png",
    "UI_T_Sanc_RugMedium_01_Potnr.png",
    "UI_T_Sanc_RugLarge_01_Mzoo.png",
]
TAPESTRIES = [
    "UI_T_KempTapestry1.png",
    "UI_T_KempTapestry2.png",
    "UI_T_KempTapestry3.png",
    "UI_T_KempTapestry4.png",
]
CRESTS = [
    "UI_T_Sanc_Crests_Wall_01.png",
    "UI_T_Sanc_Crests_Wall_02.png",
    "UI_T_Sanc_Crests_Wall_03.png",
    "UI_T_Sanc_Crests_Wall_04.png",
    "UI_T_Sanc_Crests_Wall_05.png",
]
GLOBES = [
    "UI_T_Sanc_Globe_01.png",
    "UI_T_Sanc_Globe_02.png",
    "UI_T_Sanc_Globe_03.png",
]
FLOOR_LAMPS = [
    "UI_T_Sanc_LightFixtureFreeStanding_01_Dwiz.png",
    "UI_T_Sanc_LightFixtureFreeStanding_01_Hbgst.png",
    "UI_T_Sanc_LightFixtureFreeStanding_01_Mzoo.png",
    "UI_T_Sanc_LightFixtureFreeStanding_01_Potnr.png",
]
PLANTERS = [
    "UI_T_PlantingPotSmall.png",
    "UI_T_PlantingPotMed.png",
    "UI_T_PlantingPotLarge.png",
]
LETTERS = [
    "UI_T_Quest_LetterFromEddieThistlewood.png",
]


def match_prop(
    item: dict,
    by_name: Dict[str, dict],
    by_exact: Dict[str, List[dict]],
    best_by_norm: Dict[str, dict],
) -> Tuple[Optional[str], str]:
    pid = str(item.get("id") or "").strip().lower()
    label = str(item.get("label") or "").strip()
    cat = str(item.get("category") or "").strip()
    model_base = extract_model_base(str(item.get("model") or ""))
    hay = f"{pid} {label} {model_base}".lower()

    # 1. Override 1:1 / curado explícito
    if pid in EXACT_ID_MAP:
        fname = EXACT_ID_MAP[pid]
        if fname in by_name:
            return fname, "exact-curated"

    # 2. Match exato por stem normalizado (apenas quando não é genérico demais)
    for raw in (model_base, pid):
        nk = normalize_stem(raw)
        if nk and len(nk) >= 7 and nk in best_by_norm:
            cand = best_by_norm[nk]
            # Evita falso positivo em palavras excessivamente curtas/genéricas
            if nk not in ("storage", "generic", "portrait", "ornament", "hanging"):
                return cand["filename"], "exact-stem"

    # 3. Regras conservadoras por família de objeto (sempre exigindo mesmo tipo real de prop)
    # -- Poltronas & Cadeiras
    if re.search(r"\barmchair\b|poltrona", hay) or "armchair" in pid:
        return pick_variant(by_name, ARMCHAIRS, hay), "family:armchair"
    if (re.search(r"\bchair\b|cadeira", hay) or re.search(r"_chair[a_]?", pid)) and "tablechair" not in pid:
        return pick_variant(by_name, CHAIRS, hay), "family:chair"

    # -- Bancos & Banquetas (exclui Toadstool!)
    if re.search(r"bench|banco", hay):
        return pick_variant(by_name, BENCHES, hay), "family:bench"
    if (re.search(r"stool|banqueta|banquinho", hay)) and "toadstool" not in hay:
        return pick_variant(by_name, STOOLS, hay), "family:stool"

    # -- Sofás
    if re.search(r"\bcouch\b|\bsofa\b", hay):
        return pick_variant(by_name, SOFAS, hay), "family:sofa"

    # -- Camas (exclui mobília aleatória não-cama como sm_freestanding_1s genérico? Cama está explícito no label!)
    if re.search(r"\bbed\b|\bcama\b|\bleito\b", hay):
        return pick_variant(by_name, BEDS, hay), "family:bed"

    # -- Estantes & Fileiras de livros
    if re.search(r"bookcase|bookrow|bookshelf|wallpieceshelves", pid):
        if "bookcase" in pid:
            return pick_variant(by_name, BOOKCASES, hay), "family:bookcase"
        return pick_variant(by_name, BOOKSHELVES, hay), "family:bookshelf"

    # -- Livros (apenas livros avulsos/pilhas, não bookrow/bookcase/blackboard)
    if re.search(r"bookstack|new_book|openbook|restrictedareabook|_book(_|$)", pid) or re.search(r"\bbook\b", label.lower()):
        if not re.search(r"bookrow|bookcase|bookshelf|quill|scroll", pid):
            return pick_variant(by_name, BOOKS_SINGLE, hay), "family:book"

    # -- Cartas (pacotes e pilhas de cartas)
    if re.search(r"letterbundle|lettercluster|letter_bundle", pid):
        return pick_variant(by_name, LETTERS, hay), "family:letter"

    # -- Mesas, Escrivaninhas & Armários
    if re.search(r"desk|carteira|escrivaninha", hay) or "tablechair" in pid:
        return pick_variant(by_name, DESKS, hay), "family:desk"
    if "sidetable" in pid:
        return pick_variant(by_name, TABLES_SMALL, hay), "family:sidetable"
    if "potiontable" in pid:
        return pick_variant(by_name, ["UI_T_Sanc_PotionStationSmall_01_Dwiz.png", "UI_T_Sanc_PotionStationMedium_01_Dwiz.png"], hay), "family:potiontable"
    if re.search(r"(?:^|_)table(?:_|fancy|div|round|$)", pid):
        if "round" in pid or "small" in pid:
            return pick_variant(by_name, TABLES_SMALL, hay), "family:table-small"
        if "librarystudy" in pid or "fancy" in pid:
            return pick_variant(by_name, TABLES_LARGE, hay), "family:table-large"
        return pick_variant(by_name, TABLES_MEDIUM, hay), "family:table-medium"
    if re.search(r"cabinet|wardrobe", pid):
        return pick_variant(by_name, CABINETS, hay), "family:cabinet"

    # -- Tapetes, Tapeçarias & Brasões
    if re.search(r"(?:^|_)rug(?:[a-z0-9_]*)", pid) and "tassle" not in pid:
        return pick_variant(by_name, RUGS, hay), "family:rug"
    if re.search(r"tapestry", pid) and "bracket" not in pid:
        return pick_variant(by_name, TAPESTRIES, hay), "family:tapestry"
    if re.search(r"^sm_hw_crest$", pid):
        return pick_variant(by_name, CRESTS, hay), "family:crest"

    # -- Ciência & Decoração Exata
    if re.search(r"(?:^|_)globe|astroglobe", pid):
        return pick_variant(by_name, GLOBES, hay), "family:globe"
    if re.search(r"telescope", pid):
        if "UI_T_Sanc_Telescope_01.png" in by_name:
            return "UI_T_Sanc_Telescope_01.png", "family:telescope"

    # -- Iluminação de piso / postes (não mapeia ceiling/wall para ícone de poste se ficar confuso)
    if re.search(r"lamp_floor|light_lamp_ext|entrance_lamp|l_lamp_a", pid):
        return pick_variant(by_name, FLOOR_LAMPS, hay), "family:floor-lamp"

    # -- Plantas em vasos (NÃO inclui Poções, FeatherQuill_Pot nem Urn/Vase/Topiary sem ícone fiel!)
    if cat == "Plantas & Vasos" and re.search(r"pottedplant|hb_plant|^sm_hw_pot_[a-f]$", pid):
        return pick_variant(by_name, PLANTERS, hay), "family:planter"

    return None, "unmatched"


def main() -> int:
    if not CATALOG_PATH.is_file():
        print(f"[ERRO] Catálogo não encontrado: {CATALOG_PATH}", file=sys.stderr)
        return 1

    catalog_data = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    items = catalog_data.get("items", [])
    if not isinstance(items, list) or not items:
        print("[ERRO] Catálogo vazio.", file=sys.stderr)
        return 1

    print(f"Indexando PNGs em {FMODEL_ICONS_ROOT} ...")
    by_name, by_exact, best_by_norm = index_fmodel_icons()
    print(f"Total PNGs indexados (sem excluídos): {len(by_name)} (stems limpos: {len(best_by_norm)})")

    prop_icon_map: Dict[str, str] = {}
    used_files: Dict[str, dict] = {}
    reason_counts: Dict[str, int] = {}
    cat_stats: Dict[str, List[int]] = {}

    for item in items:
        pid = str(item.get("id") or "").strip()
        cat = str(item.get("category") or "Sem Categoria")
        cat_stats.setdefault(cat, [0, 0])
        cat_stats[cat][1] += 1

        fname, reason = match_prop(item, by_name, by_exact, best_by_norm)
        reason_counts[reason] = reason_counts.get(reason, 0) + 1
        if fname and fname in by_name:
            prop_icon_map[pid] = fname
            used_files[fname] = by_name[fname]
            cat_stats[cat][0] += 1

    # Ordena chaves para diff determinístico.
    ordered_map = {k: prop_icon_map[k] for k in sorted(prop_icon_map.keys())}

    # Recria pasta hl-props contendo SOMENTE os PNGs referenciados (nomes raw exatos).
    if OUT_ICONS_DIR.exists():
        for existing in OUT_ICONS_DIR.iterdir():
            if existing.is_file() and existing.name not in used_files:
                existing.unlink()
    OUT_ICONS_DIR.mkdir(parents=True, exist_ok=True)

    copied = 0
    total_bytes = 0
    for fname, entry in sorted(used_files.items()):
        dst = OUT_ICONS_DIR / fname
        shutil.copy2(entry["path"], dst)
        copied += 1
        total_bytes += dst.stat().st_size

    # UTF-8 sem BOM garantido!
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    OUT_MAP_PATH.write_text(
        json.dumps(ordered_map, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    print(f"\n=== RESULTADO ===")
    print(f"Cobertura: {len(ordered_map)} / {len(items)} ({len(ordered_map) * 100.0 / len(items):.1f}%)")
    print(f"PNGs únicos copiados para {OUT_ICONS_DIR}: {copied} ({total_bytes / (1024 * 1024):.2f} MB)")
    print(f"Mapa gravado em: {OUT_MAP_PATH} (UTF-8 sem BOM)")

    print("\n=== POR CATEGORIA ===")
    for cat, (hit, tot) in sorted(cat_stats.items()):
        print(f"  {cat:34s}: {hit:3d} / {tot:3d} ({hit * 100.0 / tot:5.1f}%)")

    print("\n=== POR REGRA ===")
    for r, cnt in sorted(reason_counts.items(), key=lambda kv: (-kv[1], kv[0])):
        print(f"  {r:24s}: {cnt}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
