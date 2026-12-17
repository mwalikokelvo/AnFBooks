"""Conservative spoken-text cleanup; never rewrite quotations or numeric values."""
import re
import json
from pathlib import Path

# The Kevo voice pack samples shipped with the app (mirror of
# outputs/ThingsBook/vendor/voice-pack.js; a test pins the two together). When the local
# voice model is installed, each pack voice is derived from its sample on first use and
# reads in the real pack voice. The model itself is never downloaded here.
PACK_SAMPLES = {
    'pack-owner': 'Kevo - Young & deep.mp3',
    'pack-nath-british-calm': 'Nath - engaging, british and calm.mp3',
    'pack-burt-deep-smooth': 'Burt - deep, smooth and clear.mp3',
    'pack-dav-movie-trailer': 'Dav - movie trailer narrator.mp3',
    'pack-cart-rugged': 'Cart - rich, smooth and rugged.mp3',
    'pack-bria-resonant': 'Bria - deep, resonant and comforting.mp3',
    'pack-jean-audiobook': 'Jean - audiobook narrator.mp3',
    'pack-aust-raspy': 'Aust - deep, raspy and authentic.wav',
    'pack-bra-gentle': 'Bra - romantic & gentle.mp3',
    'pack-lil-velvety': 'Lil - velvety actress.mp3',
    'pack-seraf-sensual': 'Seraf - sensual temptress.mp3',
    'pack-husky-bold': 'Husky, engaging and bold.mp3',
    'pack-grandpa': 'grandpa.mp3',
    'pack-thili-espanol': 'Thili - Español cinematic storyteller.mp3',
    'pack-llive-espanol': 'Llive - Español friendly southern narrator.mp3',
    'pack-rosa-espanol': 'Rosa - Español cozy, soft and intimate.mp3',
    'pack-yil-espanol': 'Yil - Español storyteller.mp3',
    'pack-flo-espanol': 'Flo - Español polished and confident.mp3',
}
PACK_NAMES = {
    'pack-owner': 'Kevo (Young & Deep)',
    'pack-nath-british-calm': 'Nath (British & Calm)',
    'pack-burt-deep-smooth': 'Burt (Deep, Smooth & Clear)',
    'pack-dav-movie-trailer': 'Dav (Movie Trailer Narrator)',
    'pack-cart-rugged': 'Cart (Rich, Smooth & Rugged)',
    'pack-bria-resonant': 'Bria (Deep, Resonant & Comforting)',
    'pack-jean-audiobook': 'Jean (Audiobook Narrator)',
    'pack-aust-raspy': 'Aust (Deep, Raspy & Authentic)',
    'pack-bra-gentle': 'Bra (Gentle & Romantic)',
    'pack-lil-velvety': 'Lil (Velvety Actress)',
    'pack-seraf-sensual': 'Seraf (Melodic & Warm)',
    'pack-husky-bold': 'Husky (Engaging & Bold)',
    'pack-grandpa': 'Grandpa (Wise & Gentle)',
    'pack-thili-espanol': 'Thili (Español · Cinematic Storyteller)',
    'pack-llive-espanol': 'Llive (Español · Friendly Southern Narrator)',
    'pack-rosa-espanol': 'Rosa (Español · Cozy, Soft & Intimate)',
    'pack-yil-espanol': 'Yil (Español · Storyteller)',
    'pack-flo-espanol': 'Flo (Español · Polished & Confident · short sample)',
}


def pack_voices(sample_dir):
    """Pack voices whose shipped sample is present in sample_dir: {id: name}."""
    if not sample_dir:
        return {}
    folder = Path(sample_dir)
    return {voice: PACK_NAMES[voice] for voice, sample in PACK_SAMPLES.items()
            if (folder / sample).is_file()}


def load_voices(path, sample_dir=None):
    # Pack voices need only the installed model plus the shipped samples, so they are
    # offered even when the personal catalog is missing, empty, or unusable. The desktop
    # listing (main.cjs customVoices) offers the pack on the same terms and drops personal
    # entries from any catalog it cannot validate, so the worker must agree: any catalog
    # that fails validation (unparseable, wrong engine, unvalidated, oversized, or one bad
    # entry) falls back to pack-only instead of raising, which used to kill the worker at
    # startup and hang the request the listing had just offered. Without pack samples the
    # error still raises, and no voice is listed for the worker to refuse.
    pack = pack_voices(sample_dir)
    try:
        value = json.loads(path.read_text(encoding='utf-8'))
        entries = value.get('voices')
        if value.get('engine') != 'pocket-tts' or value.get('validated') is not True or not isinstance(entries, list) or not (1 <= len(entries) <= 64 or (not entries and pack)):
            raise ValueError('Invalid voice catalog')
        names = {}
        for item in entries:
            if not isinstance(item, dict): raise ValueError('Invalid voice entry')
            voice, name = item.get('id'), item.get('name')
            if not isinstance(voice, str) or not re.fullmatch(r'[a-z][a-z0-9-]{0,63}', voice) or voice in names or not isinstance(name, str) or not name.strip() or len(name) > 120 or re.search(r'[\x00-\x1f\x7f]', name):
                raise ValueError('Invalid voice entry')
            names[voice] = name.strip()
    except Exception:
        if pack:
            return pack
        raise
    for voice, name in pack.items():
        names.setdefault(voice, name)
    return names


def prepare_text(text: str, kind: str = 'prose') -> str:
    if kind not in ('prose', 'heading'):
        raise ValueError('Invalid passage type')
    # Layout artifacts should not be pronounced as words or extra pauses.
    text = text.replace('\u00ad', '').replace('\ufeff', '').replace('\u200b', '')
    text = re.sub(r'\s+', ' ', text).strip()
    if not text:
        raise ValueError('No spoken text')
    # A heading is a complete phrase, even when the book omits punctuation.
    if kind == 'heading' and not re.search(r'[.!?:;\u2026]["\u201d\u2019\')\]]*$', text):
        text += '.'
    return text
