"""Song-like music for Motion Invite story videos, matched to the card
(user 2026-12-20: "different music, like a song that matches the card name",
modern like current reels). Every card gets a style from its name and
category (Chinese → guzheng + dizi + gongs, Royal → shehnai + tabla + nagada,
Telugu → nadaswaram + thavil, Anniversary → love ballad, Reception → dance
pop ...) and its own melody, seeded by the card name. Always a major / happy
mode. No samples, no existing tunes: everything is synthesised here.

  python scripts/make-story-song.py <out.wav> --dur=40 --open=1.8
        --card="Chinese Double Joy" --cat=wedding [--style=chinese] [--seed=N]
  python scripts/make-story-song.py --list --card="Royal Wedding" --cat=wedding
        (prints the style only)

Song form (bar-aligned from the drop, when the names appear):
  intro (0 .. drop)  pad / drone + the hook teased by the intro instrument,
                     the style's opening sound at the envelope tap (--open)
  verse  2-4 bars    lighter drums, verse melody (B, B')
  chorus 8 bars      full groove + 808 sub where it fits, the hook A A' A C
  post   0-4 bars    the hook again on a second instrument
  outro  1 bar       tonic, bells / gong, fade
"""
import sys, wave, hashlib, math
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt, sosfiltfilt, lfilter

SR = 44100
argv = sys.argv[1:]
args = dict(a.lstrip('-').split('=', 1) for a in argv if a.startswith('--') and '=' in a)
FLAGS = {a.lstrip('-') for a in argv if a.startswith('--') and '=' not in a}
CARD = args.get('card', 'Wedding')
CAT = args.get('cat', 'wedding').lower()


# ------------------------------------------------------------------ styles
def style_for(name, cat):
    n = name.lower().replace('’', "'")
    has = lambda *w: any(x in n for x in w)
    if has('christian', 'church', 'chapel'): return 'church'
    if has('chinese', 'double joy', 'red lantern'): return 'chinese'
    if has('japanese', 'mizuhiki', 'cherry blossom', 'sakura', 'korean', 'hanbok'): return 'japanese'
    if has('nikah', 'mubarak', 'arabic', 'moroccan', 'persian', 'walima', 'eid'): return 'arabic'
    if has('mexican', 'papel', 'fiesta', 'spanish'): return 'mariachi'
    if has('italian', 'rinascimento', 'tuscan', 'venetian'): return 'italian'
    if has('french', 'fleur', 'paris'): return 'french'
    if has('goa', 'goan', 'azulejo', 'beach', 'tropical', 'island', 'sunset vows', 'pool'): return 'tropical'
    # Every other category (user 2026-12-23: ~300 videos, all categories but Wishes).
    if cat == 'festival':
        if has("baby's first", 'baby'): return 'lullaby'
        if has('christmas', 'bethlehem', 'candy cane', 'boxing day'): return 'christmas'
        if has('easter', 'good friday'): return 'church'
        if has('hanukkah', 'passover', 'rosh hashanah', 'yom kippur', 'purim'): return 'hora'
        if has('lunar new year', 'spring festival'): return 'chinese'
        if has('vesak', 'buddha'): return 'japanese'
        if has('nowruz', 'ramadan'): return 'arabic'
        if has('navratri', 'garba', 'dussehra', 'vijayadashami'): return 'garba'
        if has('ganpati', 'ganesh', 'gudi padwa'): return 'tasha'
        if has('durga', 'saraswati', 'basant', 'bihu', 'rath yatra', 'chhath'): return 'east'
        if has('onam', 'pongal', 'vishu', 'ugadi', 'sankranti'): return 'carnatic'
        if has('diwali', 'deepavali', 'diya', 'lamp', 'lakshmi', 'akshaya', 'mahavir'): return 'festive'
        if has('holi', 'gulal', 'baisakhi', 'lohri'): return 'bhangra'
        if has('krishna', 'janmashtami', 'kite', 'hornbill', 'cultural', 'community'): return 'folk'
        if has('shiv', 'ram navami'): return 'royal'
        if has('halloween', 'kids', 'children', 'school'): return 'kids'
        if has('cinco'): return 'mariachi'
        if has('carnival', 'mardi gras'): return 'carnival'
        if has('oktoberfest'): return 'polka'
        if has('patrick'): return 'celtic'
        if has('bastille'): return 'french'
        if has('independence', 'australia', 'canada'): return 'anthem'
        if has('thanksgiving', 'harvest', 'earth', 'environment', 'friendship', 'grandparents', 'family'): return 'acoustic'
        if has('food', 'summer'): return 'tropical'
        if has('new year', 'music', 'clock', 'sparkle'): return 'dance'
        return 'festive'
    if cat == 'wishes':   # user 2026-12-24: Wishes added to the story videos
        if has('valentine'): return 'dreamy' if has('roses') else 'engage-pop'
        if has('raksha', 'rakhi'): return 'festive'
        if has('bhai dooj'): return 'bollywood'
        if has('karwa'): return 'royal'
        if has('teej'): return 'folk'
        if has('mother'): return 'ballad'
        if has('father'): return 'acoustic'
        if has('women'): return 'anthem'
        if has('daughter'): return 'lullaby'
        if has('sister'): return 'pop'
        if has('brother'): return 'dance'
        if has('doctor'): return 'corporate'
        if has('guru'): return 'carnatic'
        return 'festive'
    if cat == 'birthday':
        if has('under the sea', 'jungle', 'safari', 'sunset'): return 'tropical'
        if has('kids', 'princess', 'first', 'teddy', 'dinosaur', 'rainbow', 'explorer', 'animal', 'toy', 'fairy', 'unicorn',
               'superhero', 'pirate', 'farm', 'artist', 'balloon', 'space', 'adventure'): return 'kids'
        if has('neon', 'disco', 'retro', 'music night'): return 'disco'
        if has('vibes', 'party', 'social', 'trendy', 'street', 'sweet 16', '18th', '21st', '25th'): return 'dance'
        if has('sports', 'racing'): return 'anthem'
        if has('gentleman', 'black', 'navy', 'velvet', 'champagne', 'masculine', '30th', '40th', 'modern luxury', 'minimal'): return 'lounge'
        if has('rustic', 'boho', 'botanical', 'garden'): return 'acoustic'
        if has('celestial', 'star', 'lavender', 'butterfly'): return 'dreamy'
        if has('50th', '60th', '70th', '80th', 'golden', 'silver', 'grand', 'pearl', 'royal'): return 'grand-ballad'
        return 'pop'
    if cat in ('baby-shower', 'naming-ceremony'):
        if has('godh bharai', 'sacred', 'lotus', 'paisley', 'heirloom', 'blessings of home', 'namakarana', 'golden name'): return 'festive'
        if has('royal', 'crown', 'grand', 'luxe', 'heir'): return 'royal'
        if has('teddy', 'elephant', 'lamb', 'bumble', 'toes', 'sunshine', 'twin'): return 'kids'
        if has('boho', 'garden', 'mint', 'botanical', 'bloom', 'petals'): return 'acoustic'
        return 'lullaby'
    if cat == 'house-warming':
        if has('kolam'): return 'carnatic'
        if has('griha', 'vastu', 'toran', 'shubh', 'blessing', 'threshold'): return 'festive'
        if has('mediterranean'): return 'italian'
        if has('hideaway'): return 'tropical'
        if has('royal', 'villa', 'gold', 'champagne', 'ivory', 'residence'): return 'lounge'
        if has('party', 'city', 'modern', 'open doors', 'keys'): return 'engage-pop'
        if has('rustic', 'farmhouse', 'boho', 'nordic', 'garden', 'botanical', 'blooms', 'sage', 'watercolo'): return 'acoustic'
        return 'pop'
    if cat == 'corporate':
        if has('gala', 'dinner', 'cocktail', 'awards', 'executive', 'navy', 'appreciation', 'anniversary', 'emerald'): return 'lounge'
        if has('opening', 'launch', 'grand', 'kick-off'): return 'anthem'
        if has('family day', 'team', 'festive', 'year-end', 'celebration', 'retreat', 'offsite', 'breakfast'): return 'acoustic'
        return 'corporate'
    if cat == 'graduation':
        if has('kindergarten'): return 'kids'
        if has('party', 'bash', 'confetti', 'gala', 'cheers', 'senior'): return 'dance'
        if has('brunch', 'open house'): return 'acoustic'
        if has('next chapter', 'future', 'bright', 'dreams', 'beginnings', 'journey', 'finally'): return 'pop'
        return 'anthem'
    if cat == 'farewell':
        if has('voyage', 'travels', 'adventure', 'trails', 'abroad', 'planes', 'road', 'journey'): return 'acoustic'
        if has('toast', 'golden', 'cheers'): return 'lounge'
        if has('leader', 'colleague', 'thank you'): return 'anthem'
        if has('blossom', 'starry', 'memories', 'other side'): return 'dreamy'
        if has('friends', 'classmates', 'seniors', 'teacher', 'graduation'): return 'engage-pop'
        return 'pop'
    if cat == 'retirement':
        if has('coastal', 'harbour', 'fishing'): return 'tropical'
        if has('garden', 'bloom', 'brunch'): return 'acoustic'
        if has('vintage', 'clock'): return 'french'
        if has('party', 'cheers', 'freedom', 'relax', 'adventure', 'life begins'): return 'engage-pop'
        if has('golden', 'laurel', 'achievement', 'tribute', 'honour', 'gratitude', 'lifetime'): return 'grand-ballad'
        return 'lounge'
    if cat == 'college-events':
        if has('tech', 'hack', 'symposium', 'science', 'seminar', 'lecture', 'workshop', 'career', 'placement', 'pitch', 'quiz', 'debate', 'club'): return 'corporate'
        if has('graduation', 'convocation', 'awards', 'achievement', 'foundation', 'sports'): return 'anthem'
        if has('cultural', 'ethnic', 'annual'): return 'folk'
        if has('fest'): return 'bolly-dance'
        if has('dance', 'music', 'talent', 'night', 'party', 'freshers'): return 'dance'
        if has('art', 'exhibition', 'fashion'): return 'dreamy'
        return 'pop'
    if cat == 'party':
        if has('kids', 'pajama', 'game', 'movie', 'halloween', 'teen'): return 'kids'
        if has('dance', 'disco', 'neon', 'retro'): return 'disco'
        if has('dinner', 'cocktail', 'black-tie', 'masquerade', 'luxury', 'elegant'): return 'lounge'
        if has('bbq', 'picnic', 'brunch', 'tea', 'lunch', 'garden'): return 'acoustic'
        if has('christmas', 'holiday'): return 'christmas'
        if has('new year', 'rooftop', 'surprise', 'graduation'): return 'dance'
        if has('engagement', 'anniversary', 'welcome', 'friends'): return 'engage-pop'
        if has('house party', 'music party'): return 'dance'
        return 'pop'
    if cat == 'community-events':
        if has('sports'): return 'anthem'
        if has('cultural', 'heritage', 'marigold', 'festival'): return 'folk'
        if has('food'): return 'tropical'
        if has('senior'): return 'ballad'
        if has('health', 'blood', 'residents', 'awareness', 'appreciation'): return 'corporate'
        if has('charity', 'walk', 'volunteer', 'clean', 'tree', 'green', 'earth', 'picnic', 'bbq', 'fair'): return 'acoustic'
        return 'pop'
    if cat == 'school-events':
        if has('sports', 'pennant', 'independence', 'republic', 'graduation', 'awards', 'prize', 'investiture', 'founder', 'foundation'): return 'anthem'
        if has('dance'): return 'bolly-dance'
        if has('cultural', 'annual'): return 'folk'
        if has('music', 'talent'): return 'pop'
        if has('teacher'): return 'acoustic'
        return 'kids'
    if cat == 'reception':
        if has('royal', 'palace', 'heritage', 'maroon', 'traditional', 'cultural'): return 'bolly-dance'
        if has('champagne', 'hotel', 'dinner', 'ballroom', 'classic', 'elegant'): return 'lounge'
        return 'dance'
    if cat == 'engagement':
        if has('royal', 'palace'): return 'royal'
        if has('traditional', 'cultural', 'heritage'): return 'bollywood'
        if has('celestial', 'starry', 'moon', 'sapphire', 'emerald', 'midnight'): return 'dreamy'
        return 'engage-pop'
    if cat == 'anniversary':
        if has('candle', 'dinner', 'still in love', 'timeless', 'evening'): return 'lounge'
        if has('royal', 'heritage', 'cultural'): return 'royal'
        if has('diamond', 'golden', 'gold', 'silver', 'ruby', 'pearl', 'sapphire', 'emerald', 'jubilee', 'luxury'): return 'grand-ballad'
        return 'ballad'
    # weddings
    if has('baraat'): return 'bhangra'
    if has('jasmine', 'temple'): return 'carnatic'
    if has('desert'): return 'arabic'
    if has('batik', 'bali', 'indonesian'): return 'tropical'
    if has('gatsby', 'deco', 'noir'): return 'lounge'
    if has('gen z', 'digital', 'neon'): return 'dance'
    if has('garden', 'botanical', 'wildflower', 'rustic', 'boho'): return 'acoustic'
    if has('moonlit', 'starry', 'celestial'): return 'dreamy'
    if has('vidaai', 'saffron', 'chikankari', 'lucknawi'): return 'bollywood'
    if has('telugu', 'tamil', 'tanjore', 'kanchipuram', 'andhra', 'kalamkari', 'kalasam', 'chettinad',
           'kerala', 'kasavu', 'kannada', 'mysore', 'madhuve', 'thirumanam', 'pelli', 'kodava', 'south'): return 'carnatic'
    if has('punjabi', 'phulkari', 'anand karaj', 'sikh', 'sangeet'): return 'bhangra'
    if has('marathi', 'paithani', 'maharashtrian'): return 'tasha'
    if has('gujarati', 'kutch', 'toran', 'garba', 'dandiya'): return 'garba'
    if has('bengali', 'alpona', 'shankha', 'odia', 'bahaghara', 'mithila', 'assam'): return 'east'
    if has('kashmir', 'chinar'): return 'kashmir'
    if has('mehendi', 'mehndi', 'haldi'): return 'folk'
    if has('royal', 'imperial', 'banarasi', 'maharaja', 'udaipur', 'palace', 'jaipur', 'durbar', 'rajput',
           'mughal', 'vivah', 'saat phere', 'traditional', 'mandap', 'heritage', 'jharokha'): return 'royal'
    if has('cinematic', 'black tie', 'midnight', 'luxury'): return 'cinematic'
    if has('lotus', 'daughter', "son's", 'wedding day', 'bride & groom', 'hindu', 'shubh'): return 'bollywood'
    return 'pop'


# Progressions: (bass root, chord tones) in semitones from the tonic.
CH = {'I': (0, [0, 4, 7]), 'V': (-5, [-5, -1, 2]), 'vi': (-3, [-3, 0, 4]), 'IV': (-7, [-7, -3, 0]),
      'ii': (2, [2, 5, 9]), 'iii': (4, [4, 7, 11]), 'bVII': (-2, [-2, 2, 5]), 'I5': (0, [0, 7, 12]),
      'Isus': (0, [0, 5, 7]), 'Vsus': (-5, [-5, 0, 2]), 'Isus2': (0, [0, 2, 7])}
# Pentatonic / Yo styles use only chords built from their own scale notes
# (check-story-song.py scale fit), and every style resolves to a major home.
MAJ = [0, 2, 4, 5, 7, 9, 11]
PENTA = [0, 2, 4, 7, 9]
MIXO = [0, 2, 4, 5, 7, 9, 10]
YO = [0, 2, 5, 7, 9]

# root = tonic in octave 4 (Hz); bpm = range; lead/verse/intro/answer = melody
# instruments; chords = accompaniment layers [(kind, where)], where = v (verse) c (chorus) i (intro)
STYLES = {
    'carnatic':    dict(root=293.66, bpm=(100, 108), scale=PENTA, prog=['I', 'vi', 'Vsus', 'I'], lead='nadaswaram', verse='veena', intro='veena', answer='nadaswaram',
                        chords=[('tanpura', 'ivc'), ('pad', 'c')], bass='drone808', kit='thavil', open='bells', rh='folk'),
    'royal':       dict(root=277.18, bpm=(96, 104), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='shehnai', verse='sitar', intro='sitar', answer='santoor',
                        chords=[('harmonium', 'vc'), ('strings', 'c'), ('tanpura', 'i')], bass='808', kit='tabla', open='nagada', rh='song'),
    'bhangra':     dict(root=293.66, bpm=(100, 108), scale=MIXO, prog=['I', 'bVII', 'IV', 'I'], lead='tumbi', verse='bansuri', intro='tumbi', answer='shehnai',
                        chords=[('harmonium', 'vc'), ('pluck8', 'c')], bass='808', kit='dhol', open='dholroll', rh='folk', swing=0.55),
    'garba':       dict(root=311.13, bpm=(112, 118), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='shehnai', verse='bansuri', intro='bansuri', answer='bansuri',
                        chords=[('harmonium', 'vc')], bass='808', kit='garba', open='chime', rh='folk'),
    'tasha':       dict(root=293.66, bpm=(104, 110), scale=MAJ, prog=['I', 'V', 'IV', 'I'], lead='shehnai', verse='bansuri', intro='bansuri', answer='bansuri',
                        chords=[('harmonium', 'vc')], bass='808', kit='tasha', open='dholroll', rh='folk'),
    'east':        dict(root=329.63, bpm=(94, 100), scale=PENTA, prog=['I', 'vi', 'Vsus', 'I'], lead='bansuri', verse='ektara', intro='bansuri', answer='bansuri',
                        chords=[('harmonium', 'c'), ('pad', 'ivc')], bass='pluck', kit='dhak', open='conch', rh='song'),
    'kashmir':     dict(root=293.66, bpm=(90, 96), scale=MAJ, prog=['I', 'IV', 'I', 'V'], lead='santoor', verse='rabab', intro='santoor', answer='bansuri',
                        chords=[('pad', 'ivc'), ('strings', 'c')], bass='pluck', kit='tumbak', open='chime', rh='song'),
    'folk':        dict(root=293.66, bpm=(106, 112), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='bansuri', verse='bansuri', intro='piano', answer='shehnai',
                        chords=[('piano_off', 'c'), ('harmonium', 'v'), ('pad', 'i')], bass='pluck', kit='dholak', open='chime', rh='folk'),
    'bollywood':   dict(root=293.66, bpm=(96, 102), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='bansuri', verse='piano', intro='piano', answer='violin',
                        chords=[('piano_arp', 'vc'), ('strings', 'c'), ('pad', 'i')], bass='808', kit='dholak', open='chime', rh='song'),
    'chinese':     dict(root=293.66, bpm=(104, 112), scale=PENTA, prog=['I', 'vi', 'Vsus', 'I'], lead='dizi', verse='guzheng', intro='guzheng', answer='guzheng',
                        chords=[('guzheng_arp', 'vc'), ('pad', 'ic')], bass='808', kit='chinese', open='gong', rh='song'),
    'japanese':    dict(root=293.66, bpm=(86, 92), scale=YO, prog=['Isus2', 'IV', 'ii', 'Vsus'], home='Isus2', lead='shakuhachi', verse='koto', intro='koto', answer='koto',
                        chords=[('koto_arp', 'vc'), ('pad', 'ic')], bass='808', kit='lofi', open='chime', rh='slow'),
    'arabic':      dict(root=293.66, bpm=(96, 104), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='oud', verse='ney', intro='ney', answer='qanun',
                        chords=[('strings', 'vc'), ('pad', 'i')], bass='808', kit='darbuka', open='chime', rh='song'),
    'mariachi':    dict(root=349.23, bpm=(108, 116), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='trumpet', verse='guitar', intro='guitar', answer='violin',
                        chords=[('guitar_strum', 'vc')], bass='root58', kit='latin', open='chime', rh='folk', thirds=True),
    'italian':     dict(root=329.63, bpm=(104, 110), scale=MAJ, prog=['I', 'vi', 'ii', 'V'], lead='mandolin', verse='accordion', intro='mandolin', answer='violin',
                        chords=[('guitar_strum', 'vc'), ('strings', 'c')], bass='root58', kit='tarantella', open='chime', rh='song'),
    'french':      dict(root=293.66, bpm=(100, 106), scale=MAJ, prog=['I', 'vi', 'ii', 'V'], lead='accordion', verse='accordion', intro='piano', answer='violin',
                        chords=[('oompah', 'vc')], bass='root58', kit='musette', open='chime', rh='song', swing=0.6),
    'tropical':    dict(root=329.63, bpm=(102, 108), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='steel', verse='marimba', intro='marimba', answer='whistle',
                        chords=[('pluck8', 'vc'), ('pad', 'ic')], bass='808', kit='tropical', open='chime', rh='song', pump=0.35),
    'pop':         dict(root=293.66, bpm=(94, 100), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='piano', verse='piano', intro='glock', answer='glock',
                        chords=[('piano_arp', 'vc'), ('strings', 'c'), ('guitar_strum', 'c')], bass='808', kit='pop', open='chime', rh='song'),
    'cinematic':   dict(root=261.63, bpm=(88, 94), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='violin', verse='piano', intro='piano', answer='piano',
                        chords=[('strings', 'vc'), ('piano_arp', 'v'), ('choir', 'c')], bass='808', kit='cinematic', open='chime', rh='slow'),
    'church':      dict(root=349.23, bpm=(84, 90), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='trumpet', verse='organ_lead', intro='organ_lead', answer='glock',
                        chords=[('organ', 'ivc'), ('choir', 'c'), ('strings', 'c')], bass='drone', kit='church', open='bells', rh='slow'),
    'engage-pop':  dict(root=329.63, bpm=(104, 112), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='glock', verse='uke', intro='uke', answer='whistle',
                        chords=[('uke_strum', 'vc'), ('piano_off', 'c')], bass='808', kit='engage', open='ring', rh='song'),
    'dreamy':      dict(root=293.66, bpm=(96, 102), scale=MAJ, prog=['I', 'iii', 'IV', 'V'], lead='pluck', verse='epiano', intro='glock', answer='glock',
                        chords=[('pad', 'ivc'), ('pluck8', 'c'), ('epiano', 'v')], bass='808', kit='engage', open='ring', rh='song', pump=0.3),
    'dance':       dict(root=329.63, bpm=(118, 124), scale=MAJ, prog=['I', 'V', 'IV', 'V'], lead='pluck', verse='pluck', intro='epiano', answer='glock',
                        chords=[('supersaw', 'c'), ('pad', 'iv'), ('pluck8', 'v')], bass='808', kit='dance', open='riser', rh='dance', pump=0.55),
    'bolly-dance': dict(root=293.66, bpm=(114, 120), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='shehnai', verse='pluck', intro='tumbi', answer='pluck',
                        chords=[('supersaw', 'c'), ('harmonium', 'v'), ('pad', 'i')], bass='808', kit='bolly-dance', open='dholroll', rh='dance', pump=0.5),
    'lounge':      dict(root=293.66, bpm=(92, 98), scale=MAJ, prog=['I', 'vi', 'ii', 'V'], lead='sax', verse='epiano', intro='epiano', answer='epiano',
                        chords=[('epiano', 'ivc')], bass='walk', kit='lounge', open='chime', rh='song', swing=0.6, jazz=True),
    'ballad':      dict(root=293.66, bpm=(80, 86), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='piano', verse='guitar', intro='guitar', answer='violin',
                        chords=[('nylon_arp', 'ivc'), ('strings', 'c')], bass='pluck', kit='ballad', open='chime', rh='slow'),
    'grand-ballad': dict(root=277.18, bpm=(82, 88), scale=MAJ, prog=['I', 'V', 'IV', 'I'], lead='violin', verse='piano', intro='harp', answer='piano',
                        chords=[('piano_arp', 'vc'), ('strings', 'c'), ('choir', 'c')], bass='808', kit='ballad', open='bells', rh='slow'),
    # Other categories (2026-12-23), all major and bright.
    'kids':        dict(root=329.63, bpm=(112, 120), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='glock', verse='marimba', intro='glock', answer='whistle',
                        chords=[('uke_strum', 'vc'), ('piano_off', 'c')], bass='pluck', kit='pop', open='chime', rh='folk'),
    'lullaby':     dict(root=349.23, bpm=(90, 98), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='glock', verse='harp', intro='glock', answer='vibes',
                        chords=[('harp_arp', 'vc'), ('pad', 'ic')], bass='pluck', kit='lofi', open='chime', rh='song'),
    'corporate':   dict(root=293.66, bpm=(112, 120), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='piano', verse='pluck', intro='piano', answer='glock',
                        chords=[('piano_off', 'vc'), ('pluck8', 'c'), ('pad', 'i')], bass='808', kit='engage', open='riser', rh='song', pump=0.3),
    'anthem':      dict(root=261.63, bpm=(96, 104), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='trumpet', verse='piano', intro='piano', answer='violin',
                        chords=[('strings', 'vc'), ('choir', 'c'), ('piano_off', 'c')], bass='808', kit='cinematic', open='chime', rh='song'),
    'christmas':   dict(root=349.23, bpm=(108, 116), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='glock', verse='piano', intro='glock', answer='trumpet',
                        chords=[('piano_off', 'vc'), ('strings', 'c')], bass='walk', kit='jingle', open='bells', rh='song', swing=0.55),
    'acoustic':    dict(root=329.63, bpm=(100, 108), scale=MAJ, prog=['I', 'V', 'vi', 'IV'], lead='whistle', verse='guitar', intro='guitar', answer='glock',
                        chords=[('guitar_strum', 'vc'), ('strings', 'c')], bass='pluck', kit='pop', open='chime', rh='song'),
    'disco':       dict(root=329.63, bpm=(116, 122), scale=MAJ, prog=['I', 'IV', 'ii', 'V'], lead='violin', verse='epiano', intro='epiano', answer='trumpet',
                        chords=[('piano_off', 'vc'), ('strings', 'c')], bass='pluck', kit='house', open='riser', rh='dance', pump=0.3),
    'carnival':    dict(root=349.23, bpm=(116, 124), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='trumpet', verse='marimba', intro='marimba', answer='steel',
                        chords=[('guitar_strum', 'vc'), ('pad', 'i')], bass='root58', kit='latin', open='chime', rh='folk'),
    'hora':        dict(root=293.66, bpm=(108, 116), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='violin', verse='accordion', intro='accordion', answer='mandolin',
                        chords=[('oompah', 'vc'), ('strings', 'c')], bass='root58', kit='tarantella', open='chime', rh='folk'),
    'celtic':      dict(root=293.66, bpm=(110, 118), scale=MIXO, prog=['I', 'bVII', 'IV', 'I'], lead='whistle', verse='mandolin', intro='guitar', answer='violin',
                        chords=[('guitar_strum', 'vc')], bass='root58', kit='tarantella', open='chime', rh='folk', swing=0.58),
    'polka':       dict(root=349.23, bpm=(112, 120), scale=MAJ, prog=['I', 'V', 'V', 'I'], lead='accordion', verse='mandolin', intro='accordion', answer='trumpet',
                        chords=[('oompah', 'vc')], bass='root58', kit='tarantella', open='chime', rh='folk'),
    'festive':     dict(root=277.18, bpm=(100, 108), scale=MAJ, prog=['I', 'IV', 'V', 'I'], lead='sitar', verse='santoor', intro='sitar', answer='bansuri',
                        chords=[('harmonium', 'vc'), ('strings', 'c'), ('tanpura', 'i')], bass='808', kit='dholak', open='bells', rh='song'),
}

# Variants (user 2026-12-21: "don't use the same music in all videos"): the
# batch gives each repeat of a style its own --variant, which swaps the lead,
# verse, intro and answer instruments, drum kit, chord pattern and chord order
# (index 0 = the base style). Tempo and key move with the variant too.
def C(*layers): return [tuple(x.split(':')) for x in layers]
ALT = {
    'royal': dict(lead=['shehnai', 'sarangi', 'bansuri', 'santoor', 'sitar', 'voice'], verse=['sitar', 'santoor', 'veena', 'piano', 'harp'],
                  intro=['sitar', 'santoor', 'harp', 'bansuri'], answer=['santoor', 'bansuri', 'sitar', 'violin', 'shehnai'],
                  kit=['tabla', 'royal-march', 'dholak', 'dhol'], prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['I', 'ii', 'V', 'I'], ['I', 'iii', 'IV', 'V']],
                  chords=[C('harmonium:vc', 'strings:c', 'tanpura:i'), C('strings:vc', 'sitar_arp:c', 'tanpura:i'), C('harmonium:vc', 'santoor_arp:c'), C('strings:vc', 'choir:c'), C('harmonium:v', 'strings:c', 'harp_arp:c')]),
    'engage-pop': dict(lead=['glock', 'whistle', 'piano', 'marimba', 'uke', 'pluck', 'violin', 'steel', 'voice'], verse=['uke', 'guitar', 'piano', 'epiano', 'marimba'],
                  intro=['uke', 'glock', 'piano', 'harp'], answer=['whistle', 'glock', 'violin', 'steel', 'piano'], kit=['engage', 'pop', 'tropical', 'lofi', 'halftime'],
                  prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'IV'], ['I', 'iii', 'IV', 'V'], ['IV', 'V', 'I', 'I'], ['I', 'V', 'IV', 'V']],
                  chords=[C('uke_strum:vc', 'piano_off:c'), C('guitar_strum:vc', 'strings:c'), C('piano_arp:vc', 'pluck8:c'), C('uke_strum:v', 'epiano:c'), C('nylon_arp:vc', 'strings:c')]),
    'dance': dict(lead=['pluck', 'glock', 'steel', 'whistle', 'trumpet', 'violin', 'voice', 'marimba'], verse=['pluck', 'epiano', 'piano', 'marimba'],
                  intro=['epiano', 'piano', 'glock', 'pluck'], answer=['glock', 'pluck', 'steel', 'trumpet'], kit=['dance', 'house', 'halftime'],
                  prog=[['I', 'V', 'IV', 'V'], ['I', 'IV', 'V', 'I'], ['IV', 'V', 'I', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'iii', 'IV', 'V']],
                  chords=[C('supersaw:c', 'pad:iv', 'pluck8:v'), C('piano_off:vc', 'pad:i'), C('pluck8:vc', 'supersaw:c'), C('epiano:v', 'supersaw:c'), C('piano_off:c', 'pluck8:v')]),
    'pop': dict(lead=['piano', 'glock', 'violin', 'whistle', 'guitar', 'marimba', 'voice', 'harp'], verse=['piano', 'guitar', 'epiano', 'uke', 'harp'],
                intro=['glock', 'piano', 'harp', 'guitar'], answer=['glock', 'violin', 'piano', 'whistle'], kit=['pop', 'ballad', 'engage', 'lofi', 'halftime'],
                prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I'], ['I', 'iii', 'IV', 'V'], ['I', 'V', 'IV', 'I'], ['IV', 'I', 'V', 'I']],
                chords=[C('piano_arp:vc', 'strings:c', 'guitar_strum:c'), C('nylon_arp:vc', 'strings:c'), C('epiano:vc', 'pad:i'), C('guitar_strum:vc', 'piano_off:c'), C('harp_arp:vc', 'strings:c')]),
    'lounge': dict(lead=['sax', 'epiano', 'trumpet', 'violin', 'piano', 'guitar', 'vibes', 'whistle', 'voice'], verse=['epiano', 'piano', 'vibes', 'guitar'],
                   intro=['epiano', 'piano', 'vibes', 'guitar'], answer=['epiano', 'vibes', 'sax', 'piano'], kit=['lounge', 'bossa', 'musette'],
                   prog=[['I', 'vi', 'ii', 'V'], ['I', 'IV', 'ii', 'V'], ['ii', 'V', 'I', 'I'], ['I', 'iii', 'ii', 'V'], ['I', 'IV', 'I', 'V']],
                   chords=[C('epiano:ivc'), C('piano_arp:vc', 'strings:c'), C('nylon_arp:vc', 'epiano:c'), C('epiano:vc', 'strings:c'), C('nylon_arp:vc')]),
    'grand-ballad': dict(lead=['violin', 'piano', 'trumpet', 'voice', 'cello', 'harp', 'glock', 'sarangi'], verse=['piano', 'harp', 'guitar', 'epiano'],
                   intro=['harp', 'piano', 'glock', 'guitar'], answer=['piano', 'glock', 'violin', 'harp'], kit=['ballad', 'cinematic', 'church', 'lofi'],
                   prog=[['I', 'V', 'IV', 'I'], ['I', 'IV', 'V', 'I'], ['I', 'IV', 'I', 'V'], ['I', 'iii', 'IV', 'V'], ['IV', 'I', 'V', 'I']],
                   chords=[C('piano_arp:vc', 'strings:c', 'choir:c'), C('harp_arp:vc', 'strings:c'), C('strings:vc', 'organ:c'), C('nylon_arp:vc', 'strings:c', 'choir:c'), C('piano_arp:v', 'strings:vc')]),
    'bollywood': dict(lead=['bansuri', 'violin', 'santoor', 'sitar', 'shehnai', 'piano', 'voice', 'sarangi'], verse=['piano', 'guitar', 'sitar', 'santoor', 'harp'],
                   intro=['piano', 'santoor', 'sitar', 'guitar', 'harp'], answer=['violin', 'bansuri', 'santoor', 'shehnai'], kit=['dholak', 'tabla', 'pop', 'dhol', 'halftime'],
                   prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'iii', 'IV', 'V'], ['I', 'IV', 'I', 'V']],
                   chords=[C('piano_arp:vc', 'strings:c', 'pad:i'), C('guitar_strum:vc', 'strings:c'), C('harmonium:vc', 'sitar_arp:c'), C('santoor_arp:vc', 'strings:c'), C('piano_off:c', 'harmonium:v')]),
    'carnatic': dict(lead=['nadaswaram', 'veena', 'bansuri', 'violin', 'voice', 'mandolin'], verse=['veena', 'mandolin', 'harp', 'santoor'],
                   intro=['veena', 'bansuri', 'harp'], answer=['nadaswaram', 'bansuri', 'violin', 'veena'], kit=['thavil', 'mridangam', 'dholak'],
                   prog=[['I', 'vi', 'Vsus', 'I'], ['I', 'Vsus', 'vi', 'I'], ['I', 'Isus2', 'Vsus', 'I'], ['I', 'vi', 'I', 'Vsus']],
                   chords=[C('tanpura:ivc', 'pad:c'), C('tanpura:ivc', 'veena_arp:c'), C('pad:ivc', 'strings:c'), C('tanpura:i', 'harmonium:vc')]),
    'bolly-dance': dict(lead=['shehnai', 'tumbi', 'pluck', 'trumpet', 'bansuri', 'sarangi', 'voice'], verse=['pluck', 'tumbi', 'sitar', 'piano'],
                   intro=['tumbi', 'sitar', 'santoor', 'epiano'], answer=['pluck', 'shehnai', 'glock', 'bansuri'], kit=['bolly-dance', 'dhol', 'house', 'halftime'],
                   prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'V'], ['IV', 'V', 'I', 'I']],
                   chords=[C('supersaw:c', 'harmonium:v', 'pad:i'), C('pluck8:vc', 'harmonium:c'), C('piano_off:vc', 'supersaw:c'), C('supersaw:c', 'sitar_arp:v')]),
    'ballad': dict(lead=['piano', 'guitar', 'violin', 'whistle', 'voice', 'harp', 'cello'], verse=['guitar', 'piano', 'harp', 'epiano'],
                   intro=['guitar', 'piano', 'harp', 'glock'], answer=['violin', 'piano', 'glock', 'whistle'], kit=['ballad', 'lofi', 'lounge'],
                   prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['I', 'iii', 'IV', 'V']],
                   chords=[C('nylon_arp:ivc', 'strings:c'), C('piano_arp:ivc', 'strings:c'), C('harp_arp:vc', 'pad:i'), C('epiano:vc', 'strings:c')]),
    'dreamy': dict(lead=['pluck', 'glock', 'epiano', 'steel', 'voice', 'harp'], verse=['epiano', 'harp', 'pluck', 'marimba'],
                   intro=['glock', 'harp', 'epiano'], answer=['glock', 'pluck', 'harp'], kit=['engage', 'lofi', 'tropical', 'halftime'],
                   prog=[['I', 'iii', 'IV', 'V'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'V', 'IV'], ['IV', 'I', 'V', 'I']],
                   chords=[C('pad:ivc', 'pluck8:c', 'epiano:v'), C('harp_arp:vc', 'pad:ic'), C('pad:ivc', 'piano_arp:c'), C('epiano:vc', 'pad:i')]),
    'cinematic': dict(lead=['violin', 'cello', 'piano', 'voice', 'trumpet'], verse=['piano', 'harp', 'guitar'], intro=['piano', 'harp'],
                   answer=['piano', 'glock', 'violin'], kit=['cinematic', 'ballad', 'halftime'],
                   prog=[['I', 'iii', 'IV', 'V'], ['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I']],
                   chords=[C('strings:vc', 'piano_arp:v', 'choir:c'), C('harp_arp:vc', 'strings:c'), C('piano_arp:vc', 'strings:c', 'choir:c')]),
    'east': dict(lead=['bansuri', 'voice', 'ektara', 'violin'], verse=['ektara', 'harp', 'sitar'], kit=['dhak', 'dholak', 'tabla'],
                 prog=[['I', 'vi', 'Vsus', 'I'], ['I', 'Vsus', 'vi', 'I'], ['I', 'Isus2', 'Vsus', 'I']]),
    'tropical': dict(lead=['steel', 'whistle', 'marimba', 'guitar', 'uke'], verse=['marimba', 'guitar', 'uke'], kit=['tropical', 'house', 'bossa'],
                     prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'IV'], ['IV', 'V', 'I', 'I']],
                     chords=[C('pluck8:vc', 'pad:ic'), C('guitar_strum:vc'), C('uke_strum:vc', 'pad:i')]),
    'bhangra': dict(lead=['tumbi', 'shehnai', 'voice'], verse=['bansuri', 'tumbi', 'sitar'], kit=['dhol', 'bolly-dance'],
                    prog=[['I', 'bVII', 'IV', 'I'], ['I', 'IV', 'bVII', 'I'], ['I', 'bVII', 'I', 'IV']]),
    'garba': dict(lead=['shehnai', 'bansuri', 'harmonium_lead'], kit=['garba', 'dhol'], prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I']]),
    'japanese': dict(lead=['shakuhachi', 'koto', 'voice'], kit=['lofi', 'halftime'], prog=[['Isus2', 'IV', 'ii', 'Vsus'], ['Isus2', 'Vsus', 'IV', 'Isus2']]),
    'arabic': dict(lead=['oud', 'ney', 'violin', 'qanun'], kit=['darbuka', 'tumbak'], prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I']]),
    'folk': dict(lead=['bansuri', 'shehnai', 'voice'], kit=['dholak', 'dhol'], prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I']]),
    'kashmir': dict(lead=['santoor', 'rabab', 'bansuri'], kit=['tumbak', 'tabla'], prog=[['I', 'IV', 'I', 'V'], ['I', 'V', 'IV', 'I']]),
    # 2026-12-23: styles that had one sound only, and the new category styles.
    'church': dict(lead=['trumpet', 'organ_lead', 'violin', 'voice', 'glock', 'cello', 'harp'], verse=['organ_lead', 'piano', 'harp'], kit=['church', 'cinematic', 'ballad', 'jingle'],
                   prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['IV', 'I', 'V', 'I']],
                   chords=[C('organ:ivc', 'choir:c', 'strings:c'), C('strings:vc', 'choir:c'), C('piano_arp:vc', 'organ:c'), C('harp_arp:vc', 'strings:c', 'choir:c')]),
    'chinese': dict(lead=['dizi', 'guzheng', 'voice', 'violin', 'bansuri'], kit=['chinese', 'pop', 'halftime'], prog=[['I', 'vi', 'Vsus', 'I'], ['I', 'Vsus', 'vi', 'I'], ['I', 'Isus2', 'Vsus', 'I']],
                    chords=[C('guzheng_arp:vc', 'pad:ic'), C('guzheng_arp:v', 'strings:c'), C('pad:ivc', 'pluck8:c')]),
    'mariachi': dict(lead=['trumpet', 'violin', 'guitar', 'accordion'], kit=['latin', 'tarantella', 'pop'], prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V']]),
    'italian': dict(lead=['mandolin', 'accordion', 'violin', 'voice'], kit=['tarantella', 'musette', 'bossa'], prog=[['I', 'vi', 'ii', 'V'], ['I', 'IV', 'V', 'I'], ['I', 'iii', 'IV', 'V']]),
    'french': dict(lead=['accordion', 'violin', 'vibes', 'piano', 'whistle'], kit=['musette', 'lounge', 'bossa'], prog=[['I', 'vi', 'ii', 'V'], ['I', 'IV', 'ii', 'V'], ['I', 'IV', 'V', 'I']]),
    'tasha': dict(lead=['shehnai', 'bansuri', 'harmonium_lead', 'voice'], kit=['tasha', 'dhol', 'royal-march'], prog=[['I', 'V', 'IV', 'I'], ['I', 'IV', 'V', 'I'], ['I', 'IV', 'I', 'V']]),
    'kids': dict(lead=['glock', 'whistle', 'marimba', 'uke', 'steel', 'pluck', 'piano', 'trumpet'], verse=['marimba', 'uke', 'piano', 'glock'],
                 intro=['glock', 'uke', 'marimba', 'harp'], answer=['whistle', 'glock', 'marimba', 'steel'], kit=['pop', 'engage', 'tropical', 'tarantella', 'latin'],
                 prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'IV', 'I', 'V'], ['IV', 'V', 'I', 'I'], ['I', 'V', 'IV', 'V']],
                 chords=[C('uke_strum:vc', 'piano_off:c'), C('piano_off:vc', 'pluck8:c'), C('guitar_strum:vc', 'strings:c'), C('pluck8:vc', 'pad:i'), C('oompah:vc')]),
    'lullaby': dict(lead=['glock', 'vibes', 'harp', 'whistle', 'piano', 'marimba', 'uke', 'voice'], verse=['harp', 'piano', 'uke', 'guitar'],
                    intro=['glock', 'harp', 'vibes', 'piano'], answer=['vibes', 'glock', 'harp', 'whistle'], kit=['lofi', 'ballad', 'bossa', 'engage'],
                    prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['I', 'iii', 'IV', 'V'], ['IV', 'I', 'V', 'I']],
                    chords=[C('harp_arp:vc', 'pad:ic'), C('nylon_arp:vc', 'strings:c'), C('piano_arp:vc', 'pad:i'), C('uke_strum:vc', 'strings:c')]),
    'corporate': dict(lead=['piano', 'pluck', 'guitar', 'glock', 'marimba', 'epiano', 'whistle', 'violin'], verse=['pluck', 'piano', 'guitar', 'epiano', 'marimba'],
                      intro=['piano', 'pluck', 'epiano', 'guitar'], answer=['glock', 'pluck', 'piano', 'marimba'], kit=['engage', 'house', 'pop', 'halftime', 'dance'],
                      prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I'], ['IV', 'V', 'I', 'I'], ['I', 'iii', 'IV', 'V'], ['I', 'V', 'IV', 'V']],
                      chords=[C('piano_off:vc', 'pluck8:c', 'pad:i'), C('guitar_strum:vc', 'strings:c'), C('pluck8:vc', 'supersaw:c'), C('piano_arp:vc', 'strings:c'), C('epiano:vc', 'pad:ic')]),
    'anthem': dict(lead=['trumpet', 'violin', 'piano', 'voice', 'cello', 'glock', 'whistle'], verse=['piano', 'harp', 'guitar', 'pluck'],
                   intro=['piano', 'glock', 'harp'], answer=['violin', 'trumpet', 'glock', 'piano'], kit=['cinematic', 'royal-march', 'pop', 'halftime', 'engage'],
                   prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['IV', 'V', 'I', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'iii', 'IV', 'V']],
                   chords=[C('strings:vc', 'choir:c', 'piano_off:c'), C('piano_arp:vc', 'strings:c'), C('strings:vc', 'organ:c'), C('guitar_strum:vc', 'strings:c', 'choir:c'), C('piano_off:vc', 'supersaw:c')]),
    'christmas': dict(lead=['glock', 'trumpet', 'piano', 'violin', 'whistle', 'voice', 'vibes', 'harp'], verse=['piano', 'harp', 'guitar', 'glock'],
                      intro=['glock', 'harp', 'vibes', 'piano'], answer=['trumpet', 'glock', 'violin', 'vibes'], kit=['jingle', 'pop', 'lounge', 'musette', 'engage'],
                      prog=[['I', 'IV', 'V', 'I'], ['I', 'vi', 'ii', 'V'], ['I', 'IV', 'I', 'V'], ['I', 'V', 'IV', 'I'], ['IV', 'V', 'I', 'I']],
                      chords=[C('piano_off:vc', 'strings:c'), C('organ:vc', 'choir:c'), C('guitar_strum:vc', 'strings:c'), C('harp_arp:vc', 'strings:c', 'choir:c'), C('oompah:vc', 'strings:c')]),
    'acoustic': dict(lead=['whistle', 'guitar', 'uke', 'violin', 'mandolin', 'glock', 'voice', 'harp', 'accordion'], verse=['guitar', 'uke', 'mandolin', 'piano'],
                     intro=['guitar', 'uke', 'mandolin', 'harp'], answer=['glock', 'whistle', 'violin', 'mandolin'], kit=['pop', 'engage', 'lofi', 'bossa', 'tarantella'],
                     prog=[['I', 'V', 'vi', 'IV'], ['I', 'IV', 'V', 'I'], ['I', 'IV', 'I', 'V'], ['IV', 'I', 'V', 'I'], ['I', 'V', 'IV', 'I']],
                     chords=[C('guitar_strum:vc', 'strings:c'), C('uke_strum:vc', 'piano_off:c'), C('nylon_arp:vc', 'strings:c'), C('mandolin_arp:vc', 'guitar_strum:c'), C('guitar_strum:vc', 'harmonium:c')]),
    'disco': dict(lead=['violin', 'trumpet', 'epiano', 'sax', 'glock', 'voice', 'pluck', 'whistle'], verse=['epiano', 'piano', 'pluck', 'guitar'],
                  intro=['epiano', 'piano', 'glock'], answer=['trumpet', 'glock', 'violin', 'pluck'], kit=['house', 'dance', 'pop'],
                  prog=[['I', 'IV', 'ii', 'V'], ['I', 'vi', 'ii', 'V'], ['I', 'IV', 'V', 'I'], ['ii', 'V', 'I', 'I'], ['I', 'iii', 'IV', 'V']],
                  chords=[C('piano_off:vc', 'strings:c'), C('guitar_strum:vc', 'strings:c'), C('epiano:vc', 'supersaw:c'), C('pluck8:vc', 'strings:c')]),
    'carnival': dict(lead=['trumpet', 'whistle', 'steel', 'marimba', 'sax', 'accordion'], verse=['marimba', 'guitar', 'uke', 'piano'], kit=['latin', 'tropical', 'house', 'tarantella'],
                     prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'V'], ['IV', 'V', 'I', 'I'], ['I', 'V', 'vi', 'IV']],
                     chords=[C('guitar_strum:vc', 'pad:i'), C('piano_off:vc', 'strings:c'), C('uke_strum:vc', 'pluck8:c')]),
    'hora': dict(lead=['violin', 'accordion', 'whistle', 'mandolin', 'voice', 'trumpet'], verse=['accordion', 'mandolin', 'guitar', 'piano'], kit=['tarantella', 'musette', 'darbuka', 'latin'],
                 prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['IV', 'V', 'I', 'I']],
                 chords=[C('oompah:vc', 'strings:c'), C('guitar_strum:vc', 'strings:c'), C('harmonium:vc', 'mandolin_arp:c')]),
    'celtic': dict(lead=['whistle', 'violin', 'accordion', 'mandolin'], kit=['tarantella', 'pop', 'latin'], prog=[['I', 'bVII', 'IV', 'I'], ['I', 'IV', 'V', 'I'], ['I', 'bVII', 'I', 'V']]),
    'polka': dict(lead=['accordion', 'trumpet', 'whistle', 'violin'], kit=['tarantella', 'musette', 'pop'], prog=[['I', 'V', 'V', 'I'], ['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'I']]),
    'festive': dict(lead=['sitar', 'santoor', 'shehnai', 'bansuri', 'sarangi', 'voice', 'veena', 'harmonium_lead'], verse=['santoor', 'sitar', 'harp', 'piano', 'veena'],
                    intro=['sitar', 'santoor', 'harp', 'bansuri'], answer=['bansuri', 'santoor', 'glock', 'shehnai', 'sitar'], kit=['dholak', 'tabla', 'dhol', 'halftime', 'bolly-dance'],
                    prog=[['I', 'IV', 'V', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'V', 'IV', 'I'], ['I', 'IV', 'I', 'V'], ['I', 'iii', 'IV', 'V']],
                    chords=[C('harmonium:vc', 'strings:c', 'tanpura:i'), C('santoor_arp:vc', 'strings:c'), C('sitar_arp:vc', 'pad:ic'), C('piano_arp:vc', 'strings:c', 'choir:c'), C('harmonium:v', 'supersaw:c')]),
}
def variant(style, v):
    """Style dict for variant v: every option list steps each variant; after a
    full cycle (lcm of the list lengths) each list shifts by a different amount,
    so new combinations keep coming (2026-12-23: 300 videos)."""
    S = dict(STYLES[style]); alt = ALT.get(style, {})
    cyc = 1
    for o in alt.values(): cyc = cyc * len(o) // math.gcd(cyc, len(o))
    for j, (k, o) in enumerate(alt.items()):
        S[k] = o[(v + (v // cyc) * (j + 1)) % len(o)]
    return S


def signature(style, S):
    return '|'.join([style, S['lead'], S['verse'], S['kit'], '-'.join(S['prog']), ','.join(k for k, _ in S['chords'])])


STYLE = args.get('style') or style_for(CARD, CAT)
if 'list' in FLAGS:
    print(STYLE); sys.exit(0)
VAR = int(args.get('variant', 0))
S = variant(STYLE, VAR)
if 'sig' in FLAGS:      # fingerprint for the batch's uniqueness check
    print(signature(STYLE, S)); sys.exit(0)
OUT = argv[0]
DUR = float(args.get('dur', 40))
OPEN = float(args.get('open', 1.8))
SEED = int(args.get('seed') or int(hashlib.md5((CARD + '|' + CAT).encode()).hexdigest()[:8], 16))
rng = np.random.default_rng(SEED)
mrng = np.random.default_rng(SEED + 1)           # melody only, so sounds don't shift it
N = int(DUR * SR) + 2 * SR
L = np.zeros(N); R = np.zeros(N)
VL = np.zeros(N); VR = np.zeros(N)               # reverb send
CL = np.zeros(N); CR = np.zeros(N)               # chords bus (sidechain pump)

lo_b, hi_b = S['bpm']
BPM = float(args.get('bpm') or lo_b + ((SEED + 3 * VAR) % (hi_b - lo_b + 1)))
BEAT = 60.0 / BPM
BAR = 4 * BEAT
KEY = int(args.get('key') or ((SEED // 7) + 2 * VAR) % 5 - 2)  # -2 .. +2 semitones
ROOT = S['root'] * 2 ** (KEY / 12)
SWING = S.get('swing', 0.5)


def hz(semi, octave=0): return ROOT * 2 ** ((semi + 12 * octave) / 12)


def add(sig, start, pan=0.0, gain=1.0, verb=0.25, bus=None):
    i = int(round(start * SR))
    if i >= N or len(sig) == 0 or i + len(sig) <= 0: return
    if i < 0: sig = sig[-i:]; i = 0
    sig = sig[: N - i] * gain
    gl, gr = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    tl, tr = (L, R) if bus is None else bus
    tl[i:i + len(sig)] += sig * gl; tr[i:i + len(sig)] += sig * gr
    if verb:
        VL[i:i + len(sig)] += sig * gl * verb; VR[i:i + len(sig)] += sig * gr * verb


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)


def tt(d): return np.arange(max(1, int(d * SR))) / SR


def norm(x, amp):
    m = np.max(np.abs(x))
    return x * (amp / m) if m > 0 else x


def fade_tail(x, d=0.02):
    k = min(len(x), int(d * SR))
    if k: x[-k:] *= np.linspace(1, 0, k)
    return x


# ------------------------------------------------------------- instruments
WIND = {   # harmonics, vibrato depth / rate, glide, breath, attack, formant band, buzz, octave
    'nadaswaram': dict(h=[1, .95, .85, .7, .55, .45, .35, .28, .2, .15], vib=.012, vr=6.0, glide=.07, br=.03, att=.03, fm=(500, 3600, 1.2), oct=1, orn=True, lp=7000),
    'shehnai':    dict(h=[1, .75, .62, .5, .38, .28, .2, .14, .1], vib=.016, vr=6.4, glide=.09, br=.04, att=.04, fm=(700, 3000, 1.4), oct=1, orn=True, lp=6000),
    'bansuri':    dict(h=[1, .32, .11, .04], vib=.007, vr=5.2, glide=.045, br=.07, att=.04, oct=1, orn=True),
    'dizi':       dict(h=[1, .5, .32, .2, .12, .06], vib=.01, vr=5.6, glide=.05, br=.05, att=.03, buzz=.12, oct=1, orn=False),
    'shakuhachi': dict(h=[1, .22, .07], vib=.011, vr=4.6, glide=.1, br=.17, att=.08, oct=0, orn=False),
    'ney':        dict(h=[1, .25, .1, .04], vib=.008, vr=5.0, glide=.08, br=.2, att=.08, oct=0, orn=False),
    'whistle':    dict(h=[1, .08, .03], vib=.006, vr=6.0, glide=.03, br=.03, att=.02, oct=1),
    'trumpet':    dict(h=[1, .85, .75, .62, .5, .4, .3, .22, .16, .11, .08], vib=.006, vr=5.5, glide=.02, br=.015, att=.035, fm=(900, 2800, .8), oct=0, lp=6500, brass=True),
    'accordion':  dict(h=[1, .6, .5, .42, .33, .26, .2, .14], vib=0, vr=5, glide=0, br=0, att=.03, oct=0, det=.0035, lp=5000),
    'sax':        dict(h=[1, .65, .5, .38, .27, .18, .12, .08], vib=.01, vr=5.0, glide=.04, br=.08, att=.04, fm=(600, 2200, .9), oct=0, lp=5000),
    'violin':     dict(h=[1 / k for k in range(1, 15)], vib=.012, vr=5.6, glide=.05, br=.02, att=.07, fm=(400, 3200, 1.0), oct=1, lp=7000),
    'voice':      dict(h=[1 / k ** 0.8 for k in range(1, 22)], vib=.013, vr=5.4, glide=.07, br=.025, att=.07, fm=(550, 1300, 1.6), oct=0, lp=4200),
    'sarangi':    dict(h=[1 / k for k in range(1, 16)], vib=.02, vr=6.4, glide=.12, br=.03, att=.06, fm=(500, 2600, 1.4), oct=1, orn=True, lp=6000),
    'cello':      dict(h=[1 / k for k in range(1, 15)], vib=.011, vr=5.2, glide=.06, br=.02, att=.09, fm=(250, 1500, 1.0), oct=0, lp=5000),
    'harmonium_lead': dict(h=[1, .5, .45, .3, .28, .2, .16, .1], vib=0, vr=5, glide=0, br=.01, att=.04, oct=0, det=.0025, lp=4000),
    'organ_lead': dict(h=[1, .7, .4, .5, .2, .25, .1], vib=0, vr=6, glide=0, br=0, att=.03, oct=0, lp=6000),
}
PLUCK = {  # brightness, decay, bend (semis, s), vibrato, jawari buzz, octave, tremolo repeats
    'veena':   dict(b=.45, d=.9975, bend=(.6, .06), vib=.006, jaw=.25, oct=0),
    'sitar':   dict(b=.7, d=.9975, bend=(.8, .05), vib=.008, jaw=.5, oct=0),
    'guzheng': dict(b=.6, d=.9972, bend=(.7, .05), vib=.01, jaw=0, oct=0),
    'koto':    dict(b=.5, d=.996, bend=(.5, .04), vib=.006, jaw=0, oct=0),
    'oud':     dict(b=.32, d=.994, bend=(.3, .03), vib=0, jaw=.1, oct=0),
    'qanun':   dict(b=.75, d=.995, oct=1),
    'mandolin': dict(b=.8, d=.993, oct=1, trem=True),
    'santoor': dict(b=.85, d=.9978, oct=1, trem=True, hammer=True),
    'rabab':   dict(b=.4, d=.994, bend=(.4, .04), oct=0, jaw=.15),
    'tumbi':   dict(b=.95, d=.987, oct=1),
    'ektara':  dict(b=.6, d=.991, bend=(1.0, .08), oct=0),
    'guitar':  dict(b=.35, d=.9955, oct=0),
    'uke':     dict(b=.5, d=.991, oct=1),
    'harp':    dict(b=.4, d=.9975, oct=1),
}
MALLET = {  # partial ratio, amplitude, decay seconds
    'marimba': [(1, 1, .45), (3.93, .22, .07), (9.2, .05, .02)],
    'steel':   [(1, 1, .9), (2, .55, .6), (3.01, .3, .35), (4.2, .12, .2)],
    'glock':   [(1, 1, 1.3), (2.76, .35, .4), (5.4, .18, .15)],
    'vibes':   [(1, 1, 1.6), (4, .15, .3), (10, .03, .05)],
}
LEAD_OCT = {'piano': 1, 'epiano': 0, 'glock': 2, 'marimba': 1, 'steel': 1, 'pluck': 1, 'vibes': 1}

_ks_cache = {}


def ks(f, dur, p, amp=0.3):
    """Karplus-Strong string, pitch-corrected, with bend / vibrato / buzz."""
    key = (round(f, 1), round(dur, 2), id(p), int(rng.integers(3)))
    if key in _ks_cache: return _ks_cache[key] * amp
    n = int(dur * SR) + 1
    P = max(4, int(SR / f))
    exc = rng.uniform(-1, 1, P)
    a = 1 - p['b']
    if a > 0: exc = lfilter([1 - a], [1, -a], exc)
    x = np.zeros(int(n * 1.3) + P + 8); x[:P] = exc - exc.mean()
    den = np.zeros(P + 2); den[0] = 1; den[P] = den[P + 1] = -p['d'] * 0.5
    y = lfilter([1.0], den, x)
    t = np.arange(n) / SR
    rate = np.full(n, f * (P + 0.5) / SR)
    if p.get('bend'):
        s, tau = p['bend']; rate *= 2 ** (s * np.exp(-t / tau) / 12)
    if p.get('vib'):
        rate *= 1 + p['vib'] * np.sin(2 * np.pi * 5.0 * t) * np.clip((t - .25) / .3, 0, 1)
    pos = np.cumsum(rate) - rate[0]
    out = np.interp(pos, np.arange(len(y)), y)
    if p.get('jaw'):
        buzz = np.sign(out) * np.abs(out) ** 0.6
        out = out + p['jaw'] * filt(buzz, 'high', 1500)
    out = fade_tail(out * np.minimum(1, t / 0.002), 0.05)
    out = norm(out, 1.0)
    _ks_cache[key] = out
    return out * amp


def mallet(f, dur, kind, amp=0.3):
    t = tt(dur); out = np.zeros_like(t)
    for r_, a, d in MALLET[kind]:
        if f * r_ < 16000: out += a * np.sin(2 * np.pi * f * r_ * t) * np.exp(-t / d)
    return fade_tail(norm(out * np.minimum(1, t / 0.001), amp))


def piano(f, dur=2.5, amp=0.2):
    t = tt(dur); out = np.zeros_like(t)
    for k in range(1, 14):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)
        if fk > 7000: break
        out += (1 / k ** 1.1) * np.sin(2 * np.pi * fk * t) * np.exp(-t * (0.9 + 0.35 * k))
    out += filt(rng.standard_normal(len(t)), 'band', [800, 3000]) * np.exp(-t / 0.01) * 0.15
    return fade_tail(norm(out * np.minimum(1, t / 0.004), amp))


def epiano(f, dur=2.0, amp=0.2):
    t = tt(dur)
    out = np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * f * t) * np.exp(-t / 0.3)) * np.exp(-t / 1.2)
    out += 0.2 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.5)
    out += 0.12 * np.sin(2 * np.pi * f * 14 * t) * np.exp(-t / 0.015)
    out *= 1 + 0.15 * np.sin(2 * np.pi * 4.5 * t)
    return fade_tail(norm(out * np.minimum(1, t / 0.003), amp))


def synth_pluck(f, dur=0.5, amp=0.2):
    t = tt(dur); out = np.zeros_like(t)
    for k in range(1, 24):
        if f * k > 9000: break
        out += np.sin(2 * np.pi * f * k * t) / k * np.exp(-t * (3 + 1.2 * k))
    return fade_tail(norm(out * np.minimum(1, t / 0.002), amp))


def sustain(freqs, dur, kind, amp=0.1):
    """Chords held for dur: pad, strings, harmonium, organ, choir, supersaw."""
    t = tt(dur); out = np.zeros_like(t)
    for f in freqs:
        if kind == 'strings':
            for det in (-.004, 0, .0045):
                ph = 2 * np.pi * f * (1 + det) * t + .004 * np.sin(2 * np.pi * 5.5 * t + det * 900) * 40
                for k in range(1, 16):
                    if f * k > 6000: break
                    out += np.sin(k * ph) / k
        elif kind == 'harmonium':
            for det in (0, .0025):
                for k in range(1, 18):
                    if f * k > 4500: break
                    out += np.sin(2 * np.pi * f * (1 + det) * k * t) * ((1 / k) if k % 2 else (0.45 / k))
        elif kind == 'organ':
            for r_, a in [(.5, .5), (1, 1), (1.5, .55), (2, .5), (3, .3), (4, .22), (6, .1), (8, .08)]:
                out += a * np.sin(2 * np.pi * f * r_ * t)
            out *= 1 + 0.12 * np.sin(2 * np.pi * 6.2 * t)
        elif kind == 'choir':
            ph = 2 * np.pi * f * t + 0.03 * np.sin(2 * np.pi * 5 * t)
            v = sum(np.sin(k * ph) / k for k in range(1, 20) if f * k < 5000)
            out += sum(g * filt(v, 'band', [c * .8, c * 1.25]) for c, g in [(700, 1), (1150, .6), (2600, .25)])
        elif kind == 'supersaw':
            for det in (-.011, -.006, -.002, 0, .002, .006, .011):
                for k in range(1, 12):
                    if f * k > 5000: break
                    out += np.sin(2 * np.pi * f * (1 + det) * k * t + det * 300 * k) / k
        else:  # pad
            for det in (-.006, 0, .0055):
                for k in range(1, 10):
                    if f * k > 3200: break
                    out += np.sin(2 * np.pi * f * (1 + det) * k * t + k * det * 400) / k
    att = {'strings': .35, 'harmonium': .08, 'organ': .05, 'choir': .45, 'supersaw': .005, 'pad': .8}.get(kind, .3)
    a = min(len(t) // 2, int(att * SR)); r = min(len(t) // 2, int(min(.5, dur / 3) * SR))
    env = np.ones(len(t))
    if a: env[:a] = np.linspace(0, 1, a) ** 1.5
    if r: env[-r:] *= np.linspace(1, 0, r)
    lp = {'strings': 4500, 'harmonium': 3500, 'organ': 5000, 'choir': 4000, 'supersaw': 6000, 'pad': 1800}.get(kind, 3000)
    return norm(filt(out, 'low', lp) * env, amp)


def wind(notes, name, amp=0.3):
    """Continuous blown / bowed line. notes = [(hz or None, seconds)]."""
    p = WIND[name]
    total = sum(d for _, d in notes) + 0.9
    n = int(total * SR)
    f = np.zeros(n); env = np.zeros(n); vib = np.zeros(n)
    pos = 0.0; prev = None
    for fr, d in notes:
        i0, i1 = int(pos * SR), int((pos + d) * SR)
        if fr is None or i1 <= i0:
            prev = None; pos += d; continue
        seg = np.full(i1 - i0, fr)
        g = int(min(p['glide'], d * 0.3) * SR)
        if prev and g > 0:
            k = np.linspace(0, 1, g); seg[:g] = prev * (fr / prev) ** (0.5 - 0.5 * np.cos(np.pi * k))
        f[i0:i1] = seg
        e = np.ones(i1 - i0)
        a = min(len(e), int((p['att'] if prev is None else 0.025) * SR))
        if a: e[:a] = np.linspace(0 if prev is None else 0.55, 1, a)
        r = min(len(e) // 3, int(0.04 * SR))
        if r: e[-r:] *= np.linspace(1, 0.75, r)
        env[i0:i1] = e
        if d > 0.32: vib[i0:i1] = np.clip((np.arange(i1 - i0) / SR - 0.18) / 0.35, 0, 1)
        prev = fr; pos += d
    nz = np.nonzero(f)[0]
    if not len(nz): return np.zeros(1)
    idx = np.where(f > 0, np.arange(n), 0); np.maximum.accumulate(idx, out=idx)
    idx[:nz[0]] = nz[0]; f = f[idx]
    w = int(0.02 * SR); env = np.convolve(env, np.ones(w) / w, mode='same')
    t = np.arange(n) / SR
    fv = f * (1 + p['vib'] * vib * np.sin(2 * np.pi * p['vr'] * t))
    tone = np.zeros(n)
    for det in ((-p['det'], p['det']) if p.get('det') else (0,)):
        ph = 2 * np.pi * np.cumsum(fv * (1 + det)) / SR
        for k, a in enumerate(p['h'], 1):
            tone += a * np.sin(k * ph + 0.3 * k) * (f * k < 11000)
    tone /= sum(p['h'])
    if p.get('brass'):    # brighter when louder
        tone = filt(tone, 'low', 2500) + env ** 2 * filt(tone, 'high', 2500)
    if p.get('fm'):
        lo, hi, g = p['fm']; tone = tone + g * filt(tone, 'band', [lo, hi])
    if p.get('buzz'):
        tone += p['buzz'] * filt(rng.standard_normal(n), 'band', [3000, 8000]) * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(fv) / SR)) ** 4
    breath = filt(rng.standard_normal(n), 'band', [1500, 6000]) * p['br']
    out = (tone + breath * (0.6 + 0.4 * env)) * env * (1 + 0.1 * vib * np.sin(2 * np.pi * p['vr'] * t + .5))
    if p.get('lp'): out = filt(out, 'low', p['lp'])
    return norm(out, amp)


# ------------------------------------------------------------------ drums
def noise(d): return rng.standard_normal(max(1, int(d * SR)))


def tone_drop(f0, f1, tau, d, dec):
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t / tau)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec)


def D(name):
    t = None
    if name == 'kick':    x = tone_drop(160, 48, .035, .45, .22) + filt(noise(.45), 'band', [1500, 5000]) * np.exp(-tt(.45) / .004) * .25
    elif name == 'snare': t = tt(.3); x = .6 * np.sin(2 * np.pi * 185 * t) * np.exp(-t / .05) + filt(noise(.3), 'band', [1500, 8000]) * np.exp(-t / .07)
    elif name == 'clap':
        t = tt(.35); nn = filt(noise(.35), 'band', [900, 4500]); e = sum(np.exp(-np.maximum(0, t - d) / .012) * (t >= d) for d in (0, .011, .022)) + .5 * np.exp(-t / .12); x = nn * e
    elif name == 'hat':   x = filt(noise(.07), 'band', [6000, 11000]) * np.exp(-tt(.07) / .018)
    elif name == 'ohat':  x = filt(noise(.3), 'band', [6000, 11000]) * np.exp(-tt(.3) / .09)
    elif name == 'shaker': t = tt(.1); x = filt(noise(.1), 'band', [4000, 9000]) * np.sin(np.pi * t / .1) ** 2
    elif name == 'tamb':  t = tt(.12); x = filt(noise(.12), 'band', [5000, 11000]) * np.exp(-t / .035) * (1 + .6 * np.sin(2 * np.pi * 7400 * t))
    elif name == 'rim':   t = tt(.08); x = np.sin(2 * np.pi * 1700 * t) * np.exp(-t / .012) + filt(noise(.08), 'band', [2000, 6000]) * np.exp(-t / .006)
    elif name == 'block': t = tt(.12); x = np.sin(2 * np.pi * 1150 * t) * np.exp(-t / .025) + .4 * np.sin(2 * np.pi * 2480 * t) * np.exp(-t / .012)
    elif name == 'clave': t = tt(.1); x = np.sin(2 * np.pi * 2500 * t) * np.exp(-t / .02)
    elif name == 'stick': t = tt(.08); x = filt(noise(.08), 'band', [1400, 4000]) * np.exp(-t / .01) + .5 * np.sin(2 * np.pi * 1850 * t) * np.exp(-t / .015)
    elif name == 'dholak_lo': x = tone_drop(hz(-24) * .75, hz(-24), .08, .4, .16) + filt(noise(.4), 'band', [150, 900]) * np.exp(-tt(.4) / .01) * .3
    elif name == 'dholak_hi': t = tt(.25); x = np.sin(2 * np.pi * hz(0) * 1.5 * t) * np.exp(-t / .07) + .5 * np.sin(2 * np.pi * hz(12) * 2 * t) * np.exp(-t / .03) + filt(noise(.25), 'band', [1500, 6000]) * np.exp(-t / .006) * .6
    elif name == 'dhol_lo': x = tone_drop(110, 62, .05, .7, .3) + filt(noise(.7), 'band', [80, 600]) * np.exp(-tt(.7) / .03) * .4
    elif name == 'dhol_hi': t = tt(.15); x = filt(noise(.15), 'band', [1200, 6000]) * np.exp(-t / .02) + .5 * np.sin(2 * np.pi * 620 * t) * np.exp(-t / .03)
    elif name == 'tabla_na':
        t = tt(.6); f = hz(0) * 2; x = sum(a * np.sin(2 * np.pi * f * r_ * t) * np.exp(-t / d) for r_, a, d in [(1, 1, .25), (2, .5, .18), (3, .35, .12), (4, .2, .08)]) + filt(noise(.6), 'band', [2000, 7000]) * np.exp(-t / .004) * .4
    elif name == 'tabla_ge': x = tone_drop(hz(-24) * .8, hz(-24) * 1.1, .12, .6, .25)
    elif name == 'thavil_hi': t = tt(.12); x = filt(noise(.12), 'band', [2000, 7000]) * np.exp(-t / .012) + .6 * np.sin(2 * np.pi * 950 * t) * np.exp(-t / .02)
    elif name == 'thavil_lo': x = tone_drop(140, 85, .03, .45, .2)
    elif name == 'mridangam': t = tt(.35); f = hz(0); x = np.sin(2 * np.pi * f * t) * np.exp(-t / .15) + .6 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / .1)
    elif name == 'nagada': x = tone_drop(90, 42, .08, 1.6, .7) + filt(noise(1.6), 'low', 300) * np.exp(-tt(1.6) / .2) * .5
    elif name == 'doum':  x = tone_drop(130, 85, .04, .45, .2)
    elif name == 'tek':   t = tt(.1); x = filt(noise(.1), 'band', [2500, 8000]) * np.exp(-t / .01) + .5 * np.sin(2 * np.pi * 1450 * t) * np.exp(-t / .02)
    elif name == 'cdrum': x = tone_drop(150, 90, .06, .8, .35) + filt(noise(.8), 'band', [100, 800]) * np.exp(-tt(.8) / .05) * .4
    elif name == 'luo':
        t = tt(1.2); f = 520 * (1 + .25 * (1 - np.exp(-t / .15))); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .5) + .4 * np.sin(2 * np.pi * np.cumsum(f * 2.4) / SR) * np.exp(-t / .3)
    elif name == 'cymbal': t = tt(1.6); x = filt(noise(1.6), 'band', [3000, 12000]) * np.exp(-t / .6)
    elif name == 'taiko': x = tone_drop(95, 55, .05, 1.0, .45) + filt(noise(1.0), 'low', 500) * np.exp(-tt(1.0) / .05) * .6
    elif name == 'dhak_lo': x = tone_drop(120, 70, .05, .6, .25)
    elif name == 'dhak_hi': t = tt(.12); x = filt(noise(.12), 'band', [1500, 5000]) * np.exp(-t / .015)
    elif name == 'kansar': t = tt(.4); x = sum(a * np.sin(2 * np.pi * 2350 * r_ * t) * np.exp(-t / d) for r_, a, d in [(1, 1, .12), (1.47, .6, .08), (2.3, .3, .05)])
    elif name == 'tasha': t = tt(.09); x = filt(noise(.09), 'band', [1800, 9000]) * np.exp(-t / .018) + .4 * np.sin(2 * np.pi * 420 * t) * np.exp(-t / .02)
    elif name == 'timpani': t = tt(1.4); f = hz(-24); x = np.sin(2 * np.pi * f * t) * np.exp(-t / .6) + .4 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t / .4)
    elif name == 'brush': t = tt(.22); x = filt(noise(.22), 'band', [2500, 9000]) * np.sin(np.pi * np.clip(t / .22, 0, 1)) ** 1.5
    elif name == 'ride': t = tt(.6); x = filt(noise(.6), 'band', [5000, 12000]) * np.exp(-t / .25) + .2 * np.sin(2 * np.pi * 5300 * t) * np.exp(-t / .3)
    elif name == 'conga': x = tone_drop(330, 260, .02, .3, .12)
    else: raise KeyError(name)
    return x


VOL = {'kick': .55, 'snare': .32, 'clap': .3, 'hat': .07, 'ohat': .07, 'shaker': .05, 'tamb': .06, 'rim': .14, 'block': .18, 'clave': .15,
       'stick': .2, 'dholak_lo': .45, 'dholak_hi': .28, 'dhol_lo': .5, 'dhol_hi': .26, 'tabla_na': .26, 'tabla_ge': .28, 'thavil_hi': .3,
       'thavil_lo': .45, 'mridangam': .25, 'nagada': .3, 'doum': .5, 'tek': .24, 'cdrum': .55, 'luo': .2, 'cymbal': .1, 'taiko': .55,
       'dhak_lo': .5, 'dhak_hi': .28, 'kansar': .1, 'tasha': .2, 'timpani': .45, 'brush': .06, 'ride': .06, 'conga': .3}
PAN = {'hat': .3, 'ohat': .3, 'shaker': -.35, 'tamb': .45, 'rim': -.2, 'block': .35, 'clave': .3, 'stick': -.3, 'dholak_hi': .2,
       'dhol_hi': .25, 'tabla_na': .15, 'thavil_hi': .2, 'tek': .2, 'luo': -.3, 'cymbal': .2, 'dhak_hi': .25, 'kansar': -.4, 'tasha': .3, 'ride': .35, 'conga': -.3}

# 16 steps per bar: {instrument: (verse steps, chorus steps)}
KITS = {
    'pop':      {'kick': ([0, 8], [0, 6, 8]), 'clap': ([12], [4, 12]), 'hat': ([0, 4, 8, 12], list(range(0, 16, 2))), 'shaker': ([], list(range(16)))},
    'engage':   {'kick': ([0, 8], [0, 7, 8, 10]), 'clap': ([4, 12], [4, 12]), 'hat': (list(range(0, 16, 2)), list(range(0, 16, 2))), 'shaker': ([], list(range(1, 16, 2)))},
    'ballad':   {'kick': ([0], [0, 10]), 'rim': ([12], []), 'snare': ([], [4, 12]), 'hat': ([], list(range(0, 16, 2)))},
    'dance':    {'kick': ([0, 4, 8, 12], [0, 4, 8, 12]), 'clap': ([], [4, 12]), 'ohat': ([2, 6, 10, 14], [2, 6, 10, 14]), 'hat': ([], list(range(16)))},
    'bolly-dance': {'kick': ([0, 4, 8, 12], [0, 4, 8, 12]), 'clap': ([4, 12], [4, 12]), 'dhol_lo': ([], [0, 6, 8, 11, 14]), 'dhol_hi': ([2, 10], [2, 4, 10, 12]), 'ohat': ([], [2, 6, 10, 14])},
    'dholak':   {'dholak_lo': ([0, 8], [0, 6, 8, 14]), 'dholak_hi': ([4, 12], [4, 7, 10, 12, 15]), 'kick': ([0], [0, 8]), 'clap': ([], [4, 12]), 'tamb': ([], list(range(16)))},
    'dhol':     {'dhol_lo': ([0, 8], [0, 6, 8, 11, 14]), 'dhol_hi': ([4, 12], [2, 4, 10, 12]), 'kick': ([0], [0, 8]), 'clap': ([], [4, 12]), 'tamb': ([], list(range(0, 16, 2)))},
    'garba':    {'stick': ([0, 6, 12], [0, 3, 6, 8, 11, 14]), 'dhol_lo': ([0, 8], [0, 6, 8, 14]), 'dhol_hi': ([], [4, 12]), 'kick': ([0], [0, 8]), 'clap': ([], [4, 12]), 'shaker': ([], list(range(16)))},
    'tasha':    {'dhol_lo': ([0, 8], [0, 4, 8, 12]), 'tasha': ([0, 3, 6, 8, 11, 14], list(range(16))), 'kick': ([0], [0, 8]), 'clap': ([], [4, 12])},
    'tabla':    {'tabla_ge': ([0, 8], [0, 2, 8]), 'tabla_na': ([4, 6, 10, 12, 14], [0, 4, 6, 10, 12, 14]), 'kick': ([0], [0, 8]), 'clap': ([], [12]), 'hat': ([], list(range(0, 16, 2)))},
    'thavil':   {'thavil_lo': ([0, 8], [0, 8, 11]), 'thavil_hi': ([4, 12], [0, 3, 6, 10, 12, 14]), 'mridangam': ([2, 6, 10, 14], [2, 6, 10]), 'kick': ([0], [0, 8]), 'kansar': ([], [0, 4, 8, 12])},
    'chinese':  {'cdrum': ([0], [0, 8, 10]), 'block': ([2, 6, 10, 14], [2, 6, 10, 14]), 'kick': ([0, 8], [0, 8]), 'clap': ([], [4, 12]), 'hat': ([], list(range(0, 16, 2)))},
    'lofi':     {'kick': ([0, 10], [0, 7, 10]), 'rim': ([4, 12], [4, 12]), 'shaker': (list(range(0, 16, 2)), list(range(16)))},
    'darbuka':  {'doum': ([0, 8], [0, 8]), 'tek': ([6, 12], [2, 6, 12, 14]), 'tamb': ([], list(range(0, 16, 2))), 'kick': ([0], [0, 8]), 'clap': ([], [4, 12])},
    'dhak':     {'dhak_lo': ([0, 8], [0, 6, 8, 12]), 'dhak_hi': ([4, 12], [3, 4, 10, 12, 14]), 'kansar': (list(range(0, 16, 4)), list(range(0, 16, 2))), 'kick': ([0], [0, 8])},
    'tumbak':   {'doum': ([0, 8], [0, 8, 11]), 'tek': ([4, 12], [4, 6, 12, 14]), 'shaker': ([], list(range(0, 16, 2)))},
    'latin':    {'kick': ([0, 8], [0, 8]), 'clave': ([0, 6, 12], [0, 3, 6, 10, 12]), 'shaker': (list(range(0, 16, 2)), list(range(16))), 'conga': ([], [6, 14]), 'tamb': ([], [4, 12])},
    'tarantella': {'kick': ([0, 8], [0, 4, 8, 12]), 'tamb': (list(range(0, 16, 2)), list(range(16))), 'clap': ([], [4, 12])},
    'musette':  {'kick': ([0, 8], [0, 8]), 'brush': (list(range(0, 16, 2)), list(range(0, 16, 2))), 'rim': ([4, 12], [4, 12])},
    'tropical': {'kick': ([0, 8], [0, 4, 8, 12]), 'rim': ([3, 6, 12], [3, 6, 10, 12]), 'shaker': (list(range(0, 16, 2)), list(range(16))), 'clap': ([], [4, 12])},
    'lounge':   {'kick': ([0], [0, 10]), 'brush': ([4, 12], [4, 12]), 'ride': ([0, 4, 6, 8, 12, 14], [0, 4, 6, 8, 12, 14])},
    'church':   {'timpani': ([], [0])},
    'house':    {'kick': ([0, 4, 8, 12], [0, 4, 8, 12]), 'clap': ([4, 12], [4, 12]), 'shaker': (list(range(16)), list(range(16))), 'ohat': ([], [2, 6, 10, 14])},
    'halftime': {'kick': ([0], [0, 3, 10]), 'clap': ([8], [8]), 'hat': (list(range(0, 16, 2)), list(range(16))), 'rim': ([], [6, 14])},
    'bossa':    {'kick': ([0, 8], [0, 6, 8, 14]), 'rim': ([0, 3, 6, 10, 12], [0, 3, 6, 10, 12]), 'shaker': (list(range(0, 16, 2)), list(range(16)))},
    'mridangam': {'mridangam': ([0, 6, 8, 14], [0, 3, 6, 8, 11, 14]), 'tamb': ([], list(range(0, 16, 2))), 'block': ([4, 12], [4, 12]), 'kick': ([0], [0, 8])},
    'royal-march': {'nagada': ([], [0]), 'dhol_lo': ([0], [0, 8]), 'dhol_hi': ([4, 12], [4, 12, 14]), 'snare': ([], [12, 13, 14, 15]), 'tamb': ([], list(range(0, 16, 2)))},
    'jingle':   {'kick': ([0, 8], [0, 8]), 'snare': ([], [4, 12]), 'tamb': (list(range(0, 16, 2)), list(range(16))), 'block': ([4, 12], [])},   # sleigh-bell shuffle
    'cinematic': {'timpani': ([0], [0, 6, 8]), 'kick': ([], [0, 8]), 'snare': ([], [12]), 'hat': ([], list(range(0, 16, 2)))},
}

_drum_cache = {}


def hit(name, t, amp=1.0, section='c'):
    k = (name, int(rng.integers(4)))
    if k not in _drum_cache: _drum_cache[k] = norm(D(name), 1.0)
    add(_drum_cache[k], t, PAN.get(name, 0), VOL.get(name, .3) * amp, verb=0.08 if name in ('kick', 'dhol_lo', 'nagada', 'taiko') else 0.15)


def step_time(bar_t, s):
    t = bar_t + s * BEAT / 4
    if SWING != 0.5 and s % 4 == 2: t += (SWING - 0.5) * BEAT
    return t


# ---------------------------------------------------------------- melody
SCALE = S['scale']


def deg2semi(d): return SCALE[d % len(SCALE)] + 12 * (d // len(SCALE))


def nearest_chord_deg(d, pcs, lo, hi):
    for o in (0, -1, 1, -2, 2, -3, 3):
        dd = d + o
        if lo <= dd <= hi and deg2semi(dd) % 12 in pcs: return dd
    return max(lo, min(hi, d))


RHYTHMS = {
    'song':  [[1, .5, .5, 1, 1, 1, .5, .5, 2], [.5, .5, .5, .5, 1, 1, .5, .5, 1, 2], [1.5, .5, 1, 1, 1.5, .5, 2],
              [-.5, .5, .5, .5, 1, 1, .5, .5, .5, .5, 2], [.75, .25, .5, .5, 1, 1, 1, 1, 2], [-1, .5, .5, .5, .5, 1, .5, .5, .5, .5, 2]],
    'folk':  [[.5, .5, .5, .5, .5, .5, 1, .5, .5, .5, .5, 2], [.5, .5, 1, .5, .5, 1, .5, .5, .5, .5, 2], [1, .5, .5, .5, .5, 1, .5, .5, 1, 2]],
    'slow':  [[2, 1, 1, 3, 1], [1, 1, 1, 1, 2, -1, 1], [1.5, .5, 2, 1, 1, 2], [-1, 1, 1, 1, 3, 1]],
    'dance': [[.5, -.5, .5, .5, -.5, .5, .5, .5, .5, .5, .5, .5, 1, 1], [.5, .5, .5, .5, .5, .5, 1, .5, .5, .5, .5, 2], [-.5, .5, .5, .5, .5, .5, .5, .5, 1, 1, 2]],
}


def chord_pcs(name): return {c % 12 for c in CH[name][1]}


def phrase(rh, chords, start_beat, d0, lo, hi, end_pcs=None, up=True):
    """Notes [(beat, dur, deg|None)] over 2 bars; chords = list per bar."""
    out = []; p = 0.0; d = d0
    notes = [v for v in rh if v > 0]
    k = 0
    for i, v in enumerate(rh):
        dur = abs(v)
        if v < 0: out.append((start_beat + p, dur, None)); p += dur; continue
        pcs = chord_pcs(chords[min(len(chords) - 1, int(p // 4))])
        if k == 0: d = nearest_chord_deg(d0, pcs, lo, hi)
        else:
            first_half = k < len(notes) / 2
            step = mrng.choice([1, 1, 2, -1, -1, -2, 0, 3], p=[.22, .18, .1, .18, .14, .06, .07, .05])
            if (step > 0) != (up == first_half) and step != 0 and mrng.random() < 0.45: step = -step
            d = max(lo, min(hi, d + step))
            if p % 2 == 0 or dur >= 1: d = nearest_chord_deg(d, pcs, lo, hi)
        if i == len(rh) - 1 and end_pcs is not None:
            d = nearest_chord_deg(d, end_pcs, lo, hi)
        out.append((start_beat + p, dur, d)); p += dur; k += 1
    return out


def shifted(ph, by, chords, start_beat, lo, hi):
    """Same rhythm, sequence up/down by scale steps, strong beats on chord tones."""
    out = []
    for b, dur, d in ph:
        if d is None: out.append((b - ph[0][0] + start_beat, dur, None)); continue
        nb = b - ph[0][0] + start_beat
        dd = max(lo, min(hi, d + by))
        rel = nb - start_beat
        if rel % 2 == 0 or dur >= 1:
            dd = nearest_chord_deg(dd, chord_pcs(chords[min(len(chords) - 1, int(rel // 4))]), lo, hi)
        out.append((nb, dur, dd))
    return out


def render_line(notes, inst, t0, amp, pan=0.0, verb=0.3, octave=None, thirds=False):
    """notes [(beat, dur, deg|None)] from beat 0 at t0 seconds."""
    oc = octave if octave is not None else (WIND.get(inst, {}).get('oct') if inst in WIND else PLUCK.get(inst, {}).get('oct', LEAD_OCT.get(inst, 0)))
    if not notes: return
    if inst in WIND:
        seq = []; cur = notes[0][0]
        if cur > 0: seq.append((None, cur * BEAT))
        for b, dur, d in notes:
            if b > cur + 1e-6: seq.append((None, (b - cur) * BEAT))
            if d is None: seq.append((None, dur * BEAT))
            else:
                semi = deg2semi(d) + 12 * oc
                if WIND[inst].get('orn') and dur >= 1 and mrng.random() < 0.5 and seq and seq[-1][0]:
                    seq.append((hz(deg2semi(d + 1) + 12 * oc), 0.06)); seq.append((hz(semi), dur * BEAT - 0.06))
                else:
                    seq.append((hz(semi), dur * BEAT))
            cur = b + dur
        add(wind(seq, inst, amp), t0, pan, verb=verb)
        if thirds:
            seq2 = [(None if f is None else f * 2 ** (-4 / 12), d) for f, d in seq]
            add(wind(seq2, inst, amp * 0.55), t0, -pan - 0.2, verb=verb)
        return
    for b, dur, d in notes:
        if d is None: continue
        f = hz(deg2semi(d) + 12 * oc); st = t0 + b * BEAT; ln = min(3.0, max(0.6, dur * BEAT + 0.8))
        if inst in PLUCK:
            p = PLUCK[inst]
            if p.get('trem') and dur >= 1:
                k = 0
                while k * BEAT / 4 < dur * BEAT - 0.02:
                    add(ks(f, 0.6, p, amp * (0.85 if k else 1.0)), st + k * BEAT / 4, pan, verb=verb); k += 1
            else:
                add(ks(f, ln, p, amp), st, pan, verb=verb)
                if p.get('hammer'): add(ks(f, ln, p, amp * 0.5), st + 0.035, pan, verb=verb)
        elif inst in MALLET: add(mallet(f, ln, inst, amp), st, pan, verb=verb)
        elif inst == 'piano': add(piano(f, ln + .5, amp), st, pan, verb=verb)
        elif inst == 'epiano': add(epiano(f, ln, amp), st, pan, verb=verb)
        else: add(synth_pluck(f, min(ln, .7), amp), st, pan, verb=verb)


# ------------------------------------------------------------- arrangement
DROP = OPEN + 1.9
nb = max(4, int((DUR - DROP - 1.2) // BAR))
outro = 1
rest = nb - outro
verse = 4 if rest >= 12 else 2
chorus = 8 if rest - verse >= 8 else max(4, (rest - verse) // 2 * 2)
post = max(0, rest - verse - chorus)
prog = S['prog']
bar_chord = lambda b: prog[b % 4]
music_end = DROP + nb * BAR

# melody material (degrees around the tonic: 0 = tonic, len(scale) = octave)
m = len(SCALE)
lo, hi = -2, m + 3
rh_bank = RHYTHMS[S['rh']]
ri = mrng.permutation(len(rh_bank))
rA, rB, rC = rh_bank[ri[0]], rh_bank[ri[1 % len(ri)]], rh_bank[ri[2 % len(ri)]]
tonic = {0}
A = phrase(rA, [prog[0], prog[1]], 0, m + int(mrng.integers(0, 3)), lo + 2, hi, end_pcs=None, up=True)
A2 = shifted(A, int(mrng.choice([1, 2, -1])), [prog[2], prog[3]], 8, lo + 2, hi)
A3 = shifted(A, 0, [prog[0], prog[1]], 16, lo + 2, hi)
Cc = phrase(rC, [prog[2], prog[3]], 24, m + 2, lo + 2, hi, end_pcs=tonic, up=False)
HOOK = A + A2 + A3 + Cc
B = phrase(rB, [prog[0], prog[1]], 0, int(mrng.integers(2, 5)), lo, m + 1, up=True)
B2 = shifted(B, -1, [prog[2], prog[3]], 8, lo, m + 1)

lead, vlead, ilead, ans = S['lead'], S['verse'], S['intro'], S['answer']
LAMP = {'piano': .22, 'epiano': .22, 'glock': .2, 'marimba': .25, 'steel': .24, 'pluck': .2}

# ---- intro: pad / drone + the hook teased + opening sound
pad_ch = [hz(c, -1) for c in CH[prog[0]][1]] + [hz(CH[prog[0]][1][0], 0)]
add(sustain(pad_ch, DROP + 0.4, 'pad', 0.06), 0.0, 0, verb=0.3, bus=(CL, CR))
tease_t = max(0.15, DROP - 2 * BAR) if DROP > 2 * BAR else 0.15
tease = [n for n in A if n[0] < 8 and (n[0] * BEAT + tease_t) < DROP - 0.15]
render_line(tease, ilead, tease_t, LAMP.get(ilead, .2) * 0.8, -0.15, verb=0.45)


def open_sound(kind, t):
    if kind == 'gong':
        x = tt(4); g = sum(a * np.sin(2 * np.pi * f * x) * np.exp(-x / d) for f, a, d in [(110, 1, 2.5), (163, .6, 2), (231, .4, 1.4), (297, .3, 1)])
        add(norm(g * (1 - np.exp(-x / .02)), .35), t, 0, verb=.3)
    elif kind == 'conch':
        x = tt(2.2); f = hz(0, -1) * (1 + .03 * (1 - np.exp(-x / .3)))
        ph = 2 * np.pi * np.cumsum(f) / SR; s = sum(a * np.sin(k * ph) for k, a in enumerate([1, .7, .5, .35, .2], 1))
        env = np.minimum(1, x / .25) * np.exp(-np.maximum(0, x - 1.4) / .3)
        add(norm(s * env + filt(rng.standard_normal(len(x)), 'band', [800, 3000]) * env * .2, .3), t, 0, verb=.35)
    elif kind == 'bells':
        for i, semi in enumerate([12, 7, 4, 0]):
            x = tt(3.5); f = hz(semi); b = sum(a * np.sin(2 * np.pi * f * r_ * x) * np.exp(-x / d) for r_, a, d in [(.5, .5, 2.5), (1, 1, 1.8), (1.2, .4, 1), (1.5, .3, .8), (2, .35, .7), (2.76, .2, .4)])
            add(norm(b, .16), t + i * BEAT / 2, (-.3, .3, -.15, .15)[i], verb=.4)
    elif kind == 'nagada':
        for i in range(6): hit('nagada', t + i * 0.12, 0.35 + 0.1 * i)
        hit('cymbal', t + 0.7, 1.4)
    elif kind == 'dholroll':
        for i in range(8): hit('dhol_hi', t + i * BEAT / 4, 0.5 + 0.06 * i)
        hit('dhol_lo', t + 2 * BEAT, 1.0)
    elif kind == 'riser':
        x = tt(DROP - t); s = filt(rng.standard_normal(len(x)), 'high', 2000) * (x / x[-1]) ** 2
        add(norm(s, .12), t, 0, verb=.2)
    if kind in ('chime', 'ring', 'riser', 'gong', 'conch', 'nagada', 'dholroll'):
        add(mallet(hz(12, 1), 2.5, 'glock', .16), t, .25)
        add(mallet(hz(19, 1), 2.2, 'glock', .09), t + .09, -.25)
    if kind == 'ring':
        for i, semi in enumerate([0, 4, 7, 12]): add(mallet(hz(semi, 2), 1.5, 'glock', .07), t + .25 + i * .06, .3)


open_sound(S['open'], OPEN)
if S['bass'] in ('808', 'drone808'):
    x = tt(1.2); add(norm(filt(rng.standard_normal(len(x)), 'high', 1500) * (x / x[-1]) ** 2, .07), DROP - 1.2, 0, verb=.3)

# ---- bars from the drop
kit = KITS[S['kit']]
sections = ['v'] * verse + ['c'] * chorus + ['p'] * post + ['o']
for bi, sec in enumerate(sections):
    bt = DROP + bi * BAR
    ch = bar_chord(bi) if sec != 'o' else S.get('home', 'I')
    root, tones = CH[ch]
    full = sec in ('c', 'p')
    # chords
    for kind, where in S['chords']:
        on = (sec == 'v' and 'v' in where) or (full and 'c' in where) or (sec == 'o' and ('c' in where or 'v' in where))
        if not on: continue
        fr = [hz(c, -1 if kind in ('pad', 'strings', 'harmonium', 'organ', 'choir', 'supersaw') else 0) for c in tones]
        if kind in ('pad', 'strings', 'harmonium', 'organ', 'choir'):
            add(sustain(fr + [fr[0] * 2], BAR + 0.4, kind, {'pad': .05, 'strings': .07, 'harmonium': .06, 'organ': .07, 'choir': .05}[kind]),
                bt, 0, verb=.35, bus=(CL, CR))
        elif kind == 'supersaw':
            for e in range(8): add(sustain(fr, BEAT / 2 * 0.9, 'supersaw', .05), bt + e * BEAT / 2, 0, verb=.25, bus=(CL, CR))
        elif kind == 'tanpura':
            for e, semi in enumerate([7, 12, 12, 0]):
                add(ks(hz(semi, -1), 2.2, PLUCK['veena'], .06), bt + e * BEAT, (-.4, .4, .2, -.2)[e], verb=.4)
        elif kind == 'piano_off':
            for h in range(4):
                for j, c in enumerate(tones): add(piano(hz(c, 1), .35, .06), step_time(bt, 4 * h + 2) + j * .004, .3, verb=.2, bus=(CL, CR))
        elif kind.endswith('_arp'):
            seq = [tones[0], tones[1], tones[2], tones[0] + 12, tones[2], tones[1]]
            step = 2 if (kind == 'nylon_arp' or not full) else 1
            for s_i, s in enumerate(range(0, 16, step)):
                f = hz(seq[s_i % len(seq)], 0)
                if kind == 'piano_arp': add(piano(f, 1.4, .07), step_time(bt, s), -.25 if s_i % 2 else .25, verb=.3, bus=(CL, CR))
                else: add(ks(f, 1.2, PLUCK['guitar' if kind == 'nylon_arp' else kind[:-4]], .07), step_time(bt, s), -.3 if s_i % 2 else .3, verb=.3, bus=(CL, CR))
        elif kind in ('guitar_strum', 'uke_strum'):
            pat = [(0, 1), (3, .5), (4, -.7), (6, .9), (8, -.6), (10, .8), (11, -.5), (14, .7)]
            p = PLUCK['guitar' if kind == 'guitar_strum' else 'uke']
            strings = sorted([hz(c, -1 if kind == 'guitar_strum' else 0) for c in tones] + [hz(tones[0], 0 if kind == 'guitar_strum' else 1), hz(tones[1], 0 if kind == 'guitar_strum' else 1)])
            for s, a in pat:
                order = strings if a > 0 else strings[::-1]
                for j, f in enumerate(order): add(ks(f, .9, p, .045 * abs(a)), step_time(bt, s) + j * .012, .35, verb=.2, bus=(CL, CR))
        elif kind == 'pluck8':
            for e in range(8): add(synth_pluck(hz(tones[(e * 2) % 3], 0 if e % 2 else 1), .35, .06), step_time(bt, 2 * e), .3 if e % 2 else -.3, verb=.3, bus=(CL, CR))
        elif kind == 'epiano':
            for s, a in ([(0, 1), (6, .7), (10, .8)] if full else [(0, 1), (8, .7)]):
                for j, c in enumerate(tones): add(epiano(hz(c, 0), 1.6, .07 * a), step_time(bt, s) + j * .006, -.2, verb=.3, bus=(CL, CR))
        elif kind == 'oompah':
            for q in (4, 12):
                for c in tones: add(sustain([hz(c, 0)], BEAT * .45, 'harmonium', .05), step_time(bt, q), .2, verb=.2, bus=(CL, CR))
    # bass
    bk = S['bass']; bf = hz(root, -2)
    if bk == '808' or (bk == 'drone808' and full):
        for s, d in ([(0, 6), (10, 6)] if full else [(0, 16)]):
            x = tt(d * BEAT / 4); fr = bf * (1 + .5 * np.exp(-x / .02)); y = np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(fr) / SR)) / np.tanh(2.2)
            add(fade_tail(filt(y, 'low', 900) * np.exp(-x / 0.9) * np.minimum(1, x / .005), .06), step_time(bt, s), 0, .2, verb=0)
    elif bk in ('drone', 'drone808'):
        add(sustain([bf, bf * 2], BAR + .3, 'pad', .07), bt, 0, verb=.1)
    elif bk == 'pluck':
        for e in range(8 if full else 4):
            s = e * (2 if full else 4); f = bf * (2 if (full and e % 2) else 1); x = tt(BEAT * .45)
            y = (np.sin(2 * np.pi * f * x) + .35 * np.sin(4 * np.pi * f * x)) * np.exp(-x / .22)
            add(fade_tail(y), step_time(bt, s), 0, .32, verb=0)
    elif bk == 'root58':
        for s, semi in [(0, root), (8, root + 7)]:
            x = tt(BEAT * 1.6); f = hz(semi, -2); add(fade_tail(np.sin(2 * np.pi * f * x) * np.exp(-x / .5) + .3 * np.sin(4 * np.pi * f * x) * np.exp(-x / .3)), step_time(bt, s), 0, .32, verb=0)
    elif bk == 'walk':
        line = [root, tones[1] if tones[1] - root < 12 else root + 4, root + 7, root + (5 if bi % 2 else 9)]
        for q, semi in enumerate(line):
            x = tt(BEAT * .9); f = hz(semi, -2); add(fade_tail(np.sin(2 * np.pi * f * x) * np.exp(-x / .6) + .25 * np.sin(4 * np.pi * f * x)), step_time(bt, 4 * q), 0, .3, verb=0)
    # drums
    if sec != 'o':
        for name, (vs, cs) in kit.items():
            for s in (cs if full else vs): hit(name, step_time(bt, s), 1.0 if s % 4 == 0 else 0.8)
        # sidechain-ish pump on the chords bus
        if S.get('pump') and full:
            for q in range(4):
                i0 = int(step_time(bt, 4 * q) * SR); n_ = int(BEAT * SR)
                if i0 + n_ < N:
                    env = 1 - S['pump'] * np.exp(-np.arange(n_) / SR / 0.11)
                    CL[i0:i0 + n_] *= env; CR[i0:i0 + n_] *= env
        if bi == verse - 1 or (bi == verse + chorus - 1 and post):          # fill into the next section
            for k in range(4): hit('snare' if 'snare' in kit or 'clap' in kit else list(kit)[0], step_time(bt, 12 + k), 0.4 + 0.15 * k)
        if bi in (verse, verse + chorus) and 'cymbal' not in kit:
            hit('cymbal', bt, 0.8)
        if STYLE == 'chinese' and full and bi % 2 == 0: hit('luo', step_time(bt, 4), 1.0)
        if STYLE == 'royal' and full and (bi - verse) % 4 == 0: hit('nagada', bt, 0.8)
        if STYLE == 'japanese' and (bi - verse) % 4 == 0: hit('taiko', bt, 0.9)
    else:
        hit('cymbal', bt, 0.7)
        if S['open'] == 'bells': open_sound('bells', bt)
        elif S['open'] == 'gong': open_sound('gong', bt)

# ---- melody: verse B B', chorus hook A A' A C, post = hook on the answer instrument
vt = DROP
vlen = verse * 4
verse_line = [n for n in (B + B2) if n[0] < vlen]
if verse == 4: verse_line = B + B2
render_line(verse_line, vlead, vt, LAMP.get(vlead, .22) * 0.9, -0.1, verb=0.3)
ct = DROP + verse * BAR
hook = [n for n in HOOK if n[0] < chorus * 4]
render_line(hook, lead, ct, LAMP.get(lead, .34) * 1.15, 0.05, verb=0.3, thirds=S.get('thirds', False))
if post:
    pt = DROP + (verse + chorus) * BAR
    render_line([n for n in A if n[0] < post * 4], ans, pt, LAMP.get(ans, .22) * 0.9, 0.2, verb=0.35)
ot = DROP + (verse + chorus + post) * BAR
render_line([(0, 4, 0)], lead if lead in WIND else ans, ot, LAMP.get(lead, .25) * 0.8, 0, verb=0.45)

# ---- mix
def ir(dec=0.9, d=2.8):
    x = tt(d); y = rng.standard_normal(len(x)) * np.exp(-x / dec)
    y = filt(y, 'low', 5000, 1); y[:int(0.02 * SR)] = 0
    return y / np.sqrt(np.sum(y ** 2))

L += CL; R += CR
VL += CL * 0.3; VR += CR * 0.3
h = ir(1.1 if STYLE in ('church', 'grand-ballad', 'cinematic', 'japanese') else 0.8)
L = L + 0.5 * fftconvolve(VL, h)[:N]; R = R + 0.5 * fftconvolve(VR, ir())[:N]
n = int(DUR * SR)
L, R = L[:n], R[:n]
for fn in (lambda x: filt(x, 'high', 30), lambda x: filt(x, 'low', 13000, 4)):
    L, R = fn(L), fn(R)
# Keep the low end inside the reference reels (21-56 % of the energy below
# 100 Hz): whatever the lead / kit mix, the sub share is capped at 48 %.
_sos = butter(4, 110, btype='low', fs=SR, output='sos')            # zero-phase split, so x - low is exact
_lo = sosfiltfilt(_sos, L + R); _el = float(np.sum(_lo ** 2)); _et = float(np.sum((L + R) ** 2))
if _et > 0 and _el / _et > 0.48:
    g = np.sqrt(0.48 * (_et - _el) / (0.52 * _el))
    for _ch in (L, R):
        _ch += (g - 1) * sosfiltfilt(_sos, _ch)
fade = np.ones(n)
fo = int(min(3.0, max(1.2, DUR - music_end + 2.0)) * SR)
fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
L *= fade; R *= fade
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L = np.tanh(L / peak * 1.6) * 0.89 / np.tanh(1.6); R = np.tanh(R / peak * 1.6) * 0.89 / np.tanh(1.6)
pcm = (np.stack([L, R], 1) * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
names = ['D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#']
tonic_name = names[int(round(12 * np.log2(ROOT / 293.66))) % 12]
print('wrote', OUT, '|', CARD, '|', STYLE + (' v' + str(VAR) if VAR else ''), '|', tonic_name, 'major', int(BPM), 'bpm | lead', lead, '| verse', verse, 'chorus', chorus, 'post', post, '| seed', SEED)
