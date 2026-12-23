// The first 17 boards adapt the original MIT Open Noillirk sample, lib/game-data.js
// at https://github.com/TaxCollector23/Open-Noillirk/tree/5df9fb229df1020e8d342f6879ce17b6c99f0cb4
// See LICENSE-Open-Noillirk.txt. Rankings are editorial, not scraped crowd data.
(function(){
'use strict';
const boards = [
  {
    id: "lost-at-home",
    text: "Name something people often forget at home",
    cat: "everyday",
    board: [
      ["phone", "mobile", "cell phone"],
      ["keys", "key"],
      ["wallet", "purse"],
      ["lunch", "food"],
      ["umbrella"],
      ["glasses", "sunglasses"],
      ["charger", "phone charger"],
      ["coat", "jacket"],
      ["water bottle", "bottle"],
    ],
  },
  {
    id: "breakfast-food",
    text: "Name a food people eat for breakfast",
    cat: "food-drink",
    board: [
      ["cereal"],
      ["eggs", "egg"],
      ["toast", "bread"],
      ["bacon"],
      ["pancakes", "pancake"],
      ["fruit"],
      ["oatmeal", "porridge"],
      ["yogurt", "yoghurt"],
      ["sausage"],
    ],
  },
  {
    id: "office-building",
    text: "Name something you might find on top of a tall office building",
    cat: "places",
    board: [
      ["antenna", "antennas", "aerial"],
      ["helipad", "helicopter pad"],
      ["satellite dish", "dish"],
      ["roof", "rooftop"],
      ["air conditioning", "ac", "hvac", "air conditioner", "air conditioning unit"],
      ["sign", "logo"],
      ["garden", "rooftop garden"],
      ["water tank", "tank"],
      ["solar panels", "solar panel"],
    ],
  },
  {
    id: "kitchen-install",
    text: "Name something you might ask a professional to install in your kitchen",
    cat: "home",
    board: [
      ["cabinets", "cabinet"],
      ["countertop", "counter", "worktop"],
      ["sink"],
      ["oven", "stove"],
      ["dishwasher"],
      ["lights", "lighting", "light"],
      ["backsplash"],
      ["faucet", "tap"],
      ["island", "kitchen island"],
    ],
  },
  {
    id: "hamburger-extra",
    text: "When ordering a hamburger meal, name something you might ask for extra",
    cat: "food-drink",
    board: [
      ["cheese"],
      ["ketchup"],
      ["pickles", "pickle"],
      ["bacon"],
      ["onions", "onion"],
      ["lettuce"],
      ["sauce"],
      ["fries", "french fries"],
      ["meat", "patty"],
    ],
  },
  {
    id: "hotel-front-desk",
    text: "Name something a hotel guest calls the front desk to ask about",
    cat: "travel",
    board: [
      ["towels", "towel"],
      ["wifi", "wi-fi", "internet", "wifi password", "wi-fi password"],
      ["checkout", "check out", "checkout time", "late checkout"],
      ["room service"],
      ["directions", "how to get there"],
      ["taxi", "cab"],
      ["extra pillows", "pillow", "pillows"],
      ["breakfast"],
      ["key", "room key", "key card", "keycard"],
    ],
  },
  {
    id: "make-a-wish",
    text: "Name something you might do when you make a wish",
    cat: "holidays",
    board: [
      ["blow out candles", "blow candles", "candles"],
      ["close your eyes", "shut your eyes"],
      ["cross your fingers", "cross fingers"],
      ["make a wish"],
      ["throw a coin", "coin", "toss a coin", "throw a coin in a fountain"],
      ["wish on a star", "star"],
      ["pray"],
      ["hold your breath"],
      ["kiss"],
    ],
  },
  {
    id: "christmas-songs",
    text: "Name something you might hear about in a Christmas song",
    cat: "music",
    board: [
      ["dance", "dancing"],
      ["carol", "sing carols", "caroling"],
      ["snow", "snowing"],
      ["kiss under the mistletoe", "mistletoe"],
      ["ride a sleigh", "sleigh"],
      ["go to church", "church"],
      ["bake cookies", "cookies"],
      ["hang stockings", "stockings"],
      ["visit santa", "santa"],
    ],
  },
  {
    id: "type-of-bell",
    text: "Name something with “bell” in its name",
    cat: "everyday",
    board: [
      ["doorbell", "door bell"],
      ["school bell"],
      ["church bell"],
      ["alarm bell"],
      ["cowbell", "cow bell"],
      ["bell pepper", "pepper"],
      ["dinner bell"],
      ["bicycle bell", "bike bell"],
      ["handbell", "hand bell"],
    ],
  },
  {
    id: "librarian",
    text: "Name something you would see a librarian do",
    cat: "school",
    board: [
      ["read", "reading"],
      ["shelve books", "put books away", "organize books"],
      ["check out books", "lend books", "loan books", "check books out"],
      ["whisper", "shush"],
      ["use a computer", "computer"],
      ["help someone", "help people"],
      ["stamp a book", "stamp books"],
      ["answer a question", "answer questions"],
      ["clean"],
    ],
  },
  {
    id: "rainy-day",
    text: "Name something people do on a rainy day",
    cat: "weather",
    board: [
      ["stay inside", "stay home"],
      ["watch tv", "watch television"],
      ["read a book", "read"],
      ["use an umbrella", "umbrella"],
      ["sleep", "take a nap"],
      ["wear a raincoat", "raincoat"],
      ["watch a movie", "movie"],
      ["play games", "game"],
      ["jump in puddles", "puddles"],
    ],
  },
  {
    id: "things-in-pocket",
    text: "Name something people commonly carry in a pocket",
    cat: "everyday",
    board: [
      ["phone", "mobile"],
      ["keys", "key"],
      ["wallet"],
      ["coins", "coin", "money"],
      ["tissues", "tissue"],
      ["pen"],
      ["lip balm", "chapstick"],
      ["receipt", "receipts"],
      ["lighter"],
    ],
  },
  {
    id: "pet-name",
    text: "Name a common name for a pet dog",
    cat: "animals",
    board: [
      ["max"],
      ["bella"],
      ["buddy"],
      ["charlie"],
      ["luna"],
      ["coco"],
      ["bailey"],
      ["rocky"],
      ["daisy"],
    ],
  },
  {
    id: "supermarket",
    text: "Name something people buy at a supermarket every week",
    cat: "shopping",
    board: [
      ["milk"],
      ["bread"],
      ["eggs", "egg"],
      ["fruit"],
      ["vegetables", "vegetable", "veggies"],
      ["meat"],
      ["coffee"],
      ["snacks", "snack"],
      ["toilet paper"],
    ],
  },
  {
    id: "office-desk",
    text: "Name something you might find on an office desk",
    cat: "work",
    board: [
      ["computer", "laptop"],
      ["paper", "papers"],
      ["pen", "pens"],
      ["phone"],
      ["coffee", "coffee mug", "mug"],
      ["keyboard"],
      ["notebook"],
      ["stapler"],
      ["plant"],
    ],
  },
  {
    id: "beach-bag",
    text: "Name something people pack for a day at the beach",
    cat: "travel",
    board: [
      ["towel", "towels"],
      ["sunscreen", "sun cream"],
      ["swimsuit", "swimwear", "bathing suit"],
      ["water", "water bottle"],
      ["sunglasses", "glasses"],
      ["hat"],
      ["food", "snacks"],
      ["umbrella"],
      ["book"],
    ],
  },
  {
    id: "things-that-fly",
    text: "Name something that can fly",
    cat: "animals",
    board: [
      ["bird"],
      ["airplane", "plane"],
      ["insect", "bug"],
      ["butterfly"],
      ["helicopter"],
      ["bee"],
      ["kite"],
      ["balloon"],
      ["bat"],
    ],
  },
];
const cosmic = [
  ['movie-snack','Name a snack people buy at the movies.','Popcorn; Candy; Nachos; Pretzel; Ice cream; Hot dog; Chocolate; Chips; Cookies; Pizza'],
  ['breakfast-drink','Name something people drink with breakfast.','Coffee; Orange juice/OJ; Milk; Tea; Water; Apple juice; Smoothie; Hot chocolate; Grapefruit juice; Protein shake'],
  ['school-recess','Name an activity children play at recess.','Tag; Soccer/football; Basketball; Hide and seek; Jump rope/skipping rope; Kickball; Four square; Hopscotch; Handball; Red rover'],
  ['birthday-food','Name something you eat at a birthday party.','Cake/birthday cake; Pizza; Ice cream; Cupcakes; Chips/crisps; Candy/sweets; Hot dogs; Cookies; Sandwiches; Brownies'],
  ['camping','Name something people pack to go camping.','Tent; Sleeping bag; Flashlight/torch; Water bottle; Food; Matches; First aid kit; Camping stove; Bug spray; Lantern'],
  ['fridge','Name something people keep in their refrigerator.','Milk; Eggs; Cheese; Butter; Leftovers; Yogurt/yoghurt; Juice; Lettuce; Carrots; Ketchup'],
  ['airport','Name a job someone does at an airport.','Pilot; Flight attendant; Security officer/TSA agent; Baggage handler; Air traffic controller; Ticket agent; Customs officer; Aircraft mechanic; Gate agent; Janitor/cleaner'],
  ['soup','Name a type of soup.','Chicken noodle soup/chicken noodle; Tomato soup/tomato; Vegetable soup; Minestrone; Potato soup; Lentil soup; Clam chowder; French onion soup; Miso soup; Gazpacho'],
  ['train-trip','Name something people do to pass the time on a train.','Look out the window; Read/read a book; Use their phone; Listen to music; Sleep/nap; Talk; Eat a snack; Play a game; Work; Do a crossword'],
  ['school-subject','Name a subject taught in school.','Math/maths/mathematics; English; Science; History; Physical education/PE/gym; Art; Geography; Music; Biology; Computer science'],
  ['rainbow','Name a color in the rainbow.','Red; Blue; Green; Yellow; Orange; Purple/violet; Indigo'],
  ['winter-wear','Name something you put on before going outside in the snow.','Coat/jacket; Gloves/mittens; Boots; Hat/beanie; Scarf; Snow pants; Thick socks; Sweater; Thermal underwear/thermals; Goggles'],
  ['garden','Name something people grow in a vegetable garden.','Tomatoes; Carrots; Lettuce; Cucumbers; Peppers; Potatoes; Peas; Green beans; Zucchini/courgette; Radishes'],
  ['dog-tricks','Name a trick people teach their dogs.','Sit; Shake/paw; Roll over; Stay; Fetch; Play dead; Lie down; Speak; Spin; High five'],
  ['sandwich','Name something people put in a sandwich.','Cheese; Ham; Lettuce; Turkey; Tomato; Peanut butter; Bacon; Tuna; Chicken; Pickles'],
  ['after-school','Name something a student might do right after school.','Go home; Do homework; Get a snack; Play video games; Hang out with friends; Go to sports practice; Take a nap; Watch TV; Walk the dog; Go to a club'],
  ['wedding','Name something guests see at a wedding.','Wedding dress; Wedding cake; Flowers; Rings/wedding rings; Bride; Groom; Photographer; First dance; Bouquet toss; Guest book'],
  ['bedside','Name something people keep beside their bed.','Phone/cell phone; Lamp; Alarm clock; Glass of water; Book; Glasses; Tissues; Charger; Slippers; Remote control'],
  ['popcorn','Name something people put on popcorn.','Butter; Salt; Caramel; Cheese powder/cheddar powder; Sugar; Chocolate; Chili powder; Cinnamon; Nutritional yeast; Truffle oil'],
  ['music-lesson','Name an instrument a child might take lessons for.','Piano; Guitar; Violin; Drums; Flute; Trumpet; Cello; Clarinet; Saxophone; Ukulele'],
  ['pool-bag','Name something you bring to a public swimming pool.','Towel; Swimsuit/bathing suit; Goggles; Sunscreen/sunblock; Flip-flops; Water bottle; Swim cap; Change of clothes; Pool float; Locker lock/padlock'],
  ['pizza-delivery','Name a topping you can order on a pizza.','Pepperoni; Mushrooms; Sausage; Onions; Olives; Bell peppers; Bacon; Pineapple; Ham; Jalapeños'],
  ['campfire','Name a food people cook over a campfire.','Marshmallows; Hot dogs/frankfurters; S’mores; Hamburgers/burgers; Corn on the cob; Potatoes; Bacon; Fish; Sausages; Bannock'],
  ['bicycle','Name a part of a bicycle.','Wheel; Pedal; Handlebar; Seat/saddle; Chain; Brakes; Frame; Tire/tyre; Spoke; Kickstand'],
  ['packed-lunch','Name a food people pack in a school lunch.','Sandwich; Apple; Chips/crisps; Crackers; Yogurt/yoghurt; Granola bar/cereal bar; Grapes; Carrot sticks; Cookies; Cheese stick/string cheese'],
  ['concert','Name something you might see at a concert.','Stage; Crowd/audience; Singer/vocalist; Lights; Speakers; Microphone; Guitar; Drum kit/drums; Merchandise stand/merch booth; Set list'],
  ['laundry','Name something you might find in a laundry room.','Washing machine/washer; Dryer; Detergent/laundry detergent; Hamper/laundry basket; Dryer sheets; Iron; Ironing board; Drying rack; Stain remover; Lint roller'],
  ['kitchen-drawer','Name a utensil you could find in a kitchen drawer.','Spoon; Fork; Knife; Spatula; Whisk; Tongs; Peeler; Can opener/tin opener; Measuring spoons; Ladle'],
  ['movie-snack','Name a snack you can buy at a movie theater.','Popcorn; Candy/sweets; Nachos; Hot dog; Pretzel; Ice cream; Chips/crisps; Cookies; Churros; French fries'],
  ['house-moving','Name a supply you might need when moving house.','Cardboard boxes/boxes; Packing tape; Bubble wrap; Marker; Moving blankets; Hand truck/dolly; Packing paper; Box cutter; Rope; Labels'],
];
for(const [id,text,answers] of cosmic)boards.push({id:'cosmic-'+id,text,cat:'everyday',board:answers.split(';').map(answer=>answer.trim().split('/'))});
const byId=new Map(boards.map(board=>[board.id,board]));
const norm=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/[’']/g,'').replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^(?:a|an|the) /,'');
const singular=key=>key.split(' ').map(word=>word.length>4&&word.endsWith('ies')?word.slice(0,-3)+'y':word.length>3&&/[^sui]s$/.test(word)?word.slice(0,-1):word).join(' ');
function match(board,input){
  const key=norm(input);
  if(!key)return -1;
  const exact=board.board.findIndex(aliases=>aliases.some(alias=>norm(alias)===key));
  if(exact>=0)return exact;
  const simple=singular(key);
  const matches=board.board.flatMap((aliases,i)=>aliases.some(alias=>singular(norm(alias))===simple)?[i]:[]);
  return matches.length===1?matches[0]:-1;
}
// Suggest a spelling only when a single ranked answer is one edit away.
function suggest(board,input){
  const key=norm(input);
  if(key.length<4||key.length>80||/\p{N}/u.test(key))return null;
  function oneEdit(alias){
    if(alias.length<4||Math.abs(key.length-alias.length)>1)return false;
    let i=0;
    while(i<key.length && key[i]===alias[i])i++;
    if(key.length<alias.length)return key.slice(i)===alias.slice(i+1);
    if(key.length>alias.length)return key.slice(i+1)===alias.slice(i);
    if(i===key.length)return false;
    return key.slice(i+1)===alias.slice(i+1)||
      (key[i]===alias[i+1]&&key[i+1]===alias[i]&&key.slice(i+2)===alias.slice(i+2));
  }
  const hits=board.board.filter(aliases=>aliases.some(alias=>oneEdit(norm(alias))));
  return hits.length===1?hits[0][0]:null;
}
function shuffled(values,random=Math.random){
  const result=[...values];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
// Freeze v1 daily IDs and order by keeping the count fixed. Append new boards
// after this pool so older clients and resumed days still agree on the deal.
const dailyV1=boards.slice(0,35);
function daily(day){
  let seed=2166136261;
  for(const c of day)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  return shuffled(dailyV1,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}).slice(0,7);
}
const points=rank=>[100,75,60,45,35,25,20,15,10,5][rank]||0;
window.NoKrillionBank={boards,byId,match,suggest,daily,shuffled,points};
})();
