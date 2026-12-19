"""Regenerate the Madrid hero assets with Pillow and NumPy."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / 'public/Madridluz'
out = root / 'public/madrid-hero'
out.mkdir(exist_ok=True)
scenes = json.loads((source / 'scenes.json').read_text(encoding='utf8'))
for scene in scenes:
    name = Path(scene['image']).stem
    _, _, w, h = map(int, scene['viewBox'].split())
    folder = root / 'public/Gran-Via-Despejada/gran-via' if name == 'gran-via' else source
    photo = Image.open(folder / scene['image']).convert('RGB').resize((w, h))
    photo.save(out / f'{name}.webp', quality=89)
    thumb = photo.copy()
    thumb.thumbnail((200, 150))
    thumb.save(out / f'{name}-small.webp', quality=80)
    if scene['colorHitTest']:
        # Equivalent to the prototype's 17x17 neighbourhood, computed once.
        rgb = np.asarray(photo, dtype=np.int16)
        warm = rgb[:, :, 0] - rgb[:, :, 2] > 22
        sums = np.pad(warm, ((9, 8), (9, 8))).cumsum(0).cumsum(1)
        hits = sums[17:, 17:] - sums[:-17, 17:] - sums[17:, :-17] + sums[:-17, :-17] > 30
        hits[263:304, 769:806] = True
        Image.fromarray(hits).save(out / f'{name}-hit.png')
(root / 'app/data/madrid-scenes.json').write_text(
    json.dumps(scenes, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
