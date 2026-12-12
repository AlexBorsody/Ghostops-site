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
PUBLIC = re.compile(r"(?:reader\.(?:css|js)|index\.html|about-our-founder/index\.html|articles/[a-z0-9-]+/index\.html|feed\.xml|sitemap\.xml|assets/[a-zA-Z0-9_-]+\.(?:css|webp|jpe?g|png|avif|gif|woff2?))")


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


def validate_identity(path, data):
    if path == "feed.xml":
        root = ElementTree.fromstring(data)
        urls = [element.text for element in root.findall(".//link")]
        urls.extend(link.get("href") for link in root.findall(".//{http://www.w3.org/2005/Atom}link"))
    elif path == "sitemap.xml":
        urls = [element.text for element in ElementTree.fromstring(data).findall(".//{*}loc")]
    elif path.endswith(".html"):
        html = data.decode()
        expected = BRAND + path.removesuffix("index.html")
        if f'rel="canonical" href="{expected}"' not in html or ORIGIN in html:
            raise ValueError(f"Correct the canonical URL in the published source: {path}")
        return
    else:
        return
    if not urls or any(not url or not url.startswith(BRAND) for url in urls):
        raise ValueError(f"Correct the publication URLs in the published source: {path}")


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
        rendered = {path: file.read_bytes() for path, file in files.items()}
        for path, data in rendered.items():
            validate_identity(path, data)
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
