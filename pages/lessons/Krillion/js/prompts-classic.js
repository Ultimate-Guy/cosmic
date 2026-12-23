// Original practice expansion. The four-letter animals and one-letter-symbol
// elements adapt OpenKrillion's independently assembled MIT sample (see
// LICENSE-OpenKrillion.txt); no official daily prompts or player data are loaded.
(function(){
'use strict';
const rows=[
  ['animals-four','Animals','Name an animal whose common English name has exactly four letters.',
    'lion; bear; wolf; deer; duck; frog|goat; mule; hare|seal; swan; crow; dove; crab; tuna; puma|toad; newt; mink; moth; wasp; slug; tick; ibex|kiwi; oryx; gaur; tahr; rhea; lark; tern; carp; vole; boar; skua|mara'],
  ['element-one','Science','Name a chemical element whose symbol is a single letter.',
    'Hydrogen/H; Carbon/C; Oxygen/O; Nitrogen/N|Sulfur/Sulphur/S; Potassium/K|Fluorine/F; Phosphorus/P; Iodine/I|Boron/B; Uranium/U|Tungsten/W/Wolfram; Vanadium/V|Yttrium/Y'],
  ['flightless','Animals','Name a naturally flightless bird (a species or a group).',
    'ostrich; penguin; emu; kiwi|cassowary; dodo|rhea; kakapo/kākāpō; Galápagos cormorant/flightless cormorant; great auk|takahē/south island takahē; weka; flightless steamer duck; southern brown kiwi/tokoeka|Inaccessible Island rail; Auckland Island teal; Campbell Island teal; kagu/cagou; giant moa|Lord Howe woodhen'],
  ['keyboard','Music','Name a musical instrument played with a keyboard other than a piano.',
    'organ; synthesizer/synth; accordion; harpsichord|pipe organ; electric organ|clavichord; celesta; harmonium; melodica; keytar|spinet; virginal; clavinet; digital sampler; theatre organ|glasschord; calliope; chamber organ; orchestron; mellotron|dulcitone'],
  ['countries-e','Geography','Name a country whose usual English short name ends in the letter E.',
    'France; Greece; Chile|Singapore; Zimbabwe|Belize; Mozambique; Ukraine|Sierra Leone; Cabo Verde/Cape Verde; Timor-Leste|Côte d’Ivoire; Palestine|São Tomé and Príncipe'],
  ['space-craft','Science','Name a spacecraft that has carried astronauts into orbit (a program or a named craft).',
    'Space Shuttle; SpaceX Crew Dragon/Crew Dragon; Apollo|Soyuz; Gemini|Mercury; Vostok; Columbia; Challenger; Discovery|Endeavour; Atlantis; Shenzhou; Voskhod; Boeing Starliner/Starliner|Friendship 7; Aurora 7; Sigma 7; Faith 7; Vostok 1|Voskhod 2'],
  ['capitals-b','Geography','Name a current national capital whose English name starts with B.',
    'Berlin; Brussels; Beijing; Bangkok|Buenos Aires; Brasília; Budapest|Bogotá; Beirut; Baghdad; Bucharest; Bern; Belgrade; Bratislava|Baku; Bishkek; Banjul; Bamako; Bandar Seri Begawan; Bridgetown; Basseterre|Bissau; Bangui; Brazzaville|Belmopan'],
  ['ghibli','Movies','Name a feature film produced by Studio Ghibli (not a short).',
    'Spirited Away; My Neighbor Totoro/My Neighbour Totoro/Totoro; Princess Mononoke; Howl’s Moving Castle|Kiki’s Delivery Service; Ponyo|Castle in the Sky/Laputa; The Boy and the Heron; The Wind Rises; Porco Rosso; The Secret World of Arrietty/Arrietty|Grave of the Fireflies; Whisper of the Heart; The Cat Returns; From Up on Poppy Hill; The Tale of the Princess Kaguya/Princess Kaguya|Only Yesterday; Ocean Waves; Pom Poko; When Marnie Was There; Tales from Earthsea; Earwig and the Witch|My Neighbors the Yamadas/My Neighbours the Yamadas'],
  ['volcanoes','Geography','Name a volcano that has erupted since 1900.',
    'Mount St. Helens/St Helens; Vesuvius/Mount Vesuvius; Mount Etna/Etna; Kīlauea|Krakatau/Krakatoa; Mauna Loa|Mount Pinatubo/Pinatubo; Eyjafjallajökull; Mount Merapi/Merapi; Popocatépetl|Stromboli; Sakurajima; Mount Ruapehu/Ruapehu; Redoubt; La Soufrière; Nevado del Ruiz|Piton de la Fournaise; Sarychev Peak; Shiveluch; Hunga Tonga–Hunga Haʻapai/Hunga Tonga; Nyiragongo|Chaitén'],
  ['dogs','Animals','Name a recognized dog breed with a one-word English name.',
    'beagle; poodle; bulldog; Chihuahua|dachshund; Dalmatian|greyhound; whippet; boxer; Rottweiler|Samoyed; Pomeranian; papillon; bloodhound; basenji; keeshond; schipperke|barbet; azawakh; sloughi; löwchen; komondor; kuvasz; borzoi|xoloitzcuintli/xolo'],
  ['venus','Science','Name a spacecraft mission that visited Venus (flybys count).',
    'Mariner 2; Magellan; Venera 7|Akatsuki; Venus Express|Pioneer Venus Orbiter/Pioneer Venus 1; Venera 9; Venera 13; Mariner 10|Venera 4; Venera 14; Galileo; Cassini/Cassini-Huygens; Parker Solar Probe; BepiColombo|Mariner 5; Venera 15; Venera 16; Vega 1; Vega 2; Solar Orbiter; MESSENGER|Pioneer Venus Multiprobe/Pioneer Venus 2'],
  ['writing','Language','Name a writing system or script (not a spoken language).',
    'Latin/Roman alphabet; Cyrillic; Arabic script; Greek alphabet/Greek script|Hebrew script; Devanagari; Hangul/Hangeul|Japanese kana/kana; Hiragana; Katakana; Han characters/Hanzi; Armenian script; Thai script|Georgian script; Bengali script; Tibetan script; Ethiopic/Ge’ez; Gurmukhi|Cherokee syllabary; Inuktitut syllabics; Khmer script; Sinhala script; Runic/Runes; Old Turkic script|Glagolitic'],
  ['tree-nuts','Food','Name an edible tree nut (culinary use counts; no peanuts).',
    'almond; walnut; cashew; pecan|pistachio; hazelnut/filbert|macadamia; Brazil nut; chestnut; pine nut|coconut; ginkgo nut; acorn|beechnut; black walnut; butternut; pili nut|bunya nut'],
  ['roman','History','Name a Roman emperor who reigned before AD 200.',
    'Augustus/Octavian; Nero; Marcus Aurelius|Caligula/Gaius; Claudius; Trajan|Hadrian; Tiberius; Vespasian; Commodus|Titus; Domitian; Antoninus Pius; Septimius Severus/Severus; Lucius Verus|Galba; Otho; Vitellius; Pertinax; Didius Julianus|Nerva'],
  ['winter-olympics','Sports','Name a city or municipality that has hosted the Winter Olympics (through 2026).',
    'Salt Lake City; Vancouver; Beijing; Milan/Milano; Cortina d’Ampezzo/Cortina|Sochi; Nagano; Oslo; Innsbruck|Calgary; Lillehammer; Lake Placid; Turin/Torino; Pyeongchang/PyeongChang; Sapporo|Grenoble; Sarajevo; Chamonix; Albertville; Sankt Moritz/St Moritz|Squaw Valley/Olympic Valley|Garmisch-Partenkirchen'],
  ['atmosphere','Science','Name a chemical gas found naturally in Earth’s atmosphere (trace gases count).',
    'Nitrogen/N2; Oxygen/O2; Carbon dioxide/CO2|Water vapor/Water vapour/H2O; Argon/Ar|Helium/He; Methane/CH4; Ozone/O3; Hydrogen/H2|Neon/Ne; Krypton/Kr; Xenon/Xe; Nitrous oxide/N2O; Carbon monoxide/CO|Radon/Rn; Sulfur dioxide/SO2; Ammonia/NH3; Nitrogen dioxide/NO2|Carbonyl sulfide/OCS/COS'],
  ['mountains','Geography','Name one of the fourteen mountains with a summit over 8,000 metres.',
    'Mount Everest/Everest; K2|Kangchenjunga/Kanchenjunga; Annapurna I/Annapurna 1/Annapurna|Lhotse; Makalu; Cho Oyu|Dhaulagiri I/Dhaulagiri 1/Dhaulagiri; Manaslu; Nanga Parbat|Gasherbrum I/Gasherbrum 1/Hidden Peak; Gasherbrum II/Gasherbrum 2; Broad Peak|Shishapangma'],
  ['classical-piano','Music','Name a composer who wrote piano sonatas.',
    'Beethoven/Ludwig van Beethoven; Mozart/Wolfgang Amadeus Mozart; Chopin/Frédéric Chopin|Haydn/Joseph Haydn; Schubert/Franz Schubert|Liszt/Franz Liszt; Brahms/Johannes Brahms; Schumann/Robert Schumann; Prokofiev/Sergei Prokofiev|Scriabin/Alexander Scriabin; Rachmaninoff/Sergei Rachmaninoff; Clementi/Muzio Clementi; Grieg/Edvard Grieg|Alkan/Charles-Valentin Alkan; Medtner/Nikolai Medtner; Kapustin/Nikolai Kapustin; Janáček/Leoš Janáček; Bartók/Béla Bartók|Hindemith/Paul Hindemith'],
];
const tiers=['p','c','s','r','d','k'];
for(const [id,cat,q,buckets] of rows){
  const prompt={id:'classic-'+id,cat,q,precise:true};
  buckets.split('|').forEach((list,i)=>prompt[tiers[i]]=list);
  window.KRILLION_PROMPTS.push(prompt);
}
})();
