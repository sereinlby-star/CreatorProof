"""Regenerate the two original roadshow videos (optional Pillow + imageio-ffmpeg)."""
import math
from pathlib import Path
from subprocess import Popen, PIPE

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
W, H, FPS = 640, 360, 24


def make_video(output, version):
    palette = ("#102143", "#77a4ff", "#d9e7ff") if version == 1 else ("#162853", "#86efd4", "#d2f9ee")
    encoder = Popen([
        imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo",
        "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-vcodec", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output),
    ], stdin=PIPE)
    assert encoder.stdin is not None
    heading = ImageFont.load_default(size=34)
    small = ImageFont.load_default(size=14)
    with encoder.stdin as stream:
        for frame in range(FPS * 3):
            image = Image.new("RGB", (W, H), palette[0])
            draw = ImageDraw.Draw(image)
            for x in range(0, W, 32):
                draw.line((x, 0, x, H), fill="#24395d")
            for y in range(0, H, 32):
                draw.line((0, y, W, y), fill="#24395d")
            cx, cy = 448, 163
            for radius in (36, 66, 96):
                draw.ellipse((cx-radius, cy-radius, cx+radius, cy+radius), outline=palette[1], width=1)
                angle = frame / 72 * math.tau + radius / 22
                x, y = cx + radius * math.cos(angle), cy + radius * math.sin(angle)
                draw.ellipse((x-5, y-5, x+5, y+5), fill=palette[1])
            draw.text((39, 110), "CREATORPROOF", fill=palette[1], font=small)
            draw.text((39, 140), "Orbit Study", fill=palette[2], font=heading)
            draw.text((40, 194), f"V{version} / ORIGINAL MOTION GRAPHIC", fill=palette[2], font=small)
            draw.rectangle((39, 304, 601, 307), fill="#324a78")
            draw.rectangle((39, 304, 39 + 562 * (frame+1) / 72, 307), fill=palette[1])
            stream.write(image.tobytes())
    if encoder.wait() != 0:
        raise RuntimeError("FFmpeg encode failed")


for revision in (1, 2):
    make_video(ROOT / "demo" / f"orbit-study-v{revision}.mp4", revision)
