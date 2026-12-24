/* ====================================================================
   js/template-groups.js — themed rows for each event on templates.html

   Wedding shows all its designs in a two-row grid, then its own themed
   rows (Royal & Palace, South Indian, Wedding Rituals...), placed by hand
   below. Every other event gets the same layout: the grid
   first, then its designs again in themed rows that scroll sideways.

   A template goes to the FIRST group whose words match its name or
   keywords; event-specific groups come first, then the shared style
   groups. A group with fewer than MIN designs is folded into "More
   Designs", so no row looks empty.

   IH.templateGroups(category, list) -> [{ label, items }] or null
   ==================================================================== */
(function (window) {
  'use strict';

  var IH = window.IH = window.IH || {};
  var MIN = 3;

  /* Shared style groups, after each event's own groups. */
  var STYLE = [
    ['Painted Backdrops', /\b(backdrop|painted|watercolou?r)\b/],
    ['Traditional & Heritage', /\b(traditional|heritage|indian|mandala|kalash|temple|rangoli|marigold|diyas?|kolam|lotus|paisley|peacock|toran)\b/],
    ['Floral & Botanical', /\b(floral|flowers?|botanical|garden|leaves|leaf|roses?|bloom|vines?|blossom|petals?)\b/],
    ['Modern & Minimal', /\b(modern|minimal|clean|contemporary|bold|geometric|simple|neon)\b/],
    ['Luxury & Gold', /\b(luxury|premium|gold|golden|royal|champagne|elegant|regal|velvet)\b/]
  ];

  var GROUPS = {
    engagement: [
      ['Ring Ceremony', /\b(rings?|diamond|promise|solitaire)\b/],
      ['Roka, Tilak & Traditional', /\b(roka|tilak|sagai|nischitartham|cultural|traditional|indian|mandala)\b/],
      ['Romantic & Evening', /\b(romantic|candlelight|sunset|moonlight|starry|starlit|celestial|evening|dinner|cocktail)\b/],
      ['Garden & Destination', /\b(garden|beach|destination|botanical|floral|resort)\b/],
      ['Intimate & Family', /\b(intimate|family|home)\b/],
      ['Elegant & Classic', /\b(blush|emerald|pearl|vintage|lavender|velvet|sapphire|classic|ivory)\b/]
    ],
    reception: [
      ['Evening & Night', /\b(evening|night|midnight|lights|moon|stars?|ballroom|dinner|cocktails?|after party|dj|candlelight)\b/],
      ['Destination & Outdoor', /\b(beach|resort|tropical|sunset|international|destination|brunch)\b/],
      ['Garden & Floral', /\b(garden|floral|flowers?|roses?|botanical|bloom|leaves)\b/],
      ['Elegant & Classic', /\b(vintage|boho|crystal|pearl|champagne|lavender|noir|soir[ée]e|classic)\b/]
    ],
    birthday: [
      ['Kids', /\b(kids|boys?|girls?|children|toddler|animals|cartoon|dinosaurs?|unicorns?|superhero|jungle|circus|space|pirate)\b/],
      ['Teens & Young Adults', /\b(teen|teens|sweet sixteen|sixteen|young|eighteen|18th|21st)\b/],
      ['Milestone Birthdays', /\b(milestone|first|1st|30th|40th|50th|60th|75th|100th|jubilee|sixty|fifty|forty|thirty)\b/],
      ['For Her', /\b(women|her|ladies|feminine|princess|queen)\b/],
      ['For Him', /\b(men|him|gentleman|gents)\b/]
    ],
    'baby-shower': [
      ['Gender Neutral & Reveal', /\b(neutral|gender|reveal|twins?)\b/],
      ['For a Boy', /\b(boy|prince|blue)\b/],
      ['For a Girl', /\b(girl|princess|pink|blush)\b/],
      ['Moon, Stars & Clouds', /\b(moon|stars?|clouds?|sky)\b/],
      ['Cute & Playful', /\b(cute|animals?|bear|honey|bee|little|duck|elephant)\b/]
    ],
    'naming-ceremony': [
      ['Traditional Namakarana', /\b(traditional|namakarana|naamkaran|kolam|temple|cradle|blessings?|kalash|puja)\b/],
      ['For a Girl', /\b(girl|feminine|princess|pink|blush)\b/],
      ['For a Boy', /\b(boy|prince)\b/],
      ['Moon, Stars & Sky', /\b(moon|stars?|sky|clouds?)\b/],
      ['A Beautiful Name', /\b(name|named|chapter|welcome|crown|blessed|beginning)\b/]
    ],
    'house-warming': [
      ['Griha Pravesh & Traditional', /\b(griha|pravesh|traditional|kalash|puja|toran|door|rangoli|marigold|vastu)\b/],
      ['Modern Homes', /\b(modern|clean|minimal|keys?|nest|contemporary|apartment)\b/]
    ],
    anniversary: [
      ['Milestone Years', /\b(milestone|years|jubilee|silver|golden|pearl|ruby|diamond|fifty|five|ten|twenty|25th|50th|60th)\b/],
      ['Romantic & Love', /\b(romantic|love|hearts?|forever|together|roses?)\b/]
    ],
    graduation: [
      ['Convocation & Academic', /\b(convocation|academic|cap|scroll|degree|honou?rs?|formal|class)\b/],
      ['School & Little Graduates', /\b(kindergarten|preschool|school|kids|little)\b/],
      ['Party & Confetti', /\b(confetti|party|bright|balloons|fun)\b/]
    ],
    retirement: [
      ['Honour & Career', /\b(honou?r|career|years|service|laurel|tribute|felicitation)\b/],
      ['New Journey', /\b(travel|new|journey|beach|leisure|golf|fishing|adventure|harbou?r)\b/],
      ['Parties & Cheers', /\b(cheers|relax|party|brunch|happy|luck|work|goodbye)\b/]
    ],
    farewell: [
      ['Travel & New Journey', /\b(travel|road|plane|journey|new|abroad|map|suitcase)\b/],
      ['Friends & Colleagues', /\b(friends|colleagues?|office|team|toast|coupe|champagne)\b/],
      ['Classmates, Seniors & Teachers', /\b(classmates|seniors?|teachers?|school|college|students?)\b/],
      ['Heartfelt Goodbyes', /\b(until|goodbye|memories|wishing|thank|fond|beautiful|family|evening|planes?)\b/]
    ],
    corporate: [
      ['Conferences & Meetings', /\b(conference|summit|meeting|seminar|workshop|business|board)\b/],
      ['Launches & Openings', /\b(launch|opening|inauguration|unveiling)\b/],
      ['Galas, Awards & Dinners', /\b(gala|dinner|evening|awards?|networking)\b/],
      ['Team Events', /\b(team|offsite|outing|retreat|celebration)\b/]
    ],
    festival: [
      ['Diwali & Festival of Lights', /\b(diwali|deepavali|deepawali|diyas?|lamps?)\b/],
      ['New Year Festivals', /\b(ugadi|gudi|padwa|vishu|puthandu|lunar|nowruz|navroz|rosh|new year|spring festival)\b/],
      ['Christmas', /\b(christmas|merry|xmas|santa|bethlehem|boxing day|candy cane)\b/],
      ['Eid & Ramadan', /\b(eid|ramadan|ramzan|islam|mubarak|crescent|iftar)\b/],
      ['Holi & Spring', /\b(holi|spring|vasant|basant|gulal)\b/],
      ['Navratri, Puja & Sacred Days', /\b(navratri|durga|garba|dandiya|dussehra|vijayadashami|ganesh|ganpati|goddess|puja|janmashtami|krishna|shivratri|shiva|ram navami|rath yatra|akshaya)\b/],
      ['Rakhi, Teej & Karwa Chauth', /\b(raksha|rakhi|teej|karwa|chauth)\b/],
      ['Harvest Festivals', /\b(onam|pongal|sankranti|lohri|harvest|bihu|baisakhi|vaisakhi|thanksgiving|kite)\b/],
      ['Many Faiths', /\b(jewish|hanukkah|easter|guru|sikh|buddha|buddhist|jain|mahavir|vesak|passover|yom kippur|purim|good friday|christian)\b/],
      ['Family & Kids', /\b(kids|baby|first|family|children|grandparents)\b/],
      ['Special Days', /\b(valentine|mother|father|women|friendship|earth|environment|music day|teachers)\b/],
      ['Carnivals & World Holidays', /\b(halloween|carnival|mardi|oktoberfest|patrick|cinco|bastille|canada|australia|independence|hornbill|food festival|summer festival)\b/]
    ],
    'school-events': [
      ['Annual Day & Performances', /\b(annual|performance|stage|function|concert|drama|music|dance)\b/],
      ['Sports Day', /\b(sports?|athletic|race|games|pennants?)\b/],
      ['Awards & Ceremonies', /\b(awards?|ceremony|prize|graduation|investiture)\b/],
      ['Welcome & Meetings', /\b(welcome|orientation|parent|parents|ptm|meet|open)\b/],
      ['Exhibitions & Special Days', /\b(exhibition|science|art|independence|republic|teachers|children|foundation|founders|farewell|crayons|chalkboard)\b/]
    ],
    'college-events': [
      ['Fests & Cultural Nights', /\b(fest|cultural|music|dance|mic|concert|night|notes)\b/],
      ['Freshers & Welcome', /\b(freshers|welcome|orientation)\b/],
      ['Convocation & Awards', /\b(convocation|graduation|awards?|trophy|ceremony|laurel)\b/],
      ['Tech, Seminars & Meets', /\b(tech|hackathon|seminar|symposium|workshop|campus|meet|alumni)\b/]
    ],
    party: [
      ['Night & Disco', /\b(night|disco|dj|club|neon|midnight|glow|music|retro)\b/],
      ['Summer & Outdoor', /\b(summer|pool|beach|bbq|barbecue|garden|outdoor|picnic|tropical)\b/],
      ['Festive & Seasonal', /\b(festive|christmas|new year|halloween|holiday)\b/],
      ['Friends & Fun', /\b(friends|fun|games|costume|theme|karaoke|movie)\b/],
      ['Elegant & Cocktail', /\b(elegant|cocktails?|dinner|soiree|wine|brunch)\b/],
      ['Parties for Every Occasion', /\b(birthday|anniversary|engagement|graduation|welcome|farewell|surprise|family|teen|home|confetti)\b/]
    ],
    'community-events': [
      ['Cultural & Festivals', /\b(cultural|festival|fair|mela|music|heritage)\b/],
      ['Charity & Causes', /\b(charity|cause|fundraiser|donation|drive|blood|volunteer)\b/],
      ['Neighbourhood & Family', /\b(neighbou?rhood|family|picnic|potluck|together|welcome|meet)\b/]
    ]
  };

  /* Wedding: every design placed by hand (slug lists, not word matching),
     in the order the rows and the "Most popular" grid show them. A new
     wedding design not listed here falls back to the style groups. */
  /* Wedding "Most popular" grid opens with these hand-picked standout designs
     (user 2026-12-13: "the best and unique place at starting"); the rest follow the rows. */
  IH.weddingFeatured = 'tamil-thirumanam telugu-pelli midnight-gold-wedding watercolor-blush-wedding saffron-sunrise-wedding ivory-pearl-wedding jasmine-temple-wedding royal-durbar kasavu-gold-border mundavalya-pearls punjabi-phulkari moonlit-florals'.split(' ');
  GROUPS.wedding = [
    ['Royal & Palace', 'royal-durbar jewel-of-jaipur udaipur-romance royal-wedding maharaja-palace imperial-gold regal-maroon palace-colonnade champagne-palace royal-garden-court royal-shehnai banarasi-royale awadhi-nawab golden-celebration pearl-and-champagne'],
    ['South Indian', 'tamil-thirumanam telugu-pelli jasmine-temple-wedding kasavu-gold-border kanchipuram-silk gopuram-vows kalasam-blessing talambralu-pearls tanjore-grandeur chettinad-heritage kerala-mangalyam mysore-madhuve coorg-kodava andhra-kalamkari telangana-bathukamma'],
    ['North, East & West Indian', 'mundavalya-pearls punjabi-phulkari rajasthani-jharokha gujarati-toran goan-azulejo bengali-alpona traditional-wedding haveli-jaali kutch-mirrorwork bandhani-bloom sindhi-ajrak marathi-paithani konkan-coast shankha-pola odia-bahaghara pattachitra-vows assamese-biya gamosa-weave mithila-vivah lucknawi-chikankari kashmiri-chinar kashmir-garden'],
    ['Wedding Rituals', 'sangeet-night baraat-procession saat-phere vidaai-farewell haldi-ceremony haldi-sunshine mehendi-ceremony mehendi-morning sangeet-evening jaimala-exchange wedding-day-mandap'],
    ['Faith & Ceremony', 'anand-karaj nikah-ceremony hindu-vivah christian-wedding anand-karaj-ardas nikah-nama jain-vivah buddhist-union parsi-lagan interfaith-union civil-ceremony'],
    ['Floral & Garden', 'watercolor-blush-wedding peony-bloom-card romance-in-blush moonlit-florals elegant-floral rosewater-romance botanical-press garden-party lotus-garden wildflower-vows watercolor-romance pastel-garden cherry-blossom-love gilded-branch'],
    ['Destination & Nature', 'beachside-bliss goa-sunset-vows mountain-vows destination-voyage tropical-paradise coastal-vows lakefront-love desert-romance european-escape'],
    ['Luxury & Evening', 'midnight-gold-wedding saffron-sunrise-wedding ivory-pearl-wedding black-tie-romance velvet-rouge luxury-editorial cinematic-love-story midnight-elegance luxe-noir deco-gatsby'],
    ['Modern & Minimal', 'modern-love gen-z-bold modern-romance minimal-wedding editorial-ivory modern-monogram quiet-minimal contemporary-arch monogram-seal editorial-grid vintage-letterpress story-card type-only digital-wedding'],
    ['Around the World', 'chinese-double-joy korean-dancheong thai-lai-kranok mexican-papel-picado ghanaian-kente nepali-bihe sri-lankan-poruwa bangladeshi-jamdani pakistani-truck-art japanese-mizuhiki vietnamese-lotus indonesian-batik filipino-sampaguita persian-boteh moroccan-zellige italian-rinascimento french-fleur-de-lis greek-meander spanish-mudejar british-regency brazilian-tropical caribbean-hibiscus nigerian-adire ethiopian-habesha'],
    ['Family & Couples', 'bride-and-groom the-two-of-us our-daughters-wedding our-sons-wedding my-sisters-wedding my-brothers-wedding a-friends-wedding a-family-wedding']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });

  /* Housewarming and Anniversary follow the wedding pattern (user 2026-12-13):
     hand-placed rows, and a "Most popular" grid that opens with the standouts. */
  GROUPS['house-warming'] = [
    ['Griha Pravesh & Traditional', 'golden-toran-griha shubh-griha-pravesh kolam-welcome-housewarming golden-threshold vastu-harmony home-blessing new-home-new-blessings'],
    ['Floral & Watercolour', 'watercolor-home-garden sage-door-housewarming garden-housewarming botanical-welcome watercolor-home blooms-and-bricks our-family-home home-and-heart fresh-beginning new-beginnings'],
    ['Modern & Minimal', 'open-doors modern-nest city-nest nordic-nest our-new-nest a-place-to-call-home keys-to-happiness'],
    ['Luxe & Getaway Homes', 'royal-residence villa-dreams gold-and-ivory champagne-housewarming tropical-hideaway mediterranean-home rustic-farmhouse boho-home new-home-party']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS.anniversary = [
    ['Milestone Jubilees', 'golden-vines-anniversary silver-moonlight-anniversary golden-jubilee silver-jubilee ruby-anniversary pearl-lace-anniversary pearl-anniversary diamond-anniversary emerald-anniversary sapphire-anniversary anniversary-laurel golden-love'],
    ['Romantic & Floral', 'watercolor-roses-anniversary peony-love-anniversary floral-anniversary forever-yours rose-anniversary endless-romance romantic-anniversary still-in-love our-forever vow-renewal eternal-love garden-anniversary celebration-of-love'],
    ['Traditional & Heritage', 'heritage-anniversary cultural-anniversary vintage-anniversary family-anniversary-celebration years-of-love love-through-the-years memories-and-love our-love-story'],
    ['Evening & Luxe', 'royal-anniversary luxury-anniversary classic-anniversary candlelight-anniversary dinner-anniversary evening-anniversary timeless-love ever-after together-forever forever-together modern-anniversary minimal-anniversary']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  /* Graduation + Retirement (2026-12-13, user: same as wedding): hand-ordered rows. */
  GROUPS.graduation = [
    ['Convocation & Honours', 'navy-gold-convocation maroon-scroll-graduation graduation-day cap-and-gown-2026 honors-and-achievement commencement-ceremony honour-roll cap-and-gown academic-achievement class-valedictorian diploma-day university-graduation proud-graduate masters-graduation doctoral-graduation'],
    ['New Chapters', 'watercolor-laurel-graduation future-is-bright bright-future the-next-chapter degree-and-dreams journey-complete new-beginnings-grad'],
    ['School, College & Milestones', 'college-graduation high-school-graduation senior-celebration class-of-2026 walk-the-stage finally-graduated kindergarten-graduation'],
    ['Parties & Celebrations', 'confetti-grad-party graduation-gala graduation-celebration graduation-party cheers-to-the-graduate graduation-brunch graduation-open-house']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS.retirement = [
    ['Honour & Gratitude', 'golden-laurel-retirement vintage-clock-retirement retirement-honour a-lifetime-of-achievement golden-years-2026 with-gratitude years-of-memories golden-years retirement-tribute'],
    ['New Adventures', 'watercolor-sunset-retirement coastal-breeze-retirement safe-harbour the-next-adventure freedom-begins new-chapter-retirement work-ends-life-begins time-to-relax gone-fishing garden-days-ahead'],
    ['Parties & Cheers', 'garden-bloom-retirement cheers-to-retirement happy-retirement retirement-celebration retirement-party farewell-to-work goodbye-and-good-luck retirement-brunch']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  /* Farewell, Corporate, School Events rows (2026-12-15, user: same as wedding). */
  GROUPS.farewell = [
    ['Fond Farewells', 'blossom-goodbye-farewell farewell-evening a-fond-farewell farewell-and-best-wishes goodbye-with-love a-beautiful-goodbye wishing-you-the-best thank-you-for-everything memories-we-keep memories-forever one-chapter-ends goodbye-for-now'],
    ['Journeys & New Chapters', 'watercolor-paper-planes starry-road-farewell bon-voyage safe-travels new-chapter new-journey-begins new-adventures-await see-you-on-the-other-side until-we-meet until-we-meet-again until-our-paths-cross-again cheers-to-new-beginnings moving-abroad happy-trails'],
    ['Colleagues, Friends & School', 'golden-toast-farewell a-toast-to-your-next-adventure send-off goodbye-colleague farewell-to-a-wonderful-leader goodbye-dear-friend friends-forever farewell-dear-family goodbye-teacher farewell-classmates farewell-seniors graduation-goodbye farewell-neighbours']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS.corporate = [
    ['Conferences & Summits', 'watercolor-skyline-corporate emerald-geometric-corporate corporate-event annual-summit business-conference leadership-summit industry-summit annual-general-meeting business-workshop professional-seminar press-conference town-hall-meeting'],
    ['Galas, Dinners & Awards', 'navy-gold-gala-corporate corporate-gala corporate-dinner executive-dinner corporate-awards-night corporate-cocktail-evening year-end-celebration company-anniversary employee-appreciation client-appreciation business-breakfast office-festive-celebration'],
    ['Launches, Openings & Teams', 'product-launch grand-opening office-opening new-branch-opening business-networking partner-meet investor-meet team-offsite corporate-retreat team-celebration company-family-day sales-kick-off']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS['school-events'] = [
    ['Annual Days & Celebrations', 'watercolor-crayons-school school-annual-day school-annual-function school-foundation-day school-founders-day school-cultural-day school-music-concert school-dance-performance school-talent-show'],
    ['Awards, Sports & Exhibitions', 'sports-pennant-school chalkboard-school-event school-sports-day school-prize-distribution school-awards-ceremony school-science-exhibition school-art-exhibition school-graduation-ceremony school-graduation-party school-book-fair school-investiture-ceremony'],
    ['Special Days & Welcomes', 'school-independence-day school-republic-day school-teachers-day school-childrens-day school-orientation-day school-welcome-ceremony school-open-house parent-teacher-meeting school-farewell school-yoga-day']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  /* College Events, Party, Community Events rows (2026-12-17, user: same as wedding). */
  GROUPS['college-events'] = [
    ['Fests & Cultural Nights', 'neon-fest-college college-fest culturals-night grand-college-fest cultural-fest college-tech-fest music-festival college-dance-night talent-show college-fashion-show ethnic-day'],
    ['Freshers & Welcome', 'watercolor-campus-college freshers-party freshers-welcome orientation-day freshers-orientation alumni-meet alumni-reunion'],
    ['Convocation & Awards', 'graduation-ceremony convocation-ceremony college-awards-night college-sports-day inter-college-sports-meet student-achievement-ceremony college-graduation-party'],
    ['Tech, Seminars & Campus Days', 'circuit-tech-college tech-symposium college-annual-day college-farewell-party hackathon science-exhibition college-art-exhibition college-debate-competition quiz-competition seminar guest-lecture workshop career-fair placement-drive college-foundation-day college-club-event startup-pitch-day']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS.party = [
    ['Night & Disco', 'disco-night-party rooftop-night dance-party music-party karaoke-party disco-party retro-bash neon-bash'],
    ['Summer & Outdoor', 'tropical-fiesta-party pool-party garden-fete beach-party bbq-party picnic-party'],
    ['Festive & Seasonal', 'holiday-party christmas-party new-year-party halloween-bash masquerade-party'],
    ['Elegant & Cocktail', 'dinner-party cocktail-party brunch-party tea-party lunch-party dinner-celebration elegant-black-tie-party luxury-celebration'],
    ['Friends & Fun', 'watercolor-confetti-party house-party game-night movie-night birthday-party surprise-party family-party friends-party pajama-party anniversary-party engagement-party graduation-bash welcome-party farewell-party welcome-home-party kids-party teen-party celebration-party']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS['community-events'] = [
    ['Cultural & Festivals', 'marigold-cultural-community community-festival local-cultural-festival community-fair local-food-festival community-sports-day cultural-heritage-celebration'],
    ['Charity & Causes', 'green-earth-community charity-hearts-community charity-fundraiser charity-walk community-clean-up tree-planting-day community-volunteer-day community-awareness-event blood-donation-camp free-health-camp'],
    ['Neighbourhood & Family', 'watercolor-neighbourhood picnic-day-community community-gathering neighborhood-celebration community-picnic neighborhood-bbq family-community-day senior-community-gathering community-appreciation-day residents-association-meet']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  GROUPS.engagement = [
    ['Ring Ceremony & Classic', 'ring-of-promise royal-ring-ceremony classic-engagement luxury-engagement golden-engagement emerald-engagement sapphire-engagement ring-ceremony elegant-ring-ceremony grand-engagement-celebration modern-engagement minimal-engagement'],
    ['Roka, Tilak & Traditional', 'marigold-roka traditional-engagement roka-ceremony tilak-ceremony cultural-engagement heritage-engagement palace-engagement family-engagement'],
    ['Floral & Garden', 'watercolor-promise-engagement lavender-mist-engagement blush-engagement rose-gold-engagement floral-engagement garden-engagement botanical-engagement pearl-engagement intimate-engagement vintage-engagement beach-engagement destination-engagement'],
    ['Evening & Celebration', 'starlit-velvet-engagement emerald-gold-engagement celestial-engagement starry-engagement moonlight-engagement romantic-engagement candlelight-engagement engagement-dinner cocktail-engagement sunset-engagement contemporary-engagement international-engagement intercultural-engagement']
  ].map(function (g) { return [g[0], g[1].split(' ')]; });
  IH.featuredDesigns = {
    wedding: IH.weddingFeatured,
    reception: 'champagne-watercolor-reception noir-gold-reception teal-garden-reception traditional-celebration-reception cultural-heritage-reception palace-courtyard-reception royal-palace-reception grand-luxury-reception lotus-garden-reception resort-reception emerald-garden-reception crystal-reception'.split(' '),
    birthday: 'watercolor-balloons-birthday golden-sparkle-birthday floral-garden-birthday space-adventure-birthday 60th-birthday 80th-birthday kids-birthday princess-birthday space-birthday sweet-16 black-and-gold-birthday golden-birthday'.split(' '),
    'baby-shower': 'watercolor-clouds-shower blush-blooms-shower teddy-garden-shower godh-bharai-blessings royal-heir teddys-welcome welcome-baby cloud-nine luxe-gold'.split(' '),
    'naming-ceremony': 'golden-lotus-naming starry-moon-naming watercolor-cradle-naming mint-leaves-naming naming-ceremony the-naming-celebration paisley-blessing a-name-to-cherish sacred-naming-day'.split(' '),
    festival: 'watercolor-diya-festival watercolor-christmas golden-eid-arch diwali-lights ganpati-bappa holi-rang'.split(' '),
    engagement: 'watercolor-promise-engagement starlit-velvet-engagement emerald-gold-engagement lavender-mist-engagement marigold-roka ring-of-promise traditional-engagement royal-ring-ceremony blush-engagement cultural-engagement celestial-engagement sapphire-engagement'.split(' '),
    'house-warming': 'golden-toran-griha watercolor-home-garden kolam-welcome-housewarming sage-door-housewarming shubh-griha-pravesh open-doors royal-residence garden-housewarming villa-dreams'.split(' '),
    graduation: 'watercolor-laurel-graduation navy-gold-convocation maroon-scroll-graduation confetti-grad-party graduation-day cap-and-gown-2026 honors-and-achievement graduation-gala future-is-bright'.split(' '),
    retirement: 'watercolor-sunset-retirement golden-laurel-retirement vintage-clock-retirement coastal-breeze-retirement garden-bloom-retirement retirement-honour golden-years-2026 a-lifetime-of-achievement safe-harbour'.split(' '),
    farewell: 'watercolor-paper-planes starry-road-farewell blossom-goodbye-farewell golden-toast-farewell farewell-evening a-fond-farewell bon-voyage until-we-meet-again thank-you-for-everything'.split(' '),
    corporate: 'navy-gold-gala-corporate watercolor-skyline-corporate emerald-geometric-corporate corporate-gala product-launch annual-summit corporate-awards-night grand-opening leadership-summit'.split(' '),
    'school-events': 'watercolor-crayons-school chalkboard-school-event sports-pennant-school school-annual-day school-sports-day school-prize-distribution school-cultural-day school-science-exhibition school-graduation-ceremony'.split(' '),
    'college-events': 'neon-fest-college watercolor-campus-college circuit-tech-college college-fest freshers-welcome graduation-ceremony cultural-fest tech-symposium alumni-meet'.split(' '),
    party: 'watercolor-confetti-party disco-night-party tropical-fiesta-party house-party birthday-party pool-party cocktail-party new-year-party masquerade-party'.split(' '),
    'community-events': 'watercolor-neighbourhood green-earth-community marigold-cultural-community charity-hearts-community picnic-day-community cultural-heritage-celebration charity-fundraiser family-community-day community-festival'.split(' '),
    anniversary: 'watercolor-roses-anniversary golden-vines-anniversary silver-moonlight-anniversary peony-love-anniversary pearl-lace-anniversary heritage-anniversary ruby-anniversary golden-jubilee royal-anniversary cultural-anniversary emerald-anniversary floral-anniversary'.split(' ')
  };

  function textOf(t) {
    return (String(t.name || '') + ' ' + String(t.keywords || '')).toLowerCase().replace(/[’']/g, '');
  }

  /* A rule is a word pattern or a hand-ordered list of slugs. */
  function rank(rule, t, text) {
    if (rule instanceof RegExp) return rule.test(text) ? 0 : -1;
    return rule.indexOf(t.slug);
  }

  IH.templateGroups = function (category, list) {
    var own = GROUPS[category];
    if (!own || !list || !list.length) return null;
    var rules = own.concat(STYLE);
    var buckets = rules.map(function (r) { return { label: r[0], items: [] }; });
    var more = { label: 'More Designs', items: [] };
    var rk = {};

    list.forEach(function (t) {
      var text = textOf(t);
      for (var i = 0; i < rules.length; i++) {
        var r = rank(rules[i][1], t, text);
        if (r !== -1) { rk[t.slug] = r; buckets[i].items.push(t); return; }
      }
      more.items.push(t);
    });

    /* Small groups join "More Designs", keeping the list's own order. */
    var out = [];
    buckets.forEach(function (b, i) {
      /* Hand-ordered groups keep their listed order. */
      if (!(rules[i][1] instanceof RegExp)) b.items.sort(function (x, y) { return rk[x.slug] - rk[y.slug]; });
      if (b.items.length >= MIN) out.push(b);
      else more.items = more.items.concat(b.items);
    });
    if (more.items.length) {
      more.items.sort(function (a, b) { return list.indexOf(a) - list.indexOf(b); });
      out.push(more);
    }
    return out;
  };
})(window);
