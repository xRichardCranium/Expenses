// Built-in knowledge of stores and brands. Runs on the phone; no lookup service.
// Add a brand: put its name in the right list. Spacing, capitals, "&" vs "and" and ".com" don't matter.
const MERCHANTS = {
  mortgage: ['rocket mortgage', 'mr cooper', 'wells fargo home', 'chase mortgage', 'pennymac', 'loancare', 'newrez',
    'freedom mortgage', 'shellpoint', 'cenlar', 'dovenmuehle', 'flagstar', 'nationstar', 'guild mortgage', 'quicken loans',
    'united wholesale', 'uwm', 'home point', 'caliber home', 'carrington mortgage', 'lakeview loan', 'roundpoint',
    'hoa', 'homeowners assoc', 'property management', 'apartments', 'rent payment', 'zillow rent', 'avail rent', 'buildium', 'appfolio'],
  utilities: ['duke energy', 'dominion energy', 'georgia power', 'florida power', 'fpl', 'pg&e', 'pge', 'con edison', 'coned',
    'national grid', 'xcel energy', 'aep', 'american electric', 'firstenergy', 'pseg', 'ppl electric', 'comed', 'peco', 'bge',
    'pepco', 'entergy', 'southern california edison', 'sce', 'sdg&e', 'dte energy', 'consumers energy', 'ameren', 'evergy',
    'eversource', 'ugi', 'nicor', 'spire', 'atmos energy', 'centerpoint', 'columbia gas', 'piedmont natural', 'southwest gas',
    'tampa electric', 'teco', 'oncor', 'reliant', 'txu', 'tri county electric', 'electric coop', 'american water', 'aqua america',
    'water dept', 'water utility', 'city of', 'county of', 'waste management', 'republic services', 'rumpke', 'waste connections',
    'comcast', 'xfinity', 'spectrum', 'charter comm', 'cox comm', 'optimum', 'altice', 'frontier', 'centurylink', 'lumen',
    'windstream', 'mediacom', 'wow internet', 'google fiber', 'starlink', 'verizon', 'at&t', 'att', 't-mobile', 'tmobile',
    'sprint', 'us cellular', 'cricket', 'metro by t', 'boost mobile', 'mint mobile', 'visible', 'google fi', 'consumer cellular',
    'directv', 'dish network', 'vivint', 'adt security', 'simplisafe', 'ring protect'],
  groceries: ['kroger', 'safeway', 'whole foods', 'wholefds', 'trader joe', 'aldi', 'publix', 'wegmans', 'h-e-b', 'heb ', 'albertsons',
    'food lion', 'giant eagle', 'giant food', 'stop & shop', 'stop and shop', 'sprouts', 'costco', "sam's club", 'sams club', 'bj\'s wholesale',
    'meijer', 'hy-vee', 'hyvee', 'harris teeter', 'ralphs', 'fred meyer', 'king soopers', 'smiths food', 'fry\'s food', 'vons',
    'jewel osco', 'jewel-osco', 'acme markets', 'shoprite', 'winn-dixie', 'winn dixie', 'ingles', 'piggly wiggly', 'lidl',
    'market basket', 'hannaford', 'shaws', 'price chopper', 'tops market', 'save a lot', 'grocery outlet', 'winco', 'food 4 less',
    'stater bros', 'raleys', 'fresh thyme', 'natural grocers', 'earth fare', 'the fresh market', 'instacart', 'shipt',
    'amazon fresh', 'walmart grocery', 'misfits market', 'imperfect foods', 'thrive market', 'butcher box', 'butcherbox',
    'hellofresh', 'blue apron', 'home chef', 'factor 75', 'factor meals', 'green chef', 'weee', 'h mart', 'hmart', '99 ranch',
    'patel brothers', 'fareway', 'schnucks', 'dierbergs', 'marc\'s', 'giant tiger', 'grocery', 'supermarket', 'food mart', 'farmers market', 'butcher', 'bakery'],
  dining: ['starbucks', 'mcdonald', 'chipotle', 'subway', 'wendy', 'burger king', 'taco bell', 'chick-fil-a', 'chickfila', 'dunkin',
    'panera', 'domino', 'pizza hut', 'papa john', 'little caesars', 'kfc', 'popeyes', 'sonic drive', 'arby', 'jimmy john',
    'jersey mike', 'firehouse subs', 'five guys', 'shake shack', 'in-n-out', 'whataburger', 'culvers', 'culver\'s', 'raising cane',
    'wingstop', 'buffalo wild', 'panda express', 'qdoba', 'moes southwest', 'noodles & co', 'sweetgreen', 'cava', 'potbelly',
    'jasons deli', 'mcalister', 'zaxby', 'bojangles', 'cook out', 'white castle', 'del taco', 'el pollo loco', 'jack in the box',
    'carls jr', 'hardees', 'dairy queen', 'baskin', 'cold stone', 'krispy kreme', 'tim hortons', 'dutch bros', 'peets coffee',
    'caribou coffee', 'scooters coffee', 'blue bottle', 'tropical smoothie', 'smoothie king', 'jamba', 'auntie anne', 'cinnabon',
    'olive garden', 'applebee', 'chili\'s', 'chilis', 'red lobster', 'outback', 'texas roadhouse', 'longhorn steak', 'cracker barrel',
    'ihop', 'denny', 'waffle house', 'first watch', 'cheesecake factory', 'red robin', 'tgi friday', 'bj\'s restaurant', 'ruby tuesday',
    'bob evans', 'p.f. chang', 'pf chang', 'carrabba', 'bonefish', 'maggiano', 'ruth\'s chris', 'ruths chris', 'capital grille',
    'mortons', 'hooters', 'twin peaks', 'yard house', 'bahama breeze', 'golden corral', 'benihana', 'kona grill', 'eddie v',
    'doordash', 'uber eats', 'ubereats', 'grubhub', 'postmates', 'seamless', 'caviar', 'toast tab', 'restaurant', 'grill',
    'cafe', 'coffee', 'bistro', 'diner', 'pizzeria', 'pizza', 'taqueria', 'tacos', 'sushi', 'ramen', 'pho', 'bbq', 'barbecue',
    'steakhouse', 'tavern', 'pub', 'brewpub', 'kitchen', 'eatery', 'cantina', 'deli', 'bagel', 'donut', 'creamery', 'ice cream'],
  fun: ['amc', 'regal cinema', 'cinemark', 'marcus theatre', 'harkins', 'alamo drafthouse', 'fandango', 'atom tickets',
    'ticketmaster', 'live nation', 'stubhub', 'seatgeek', 'vivid seats', 'axs', 'eventbrite', 'dave & buster', 'dave and buster',
    'topgolf', 'main event', 'round1', 'bowlero', 'bowling', 'golf', 'mini golf', 'escape room', 'trampoline', 'sky zone',
    'museum', 'zoo', 'aquarium', 'six flags', 'cedar point', 'disney', 'universal studios', 'kings island', 'busch gardens',
    'seaworld', 'legoland', 'great wolf', 'steam games', 'steampowered', 'playstation', 'xbox', 'nintendo', 'epic games',
    'twitch', 'roblox', 'blizzard', 'riot games', 'gamestop', 'brewery', 'winery', 'distillery', 'taproom', 'bar & grill', 'lounge',
    'nightclub', 'concert', 'theater', 'theatre', 'cinema', 'ballpark', 'stadium', 'arena', 'ski ', 'vail resorts', 'epic pass',
    'golf galaxy', 'bass pro', 'cabela', 'rei ', 'barnes & noble', 'barnes and noble', 'books-a-million', 'half price books', 'kindle'],
  transport: ['shell', 'chevron', 'exxon', 'exxonmobil', 'mobil ', 'bp ', 'bp#', 'sunoco', 'marathon petro', 'valero', 'speedway',
    'wawa', 'sheetz', 'circle k', 'quiktrip', 'qt ', 'racetrac', 'raceway', 'pilot', 'flying j', 'loves travel', 'love\'s ',
    'casey\'s', 'caseys', 'kwik trip', 'kwik star', 'murphy usa', 'murphy express', 'citgo', 'phillips 66', 'conoco', '76 ',
    'arco ', 'costco gas', 'sams fuel', 'kroger fuel', 'meijer gas', 'gulf oil', 'thorntons', 'holiday station', 'getgo',
    'buc-ee', 'bucees', 'maverik', 'stewart\'s shops', 'cumberland farms', 'royal farms', 'uber ', 'lyft ', 'parkmobile',
    'spothero', 'parking', 'park mobile', 'ez pass', 'e-zpass', 'ezpass', 'sunpass', 'fastrak', 'ipass', 'toll', 'turnpike',
    'transit', 'metro card', 'mta ', 'septa', 'bart', 'wmata', 'amtrak', 'greyhound', 'jiffy lube', 'valvoline', 'take 5',
    'firestone', 'goodyear', 'discount tire', 'pep boys', 'autozone', 'advance auto', 'o\'reilly auto', 'oreilly auto', 'napa auto',
    'meineke', 'midas', 'mavis', 'safelite', 'car wash', 'carwash', 'tesla supercharger', 'chargepoint', 'electrify america',
    'evgo', 'dmv', 'bmv', 'motor vehicle', 'fuel', 'gas station'],
  home: ['poly & bark', 'poly and bark', 'polyandbark', 'polybark', 'wayfair', 'west elm', 'pottery barn', 'potterybarn', 'crate & barrel',
    'crate and barrel', 'cb2', 'restoration hardware', 'rh ', 'arhaus', 'article.com', 'article ', 'joybird', 'burrow', 'interior define',
    'castlery', 'albany park', 'floyd home', 'apt2b', 'maiden home', 'sixpenny', 'lulu and georgia', 'lulu & georgia', 'anthropologie home',
    'serena & lily', 'serena and lily', 'ballard designs', 'frontgate', 'grandin road', 'one kings lane', 'perigold', 'joss & main',
    'birch lane', 'allmodern', 'all modern', 'ashley ', 'ashley furniture', 'rooms to go', 'roomstogo', 'la-z-boy', 'lazboy',
    'bob\'s discount', 'bobs discount', 'ethan allen', 'room & board', 'room and board', 'living spaces', 'havertys', 'raymour',
    'value city furniture', 'american signature', 'macys furniture', 'bassett', 'thomasville', 'mathis brothers', 'nebraska furniture',
    'jordans furniture', 'city furniture', 'badcock', 'conns', 'furniture', 'furnishings', 'mattress', 'mattress firm', 'sleep number',
    'tempur', 'casper', 'purple innovation', 'purple.com', 'saatva', 'tuft & needle', 'tuft and needle', 'nectar sleep', 'helix sleep',
    'avocado green', 'leesa', 'brooklinen', 'parachute home', 'boll & branch', 'boll and branch', 'buffy', 'cozy earth', 'ruggable',
    'rugs usa', 'rugsusa', 'loloi', 'ikea', 'homegoods', 'home goods', 'home sense', 'homesense', 'at home', 'kirklands', 'kirkland\'s',
    'pier 1', 'world market', 'cost plus', 'bed bath', 'container store', 'williams sonoma', 'williams-sonoma', 'sur la table',
    'le creuset', 'our place', 'caraway home', 'made in cookware', 'home depot', 'homedepot', 'lowe\'s', 'lowes', 'menards',
    'ace hardware', 'true value', 'do it best', 'harbor freight', 'floor & decor', 'floor and decor', 'lumber liquidators', 'll flooring',
    'sherwin', 'sherwin-williams', 'benjamin moore', 'behr', 'tile shop', 'ferguson', 'build.com', 'lamps plus', 'lumens',
    'pottery', 'home decor', 'decor', 'hardware', 'lumber', 'nursery', 'garden center', 'tractor supply', 'terminix', 'orkin',
    'truegreen', 'trugreen', 'lawn', 'landscap', 'pest control', 'plumbing', 'plumber', 'electrician', 'hvac', 'heating & cooling',
    'roofing', 'handyman', 'angi', 'thumbtack', 'taskrabbit', 'molly maid', 'merry maids', 'cleaning service', 'appliance', 'ajmadison', 'aj madison'],
  shopping: ['amazon', 'amzn', 'target', 'walmart', 'wal-mart', 'best buy', 'bestbuy', 'apple store', 'macy', 'nordstrom',
    'kohl ', 'jcpenney', 'jcp', 'tj maxx', 'tjmaxx', 'marshalls', 'ross stores', 'ross dress', 'burlington', 'old navy', 'gap ',
    'banana republic', 'h&m', 'zara', 'uniqlo', 'forever 21', 'american eagle', 'abercrombie', 'hollister', 'j crew', 'jcrew',
    'lululemon', 'nike', 'adidas', 'under armour', 'foot locker', 'dsw', 'famous footwear', 'shoe carnival', 'skechers', 'dick\'s sporting',
    'dicks sporting', 'academy sports', 'big 5', 'ulta', 'sephora', 'bath & body', 'bath and body', 'victoria\'s secret', 'etsy',
    'ebay', 'temu', 'shein', 'wish.com', 'aliexpress', 'dollar tree', 'dollar general', 'family dollar', 'five below', 'big lots',
    'michaels', 'hobby lobby', 'joann', 'party city', 'staples', 'office depot', 'officemax', 'container', 'qvc', 'hsn',
    'kohls', 'belk', 'dillard', 'saks', 'neiman', 'bloomingdale', 'anthropologie', 'urban outfitters', 'free people', 'madewell',
    'loft ', 'ann taylor', 'talbots', 'chico ', 'express ', 'torrid', 'lane bryant', 'carter ', 'children\'s place', 'gymboree', 'zappos'],
  subscriptions: ['netflix', 'spotify', 'hulu', 'disney plus', 'disneyplus', 'disney+', 'hbo max', 'hbomax', 'max.com', 'paramount+',
    'paramount plus', 'peacock', 'apple.com/bill', 'apple.com', 'itunes', 'icloud', 'youtube premium', 'youtube tv', 'youtubetv',
    'google storage', 'google one', 'google *', 'amazon prime', 'prime video', 'audible', 'kindle unlimited', 'sling tv', 'fubo',
    'philo', 'espn+', 'crunchyroll', 'pandora', 'siriusxm', 'sirius xm', 'tidal', 'deezer', 'patreon', 'substack', 'onlyfans',
    'microsoft 365', 'microsoft*', 'msft', 'office 365', 'adobe', 'dropbox', 'canva', 'notion', 'evernote', '1password', 'lastpass',
    'nordvpn', 'expressvpn', 'norton', 'mcafee', 'chatgpt', 'openai', 'anthropic', 'claude.ai', 'github', 'nytimes', 'ny times',
    'new york times', 'washington post', 'wsj', 'wall street journal', 'the atlantic', 'economist', 'medium.com', 'duolingo',
    'headspace', 'calm.com', 'peloton', 'strava', 'noom', 'weight watchers', 'ww international', 'match.com', 'tinder', 'bumble',
    'hinge', 'linkedin', 'ancestry', '23andme', 'masterclass', 'skillshare', 'coursera', 'xbox game pass', 'playstation plus',
    'nintendo online', 'amazon music', 'apple music', 'apple tv', 'discovery+', 'starz', 'showtime', 'mgm+', 'britbox', 'acorn tv'],
  health: ['cvs', 'walgreens', 'rite aid', 'pharmacy', 'rx ', 'clinic', 'urgent care', 'minuteclinic', 'dental', 'dentist',
    'orthodont', 'doctor', 'physician', 'medical', 'hospital', 'health system', 'healthcare', 'labcorp', 'quest diagnostics',
    'optometr', 'vision', 'eye care', 'lenscrafters', 'warby parker', 'america\'s best', '1-800 contacts', 'chiropract',
    'physical therapy', 'therapy', 'counseling', 'dermatolog', 'pediatric', 'radiology', 'imaging', 'goodrx', 'hims', 'hers',
    'ro.co', 'betterhelp', 'talkspace', 'one medical', 'teladoc', 'mdlive', 'gym', 'fitness', 'planet fitness', 'la fitness',
    'anytime fitness', 'gold\'s gym', 'golds gym', 'crunch fitness', 'orangetheory', 'equinox', 'lifetime fitness', 'life time',
    'ymca', 'f45', 'pure barre', 'club pilates', 'soulcycle', 'yoga'],
  insurance: ['geico', 'state farm', 'allstate', 'progressive', 'liberty mutual', 'usaa', 'nationwide', 'farmers ins', 'travelers',
    'american family', 'erie ins', 'the hartford', 'hartford', 'mercury ins', 'safeco', 'esurance', 'root insurance', 'lemonade',
    'hippo ins', 'metlife', 'prudential', 'northwestern mutual', 'new york life', 'mass mutual', 'massmutual', 'aflac', 'unum',
    'guardian life', 'transamerica', 'lincoln financial', 'blue cross', 'bcbs', 'anthem', 'aetna', 'cigna', 'humana',
    'united health', 'unitedhealthcare', 'kaiser', 'oscar health', 'ambetter', 'molina', 'delta dental', 'vsp', 'insurance', 'insur'],
  pets: ['petco', 'petsmart', 'pet supplies plus', 'chewy', 'barkbox', 'bark box', 'rover.com', 'wag labs', 'banfield', 'vca ',
    'bluepearl', 'veterinar', 'animal hospital', 'pet clinic', 'vet clinic', 'trupanion', 'embrace pet', 'healthy paws', 'pets best',
    'lemonade pet', 'farmer\'s dog', 'farmers dog', 'ollie pet', 'nom nom', 'groomer', 'grooming', 'doggy daycare', 'kennel', 'pet '],
  travel: ['delta air', 'american airlines', 'american air', 'united airlines', 'united air', 'southwest air', 'jetblue', 'alaska air',
    'spirit air', 'frontier air', 'allegiant', 'sun country', 'hawaiian air', 'air canada', 'british airways', 'lufthansa',
    'expedia', 'priceline', 'booking.com', 'hotels.com', 'kayak', 'orbitz', 'travelocity', 'hopper', 'airbnb', 'vrbo',
    'marriott', 'hilton', 'hyatt', 'ihg', 'holiday inn', 'hampton inn', 'courtyard', 'sheraton', 'westin', 'best western',
    'wyndham', 'la quinta', 'motel 6', 'red roof', 'choice hotels', 'comfort inn', 'embassy suites', 'hotel', 'resort', 'inn ',
    'hertz', 'avis ', 'enterprise rent', 'national car', 'budget rent', 'alamo rent', 'sixt ', 'turo ', 'carnival cruise',
    'royal caribbean', 'norwegian cruise', 'princess cruise', 'tsa precheck', 'clear secure', 'airport', 'airline', 'airways'],
  personal: ['great clips', 'supercuts', 'sport clips', 'fantastic sams', 'salon', 'barber', 'barbershop', 'spa ', 'massage envy',
    'hand & stone', 'european wax', 'nail ', 'nails ', 'lash ', 'brow ', 'drybar', 'dry cleaning', 'dry cleaner', 'laundromat',
    'tailor', 'alterations', 'tattoo'],
};

// Words that hint at a category when no brand matches.
const KEYWORD_HINTS = [
  [/\b(electric|energy|power co|natural gas|water|sewer|utility|utilities|internet|wireless|broadband|cable)\b/, 'utilities'],
  [/\b(furniture|furnishings|mattress|sofa|decor|rugs?|lighting|hardware|lumber|flooring|cabinet|appliances?|home improvement)\b/, 'home'],
  [/\b(restaurants?|ristorante|trattoria|osteria|cucina|taverna|grill[e]?|grillhouse|chophouse|steak\w*|cafe|caffe|coffee|espresso|roasters?|bistro|brasserie|diner|luncheonette|pizz\w*|taco\w*|taqueria|burrito\w*|cantina|mexican|tex mex|sushi|hibachi|teriyaki|ramen|noodles?|pho|thai|vietnamese|indian|curry|tandoor\w*|masala|chinese|wok|dumplings?|dim sum|bao|szechuan|sichuan|hunan|korean|kbbq|bibimbap|japanese|izakaya|poke|mediterranean|gyros?|kabob|kebab|shawarma|falafel|hummus|greek|italian|kitchen|bar|pub|tavern|saloon|taproom|tap house|taphouse|alehouse|brewing|brewhouse|beer garden|biergarten|wine bar|cocktail\w*|lounge|bakery|bakehouse|patisserie|pastry|deli|delicatessen|bagels?|bbq|barbecue|smokehouse|eatery|burgers?|wings?|chicken|hot chicken|fried|seafood|oysters?|crab\w*|lobster|fish|chowder|sandwich\w*|subs|hoagies?|cheesesteak\w*|biscuits?|waffles?|pancakes?|crepes?|brunch|breakfast|donuts?|doughnuts?|gelato|ice cream|creamery|frozen yogurt|froyo|custard|boba|bubble tea|tea house|teahouse|juice|smoothies?|acai|bowls|salads?|vegan|food truck|food hall|canteen|commissary|catering|chophouse|supper club|bodega)\b/, 'dining'],
  [/\b(market|grocery|grocer|foods|supermarket)\b/, 'groceries'],
  [/\b(fuel|gas|petro\w*|oil|parking|toll|auto|tire|car wash|transit)\b/, 'transport'],
  [/\b(pharmacy|clinic|medical|dental|health|hospital|doctor|md|dds|vision|fitness|gym)\b/, 'health'],
  [/\b(pet|vet|veterinary|animal)\b/, 'pets'],
  [/\b(hotel|inn|suites|resort|airlines?|air|airways|travel)\b/, 'travel'],
  [/\b(salon|barber|spa|nails?|beauty|cleaners)\b/, 'personal'],
  [/\b(insurance|assurance|mutual)\b/, 'insurance'],
  [/\b(mortgage|loan servicing|hoa|apartments?|rent)\b/, 'mortgage'],
  [/\b(cinema|theat(er|re)|tickets?|games?|bowl\w*|golf|museum|zoo|brewing|brewery|winery)\b/, 'fun'],
  [/\b(subscription|monthly plan|membership)\b/, 'subscriptions'],
];

// Card-reader tags that restaurants use on statements: "TST* MOLLY WOOS", "UEP*...", "OLO*...".
const POS_DINING = /^\s*(tst\s*\*|toast\s*\*|uep\s*\*|olo\s*\*|par\s*\*|spoton\s*\*?|bentobox|chownow|cn\s*\*|dd\s*\*\s*doordash|doordash|grubhub|ubereats|uber\s*eats|slice\s*\*|clover\s*\*\s*(rest|grill|cafe))/i;
const posDining = raw => POS_DINING.test(raw || '');

// "POLY & BARK", "Poly and Bark", "WWW.POLYANDBARK.COM" all become "polyandbark".
const compactName = s => (s || '').toLowerCase()
  .replace(/^(paypal|pp|sq|tst|sp|py|dd|ddbr|in|pos|ach|checkcard|purchase|debit)\s*\*\s*/, '')
  .replace(/&/g, 'and').replace(/\bwww\.|\.com\b|\.net\b|\.co\b/g, '').replace(/[^a-z0-9+]/g, '');

// Precompute: longest brand names first, so "home depot" wins over "home".
const BRAND_INDEX = Object.entries(MERCHANTS)
  .flatMap(([cat, names]) => names.map(n => ({ cat, key: compactName(n), word: n.trim().length <= 4 || /\s$/.test(n) ? n.trim().toLowerCase() : null })))
  .filter(b => b.key.length >= 2)
  .sort((a, b) => b.key.length - a.key.length);

function brandCategory(merchant) {
  const compact = compactName(merchant);
  if (!compact) return null;
  const words = ' ' + (merchant || '').toLowerCase().replace(/[^a-z0-9&'+]+/g, ' ') + ' ';
  for (const b of BRAND_INDEX) {
    if (b.word) { // short names like "bp", "amc", "rh" must be a whole word
      if (words.includes(' ' + b.word + ' ')) return b.cat;
    } else if (compact.includes(b.key)) return b.cat;
  }
  const lower = ' ' + (merchant || '').toLowerCase() + ' ';
  for (const [re, cat] of KEYWORD_HINTS) if (re.test(lower)) return cat;
  return null;
}
