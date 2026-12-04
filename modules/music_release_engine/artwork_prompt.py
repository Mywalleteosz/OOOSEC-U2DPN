"""Creates a reusable art-direction prompt; image generation is a separate step."""


def build_artwork_prompt(title: str, artist: str) -> str:
    return (
        "Create an original square 1:1 minimalist Brutalist electronic-music label cover. "
        "Use a restrained monochrome palette, strong geometric composition, generous negative space, "
        "subtle print grain, precise editorial typography, and a consistent underground record-label identity. "
        "Avoid gradients, stock imagery, decorative clutter, logos, watermarks, and imitation of existing artists or labels. "
        f'Track title: "{title}". Artist: "{artist}". '
        "Keep the title and artist legible and balanced; do not add any other text."
    )
