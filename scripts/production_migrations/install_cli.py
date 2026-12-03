"""Install the reviewed Linux x64 CLI archive without npm lifecycle scripts."""
import hashlib
import io
import os
from pathlib import Path
import tarfile
import urllib.request

URL = 'https://registry.npmjs.org/@supabase/cli-linux-x64/-/cli-linux-x64-2.118.0.tgz'
SHA256 = '43992b1cd10872fa8078695fb71db93fbf6ace4f21c34a96a27544076b0d42a3'


def install(dest):
    data = urllib.request.urlopen(URL, timeout=60).read(200_000_000)
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise RuntimeError('CLI archive checksum mismatch')
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for name in ('supabase', 'supabase-go'):
            entry = archive.getmember('package/bin/' + name)
            if not entry.isfile():
                raise RuntimeError('Unexpected CLI archive entry')
            (dest / name).write_bytes(archive.extractfile(entry).read())
            (dest / name).chmod(0o700)


if __name__ == '__main__':
    try:
        install(Path(os.environ['RUNNER_TEMP']) / 'svml-cli')
    except Exception:
        raise SystemExit('CLI installation failed; no database connection attempted.')
