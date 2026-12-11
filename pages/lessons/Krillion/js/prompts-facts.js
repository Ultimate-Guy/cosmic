// Fact Dive data. Rows are id|accepted spellings|question|answer explanation.
// Keep IDs and the first answer spelling stable for existing logbooks.
(function () {
  const bank = window.KRILLION_PROMPTS = window.KRILLION_PROMPTS || [];
  const add = (id, cat, q, answers, explanation) => bank.push({id:'fact-'+id,cat,q,k:answers,explanation});
  const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  function rows(text, each) {
    let category = '';
    for (const row of text.trim().split('\n')) {
      if (row.startsWith('[')) category = row.slice(1,-1);
      else each(category, ...row.split('|'));
    }
  }
  rows(`
[Space]
mercury-orbit|Mercury|Which planet completes a trip around the Sun in about 88 Earth days?|Mercury has the shortest orbital period of the eight planets.
venus-spin|Venus|Which planet takes longer to rotate once than to orbit the Sun?|Venus rotates in about 243 Earth days and orbits in about 225.
red-planet|Mars|Which planet owes much of its reddish color to iron oxides on its surface?|Iron oxides are common in Martian dust and rocks.
planet-hexagon|Saturn|Which planet has a hexagon-shaped jet stream around its north pole?|Saturn’s northern polar jet follows a remarkably persistent six-sided pattern.
planet-sideways|Uranus|Which planet spins with its equator tilted about 98 degrees relative to its orbit?|Uranus’s extreme tilt gives it unusually long polar seasons.
planet-predicted|Neptune|Which planet was observed in 1846 near a location predicted from irregularities in Uranus’s orbit?|Mathematical predictions helped astronomers locate Neptune.
space-jupiter-storm|Jupiter|On which planet is the Great Red Spot located?|The Great Red Spot is a long-lived storm in Jupiter’s atmosphere.
moon-io|Io|Which Galilean moon is famous for hundreds of active volcanoes?|Tidal flexing driven by Jupiter and neighboring moons heats Io’s interior.
moon-titan|Titan|Which moon of Saturn has lakes and seas of liquid methane and ethane?|Titan’s surface is so cold that these hydrocarbons can exist as liquids.
moon-ganymede|Ganymede|What is the largest moon in the Solar System?|Jupiter’s moon Ganymede is wider than Mercury, though it is less massive.
moon-enceladus|Enceladus|Which icy moon of Saturn ejects material from its south polar fractures?|Enceladus’s plumes carry water vapor and ice from the region above a subsurface ocean.
moon-charon|Charon|What is the largest of Pluto’s five known moons?|Pluto and Charon orbit a common center of mass outside Pluto.
asteroid-ceres|Ceres|Which dwarf planet lies in the main asteroid belt between Mars and Jupiter?|Ceres was the first object discovered in the asteroid belt, in 1801.
moon-triton|Triton|What is Neptune’s largest moon, which orbits opposite the planet’s rotation?|Triton’s retrograde orbit is evidence that Neptune likely captured it.
space-apollo|Apollo 11/Apollo Eleven/Apollo XI|Which Apollo mission made the first crewed Moon landing?|Apollo 11 landed Eagle in the Sea of Tranquility in July 1969.
space-hubble|Hubble Space Telescope/Hubble/HST|Which space telescope was deployed from the shuttle Discovery in 1990?|Hubble observes above Earth’s atmosphere and has been serviced by astronauts.
space-webb|James Webb Space Telescope/James Webb/JWST/Webb|Which infrared space telescope uses a gold-coated mirror with 18 hexagonal segments?|The gold coating reflects infrared light and the mirror folded for launch.
space-hale|Halley’s Comet/Halley/1P Halley|Which famous periodic comet last passed closest to the Sun in 1986?|Halley’s Comet has an orbital period of roughly 76 years.
space-first-satellite|Sputnik 1/Sputnik|What was the first artificial satellite placed in Earth orbit?|The Soviet Union launched the small radio-transmitting satellite in 1957.
space-first-orbit|Yuri Gagarin/Gagarin|Who became the first human to orbit Earth in 1961?|Gagarin orbited in the Soviet spacecraft Vostok 1.
[Nature]
nature-fastbird|Peregrine falcon/Peregrine|Which falcon is renowned for reaching over 200 mph during a hunting dive?|A peregrine drops in a streamlined stoop rather than reaching that speed in level flight.
nature-bigwhale|Blue whale|What is the largest living animal by mass?|The blue whale is a baleen whale that feeds primarily on krill.
nature-duckbill|Platypus/Duck-billed platypus|Which Australian mammal has a ducklike bill and lays eggs?|The platypus is a monotreme, one of the few living egg-laying mammals.
nature-longneck|Giraffe|Which animal is the tallest living land mammal?|A giraffe has seven neck vertebrae, the same number as most mammals.
nature-kakapo|Kākāpō/Kakapo/Owl parrot|What is New Zealand’s large, flightless, nocturnal parrot called?|The kākāpō is a ground-dwelling parrot with mottled green plumage.
nature-axolotl|Axolotl/Mexican axolotl|Which Mexican salamander usually keeps feathery external gills as an adult?|An axolotl typically reaches maturity without completing metamorphosis.
nature-capybara|Capybara|What is the world’s largest living rodent?|Capybaras are semiaquatic South American rodents related to guinea pigs.
nature-emu|Emu|Which large flightless bird appears opposite the kangaroo on Australia’s coat of arms?|The emu is native to Australia and is second only to ostriches in height among living birds.
nature-archerfish|Archerfish/Archer fish|Which fish knocks insects off overhanging plants by spitting jets of water?|Archerfish aim from below the water’s surface and account for refraction.
nature-koala|Koala|Which Australian marsupial eats mainly eucalyptus leaves?|Koalas have a digestive system adapted to their fibrous, chemically defended food.
nature-echolocate|Echolocation/Biosonar|What is the biological process of finding objects from reflected sounds called?|Bats and toothed whales use echoes to perceive their surroundings.
nature-seahorse|Seahorse/Sea horse|In which Hippocampus fish does the male carry developing young in a brood pouch?|Female seahorses deposit eggs into the male’s pouch, where the embryos develop.
nature-adult-sponge|Sponge/Sea sponge/Poriferan|What aquatic animal belongs to the phylum Porifera?|Sponges move water through their pores and filter out food particles.
nature-frilled|Frilled shark|Which deep-water shark is named for the frilly edges of its six pairs of gill slits?|The frilled shark has six pairs rather than the five found in most sharks.
nature-quokka|Quokka|Which small wallaby is especially associated with Rottnest Island in Western Australia?|Rottnest Island is an important stronghold of the quokka.
nature-red-panda|Red panda/Lesser panda|Which small Himalayan mammal is the only living member of the family Ailuridae?|Despite its name, the red panda does not belong to the bear family.
nature-sloth|Three-toed sloth/Three-fingered sloth/Bradypus|What is the common name for sloths of the genus Bradypus?|Bradypus sloths have three claws on each forelimb.
nature-mangrove|Mangrove|What kind of coastal tree is adapted to the salty, low-oxygen soils of tropical tidal zones?|Many mangrove species have aerial roots that help supply oxygen.
nature-coral|Coral polyp/Polyp/Coral|What tiny animal builds reef limestone by secreting a calcium carbonate skeleton?|Many coral polyps live in colonies and build a shared reef structure over time.
nature-saguaro|Saguaro|Which iconic Sonoran Desert cactus develops tall columns and often branches into upward arms?|A saguaro can take decades to grow its first arm.
[Games]
game-tetris|Tetris|Which puzzle game designed by Alexey Pajitnov uses falling tetrominoes?|A tetromino is made of four squares joined edge to edge.
game-minecraft|Minecraft|In which game do you build a Nether portal from obsidian and activate it with fire?|The portal connects the Overworld to the Nether dimension.
game-portal|Portal/Portal 1|Which 2007 Valve game has Chell solving tests with an Aperture Science portal device?|Its portals link two surfaces so players can move between them.
game-hollow-knight|Hollow Knight|Which Team Cherry game is set in the ruined kingdom of Hallownest?|Players explore Hallownest as a small, silent Knight.
game-celeste|Celeste|Which 2018 platformer follows Madeline as she climbs the mountain named in its title?|The climb combines precision platforming with a story about anxiety and self-acceptance.
game-undertale|Undertale|In which Toby Fox game can you spare monsters instead of defeating them?|Its battle menus allow players to talk to, act around, and spare enemies.
game-stardew|Stardew Valley|Which farming game starts with a letter about your grandfather’s farm in Pelican Town?|The game was created by Eric Barone, also known as ConcernedApe.
game-hades|Hades/Hades 1|In which Supergiant game does Zagreus repeatedly try to escape the Underworld?|New escape attempts build the story and unlock conversations between runs.
game-outer-wilds|Outer Wilds|Which game sends a Hearthian astronaut into a solar system caught in a 22-minute loop?|Discovering how the solar system works is central to the game’s progression.
game-pac-man|Pac-Man/Pacman|Which 1980 arcade game features Blinky, Pinky, Inky, and Clyde?|Those are the English names of the four ghosts in the maze.
game-kirby|Kirby’s Dream Land/Kirby Dream Land|What was Kirby’s first released game, originally for the Game Boy?|The original 1992 game introduced Kirby but not his later Copy Abilities.
game-crossing|Animal Crossing New Horizons/New Horizons/Animal Crossing: New Horizons|Which Nintendo Switch Animal Crossing game starts with a deserted-island getaway package?|Tom Nook runs the island getaway through Nook Inc.
game-kart|Super Mario Kart|Which 1992 Super NES game introduced the Mario Kart series?|It used Mode 7 graphics to render the racetrack’s rotating perspective.
game-ocarina|The Legend of Zelda: Ocarina of Time/Ocarina of Time/Zelda Ocarina of Time|Which Nintendo 64 Zelda game lets Link play the Song of Time on an ocarina?|Changing between childhood and adulthood is a major mechanic.
game-breath|The Legend of Zelda: Breath of the Wild/Breath of the Wild/BOTW|Which Zelda game begins with Link waking up in the Shrine of Resurrection?|The shrine opens onto the Great Plateau.
game-splatoon|Splatoon/Splatoon 1|Which 2015 Nintendo game introduced Inklings and Turf War to the Wii U?|Winning Turf War depends on covering more ground with your team’s ink.
game-pokemon|Pikachu|Which Pokémon was the starter in Pokémon Yellow?|The Yellow version features Pikachu following the player outside its Poké Ball.
game-samus|Samus Aran/Samus|Who is the bounty hunter protagonist of Nintendo’s Metroid series?|The ending of the original Metroid reveals Samus’s identity.
game-sonic|Tails/Miles Prower/Miles Tails Prower|What is the nickname of Sonic’s two-tailed fox companion?|The character’s full name is Miles Prower, a pun on miles per hour.
game-checkmate|Checkmate/Mate|In chess, what is it called when a king is attacked and no legal move can escape the attack?|Checkmate ends the game; a stalemate happens without an attack on the king.
[Arts & Music]
arts-starry|Vincent van Gogh/Van Gogh|Who painted The Starry Night in 1889?|Van Gogh painted it while staying near Saint-Rémy-de-Provence.
arts-persistence|Salvador Dalí/Salvador Dali/Dali|Who painted the melting clocks in The Persistence of Memory?|Dalí completed the small Surrealist painting in 1931.
arts-wave|Katsushika Hokusai/Hokusai|Which artist made the print known as The Great Wave off Kanagawa?|The woodblock print is part of Hokusai’s Thirty-six Views of Mount Fuji.
arts-guernica|Pablo Picasso/Picasso|Who painted Guernica in response to the bombing of the Spanish town?|The enormous monochrome painting was first shown at the 1937 Paris International Exposition.
arts-kiss|Gustav Klimt/Klimt|Which Austrian painter created the gold-leaf painting The Kiss now in the Belvedere?|The work belongs to Klimt’s so-called Golden Phase.
arts-mona|Leonardo da Vinci/Leonardo/Da Vinci|Who painted the Mona Lisa?|The portrait is displayed at the Louvre in Paris.
arts-david|Michelangelo/Michelangelo Buonarroti|Who carved the marble David now in Florence’s Accademia Gallery?|Michelangelo worked on the statue from 1501 to 1504.
arts-thinker|Auguste Rodin/Rodin|Who sculpted The Thinker?|The figure originated as part of Rodin’s project The Gates of Hell.
arts-night-watch|Rembrandt/Rembrandt van Rijn|Which Dutch artist painted the group portrait known as The Night Watch?|The work depicts a civic guard company led by Captain Frans Banninck Cocq.
arts-pearl|Johannes Vermeer/Jan Vermeer/Vermeer|Who painted Girl with a Pearl Earring?|The painting is held by the Mauritshuis in The Hague.
arts-scream|Edvard Munch/Munch|Which artist created the image best known as The Scream?|Munch made multiple versions, including paintings, pastels, and a lithograph.
arts-hamilton|Lin-Manuel Miranda/Lin Manuel Miranda/Miranda|Who wrote the music, lyrics, and book for the musical Hamilton?|Miranda also played Alexander Hamilton in the original Broadway cast.
arts-four-seasons|Antonio Vivaldi/Vivaldi|Who composed the four violin concertos known as The Four Seasons?|Each concerto depicts a season and was published with an accompanying sonnet.
arts-planets|Gustav Holst/Holst|Which English composer wrote the orchestral suite The Planets?|The seven movements have astrological titles and omit Earth.
arts-bolero|Maurice Ravel/Ravel|Who wrote Boléro, an orchestral piece that builds over a repeating snare drum rhythm?|Ravel repeatedly changes the orchestration while keeping the basic rhythm and melodies.
arts-swan-lake|Pyotr Ilyich Tchaikovsky/Tchaikovsky/Chaikovsky|Who composed the ballet Swan Lake?|Swan Lake first premiered in Moscow in 1877.
arts-moonlight|Ludwig van Beethoven/Beethoven|Who wrote the piano sonata commonly nicknamed the Moonlight Sonata?|The nickname was popularized after Beethoven’s death.
arts-freddie|Freddie Mercury/Farrokh Bulsara|Who sang lead vocals on Queen’s original recording of Bohemian Rhapsody?|Mercury also wrote the song for the album A Night at the Opera.
arts-thriller|Michael Jackson/MJ|Who released Thriller, the 1982 album featuring Billie Jean and Beat It?|Quincy Jones produced the album.
arts-purple-rain|Prince/Prince Rogers Nelson|Which artist released Purple Rain with the Revolution in 1984?|The album accompanies the film of the same name.
[Books & Stories]
books-hobbit|Bilbo Baggins/Bilbo|Who is the hobbit protagonist of The Hobbit?|Bilbo joins Thorin and company on their journey to the Lonely Mountain.
books-wonderland|Lewis Carroll/Charles Lutwidge Dodgson/Carroll|Who wrote Alice’s Adventures in Wonderland under a pen name?|Lewis Carroll was the pen name of Charles Lutwidge Dodgson.
books-frankenstein|Mary Shelley/Mary Wollstonecraft Shelley/Shelley|Who wrote the 1818 novel Frankenstein?|The novel’s subtitle is The Modern Prometheus; Frankenstein is the scientist’s surname.
books-sherlock|Arthur Conan Doyle/Conan Doyle/Doyle|Who created Sherlock Holmes?|Holmes first appeared in A Study in Scarlet, published in 1887.
books-dune|Frank Herbert/Herbert|Who wrote the 1965 science-fiction novel Dune?|Dune centers on Arrakis, the only source of the spice melange.
books-earthsea|Ursula K. Le Guin/Ursula Le Guin/Le Guin|Who wrote A Wizard of Earthsea?|The novel follows Ged as he learns to use magic and confronts a shadow he unleashed.
books-mockingbird|Harper Lee/Nelle Harper Lee|Who wrote To Kill a Mockingbird?|The story is narrated by Scout Finch.
books-gatsby|F. Scott Fitzgerald/Scott Fitzgerald/Fitzgerald|Who wrote The Great Gatsby?|Nick Carraway narrates the novel, which is set primarily in 1922.
books-orwell|George Orwell/Eric Arthur Blair/Orwell|Who wrote Animal Farm and Nineteen Eighty-Four?|George Orwell was the pen name of Eric Arthur Blair.
books-mobydick|Herman Melville/Melville|Who wrote Moby-Dick?|Ishmael narrates the pursuit of the white whale by Captain Ahab.
books-lion-witch|C. S. Lewis/CS Lewis/Clive Staples Lewis|Who wrote The Lion, the Witch and the Wardrobe?|It was the first Narnia book published, although it is not first in story chronology.
books-princess-bride|William Goldman/Goldman|Who wrote The Princess Bride and adapted it for the 1987 film?|Goldman frames his novel as an abridgment of an invented author’s work.
books-wrinkle|Madeleine L’Engle/Madeleine Lengle/Lengle|Who wrote A Wrinkle in Time?|The novel won the 1963 Newbery Medal.
books-oz|L. Frank Baum/Frank Baum/Baum|Who wrote The Wonderful Wizard of Oz?|The original novel gives Dorothy silver shoes rather than the film’s ruby slippers.
books-pride|Jane Austen/Austen|Who wrote Pride and Prejudice?|Elizabeth Bennet is the novel’s central character.
books-baskerville|The Hound of the Baskervilles/Hound of the Baskervilles|Which Sherlock Holmes novel features a family curse and a giant hound on Dartmoor?|It was serialized before book publication in 1902.
books-fahrenheit|Ray Bradbury/Bradbury|Who wrote Fahrenheit 451?|The novel follows Guy Montag, a fireman whose job is to burn books.
books-hunger|Suzanne Collins/Collins|Who wrote The Hunger Games?|Katniss Everdeen narrates the novel and volunteers to take her sister’s place.
books-twain|Mark Twain/Samuel Clemens/Samuel Langhorne Clemens/Twain|Who wrote Adventures of Huckleberry Finn?|Mark Twain was the pen name of Samuel Langhorne Clemens.
books-odyssey|Odysseus/Ulysses|Which Greek hero tries to return to Ithaca in Homer’s Odyssey?|Ulysses is the Latin form of Odysseus’s name.
[Science & Tech]
science-pascal|Pascal/Pa|What is the SI unit of pressure?|One pascal equals one newton per square meter.
science-joule|Joule/J|What is the SI unit of energy, work, and heat?|A joule equals the work done by a force of one newton over one meter.
science-tesla|Tesla/T|What is the SI unit for magnetic flux density?|The tesla is named after Nikola Tesla; one tesla is one weber per square meter.
science-ohm|Ohm/Ω|What is the SI unit of electrical resistance?|One ohm is one volt per ampere.
science-ampere|Ampere/Amp/Amps/A|What is the SI base unit of electric current?|The ampere is named for André-Marie Ampère.
science-light|Refraction|What is the bending of light as it passes between media with different refractive indices called?|A change in wave speed can change its direction at the boundary.
science-spectrum|Dispersion|What process separates white light into colors because different wavelengths bend by different amounts?|Dispersion is why a prism can spread white light into a spectrum.
science-atom|Neutron|Which particle in an ordinary atomic nucleus has no electric charge?|Neutrons and protons both occupy the nucleus. Ordinary hydrogen-1 has no neutron.
science-rna|Uracil/U|Which base does RNA normally use in place of thymine?|Uracil pairs with adenine in standard RNA base pairing.
science-mito|Mitochondrion/Mitochondria|Which organelle produces most of an animal cell’s ATP during aerobic respiration?|Mitochondria use an electrochemical gradient to power ATP production.
science-aux|Photosynthesis|What process uses light energy to make sugars from carbon dioxide in plants?|In oxygenic photosynthesis, plants also release oxygen from water.
science-vapor|Sublimation|What is the direct change from a solid to a gas called?|Dry ice sublimates into carbon dioxide gas at ordinary atmospheric pressure.
science-ice|Deposition/Desublimation|What is the direct change from a gas to a solid called?|Frost can form when water vapor is deposited directly as ice.
science-bohr|Niels Bohr/Bohr|Who proposed a 1913 atomic model with electrons in quantized orbits?|The Bohr model explained important features of the hydrogen spectrum.
science-pasteur|Louis Pasteur/Pasteur|Which French scientist gave his name to pasteurization?|Controlled heating reduces harmful microbes without necessarily sterilizing the product.
science-mendel|Gregor Mendel/Mendel|Which monk used pea plants to study inheritance in the 1800s?|Mendel’s experiments helped establish the rules now called Mendelian inheritance.
science-darwin|Charles Darwin/Darwin|Who wrote On the Origin of Species, published in 1859?|The book laid out evidence for evolution by natural selection.
tech-web|Tim Berners-Lee/Tim Berners Lee/Berners-Lee|Who proposed the World Wide Web at CERN in 1989?|Berners-Lee subsequently built the first web server and browser.
tech-python|Python|Which programming language created by Guido van Rossum was named for Monty Python?|The first public release of Python was in 1991.
tech-linux|Linus Torvalds/Torvalds|Who announced the Linux kernel project in 1991?|Torvalds started Linux while studying at the University of Helsinki.
[Places & History]
history-rossetta|Rosetta Stone|What artifact carried a decree in Greek, Demotic, and Egyptian hieroglyphs?|The parallel text helped scholars decipher Egyptian hieroglyphs.
history-wall|Berlin Wall|What barrier’s border crossings opened on November 9, 1989?|East Germans began crossing freely that night after a government announcement.
history-constitution|Magna Carta/Great Charter|What charter did King John seal at Runnymede in 1215?|Magna Carta limited royal authority in important ways, though the original charter was soon annulled and later reissued.
history-paper|Johannes Gutenberg/Gutenberg|Who is associated with the mid-15th-century movable-type press and famous Bible printed in Mainz?|Movable type existed earlier in East Asia; Gutenberg’s printing system transformed European publishing.
history-machu|Machu Picchu|Which Inca site is perched above Peru’s Urubamba River valley?|Machu Picchu is commonly interpreted as an estate associated with Pachacuti.
history-giza|Great Pyramid of Giza/Pyramid of Khufu/Pyramid of Cheops/Great Pyramid|Which pyramid is the only surviving ancient Wonder on the traditional Seven Wonders list?|It was built for the pharaoh Khufu at Giza.
history-statue|Statue of Liberty/Liberty Enlightening the World|Which statue was dedicated on Bedloe’s Island in New York Harbor in 1886?|Its formal title is Liberty Enlightening the World.
history-eiffel|Eiffel Tower/Tour Eiffel|Which iron tower was built for the 1889 Paris Exposition?|Gustave Eiffel’s firm constructed the tower; Maurice Koechlin and Émile Nouguier were key engineers.
history-fuji|Mount Fuji/Fuji/Fujisan|What is the tallest mountain in Japan?|The volcano stands 3,776 meters above sea level.
history-kilimanjaro|Mount Kilimanjaro/Kilimanjaro|What is the tallest mountain in Africa?|Its highest point is Uhuru Peak on Kibo, in Tanzania.
history-atacama|Atacama Desert/Atacama|Which northern Chilean desert contains the Chajnantor Plateau used by ALMA?|The high, extremely dry plateau is favorable for millimeter-wave astronomy.
history-suez|Suez Canal/Suez|Which canal opened in 1869, connecting the Mediterranean to the Red Sea?|The canal crosses the Isthmus of Suez in Egypt.
history-panama|Panama Canal|Which lock canal opened in 1914 and uses Gatun Lake to connect two oceans?|The locks raise ships to the lake and lower them back toward sea level.
history-taj|Taj Mahal|Which mausoleum in Agra did Shah Jahan commission for Mumtaz Mahal?|The white marble monument sits on the Yamuna River.
history-petra|Petra|Which Nabataean city in Jordan is known for the rock-cut façade called Al-Khazneh?|The façade is nicknamed the Treasury, though its original function is debated.
history-pompeii|Pompeii|Which Roman town near Naples is famous for the plaster casts of victims of the 79 CE eruption?|The eruption of Vesuvius buried Pompeii in volcanic material.
history-hadrian|Hadrian’s Wall/Hadrian Wall|Which Roman frontier fortification stretches across northern England from near the Tyne to the Solway?|Construction began during Emperor Hadrian’s reign in the second century CE.
history-wright|Wright Flyer/1903 Wright Flyer/Flyer|What is the usual name of the aircraft flown by the Wright brothers at Kitty Hawk in 1903?|The 1903 Flyer made four powered flights on December 17 near Kill Devil Hills.
history-amundsen|Roald Amundsen/Amundsen|Which Norwegian explorer led the first expedition to reach the geographic South Pole?|Amundsen’s party reached the pole in December 1911.
history-venus-transit|Transit of Venus/Venus transit|What event was James Cook’s expedition sent to observe from Tahiti in 1769?|Observations from different places helped estimate the distance between Earth and the Sun.
history-juneteenth|Juneteenth/Juneteenth National Independence Day|Which U.S. holiday commemorates the June 19, 1865, announcement of emancipation in Galveston, Texas?|Juneteenth became a U.S. federal holiday in 2021.
history-hawaii|Hawaii/Hawaiʻi/Hawai’i|Which state became the 50th U.S. state in 1959?|Hawaii was admitted in August 1959, after Alaska became the 49th state in January.
history-titanic|RMS Titanic/Titanic|Which ocean liner sank during its maiden voyage in April 1912?|Titanic struck an iceberg in the North Atlantic while bound for New York.
`, (cat,id,answer,q,explanation) => add(id,cat,q,answer,explanation));

  // Capital names and their context. Some countries have administrative seats
  // outside the named capital; relevant distinctions are noted in the reveal.
  rows(`
[US State Capitals]
Alabama|Montgomery|Montgomery served as Alabama’s state capital beginning in 1846.
Alaska|Juneau|Juneau is not connected by road to the rest of Alaska’s highway network.
Arizona|Phoenix|Phoenix became the permanent capital of Arizona Territory in 1889.
Arkansas|Little Rock|Little Rock takes its name from a rock formation on the Arkansas River.
California|Sacramento|Sacramento lies near the confluence of the Sacramento and American rivers.
Colorado|Denver|Denver’s nickname, the Mile High City, refers to its elevation above sea level.
Connecticut|Hartford|Hartford and New Haven once shared capital duties.
Delaware|Dover|Dover succeeded New Castle as Delaware’s capital in 1777.
Florida|Tallahassee|Tallahassee was selected in the territorial era between the political centers of St. Augustine and Pensacola.
Georgia|Atlanta|Atlanta became Georgia’s capital in 1868, succeeding Milledgeville.
Hawaii|Honolulu|Honolulu is on the island of Oʻahu.
Idaho|Boise|Boise is located along a river that shares its name.
Illinois|Springfield|Springfield became the capital in 1839, succeeding Vandalia.
Indiana|Indianapolis|Indianapolis replaced Corydon as the capital in 1825.
Iowa|Des Moines|Des Moines took over from Iowa City as the capital in 1857.
Kansas|Topeka|Topeka sits on the Kansas River, also called the Kaw.
Kentucky|Frankfort|Frankfort lies along the Kentucky River, between Louisville and Lexington.
Louisiana|Baton Rouge|Baton Rouge means red stick in French.
Maine|Augusta|Augusta is on the Kennebec River; Portland initially served as capital.
Maryland|Annapolis|Annapolis is also home to the U.S. Naval Academy.
Massachusetts|Boston|Boston has been central to Massachusetts government since colonial times.
Michigan|Lansing|Lansing replaced Detroit as the state capital in 1847.
Minnesota|Saint Paul/St. Paul|Saint Paul is the smaller of the two Twin Cities by population.
Mississippi|Jackson|Jackson was named for Andrew Jackson.
Missouri|Jefferson City|Jefferson City is named for Thomas Jefferson and overlooks the Missouri River.
Montana|Helena|Helena grew from a gold-mining camp known as Last Chance Gulch.
Nebraska|Lincoln|The city was called Lancaster before its selection as capital and renaming for Abraham Lincoln.
Nevada|Carson City|Carson City is east of Lake Tahoe and near the Sierra Nevada.
New Hampshire|Concord|Concord sits on the Merrimack River.
New Jersey|Trenton|Trenton lies on the Delaware River across from Pennsylvania.
New Mexico|Santa Fe|Santa Fe was founded as a Spanish colonial capital in the early 1600s.
New York|Albany|Albany became the permanent state capital in 1797.
North Carolina|Raleigh|Raleigh was planned as the state capital and named for Walter Raleigh.
North Dakota|Bismarck|Bismarck is on the east bank of the Missouri River.
Ohio|Columbus|Columbus was planned as a capital near the center of Ohio.
Oklahoma|Oklahoma City/OKC|Oklahoma City succeeded Guthrie as the capital in 1910.
Oregon|Salem|Salem lies in the Willamette Valley.
Pennsylvania|Harrisburg|Harrisburg became the state capital in 1812, succeeding Lancaster.
Rhode Island|Providence|Providence eventually became the state’s sole capital after a period with multiple capitals.
South Carolina|Columbia|Columbia replaced Charleston as the seat of state government.
South Dakota|Pierre|Pierre is located on the Missouri River near the Oahe Dam.
Tennessee|Nashville|Nashville lies on the Cumberland River.
Texas|Austin|Austin is named for Stephen F. Austin and was formerly called Waterloo.
Utah|Salt Lake City/SLC|Salt Lake City is southeast of the Great Salt Lake.
Vermont|Montpelier|Montpelier is the least populous U.S. state capital.
Virginia|Richmond|Richmond succeeded Williamsburg as Virginia’s capital during the American Revolution.
Washington|Olympia|Olympia lies at the southern end of Puget Sound.
West Virginia|Charleston|The state capital alternated between Charleston and Wheeling before settling in Charleston.
Wisconsin|Madison|Madison’s downtown occupies an isthmus between lakes Mendota and Monona.
Wyoming|Cheyenne|Cheyenne lies along the route of the original transcontinental railroad.
[World Capitals]
Argentina|Buenos Aires|Buenos Aires lies on the western shore of the Río de la Plata.
Australia|Canberra|Canberra was chosen rather than Sydney or Melbourne.
Austria|Vienna/Wien|Vienna lies on the Danube and was the capital of the Habsburg monarchy.
Belgium|Brussels/Bruxelles/Brussel|Brussels is also host to several institutions of the European Union.
Brazil|Brasília/Brasilia|Brazil moved its capital from Rio de Janeiro to planned Brasília in 1960.
Canada|Ottawa|Ottawa sits across the Ottawa River from Gatineau, Quebec.
Chile|Santiago/Santiago de Chile|Santiago lies in a valley near the Andes.
Colombia|Bogotá/Bogota|Bogotá lies high on a plateau in the Eastern Cordillera of the Andes.
Costa Rica|San José/San Jose|San José is located in Costa Rica’s Central Valley.
Czechia|Prague/Praha|Prague is built around the Vltava River.
Denmark|Copenhagen/København/Kobenhavn|Copenhagen occupies parts of the islands Zealand and Amager.
Egypt|Cairo/Al Qahirah|Cairo sits by the Nile just upstream of the delta.
Estonia|Tallinn|Tallinn’s historic old town overlooks the Gulf of Finland.
Ethiopia|Addis Ababa/Addis|Addis Ababa also hosts the headquarters of the African Union.
Finland|Helsinki/Helsingfors|Helsinki is on the Gulf of Finland, across the water from Tallinn.
France|Paris|The Seine runs through Paris.
Germany|Berlin|Berlin became the capital of reunified Germany; the federal government moved from Bonn in stages.
Ghana|Accra|Accra lies on the Gulf of Guinea.
Greece|Athens/Athina/Athína|Athens is home to the Acropolis and the Parthenon.
Hungary|Budapest|Budapest formed from the union of Buda, Pest, and Óbuda in 1873.
Iceland|Reykjavík/Reykjavik|Reykjavík is on the southwestern coast of Iceland.
India|New Delhi|New Delhi is part of the larger National Capital Territory of Delhi.
Ireland|Dublin/Baile Átha Cliath|The River Liffey runs through the center of Dublin.
Italy|Rome/Roma|Rome is also home to the independent enclave of Vatican City.
Japan|Tokyo/Tōkyō|Tokyo was called Edo before it was renamed in 1868.
Kenya|Nairobi|Nairobi developed around a railway depot in the late 19th century.
Latvia|Riga/Rīga|Riga lies on the Daugava River near the Gulf of Riga.
Lithuania|Vilnius|Vilnius lies near the confluence of the Neris and Vilnia rivers.
Malaysia|Kuala Lumpur/KL|Kuala Lumpur is the national capital; Putrajaya is the federal administrative center.
Mexico|Mexico City/Ciudad de México/Ciudad de Mexico/CDMX|Mexico City was built on the site of Tenochtitlan and surrounding settlements.
Mongolia|Ulaanbaatar/Ulan Bator|Ulaanbaatar sits in the valley of the Tuul River.
Morocco|Rabat|Rabat sits across the Bou Regreg estuary from Salé.
Nepal|Kathmandu/Katmandu|Kathmandu lies in a Himalayan valley of the same name.
New Zealand|Wellington|Wellington replaced Auckland as New Zealand’s capital in 1865.
Nigeria|Abuja|Nigeria moved its federal capital from Lagos to Abuja in 1991.
Norway|Oslo|Oslo lies at the head of the Oslofjord.
Pakistan|Islamabad|Islamabad was built as a planned capital near Rawalpindi.
Peru|Lima|Lima lies near the Pacific coast; its historic center is along the Rímac River.
Philippines|Manila/Maynila|Manila is the capital city, distinct from the larger Metro Manila region.
Poland|Warsaw/Warszawa|Warsaw lies on the Vistula River.
Portugal|Lisbon/Lisboa|Lisbon sits on the Tagus estuary near the Atlantic.
Romania|Bucharest/București/Bucuresti|Bucharest is Romania’s largest city.
Saudi Arabia|Riyadh|Riyadh lies on a plateau in central Saudi Arabia.
Senegal|Dakar|Dakar occupies part of the Cap-Vert peninsula, the westernmost mainland peninsula of Africa.
Serbia|Belgrade/Beograd|Belgrade lies at the confluence of the Sava and Danube rivers.
Singapore|Singapore|Singapore is a city-state, so the country and its capital share a name.
Slovakia|Bratislava|Bratislava lies on the Danube near Slovakia’s borders with Austria and Hungary.
Slovenia|Ljubljana|Ljubljana sits along the Ljubljanica River.
South Korea|Seoul|Seoul lies on the Han River; Sejong hosts many national ministries.
Spain|Madrid|Madrid lies on Spain’s central plateau along the Manzanares River.
Sweden|Stockholm|Stockholm spans islands between Lake Mälaren and the Baltic Sea.
Thailand|Bangkok/Krung Thep/Krung Thep Maha Nakhon|Bangkok lies near the outlet of the Chao Phraya River.
Tunisia|Tunis|Tunis sits near the site of ancient Carthage.
Türkiye|Ankara|Ankara became the capital in 1923, rather than Istanbul.
Uganda|Kampala|Kampala lies near the northern shore of Lake Victoria.
Ukraine|Kyiv/Kiev|Kyiv lies on the Dnipro River; Kyiv reflects the Ukrainian spelling.
United Kingdom|London|London is built along the River Thames.
Uruguay|Montevideo|Montevideo lies on the northern shore of the Río de la Plata.
Vietnam|Hanoi/Hà Nội/Ha Noi|Hanoi lies in northern Vietnam on the Red River.
Zambia|Lusaka|Lusaka became the capital of Northern Rhodesia before Zambia gained independence.
`, (cat,place,answer,explanation) => {
    const q = place === 'Egypt' ? 'Which city on the Nile is Egypt’s historic and longtime capital?' : `What is the capital of ${place}?`;
    add('capital-'+slug(place),cat,q,answer,explanation);
  });

  // IUPAC atomic-number order. The symbol is a clue, not an accepted answer.
  const elements = `
H Hydrogen
He Helium
Li Lithium
Be Beryllium
B Boron
C Carbon
N Nitrogen
O Oxygen
F Fluorine
Ne Neon
Na Sodium
Mg Magnesium
Al Aluminium/Aluminum
Si Silicon
P Phosphorus
S Sulfur/Sulphur
Cl Chlorine
Ar Argon
K Potassium
Ca Calcium
Sc Scandium
Ti Titanium
V Vanadium
Cr Chromium
Mn Manganese
Fe Iron
Co Cobalt
Ni Nickel
Cu Copper
Zn Zinc
Ga Gallium
Ge Germanium
As Arsenic
Se Selenium
Br Bromine
Kr Krypton
Rb Rubidium
Sr Strontium
Y Yttrium
Zr Zirconium
Nb Niobium/Columbium
Mo Molybdenum
Tc Technetium
Ru Ruthenium
Rh Rhodium
Pd Palladium
Ag Silver
Cd Cadmium
In Indium
Sn Tin
Sb Antimony
Te Tellurium
I Iodine
Xe Xenon
Cs Caesium/Cesium
Ba Barium
La Lanthanum
Ce Cerium
Pr Praseodymium
Nd Neodymium
Pm Promethium
Sm Samarium
Eu Europium
Gd Gadolinium
Tb Terbium
Dy Dysprosium
Ho Holmium
Er Erbium
Tm Thulium
Yb Ytterbium
Lu Lutetium
Hf Hafnium
Ta Tantalum
W Tungsten/Wolfram
Re Rhenium
Os Osmium
Ir Iridium
Pt Platinum
Au Gold
Hg Mercury
Tl Thallium
Pb Lead
Bi Bismuth
Po Polonium
At Astatine
Rn Radon
Fr Francium
Ra Radium
Ac Actinium
Th Thorium
Pa Protactinium
U Uranium
Np Neptunium
Pu Plutonium
Am Americium
Cm Curium
Bk Berkelium
Cf Californium
Es Einsteinium
Fm Fermium
Md Mendelevium
No Nobelium
Lr Lawrencium
Rf Rutherfordium
Db Dubnium
Sg Seaborgium
Bh Bohrium
Hs Hassium
Mt Meitnerium
Ds Darmstadtium
Rg Roentgenium/Röntgenium
Cn Copernicium
Nh Nihonium
Fl Flerovium
Mc Moscovium
Lv Livermorium
Ts Tennessine
Og Oganesson
`.trim().split('\n');
  const symbolOrigins = {
    Na:'The symbol Na comes from natrium.',K:'The symbol K comes from kalium.',Fe:'Fe comes from the Latin ferrum.',
    Cu:'Cu comes from the Latin cuprum.',Ag:'Ag comes from the Latin argentum.',Sn:'Sn comes from the Latin stannum.',
    Sb:'The symbol Sb comes from the Latin stibium.',W:'The symbol W comes from the name wolfram.',Au:'Au comes from the Latin aurum.',
    Hg:'Hg comes from hydrargyrum, a name meaning liquid silver.',Pb:'Pb comes from the Latin plumbum.'
  };
  elements.forEach((row,index) => {
    const [symbol,answers] = row.split(' ');
    const number = index + 1;
    const name = answers.split('/')[0];
    add('element-'+number,'Periodic Table',`Which element has the symbol ${symbol} and atomic number ${number}?`,answers,
      symbolOrigins[symbol] || `${name} is element ${number}. Its atomic number means its nucleus contains ${number} ${number === 1 ? 'proton' : 'protons'}.`);
  });
})();
