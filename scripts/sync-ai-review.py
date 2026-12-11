"""Run from the Ghostops-site checkout to refresh its public magazine mirror."""
import posixpath
import re
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

SOURCE = "https://github.com/AlexBorsody/AlexBorsody.github.io.git"
FOLDER = "operational-security-review"
ORIGIN = f"https://alexborsody.github.io/{FOLDER}/"
BRAND = "https://ghostop.ai/ai-cybersecurity-review/"
DEST = Path(__file__).resolve().parents[1] / "ai-cybersecurity-review"
PUBLIC = re.compile(r"(?:index\.html|about-our-founder/index\.html|articles/[a-z0-9-]+/index\.html|feed\.xml|sitemap\.xml|assets/[a-zA-Z0-9_-]+\.(?:css|webp|jpe?g|png|avif|gif|woff2?))")


class LocalLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attributes):
        for name, value in attributes:
            if name in ("href", "src") and value:
                url = urlsplit(value)
                if not url.netloc and not url.scheme and url.path:
                    self.paths.append(url.path)


def render(path, data):
    if path == "feed.xml":
        return data.replace(ORIGIN.encode(), BRAND.encode())
    if not path.endswith(".html"):
        return data
    page = data.decode()
    # Social share cards belong to the branded link. Preserve the search canonical
    # and NewsArticle entity identity published by the original magazine.
    page = re.sub(r'<meta\b[^>]*>', lambda m: m[0].replace(ORIGIN, BRAND), page, flags=re.I)
    def localize(match):
        suffix = match[2].removeprefix(ORIGIN)
        relative = posixpath.relpath(suffix.split("#")[0].split("?")[0] or ".", posixpath.dirname(path) or ".")
        tail = re.search(r"[?#].*", suffix)
        if suffix.split("#")[0].split("?")[0].endswith("/") or not suffix:
            relative = relative.rstrip("/") + "/"
        return match[1] + relative + (tail[0] if tail else "") + match[3]
    page = re.sub(r'(<(?:a|img)\b[^>]*?\s(?:href|src)=")(' + re.escape(ORIGIN) + r'[^"]*)(")', localize, page, flags=re.I)
    return page.encode()


def main():
    with tempfile.TemporaryDirectory() as tmp:
        repo = Path(tmp) / "upstream"
        subprocess.run(["git", "clone", "--quiet", "--depth=1", "--single-branch", "--branch", "master", "--sparse", SOURCE, str(repo)], check=True)
        subprocess.run(["git", "-C", str(repo), "sparse-checkout", "set", FOLDER], check=True)
        source = repo / FOLDER
        files = {p.relative_to(source).as_posix(): p for p in source.rglob("*") if p.is_file() and not p.is_symlink() and PUBLIC.fullmatch(p.relative_to(source).as_posix())}
        needed = {"index.html", "about-our-founder/index.html", "feed.xml", "sitemap.xml", "assets/magazine.css"}
        if not needed.issubset(files) or not any(p.startswith("articles/") for p in files):
            raise ValueError("Incomplete upstream publication")
        rendered = {path: render(path, file.read_bytes()) for path, file in files.items()}
        for path, data in rendered.items():
            if path.endswith(".xml"):
                ElementTree.fromstring(data)
            if not path.endswith(".html"):
                continue
            links = LocalLinks()
            links.feed(data.decode())
            for href in links.paths:
                target = posixpath.normpath(posixpath.join(posixpath.dirname(path), href))
                if target not in files and posixpath.join(target, "index.html").removeprefix("./") not in files:
                    raise ValueError(f"Missing published link from {path}: {href}")
        for path, data in rendered.items():
            target = DEST / path
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists() or target.read_bytes() != data:
                target.write_bytes(data)
        for target in DEST.rglob("*"):
            path = target.relative_to(DEST).as_posix()
            if PUBLIC.fullmatch(path) and path not in files and target.is_file():
                target.unlink()
        print(f"Synced {len(files)} public files into {DEST.name}/")


if __name__ == "__main__":
    main()
