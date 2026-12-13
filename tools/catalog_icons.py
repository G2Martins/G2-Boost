"""Dev script: builds src/assets/apps/<winget id>.webp, the logo of each app in the Instalar tab.

    python -I tools/catalog_icons.py                 # every id that has no file yet
    python -I tools/catalog_icons.py --force         # redo all
    python -I tools/catalog_icons.py Google.Chrome   # only these ids (redone)
    python -I tools/catalog_icons.py --sheet DIR     # also write contact sheets (dark + light) to DIR

Needs Pillow (a dev tool only, not a project dependency). Sources live in SOURCES below, one line per
app, tried in order: "d:<slug>" = homarr-labs/dashboard-icons (png), "s:<url>" = the icons the official
page declares (apple-touch-icon, icon, /favicon.ico), "u:<url>" = a direct official image.
Downloads are untrusted: https only, 5 MB cap, decoded by Pillow, re-encoded (the original bytes never
reach the repo). SVG is never used. At most 4 downloads at once. See Docs/core/install-apps.md.
"""

import io
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "apps"
UA = "icon-fetch/1.0"
MAX_BYTES = 5 * 1024 * 1024
SIZE, PAD = 96, 4
Image.MAX_IMAGE_PIXELS = 25_000_000
DASH = "https://raw.githubusercontent.com/homarr-labs/dashboard-icons/main/png/{}.png"

# Apps for which no official raster logo exists (also the allowlist in tests/catalog-icons.test.ts).
NONE = {
    "Anthropic.Claude": "only a lookalike raster exists (the official mark is vector only)",
    "Anthropic.ClaudeCode": "same as Claude",
    "Apple.iTunes": "the site only declares the Apple logo, not the app's icon",
    "CodecGuide.K-LiteCodecPack.Standard": "the site icon is another app's (MPC-HC)",
    "Google.AndroidStudio": "the site only declares the Android robot, not the Studio icon",
    "MSI.MSICenter": "no official raster of the app icon found",
    "Microsoft.Sysinternals.ProcessExplorer": "only the Microsoft four squares is published as raster",
    "Wagnardsoft.DisplayDriverUninstaller": "the site favicon is an unreadable 16 px mark",
    "ElectronicArts.EADesktop": "only a 16 px favicon is published",
    "Ubisoft.Connect": "only a 16 px favicon is published",
    "Adobe.CreativeCloud": "the site only declares the generic Adobe mark (48 px)",
    "Adobe.Acrobat.Reader.64-bit": "the site only declares the generic Adobe mark (48 px)",
    "Nvidia.GeForceNow": "only a 48 px favicon of the NVIDIA site",
    "GnuPG.Gpg4win": "the site publishes no icon",
    "NZXT.CAM": "the site publishes no icon",
    "SteelSeries.GG": "the site refuses automated requests",
    "CrystalDewWorld.CrystalDiskInfo": "only a 32 px favicon",
    "CrystalDewWorld.CrystalDiskMark": "only a 32 px favicon",
    "GitHub.cli": "the site only declares the generic GitHub mark",
    "Daum.PotPlayer": "the site does not resolve",
    "Microsoft.VCRedist.2015+.x64": "runtime, no logo of its own",
    "Microsoft.VCRedist.2015+.x86": "runtime, no logo of its own",
    "Microsoft.DirectX": "runtime, no logo of its own",
}

S = {  # winget id -> sources
    "Google.Chrome": "d:google-chrome", "Mozilla.Firefox.pt-BR": "d:firefox", "Microsoft.Edge": "d:microsoft-edge",
    "Brave.Brave": "d:brave", "Opera.Opera": "d:opera", "Opera.OperaGX": "s:https://www.opera.com/gx",
    "Vivaldi.Vivaldi": "d:vivaldi", "TorProject.TorBrowser": "d:tor", "LibreWolf.LibreWolf": "d:librewolf",
    "Zen-Team.Zen-Browser": "d:zen-browser",
    "Discord.Discord": "d:discord", "Microsoft.Teams": "d:microsoft-teams", "SlackTechnologies.Slack": "d:slack",
    "Zoom.Zoom": "d:zoom", "Telegram.TelegramDesktop": "d:telegram", "OpenWhisperSystems.Signal": "d:signal",
    "Mozilla.Thunderbird.pt-BR": "d:thunderbird", "Element.Element": "d:element",
    "TeamSpeakSystems.TeamSpeakClient": "d:teamspeak",
    "Valve.Steam": "d:steam", "EpicGames.EpicGamesLauncher": "d:epic-games", "GOG.Galaxy": "s:https://www.gog.com/galaxy",
    "ElectronicArts.EADesktop": "s:https://www.ea.com/ea-app", "Ubisoft.Connect": "s:https://www.ubisoft.com",
    "Blizzard.BattleNet": "s:https://www.blizzard.com", "RockstarGames.Launcher": "s:https://www.rockstargames.com",
    "RiotGames.Valorant.BR": "d:valorant-icon", "RiotGames.LeagueOfLegends.BR": "d:league-of-legends-icon",
    "Roblox.Roblox": "d:roblox", "Mojang.MinecraftLauncher": "d:minecraft",
    "PrismLauncher.PrismLauncher": "s:https://prismlauncher.org", "Playnite.Playnite": "s:https://playnite.link",
    "HeroicGamesLauncher.HeroicGamesLauncher": "s:https://heroicgameslauncher.com",
    "Nvidia.GeForceNow": "s:https://www.nvidia.com/en-us/geforce-now/",
    "VideoLAN.VLC": "s:https://www.videolan.org", "Spotify.Spotify": "d:spotify", "Apple.iTunes": "s:https://www.apple.com/itunes/",
    "clsid2.mpc-hc": "s:https://mpc-hc.org", "Daum.PotPlayer": "s:https://potplayer.daum.net",
    "PeterPawlowski.foobar2000": "s:https://www.foobar2000.org", "HandBrake.HandBrake": "d:handbrake",
    "MoritzBunkus.MKVToolNix": "d:mkvtoolnix", "Plex.Plex": "d:plex", "XBMCFoundation.Kodi": "d:kodi",
    "CodecGuide.K-LiteCodecPack.Standard": "s:https://codecguide.com", "Gyan.FFmpeg": "s:https://ffmpeg.org",
    "OBSProject.OBSStudio": "s:https://obsproject.com", "Streamlabs.Streamlabs": "s:https://streamlabs.com",
    "GIMP.GIMP.3": "d:gimp", "Inkscape.Inkscape": "s:https://inkscape.org", "BlenderFoundation.Blender": "d:blender",
    "KDE.Krita": "u:https://raw.githubusercontent.com/KDE/krita/master/krita/pics/branding/default/256-apps-krita.png", "Meltytech.Shotcut": "s:https://shotcut.org", "KDE.Kdenlive": "s:https://kdenlive.org",
    "OpenShot.OpenShot": "s:https://www.openshot.org", "Figma.Figma": "d:figma", "dotPDN.PaintDotNet": "s:https://www.getpaint.net",
    "Adobe.CreativeCloud": "s:https://www.adobe.com/creativecloud.html", "Audacity.Audacity": "d:audacity",
    "GodotEngine.GodotEngine": "d:godot",
    "Microsoft.VisualStudioCode": "d:visual-studio-code", "Git.Git": "d:git",
    "GitHub.GitHubDesktop": "s:https://desktop.github.com", "Python.Python.3.14": "d:python", "OpenJS.NodeJS.LTS": "d:nodejs",
    "Microsoft.PowerShell": "d:powershell",
    "Microsoft.WindowsTerminal": "u:https://raw.githubusercontent.com/microsoft/terminal/main/res/terminal/images/Square150x150Logo.scale-400.png",
    "Microsoft.VisualStudio.Community": "d:visual-studio-2026", "JetBrains.Toolbox": "d:jetbrains-toolbox",
    "Docker.DockerDesktop": "d:docker", "Notepad++.Notepad++": "s:https://notepad-plus-plus.org", "Postman.Postman": "d:postman",
    "Microsoft.DotNet.SDK.10": "d:dotnet", "Anysphere.Cursor": "s:https://cursor.com",
    "Google.AndroidStudio": "s:https://developer.android.com/studio", "Microsoft.WSL": "u:https://raw.githubusercontent.com/microsoft/WSL/master/Images/Square44x44Logo.targetsize-256.png",
    "Anthropic.ClaudeCode": "d:claude-ai", "EclipseAdoptium.Temurin.21.JDK": "s:https://adoptium.net",
    "7zip.7zip": "d:7zip", "RARLab.WinRAR": "s:https://www.win-rar.com",
    "Microsoft.PowerToys": "u:https://raw.githubusercontent.com/microsoft/PowerToys/main/doc/images/icons/PowerToys%20icon/PNG/PowerToysAppList.targetsize-256.png",
    "voidtools.Everything": "s:https://www.voidtools.com", "ShareX.ShareX": "s:https://getsharex.com",
    "AutoHotkey.AutoHotkey": "s:https://www.autohotkey.com", "Rufus.Rufus": "s:https://rufus.ie", "Balena.Etcher": "d:balena-etcher",
    "Ventoy.Ventoy": "s:https://www.ventoy.net", "QL-Win.QuickLook": "u:https://raw.githubusercontent.com/QL-Win/QuickLook/master/Build/Assets/Square44x44Logo.targetsize-256.png",
    "Microsoft.Sysinternals.ProcessExplorer": "s:https://learn.microsoft.com/en-us/sysinternals/downloads/process-explorer",
    "LocalSend.LocalSend": "s:https://localsend.org", "Anthropic.Claude": "d:claude-ai", "OpenAI.ChatGPT": "d:chatgpt",
    "Microsoft.DotNet.DesktopRuntime.8": "d:dotnet", "Microsoft.DotNet.DesktopRuntime.10": "d:dotnet",
    "EclipseAdoptium.Temurin.21.JRE": "s:https://adoptium.net",
    "TheDocumentFoundation.LibreOffice": "d:libreoffice", "Microsoft.Office": "d:microsoft-office",
    "Adobe.Acrobat.Reader.64-bit": "s:https://www.adobe.com/acrobat/pdf-reader.html",
    "SumatraPDF.SumatraPDF": "s:https://www.sumatrapdfreader.org", "ONLYOFFICE.DesktopEditors": "d:onlyoffice",
    "Obsidian.Obsidian": "d:obsidian", "Notion.Notion": "d:notion", "DigitalScholar.Zotero": "d:zotero", "JGraph.Draw": "d:draw-io",
    "Google.GoogleDrive": "d:google-drive", "Dropbox.Dropbox": "d:dropbox", "Microsoft.OneDrive": "d:microsoft-onedrive",
    "Bitwarden.Bitwarden": "d:bitwarden", "KeePassXCTeam.KeePassXC": "d:keepassxc", "AgileBits.1Password": "d:1password",
    "Proton.ProtonPass": "d:proton-pass", "Malwarebytes.Malwarebytes": "s:https://www.malwarebytes.com",
    "Proton.ProtonVPN": "d:proton-vpn", "MullvadVPN.MullvadVPN": "d:mullvad-vpn", "WireGuard.WireGuard": "d:wireguard",
    "Cloudflare.Warp": "s:https://one.one.one.one", "IDRIX.VeraCrypt": "u:https://raw.githubusercontent.com/veracrypt/VeraCrypt/master/src/Resources/Icons/VeraCrypt-256x256.png", "Cryptomator.Cryptomator": "d:cryptomator",
    "GnuPG.Gpg4win": "s:https://www.gpg4win.org", "Henry++.simplewall": "u:https://raw.githubusercontent.com/henrypp/simplewall/master/src/res/100.ico",
    "Intel.IntelDriverAndSupportAssistant": "s:https://www.intel.com/content/www/us/en/support/detect.html",
    "Dell.CommandUpdate": "d:dell", "Lenovo.SystemUpdate": "d:lenovo", "Asus.ArmouryCrate": "d:asus-rog", "MSI.MSICenter": "d:msi",
    "NZXT.CAM": "s:https://nzxt.com", "Logitech.GHUB": "d:logitech-gaming", "Logitech.OptionsPlus": "d:logitech",
    "Corsair.iCUE.5": "s:https://www.corsair.com", "SteelSeries.GG": "s:https://steelseries.com", "RazerInc.RazerInstaller.Synapse4": "s:https://www.razer.com",
    "Elgato.StreamDeck": "s:https://www.elgato.com", "REALiX.HWiNFO": "s:https://www.hwinfo.com",
    "LibreHardwareMonitor.LibreHardwareMonitor": "u:https://raw.githubusercontent.com/LibreHardwareMonitor/LibreHardwareMonitor/master/LibreHardwareMonitorLib/Resources/packageicon.png",
    "CrystalDewWorld.CrystalDiskInfo": "s:https://crystalmark.info", "CrystalDewWorld.CrystalDiskMark": "s:https://crystalmark.info",
    "Wagnardsoft.DisplayDriverUninstaller": "s:https://www.wagnardsoft.com", "OpenRGB.OpenRGB": "s:https://openrgb.org",
    "Tailscale.Tailscale": "d:tailscale", "AnyDesk.AnyDesk": "d:anydesk", "TeamViewer.TeamViewer": "s:https://www.teamviewer.com",
    "Microsoft.RemoteDesktopClient": "d:microsoft-remote-desktop", "Parsec.Parsec": "s:https://parsec.app",
    "MoonlightGameStreamingProject.Moonlight": "s:https://moonlight-stream.org", "LizardByte.Sunshine": "d:sunshine",
    "WiresharkFoundation.Wireshark": "d:wireshark", "WinSCP.WinSCP": "s:https://winscp.net", "PuTTY.PuTTY": "d:putty",
    "angryziber.AngryIPScanner": "s:https://angryip.org",
    "Rclone.Rclone": "d:rclone", "Ollama.Ollama": "d:ollama", "Jan.Jan": "d:jan", "ElementLabs.LMStudio": "s:https://lmstudio.ai",
    "Syncthing.Syncthing": "d:syncthing", "Nextcloud.NextcloudDesktop": "d:nextcloud", "Jellyfin.Server": "d:jellyfin",
    "Plex.PlexMediaServer": "d:plex", "AdGuard.AdGuardHome": "d:adguard-home", "Oracle.VirtualBox": "d:virtualbox",
    "RedHat.Podman-Desktop": "d:podman", "SoftwareFreedomConservancy.QEMU": "d:qemu", "Duplicati.Duplicati": "d:duplicati",
}

# Logos that vanish on one theme get a backing (only those; the tile is dark by default).
BACK = {i: "light" for i in (
    "Docker.DockerDesktop", "Corsair.iCUE.5", "Ollama.Ollama", "Roblox.Roblox",
    "Tailscale.Tailscale", "Logitech.OptionsPlus", "TheDocumentFoundation.LibreOffice",
)}


def catalog_ids():
    t = (ROOT / "crates" / "core" / "src" / "catalog.rs").read_text(encoding="utf8")
    return re.findall(r'app\("([^"]+)", "([^"]+)"', t)


def get(url):
    if urlparse(url).scheme != "https":
        raise ValueError("https only")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("over 5 MB")
    return data


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, a):
        if tag != "link":
            return
        a = dict(a)
        rel = (a.get("rel") or "").lower()
        if "icon" in rel and a.get("href"):
            m = re.match(r"(\d+)x", a.get("sizes") or "")
            size = int(m.group(1)) if m else 0
            self.found.append((("apple" in rel), size, a["href"], a.get("type") or ""))


def site_candidates(page):
    html = get(page).decode("utf8", "replace")[:600_000]
    p = Links()
    p.feed(html)
    # largest first, apple-touch-icon preferred (full-bleed, big)
    c = sorted(p.found, key=lambda x: (x[1] >= 120, x[0], x[1]), reverse=True)
    urls = [urljoin(page, h) for _, _, h, t in c if not h.split("?")[0].lower().endswith(".svg") and "svg" not in t]
    root = "{0.scheme}://{0.netloc}".format(urlparse(page))
    return urls + [root + "/favicon.ico"]


def decode(data):
    im = Image.open(io.BytesIO(data))
    if im.format not in ("PNG", "JPEG", "WEBP", "ICO", "GIF", "BMP"):
        raise ValueError("format " + str(im.format))
    if im.format == "ICO":  # the largest frame
        best = max(im.ico.sizes())
        im.size = best
        im = im.ico.getimage(best)
    im.load()
    return im.convert("RGBA")


def normalise(im, back=None):
    a = im.getchannel("A")
    box = a.point(lambda v: 255 if v > 12 else 0).getbbox()
    if box and box != (0, 0, *im.size):
        im = im.crop(box)
    w, h = im.size
    pad = 18 if back else PAD
    k = (SIZE - 2 * pad) / max(w, h)
    im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    if back:
        bg = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        ImageDraw.Draw(bg).rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), 18, fill=(245, 245, 245, 255) if back == "light" else (24, 24, 27, 255))
        canvas = Image.alpha_composite(bg, canvas)
    return canvas


def encode(im):
    for q in (88, 80, 70, 60):
        b = io.BytesIO()
        im.save(b, "WEBP", quality=q, method=6)
        if b.tell() <= 6500:
            break
    return b.getvalue()


def fetch_one(wid):
    spec = S.get(wid)
    if not spec:
        return wid, None, "no source listed"
    kind, _, val = spec.partition(":")
    try:
        urls = [DASH.format(val)] if kind == "d" else [val] if kind == "u" else site_candidates(val)
    except Exception as e:
        return wid, None, f"page: {e}"
    why = "no candidate"
    for u in urls[:6]:
        try:
            im = decode(get(u))
            if min(im.size) < 32:  # a 16 px favicon blown up looks worse than initials
                why = f"too small {im.size} {u}"
                continue
            return wid, (normalise(im, BACK.get(wid)), u, kind), ""
        except Exception as e:
            why = f"{u}: {e}"
    return wid, None, why


def sheet(dest, report):
    dest.mkdir(parents=True, exist_ok=True)
    files = sorted(OUT.glob("*.webp"))
    for theme, bg, fg in (("dark", (18, 18, 20), (230, 230, 230)), ("light", (245, 245, 245), (20, 20, 20))):
        for part in range(0, len(files), 56):
            chunk = files[part : part + 56]
            cols, cw, ch = 8, 190, 130
            img = Image.new("RGB", (cols * cw, ((len(chunk) + cols - 1) // cols) * ch), bg)
            d = ImageDraw.Draw(img)
            for i, f in enumerate(chunk):
                x, y = (i % cols) * cw, (i // cols) * ch
                ic = Image.open(f).convert("RGBA")
                img.paste(ic, (x + (cw - 96) // 2, y + 4), ic)
                d.text((x + 4, y + 104), f.stem[:30], fill=fg)
            img.save(dest / f"sheet-{theme}-{part // 56}.png")


def main():
    args = sys.argv[1:]
    force = "--force" in args
    sheet_dir = Path(args[args.index("--sheet") + 1]) if "--sheet" in args else None
    only = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or args[i - 1] != "--sheet")]
    OUT.mkdir(parents=True, exist_ok=True)
    ids = [i for i, _ in catalog_ids()]
    todo = [i for i in ids if i not in NONE and (force or i in only or not (OUT / f"{i}.webp").exists())]
    if only:
        todo = [i for i in todo if i in only]
    report = {}
    with ThreadPoolExecutor(4) as ex:
        for wid, res, why in ex.map(fetch_one, todo):
            if res:
                im, url, kind = res
                data = encode(im)
                (OUT / f"{wid}.webp").write_bytes(data)
                report[wid] = (kind, url, len(data))
                print("ok  ", wid, kind, len(data))
            else:
                print("FAIL", wid, why)
    for w in ids:
        if w not in S and w not in NONE:
            print("UNLISTED", w)
    total = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"{len(list(OUT.glob('*.webp')))} files, {total // 1024} KB")
    if sheet_dir:
        sheet(sheet_dir, report)


if __name__ == "__main__":
    main()  # downloads stay in memory; only the re-encoded WebP is written
