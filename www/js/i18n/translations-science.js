/**
 * Localized scientific domain metadata across all 8 portfolio languages:
 * - Tectonic plates (names, crust types, geodynamic summaries)
 * - Fault kinematics (labels, regimes, descriptions)
 * - Fault catalogs & USGS magType descriptions
 * - Methodology modal HTML templates
 */

export const PLATES_I18N = {
  "Pacific Plate": {
    name: { pt: "Placa do Pacífico", es: "Placa del Pacífico", en: "Pacific Plate", de: "Pazifische Platte", fr: "Plaque du Pacifique", it: "Placca pacifica", no: "Stillehavsplaten", zh: "太平洋板块" },
    crust: { pt: "Predominantemente oceânica", es: "Predominantemente oceánica", en: "Predominantly oceanic", de: "Überwiegend ozeanisch", fr: "Principalement océanique", it: "Prevalentemente oceanica", no: "Overveiende oseanisk", zh: "主要为大洋地壳" },
    summary: {
      pt: "Maior placa da Terra; concentra grande parte do Anel de Fogo com subducção intensa a oeste e norte.",
      es: "La mayor placa de la Tierra; concentra gran parte del Cinturón de Fuego con intensa subducción al oeste y norte.",
      en: "Largest plate on Earth; hosts most of the Pacific Ring of Fire with intense western and northern subduction.",
      de: "Größte Platte der Erde; beherbergt Großteile des Pazifischen Feuerrings mit intensiver Subduktion im Westen und Norden.",
      fr: "Plus grande plaque terrestre ; concentre la majeure partie de la Ceinture de feu avec une forte subduction à l'ouest et au nord.",
      it: "La placca più estesa della Terra; ospita gran parte dell'Anello di Fuoco con intensa subduzione a ovest e nord.",
      no: "Jordens største plate; rommer mesteparten av Ildringen i Stillehavet med intens subduksjon i vest og nord.",
      zh: "地球上最大的岩石圈板块，西缘和北缘俯冲带构成环太平洋火山地震带主体。"
    }
  },
  "African Plate": {
    name: { pt: "Placa Africana", es: "Placa Africana", en: "African Plate", de: "Afrikanische Platte", fr: "Plaque africaine", it: "Placca africana", no: "Den afrikanske platen", zh: "非洲板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Inclui o continente africano e parte dos oceanos Atlântico e Índico; apresenta rifteamento ativo a leste.",
      es: "Incluye el continente africano y parte del Atlántico e Índico; presenta un rift continental activo al este.",
      en: "Encompasses Africa and adjacent Atlantic and Indian ocean crust, with active continental rifting in East Africa.",
      de: "Umfasst Afrika und angrenzende Atlantik-/Indik-Kruste mit aktivem Kontinentalrift in Ostafrika.",
      fr: "Comprend l'Afrique et une partie des océans Atlantique et Indien, avec un rift continental actif à l'est.",
      it: "Comprende l'Africa e parte degli oceani Atlantico e Indiano, con rifting attivo nell'Africa orientale.",
      no: "Omfatter Afrika og deler av Atlanterhavet og Det indiske hav, med aktiv rifting i Øst-Afrika.",
      zh: "包括非洲大陆及邻近大西洋、印度洋地壳，东部发育活动大陆裂谷。"
    }
  },
  "Eurasian Plate": {
    name: { pt: "Placa Euro-Asiática", es: "Placa Euroasiática", en: "Eurasian Plate", de: "Eurasische Platte", fr: "Plaque eurasienne", it: "Placca euroasiatica", no: "Den eurasiske platen", zh: "欧亚板块" },
    crust: { pt: "Predominantemente continental", es: "Predominantemente continental", en: "Predominantly continental", de: "Überwiegend kontinental", fr: "Principalement continentale", it: "Prevalentemente continentale", no: "Overveiende kontinental", zh: "主要为大陆地壳" },
    summary: {
      pt: "Abrange a Europa e a maior parte da Ásia, com colisão continental nos Alpes, Mediterrâneo e Himalaias.",
      es: "Abarca Europa y la mayor parte de Asia, con colisión continental en los Alpes, Mediterráneo e Himalaya.",
      en: "Covers Europe and most of Asia, featuring active continental collision along the Alps, Mediterranean, and Himalayas.",
      de: "Umfasst Europa und weite Teile Asiens mit aktiver Kontinentalkollision in Alpen, Mittelmeer und Himalaya.",
      fr: "Couvre l'Europe et la majorité de l'Asie, avec collision continentale dans les Alpes, en Méditerranée et en Himalaya.",
      it: "Copre l'Europa e gran parte dell'Asia, con collisione continentale tra Alpi, Mediterraneo e Himalaya.",
      no: "Dekker Europa og det meste av Asia, med kontinental kollisjon i Alpene, Middelhavet og Himalaya.",
      zh: "涵盖欧洲及亚洲大部，阿尔卑斯、地中海和喜马拉雅一带陆陆碰撞显著。"
    }
  },
  "Antarctic Plate": {
    name: { pt: "Placa Antártica", es: "Placa Antártica", en: "Antarctic Plate", de: "Antarktische Platte", fr: "Plaque antarctique", it: "Placca antartica", no: "Den antarktiske platen", zh: "南极洲板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Rodeada quase integralmente por dorsais oceânicas divergentes que a afastam das placas vizinhas.",
      es: "Rodeada casi por completo de dorsales oceánicas divergentes que la separan de las placas vecinas.",
      en: "Almost completely bounded by divergent mid-ocean ridges spreading away from neighboring plates.",
      de: "Fast vollständig von divergierenden Mittelozeanischen Rücken umgeben.",
      fr: "Presque entièrement entourée de dorsales océaniques divergentes.",
      it: "Quasi interamente circondata da dorsali oceaniche divergenti.",
      no: "Nesten fullstendig omgitt av spredningsrygger.",
      zh: "几乎完全被扩张型洋中脊包围，向周围板块离散。"
    }
  },
  "North American Plate": {
    name: { pt: "Placa Norte-Americana", es: "Placa Norteamericana", en: "North American Plate", de: "Nordamerikanische Platte", fr: "Plaque nord-américaine", it: "Placca nordamericana", no: "Den nordamerikanske platen", zh: "北美板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Estende-se da Dorsal Meso-Atlântica (Islândia/Açores) até à falha transformante de Santo André e Alasca.",
      es: "Se extiende desde la Dorsal Mesoatlántica hasta la falla de San Andrés y Alaska.",
      en: "Spans from the Mid-Atlantic Ridge (Iceland/Azores) across North America to the San Andreas Fault and Alaska.",
      de: "Reicht vom Mittelatlantischen Rücken bis zur San-Andreas-Verwerfung und nach Alaska.",
      fr: "S'étend de la dorsale médio-atlantique à la faille de San Andreas et à l'Alaska.",
      it: "Si estende dalla dorsale medio-atlantica fino alla faglia di Sant'Andrea e all'Alaska.",
      no: "Strekker seg fra Den midtatlantiske ryggen til San Andreas-forkastningen og Alaska.",
      zh: "自大西洋中脊向西延伸至圣安德烈亚斯转换断层与阿拉斯加。"
    }
  },
  "Indo-Australian Plate": {
    name: { pt: "Placa Indo-Australiana", es: "Placa Indoaustraliana", en: "Indo-Australian Plate", de: "Indisch-Australische Platte", fr: "Plaque indo-australienne", it: "Placca indo-australiana", no: "Den indo-australske platen", zh: "印度-澳大利亚板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Subduz sob o arco da Sonda/Indonésia e colide a norte com a Eurásia; elevada sismicidade na periferia.",
      es: "Subduce bajo el arco de Sonda/Indonesia y colisiona al norte con Eurasia.",
      en: "Subducts beneath the Sunda/Indonesian arc while driving northern collision with Eurasia.",
      de: "Subduziert unter den Sundabogen und kollidiert im Norden mit Eurasien.",
      fr: "Plonge sous l'arc de la Sonde et entre en collision au nord avec l'Eurasie.",
      it: "Subduce sotto l'arco della Sonda e collide a nord con l'Eurasia.",
      no: "Subduserer under Sundabuen og kolliderer i nord med Eurasia.",
      zh: "向东北俯冲于巽他弧之下，并与欧亚板块发生强烈碰撞。"
    }
  },
  "South American Plate": {
    name: { pt: "Placa Sul-Americana", es: "Placa Sudamericana", en: "South American Plate", de: "Südamerikanische Platte", fr: "Plaque sud-américaine", it: "Placca sudamericana", no: "Den søramerikanske platen", zh: "南美板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Margem ocidental ativa de subducção nos Andes (Placa de Nazca) e margem oriental passiva no Atlântico.",
      es: "Margen occidental activo de subducción en los Andes (Nazca) y margen oriental pasivo atlántico.",
      en: "Active Andean subduction margin along its western boundary with Nazca, paired with a passive Atlantic margin.",
      de: "Aktiver Anden-Subduktionsrand im Westen (Nazca) und passiver Atlantikrand im Osten.",
      fr: "Marge active andine à l'ouest (Nazca) et marge atlantique passive à l'est.",
      it: "Margine andino attivo a ovest (Nazca) e margine atlantico passivo a est.",
      no: "Aktiv subduksjonssone langs Andesfjellene i vest og passiv atlanterhavsmargin i øst.",
      zh: "西缘为纳斯卡板块俯冲形成的安第斯活动陆缘，东缘为大西洋被动陆缘。"
    }
  },
  "Nazca Plate": {
    name: { pt: "Placa de Nazca", es: "Placa de Nazca", en: "Nazca Plate", de: "Nazca-Platte", fr: "Plaque de Nazca", it: "Placca di Nazca", no: "Nazca-platen", zh: "纳斯卡板块" },
    crust: { pt: "Oceânica", es: "Oceánica", en: "Oceanic", de: "Ozeanisch", fr: "Océanique", it: "Oceanica", no: "Oseanisk", zh: "大洋地壳" },
    summary: {
      pt: "Placa oceânica do Pacífico sudeste em rápida convergência sob a América do Sul (~7 cm/ano).",
      es: "Placa oceánica del Pacífico sureste en rápida subducción bajo Sudamérica (~7 cm/año).",
      en: "Southeastern Pacific oceanic plate converging rapidly beneath South America (~7 cm/yr).",
      de: "Südostpazifische ozeanische Platte mit rascher Subduktion unter Südamerika (~7 cm/Jahr).",
      fr: "Plaque océanique du Pacifique sud-est convergeant rapidement sous l'Amérique du Sud (~7 cm/an).",
      it: "Placca oceanica in rapida convergenza sotto il Sud America (~7 cm/anno).",
      no: "Oseanisk plate i rask konvergens under Sør-Amerika (~7 cm/år).",
      zh: "东南太平洋大洋板块，以约 7 厘米/年的速率向南美板块下俯冲。"
    }
  },
  "Indian Plate": {
    name: { pt: "Placa Indiana", es: "Placa Índica", en: "Indian Plate", de: "Indische Platte", fr: "Plaque indienne", it: "Placca indiana", no: "Den indiske platen", zh: "印度板块" },
    crust: { pt: "Mista (continental + oceânica)", es: "Mixta (continental + oceánica)", en: "Mixed (continental + oceanic)", de: "Gemischt (kontinental + ozeanisch)", fr: "Mixte (continentale + océanique)", it: "Mista (continentale + oceanica)", no: "Blandet (kontinental + oseanisk)", zh: "混合型（大陆 + 大洋）" },
    summary: {
      pt: "Subcontinente indiano em colisão contínua com a Eurásia, responsável pelo soerguimento dos Himalaias.",
      es: "Subcontinente indio en colisión continua con Eurasia, origen de la elevación del Himalaya.",
      en: "Continues colliding northward into Eurasia, driving Himalayan mountain building and intense seismicity.",
      de: "Kollidiert nordwärts mit Eurasien und treibt die Hebung des Himalaya an.",
      fr: "En collision continue vers le nord avec l'Eurasie, formant l'Himalaya.",
      it: "In continua collisione verso nord con l'Eurasia, originando l'Himalaya.",
      no: "Kolliderer kontinuerlig nordover med Eurasia og driver Himalaya-hevningen.",
      zh: "持续向北碰撞欧亚板块，驱动喜马拉雅造山运动并引发强震。"
    }
  },
  "Philippine Plate": {
    name: { pt: "Placa das Filipinas", es: "Placa Filipina", en: "Philippine Sea Plate", de: "Philippinische Platte", fr: "Plaque philippine", it: "Placca delle Filippine", no: "Filippinerplaten", zh: "菲律宾海板块" },
    crust: { pt: "Oceânica", es: "Oceánica", en: "Oceanic", de: "Ozeanisch", fr: "Océanique", it: "Oceanica", no: "Oseanisk", zh: "大洋地壳" },
    summary: {
      pt: "Placa oceânica delimitada por fossas de subducção (Marianas, Ryukyu, Filipinas) e intensa atividade sísmica.",
      es: "Placa oceánica rodeada de fosas de subducción (Marianas, Ryukyu, Filipinas) y gran sismicidad.",
      en: "Oceanic plate framed almost entirely by subduction trenches (Mariana, Ryukyu, Philippine) and deep seismicity.",
      de: "Ozeanische Platte, umgeben von Tiefseegräben (Marianen, Ryukyu, Philippinen).",
      fr: "Plaque océanique bordée de fosses de subduction (Mariannes, Ryukyu, Philippines).",
      it: "Placca oceanica delimitata da fosse di subduzione (Marianne, Ryukyu, Filippine).",
      no: "Oseanisk plate omgitt av dype subduksjonsgroper (Marianegropen, Ryukyu).",
      zh: "被马里亚纳、琉球和菲律宾等海沟围绕的大洋板块，地震与火山活动频繁。"
    }
  },
  "Arabian Plate": {
    name: { pt: "Placa Arábica", es: "Placa Arábiga", en: "Arabian Plate", de: "Arabische Platte", fr: "Plaque arabique", it: "Placca arabica", no: "Den arabiske platen", zh: "阿拉伯板块" },
    crust: { pt: "Predominantemente continental", es: "Predominantemente continental", en: "Predominantly continental", de: "Überwiegend kontinental", fr: "Principalement continentale", it: "Prevalentemente continentale", no: "Overveiende kontinental", zh: "主要为大陆地壳" },
    summary: {
      pt: "Separa-se de África no Mar Vermelho e colide a norte com a Eurásia (montes Zagros e Anatólia).",
      es: "Se separa de África en el mar Rojo y colisiona al norte con Eurasia (Zagros y Anatolia).",
      en: "Rifting away from Africa along the Red Sea while colliding northward into Eurasia (Zagros & Anatolia).",
      de: "Trennt sich am Roten Meer von Afrika und kollidiert im Norden mit Eurasien (Zagros, Anatolien).",
      fr: "Se sépare de l'Afrique en mer Rouge et entre en collision avec l'Eurasie au nord (Zagros, Anatolie).",
      it: "Si separa dall'Africa nel Mar Rosso e collide a nord con l'Eurasia (Zagros e Anatolia).",
      no: "Skiller lag med Afrika i Rødehavet og kolliderer med Eurasia i nord (Zagros og Anatolia).",
      zh: "沿红海与非洲板块分离，向北碰撞欧亚板块形成扎格罗斯与安纳托利亚地震带。"
    }
  },
  "Cocos Plate": {
    name: { pt: "Placa de Cocos", es: "Placa de Cocos", en: "Cocos Plate", de: "Cocos-Platte", fr: "Plaque des Cocos", it: "Placca di Cocos", no: "Cocos-platen", zh: "科科斯板块" },
    crust: { pt: "Oceânica", es: "Oceánica", en: "Oceanic", de: "Ozeanisch", fr: "Océanique", it: "Oceanica", no: "Oseanisk", zh: "大洋地壳" },
    summary: {
      pt: "Subduz sob o México e a América Central ao longo da Fossa Meso-Americana.",
      es: "Subduce bajo México y Centroamérica a lo largo de la Fosa Mesoamericana.",
      en: "Subducting northeastward beneath Mexico and Central America along the Middle America Trench.",
      de: "Subduziert nordöstlich unter Mexiko und Mittelamerika entlang des Mittelamerikagrabens.",
      fr: "Plonge sous le Mexique et l'Amérique centrale le long de la fosse d'Amérique centrale.",
      it: "Subduce sotto il Messico e l'America Centrale lungo la fossa centroamericana.",
      no: "Subduserer under Mexico og Mellom-Amerika langs Mellomamerikagropen.",
      zh: "沿中美海沟向东北俯冲至墨西哥与中美洲之下。"
    }
  },
  "Caribbean Plate": {
    name: { pt: "Placa das Caraíbas", es: "Placa del Caribe", en: "Caribbean Plate", de: "Karibische Platte", fr: "Plaque caraïbe", it: "Placca caraibica", no: "Den karibiske platen", zh: "加勒比板块" },
    crust: { pt: "Predominantemente oceânica", es: "Predominantemente oceánica", en: "Predominantly oceanic", de: "Überwiegend ozeanisch", fr: "Principalement océanique", it: "Prevalentemente oceanica", no: "Overveiende oseanisk", zh: "主要为大洋地壳" },
    summary: {
      pt: "Delimitada por zonas transformantes a norte/sul e arco vulcânico das Pequenas Antilhas a leste.",
      es: "Delimitada por fallas transformantes al norte/sur y el arco volcánico de las Antillas Menores al este.",
      en: "Bounded by major strike-slip transform zones north and south and the Lesser Antilles subduction arc to the east.",
      de: "Begrenzt durch Transformstörungen im Norden/Süden und den Inselbogen der Kleinen Antillen im Osten.",
      fr: "Bordée de zones transformantes au nord/sud et de l'arc volcanique des Petites Antilles à l'est.",
      it: "Delimitata da zone trascorrenti a nord/sud e dall'arco vulcanico delle Piccole Antille a est.",
      no: "Avgrenset av transformsoner i nord/sør og den vulkanske øybuen i øst.",
      zh: "南北以大型转换断层带为界，东缘为小安的列斯俯冲火山弧。"
    }
  },
  "Scotia Plate": {
    name: { pt: "Placa de Scotia", es: "Placa de Scotia", en: "Scotia Plate", de: "Scotia-Platte", fr: "Plaque Scotia", it: "Placca di Scotia", no: "Scotiaplaten", zh: "斯科舍板块" },
    crust: { pt: "Oceânica", es: "Oceánica", en: "Oceanic", de: "Ozeanisch", fr: "Océanique", it: "Oceanica", no: "Oseanisk", zh: "大洋地壳" },
    summary: {
      pt: "Microplaca entre a América do Sul e a Antártida, associada à fossa das Ilhas Sandwich do Sul.",
      es: "Microplaca entre Sudamérica y la Antártida, asociada a la fosa de las Islas Sandwich del Sur.",
      en: "Microplate wedged between South America and Antarctica, linked to the South Sandwich Trench.",
      de: "Mikroplatte zwischen Südamerika und Antarktika, verbunden mit dem Süd-Sandwich-Graben.",
      fr: "Microplaque entre l'Amérique du Sud et l'Antarctique, liée à la fosse des Sandwich du Sud.",
      it: "Microplacca tra Sud America e Antartide, associata alla fossa delle Sandwich Australi.",
      no: "Mikroplate mellom Sør-Amerika og Antarktika ved Sør-Sandwich-gropen.",
      zh: "位于南美与南极洲板块之间的小型海洋板块，东接南桑威奇海沟。"
    }
  },
  "Juan de Fuca Plate": {
    name: { pt: "Placa Juan de Fuca", es: "Placa de Juan de Fuca", en: "Juan de Fuca Plate", de: "Juan-de-Fuca-Platte", fr: "Plaque Juan de Fuca", it: "Placca Juan de Fuca", no: "Juan de Fuca-platen", zh: "胡安·德富卡板块" },
    crust: { pt: "Oceânica", es: "Oceánica", en: "Oceanic", de: "Ozeanisch", fr: "Océanique", it: "Oceanica", no: "Oseanisk", zh: "大洋地壳" },
    summary: {
      pt: "Remanescente da antiga placa Farallon; subduz sob o noroeste dos EUA e Canadá (zona de Cascadia).",
      es: "Remanente de la antigua placa Farallón; subduce bajo el noroeste de EE. UU. y Canadá (Cascadia).",
      en: "Remnant of the ancient Farallon Plate subducting beneath the Pacific Northwest (Cascadia Subduction Zone).",
      de: "Überrest der Farallon-Platte; subduziert unter den Pazifischen Nordwesten (Cascadia-Subduktionszone).",
      fr: "Vestige de l'ancienne plaque Farallon plongeant sous le nord-ouest américain (zone de Cascadia).",
      it: "Residuo dell'antica placca Farallon in subduzione sotto la regione della Cascadia.",
      no: "Rest av Farallon-platen som subduserer under Cascadia-sonen.",
      zh: "古法拉龙板块残余，俯冲于北美西北部卡斯卡迪亚俯冲带之下。"
    }
  }
};

export const SLIP_I18N = {
  Reverse: {
    wcGroup: "reverse",
    label: { pt: "Inversa", es: "Inversa", en: "Reverse", de: "Aufschiebung", fr: "Inverse", it: "Inversa", no: "Revers", zh: "逆断层" },
    regime: { pt: "Compressão crustal", es: "Compresión cortical", en: "Crustal compression", de: "Krustenkompression", fr: "Compression crustale", it: "Compressione crostale", no: "Skorpekompresjon", zh: "地壳挤压" },
    desc: {
      pt: "O bloco superior (teto) sobe sobre o bloco inferior devido a forças de compressão tectónica.",
      es: "El bloque colgante sube sobre el bloque yacente por fuerzas de compresión tectónica.",
      en: "The hanging wall moves upward relative to the footwall under tectonic compression.",
      de: "Die Hangendscholle bewegt sich durch tektonische Kompression über die Liegendscholle hinauf.",
      fr: "Le compartiment supérieur chevauche le compartiment inférieur sous l'effet de la compression.",
      it: "Il blocco di tetto risale rispetto al letto per compressione tettonica.",
      no: "Hengveggen skyves oppover over liggeveggen under tektonisk kompresjon.",
      zh: "在构造挤压应力作用下，上盘沿断层面相对下盘向上滑动。"
    }
  },
  Subduction_Thrust: {
    wcGroup: "reverse",
    label: { pt: "Cavalgamento de subducção", es: "Cabalgamiento de subducción", en: "Subduction thrust", de: "Subduktions-Überschiebung", fr: "Chevauchement de subduction", it: "Sovrascorrimento di subduzione", no: "Subduksjonsskyveforkastning", zh: "俯冲逆冲断层" },
    regime: { pt: "Convergência / Subducção", es: "Convergencia / Subducción", en: "Convergence / Subduction", de: "Konvergenz / Subduktion", fr: "Convergence / Subduction", it: "Convergenza / Subduzione", no: "Konvergens / Subduksjon", zh: "板块汇聚 / 俯冲" },
    desc: {
      pt: "Megafalha de interface entre duas placas convergentes; associada aos maiores sismos e tsunamis.",
      es: "Megafalla de interfaz entre dos placas convergentes; asociada a los mayores sismos y tsunamis.",
      en: "Megathrust plate-boundary interface capable of producing the largest earthquakes and tsunamis.",
      de: "Megathrust-Grenzfläche konvergierender Platten, verantwortlich für größte Beben und Tsunamis.",
      fr: "Mégafaille d'interface entre plaques convergentes, source des plus grands séismes et tsunamis.",
      it: "Megafaglia di interfaccia tra placche convergenti, fonte dei terremoti più forti e tsunami.",
      no: "Megathrust-grenseflate mellom konvergerende plater som kan gi gigantiske skjelv og tsunamier.",
      zh: "两汇聚板块界面的巨型逆冲断层带，能孕育特大地震与海啸。"
    }
  },
  Normal: {
    wcGroup: "normal",
    label: { pt: "Normal", es: "Normal", en: "Normal", de: "Abschiebung", fr: "Normale", it: "Normale", no: "Normal", zh: "正断层" },
    regime: { pt: "Extensão crustal", es: "Extensión cortical", en: "Crustal extension", de: "Krustendehnung", fr: "Extension crustale", it: "Estensione crostale", no: "Skorpeforlengelse", zh: "地壳伸展" },
    desc: {
      pt: "O bloco superior (teto) desce em relação ao muro devido ao estiramento da litosfera.",
      es: "El bloque colgante desciende respecto al yacente debido al estiramiento de la litosfera.",
      en: "The hanging wall moves downward relative to the footwall as the crust stretches.",
      de: "Die Hangendscholle sinkt durch Dehnung der Lithosphäre relativ zur Liegendscholle ab.",
      fr: "Le compartiment supérieur descend sous l'effet de l'étirement de la croûte.",
      it: "Il blocco di tetto scende rispetto al letto per stiramento della litosfera.",
      no: "Hengveggen glir nedover i forhold til liggeveggen når jordskorpen strekkes.",
      zh: "在岩石圈伸展拉张作用下，上盘相对下盘向下滑动。"
    }
  },
  Dextral: {
    wcGroup: "strike-slip",
    label: { pt: "Desligamento direito (Dextral)", es: "Desgarre dextral", en: "Right-lateral (Dextral)", de: "Rechtslateral (Dextral)", fr: "Décrochement dextre", it: "Trascorrente destra", no: "Høyrelateral (Dekstral)", zh: "右旋走滑" },
    regime: { pt: "Cisalhamento horizontal", es: "Cizallamiento horizontal", en: "Horizontal shear", de: "Horizontale Scherung", fr: "Cisaillement horizontal", it: "Taglio orizzontale", no: "Horisontal skjær", zh: "水平剪切" },
    desc: {
      pt: "Movimento lateral onde o bloco oposto se desloca para a direita do observador.",
      es: "Desplazamiento lateral donde el bloque opuesto se mueve hacia la derecha del observador.",
      en: "Lateral strike-slip motion where the block across the fault moves to the right.",
      de: "Seitliche Blattverschiebung, bei der sich die gegenüberliegende Scholle nach rechts bewegt.",
      fr: "Mouvement latéral où le compartiment opposé se déplace vers la droite.",
      it: "Movimento laterale in cui il blocco opposto si sposta verso destra.",
      no: "Sideveis bevegelse der den motsatte blokken flytter seg mot høyre.",
      zh: "沿走向发生水平错动，对面盘相对观察者向右移动。"
    }
  },
  Sinistral: {
    wcGroup: "strike-slip",
    label: { pt: "Desligamento esquerdo (Sinistral)", es: "Desgarre sinistral", en: "Left-lateral (Sinistral)", de: "Linkslateral (Sinistral)", fr: "Décrochement senestre", it: "Trascorrente sinistra", no: "Venstrelateral (Sinistral)", zh: "左旋走滑" },
    regime: { pt: "Cisalhamento horizontal", es: "Cizallamiento horizontal", en: "Horizontal shear", de: "Horizontale Scherung", fr: "Cisaillement horizontal", it: "Taglio orizzontale", no: "Horisontal skjær", zh: "水平剪切" },
    desc: {
      pt: "Movimento lateral onde o bloco oposto se desloca para a esquerda do observador.",
      es: "Desplazamiento lateral donde el bloque opuesto se mueve hacia la izquierda del observador.",
      en: "Lateral strike-slip motion where the block across the fault moves to the left.",
      de: "Seitliche Blattverschiebung, bei der sich die gegenüberliegende Scholle nach links bewegt.",
      fr: "Mouvement latéral où le compartiment opposé se déplace vers la gauche.",
      it: "Movimento laterale in cui il blocco opposto si sposta verso sinistra.",
      no: "Sideveis bevegelse der den motsatte blokken flytter seg mot venstre.",
      zh: "沿走向发生水平错动，对面盘相对观察者向左移动。"
    }
  },
  "Strike-Slip": {
    wcGroup: "strike-slip",
    label: { pt: "Desligamento", es: "Desgarre", en: "Strike-slip", de: "Blattverschiebung", fr: "Décrochement", it: "Trascorrente", no: "Horisontalforkastning", zh: "走滑断层" },
    regime: { pt: "Cisalhamento horizontal", es: "Cizallamiento horizontal", en: "Horizontal shear", de: "Horizontale Scherung", fr: "Cisaillement horizontal", it: "Taglio orizzontale", no: "Horisontal skjær", zh: "水平剪切" },
    desc: {
      pt: "Deslocamento predominantemente horizontal paralelo ao plano da falha.",
      es: "Desplazamiento predominantemente horizontal paralelo al rumbo de la falla.",
      en: "Predominantly horizontal motion parallel to the strike of the fault plane.",
      de: "Vorwiegend horizontale Verschiebung parallel zum Streichen der Verwerfung.",
      fr: "Déplacement principalement horizontal parallèle au plan de faille.",
      it: "Spostamento prevalentemente orizzontale parallelo al piano di faglia.",
      no: "Hovedsakelig horisontal forskyvning parallelt med forkastningsplanet.",
      zh: "两盘主要沿断层走向发生水平相对位移。"
    }
  },
  Sinistral_Transform: { wcGroup: "strike-slip", alias: "Sinistral" },
  Dextral_Transform: { wcGroup: "strike-slip", alias: "Dextral" },
  "Sinistral-Reverse": {
    wcGroup: "all",
    label: { pt: "Oblíqua (Sinistral-Inversa)", es: "Oblicua (Sinistral-Inversa)", en: "Oblique (Sinistral-Reverse)", de: "Schräg (Sinistral-Aufschiebung)", fr: "Oblique (Senestre-Inverse)", it: "Obliqua (Sinistra-Inversa)", no: "Skrå (Sinistral-Revers)", zh: "左旋逆冲斜滑" },
    regime: { pt: "Transpressão", es: "Transpresión", en: "Transpression", de: "Transpression", fr: "Transpression", it: "Transpressione", no: "Transpresjon", zh: "走滑挤压" },
    desc: { pt: "Combina desligamento esquerdo com componente compressiva inversa.", es: "Combina movimiento lateral izquierdo con componente inversa compresiva.", en: "Combines left-lateral strike-slip with reverse compressional motion.", de: "Kombiniert linkslaterale Verschiebung mit kompressiver Aufschiebung.", fr: "Combine décrochement senestre et composante inverse.", it: "Combina movimento trascorrente sinistro e componente inversa.", no: "Kombinerer venstrelateral forskyvning med revers kompresjon.", zh: "兼有左旋走滑与逆冲挤压分量。" }
  },
  "Dextral-Reverse": {
    wcGroup: "all",
    label: { pt: "Oblíqua (Dextral-Inversa)", es: "Oblicua (Dextral-Inversa)", en: "Oblique (Dextral-Reverse)", de: "Schräg (Dextral-Aufschiebung)", fr: "Oblique (Dextre-Inverse)", it: "Obliqua (Destra-Inversa)", no: "Skrå (Dekstral-Revers)", zh: "右旋逆冲斜滑" },
    regime: { pt: "Transpressão", es: "Transpresión", en: "Transpression", de: "Transpression", fr: "Transpression", it: "Transpressione", no: "Transpresjon", zh: "走滑挤压" },
    desc: { pt: "Combina desligamento direito com componente compressiva inversa.", es: "Combina movimiento lateral derecho con componente inversa compresiva.", en: "Combines right-lateral strike-slip with reverse compressional motion.", de: "Kombiniert rechtslaterale Verschiebung mit kompressiver Aufschiebung.", fr: "Combine décrochement dextre et composante inverse.", it: "Combina movimento trascorrente destro e componente inversa.", no: "Kombinerer høyrelateral forskyvning med revers kompresjon.", zh: "兼有右旋走滑与逆冲挤压分量。" }
  },
  "Reverse-Dextral": { wcGroup: "all", alias: "Dextral-Reverse" },
  "Reverse-Sinistral": { wcGroup: "all", alias: "Sinistral-Reverse" },
  "Sinistral-Normal": {
    wcGroup: "all",
    label: { pt: "Oblíqua (Sinistral-Normal)", es: "Oblicua (Sinistral-Normal)", en: "Oblique (Sinistral-Normal)", de: "Schräg (Sinistral-Abschiebung)", fr: "Oblique (Senestre-Normale)", it: "Obliqua (Sinistra-Normale)", no: "Skrå (Sinistral-Normal)", zh: "左旋正断斜滑" },
    regime: { pt: "Transtensão", es: "Transtensión", en: "Transtension", de: "Transtension", fr: "Transtension", it: "Transtensione", no: "Transtensjon", zh: "走滑拉张" },
    desc: { pt: "Combina desligamento esquerdo com extensão normal.", es: "Combina movimiento lateral izquierdo con extensión normal.", en: "Combines left-lateral strike-slip with normal extensional motion.", de: "Kombiniert linkslaterale Verschiebung mit Abschiebung.", fr: "Combine décrochement senestre et extension normale.", it: "Combina movimento trascorrente sinistro ed estensione normale.", no: "Kombinerer venstrelateral forskyvning med normal ekstensjon.", zh: "兼有左旋走滑与正断拉张分量。" }
  },
  "Dextral-Normal": {
    wcGroup: "all",
    label: { pt: "Oblíqua (Dextral-Normal)", es: "Oblicua (Dextral-Normal)", en: "Oblique (Dextral-Normal)", de: "Schräg (Dextral-Abschiebung)", fr: "Oblique (Dextre-Normale)", it: "Obliqua (Destra-Normale)", no: "Skrå (Dekstral-Normal)", zh: "右旋正断斜滑" },
    regime: { pt: "Transtensão", es: "Transtensión", en: "Transtension", de: "Transtension", fr: "Transtension", it: "Transtensione", no: "Transtensjon", zh: "走滑拉张" },
    desc: { pt: "Combina desligamento direito com extensão normal.", es: "Combina movimiento lateral derecho con extensión normal.", en: "Combines right-lateral strike-slip with normal extensional motion.", de: "Kombiniert rechtslaterale Verschiebung mit Abschiebung.", fr: "Combine décrochement dextre et extension normale.", it: "Combina movimento trascorrente destro ed estensione normale.", no: "Kombinerer høyrelateral forskyvning med normal ekstensjon.", zh: "兼有右旋走滑与正断拉张分量。" }
  },
  "Normal-Dextral": { wcGroup: "all", alias: "Dextral-Normal" }
};

export const MAG_TYPE_I18N = {
  mw: { pt: "Magnitude de Momento (energia total da rutura; padrão para sismos moderados/fortes).", es: "Magnitud de Momento (energía total de ruptura; estándar moderno).", en: "Moment Magnitude (total rupture energy; modern standard for moderate/large quakes).", de: "Momenten-Magnitude (gesamte Bruchenergie; moderner Standard).", fr: "Magnitude de moment (énergie totale de rupture ; standard moderne).", it: "Magnitudo momento (energia totale della rottura; standard moderno).", no: "Momentmagnitude (total bruddenergi; moderne standard).", zh: "矩震级（衡量断层破裂总能量，为中强震现代标准）。" },
  mww: { pt: "Magnitude de Momento (fase W — referência global para grandes sismos).", es: "Magnitud de Momento fase W (referencia global para grandes terremotos).", en: "W-phase Moment Magnitude (global reference for major earthquakes).", de: "W-Phasen-Momenten-Magnitude (globale Referenz für Großbeben).", fr: "Magnitude de moment phase W (référence globale pour les séismes majeurs).", it: "Magnitudo momento fase W (riferimento globale per grandi sismi).", no: "W-fase momentmagnitude (global referanse for store skjelv).", zh: "W 相矩震级（强震与特大地震的全球基准测定）。" },
  mwb: { pt: "Magnitude de Momento de ondas volumétricas.", es: "Magnitud de Momento de ondas internas.", en: "Body-wave Moment Magnitude.", de: "Raumwellen-Momenten-Magnitude.", fr: "Magnitude de moment des ondes de volume.", it: "Magnitudo momento delle onde di volume.", no: "Rom-bølge momentmagnitude.", zh: "体波矩震级。" },
  mwc: { pt: "Magnitude de Momento centróide.", es: "Magnitud de Momento centroide.", en: "Centroid Moment Magnitude.", de: "Zentroid-Momenten-Magnitude.", fr: "Magnitude de moment centroïde.", it: "Magnitudo momento centroide.", no: "Sentroid momentmagnitude.", zh: "质心矩震级。" },
  mwr: { pt: "Magnitude de Momento regional.", es: "Magnitud de Momento regional.", en: "Regional Moment Magnitude.", de: "Regionale Momenten-Magnitude.", fr: "Magnitude de moment régionale.", it: "Magnitudo momento regionale.", no: "Regional momentmagnitude.", zh: "区域矩震级。" },
  ml: { pt: "Magnitude Local (escala de Richter adaptada para distâncias regionais).", es: "Magnitud Local (escala de Richter regional).", en: "Local Magnitude (Richter scale for regional events).", de: "Lokalmagnitude (Richterskala für regionale Beben).", fr: "Magnitude locale (échelle de Richter régionale).", it: "Magnitudo locale (scala Richter regionale).", no: "Lokal magnitude (Richterskala for regionale skjelv).", zh: "近震震级（适用于区域地震的里氏震级）。" },
  mb: { pt: "Magnitude de ondas volumétricas (ondas P em telesismos).", es: "Magnitud de ondas internas (ondas P en telesismos).", en: "Body-wave Magnitude (teleseismic P-waves).", de: "Raumwellen-Magnitude (teleseismische P-Wellen).", fr: "Magnitude des ondes de volume (ondes P télésismiques).", it: "Magnitudo delle onde di volume (onde P).", no: "Rombølge-magnitude (teleseismiske P-bølger).", zh: "体波震级（基于远震 P 波振幅）。" },
  md: { pt: "Magnitude de duração (usada em microssismos locais).", es: "Magnitud de duración (usada en microsismos locales).", en: "Duration Magnitude (used for small local microquakes).", de: "Dauermagnitude (für lokale Mikrobeben).", fr: "Magnitude de durée (utilisée pour les microséismes locaux).", it: "Magnitudo di durata (per microsismi locali).", no: "Varighetsmagnitude (brukt for små lokale skjelv).", zh: "持续时间震级（常用于地方微震）。" },
  ms: { pt: "Magnitude de ondas superficiais.", es: "Magnitud de ondas superficiales.", en: "Surface-wave Magnitude.", de: "Oberflächenwellen-Magnitude.", fr: "Magnitude des ondes de surface.", it: "Magnitudo delle onde superficiali.", no: "Overflatebølge-magnitude.", zh: "面波震级。" }
};

export const CATALOG_REGIONS_I18N = {
  UCERF3: { pt: "Califórnia, EUA", es: "California, EE. UU.", en: "California, USA", de: "Kalifornien, USA", fr: "Californie, États-Unis", it: "California, USA", no: "California, USA", zh: "美国加利福尼亚" },
  AUS_FSD: { pt: "Austrália", es: "Australia", en: "Australia", de: "Australien", fr: "Australie", it: "Australia", no: "Australia", zh: "澳大利亚" },
  "Active Tectonics of the Andes": { pt: "Cordilheira dos Andes, América do Sul", es: "Cordillera de los Andes, Sudamérica", en: "Andes Cordillera, South America", de: "Anden, Südamerika", fr: "Cordillère des Andes, Amérique du Sud", it: "Cordigliera delle Ande, Sud America", no: "Andesfjellene, Sør-Amerika", zh: "南美洲安第斯山脉" },
  Macgregor_AfricaFaults: { pt: "Rift da África Oriental", es: "Rift de África Oriental", en: "East African Rift", de: "Ostafrikanischer Grabenbruch", fr: "Rift est-africain", it: "Rift dell'Africa orientale", no: "Den østafrikanske riftdalen", zh: "东非大裂谷" },
  EMME: { pt: "Médio Oriente, Anatólia e Cáucaso", es: "Oriente Medio, Anatolia y Cáucaso", en: "Middle East, Anatolia & Caucasus", de: "Naher Osten, Anatolien & Kaukasus", fr: "Moyen-Orient, Anatolie et Caucase", it: "Medio Oriente, Anatolia e Caucaso", no: "Midtøsten, Anatolia og Kaukasus", zh: "中东、安纳托利亚与高加索" }
};

export const WC_REGIMES_I18N = {
  normal: { pt: "Falha Normal", es: "Falla Normal", en: "Normal fault", de: "Abschiebung", fr: "Faille normale", it: "Faglia normale", no: "Normalforkastning", zh: "正断层" },
  reverse: { pt: "Falha Inversa", es: "Falla Inversa", en: "Reverse fault", de: "Aufschiebung", fr: "Faille inverse", it: "Faglia inversa", no: "Reversforkastning", zh: "逆断层" },
  "strike-slip": { pt: "Desligamento", es: "Desgarre", en: "Strike-slip", de: "Blattverschiebung", fr: "Décrochement", it: "Trascorrente", no: "Horisontalforkastning", zh: "走滑断层" },
  all: { pt: "Regime geral", es: "Régimen general", en: "All slip types", de: "Allgemein", fr: "Régime général", it: "Regime generale", no: "Generelt regime", zh: "通用回归" }
};

export const METHODOLOGY_CONTENT = {
  pt: `
  <section class="method-section" data-section="sources">
    <h3>1. Fontes de dados, créditos e referência espacial</h3>
    <p>O mapa usa projeção <strong>Web Mercator (EPSG:3857)</strong> sobre o datum <strong>WGS 84 (EPSG:4326)</strong>. Todas as distâncias e áreas são calculadas <strong>geodesicamente na esfera terrestre</strong> (<code>R = 6 371 km</code>) para eliminar distorções de projeção.</p>
    <ul class="method-list">
      <li><strong>Sismos (Agregado USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS Earthquake Hazards Program</a> (global: <code>1h</code>, <code>24h</code>, <code>7d</code>),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal — <code>7.json</code> Continente/Madeira e <code>3.json</code> Açores; registos sentinela <code>-99.0</code> excluídos),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Mediterrânico + global, FDSN GeoJSON, <em>CC BY 4.0</em>) e
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (Nova Zelândia e arco de Kermadec, <code>MMI ≥ 2</code>).
        Eventos coincidentes (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) são fundidos automaticamente com prioridade regional: <strong>IPMA</strong> na Ibéria/Macaronésia, <strong>GeoNet</strong> na Nova Zelândia e <strong>USGS/EMSC</strong> no resto do globo.</li>
      <li><strong>Falhas Geológicas:</strong> 2 000 elementos do catálogo <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a> (<em>UCERF3</em>, <em>Andes</em>, <em>EMME</em>, <em>Macgregor Africa</em>, <em>AUS_FSD</em>).</li>
      <li><strong>Placas Tectónicas:</strong> 17 polígonos representando as 15 principais placas litosféricas globais (modelo <a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Sismos — Energia e perceção</h3>
    <div class="formula-card"><div class="formula-title">Energia sísmica (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E em Joules)</code><p class="formula-note">Cada +1,0 de magnitude liberta cerca de <strong>31,6× mais energia</strong> (1 t TNT ≈ 4,184 × 10⁹ J).</p></div>
    <div class="formula-card"><div class="formula-title">Raio visual de perceção (aproximação empírica)</div><code class="formula-eq">R(M) = round(2.5 × 2^max(0, M)) km</code><p class="formula-note">Referência visual de ordem de grandeza; a atenuação real depende também da profundidade e geologia local.</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Falhas geológicas — Haversine e Wells &amp; Coppersmith</h3>
    <div class="formula-card"><div class="formula-title">Comprimento geodésico (Haversine)</div><code class="formula-eq">d = 2R · arcsin(√[sin²(Δφ/2) + cos(φ₁)·cos(φ₂)·sin²(Δλ/2)])</code><p class="formula-note">Recalcula em km o comprimento real da polilinha (no GeoJSON bruto, <code>Shape__Length</code> vem em graus °).</p></div>
    <div class="formula-card"><div class="formula-title">Magnitude potencial máxima (Wells &amp; Coppersmith, 1994)</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L em km)</code><p class="formula-note">Normal (<code>4.86, 1.32</code>), Inversa (<code>5.00, 1.22</code>), Desligamento (<code>5.16, 1.12</code>), Geral (<code>5.08, 1.16</code>). Em megafalhas &gt; 500 km, a rutura ocorre por segmentos (limitado a 500 km).</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Placas tectónicas — Área esférica e análise espacial</h3>
    <div class="formula-card"><div class="formula-title">Área geodésica real (Excesso Esférico — Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Corrige a distorção de <code>Shape__Area</code> (°²), somando ≈ 510,1 M km² na esfera terrestre.</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Ferramentas de observatório e análise espacial</h3>
    <ul class="method-list">
      <li><strong>Buffers pulsantes (24h):</strong> Os anéis em expansão destacam a sismicidade recente (<code>≤ 1h</code> mais rápido; <code>≤ 24h</code> com <code>M ≥ 2.0</code>), mantendo o ponto central sólido e legível.</li>
      <li><strong>Corte em Profundidade 2D (Wadati–Benioff):</strong> Projeta ortogonalmente os hipocentros num corredor de <code>±100 km</code> ao longo do transeto <code>A → B</code>, revelando planos de subducção e profundidade focal.</li>
      <li><strong>Detetor de Enxames (Swarm Radar):</strong> Identifica aglomerados espaciais com <code>≥ 5</code> eventos num raio de <code>35 km</code> para sinalizar crises ou sequências de réplicas.</li>
      <li><strong>Mecanismos Focais (Beachballs):</strong> Projeção estereográfica de áreas iguais (hemisfério inferior, rede de Schmidt) dos planos nodais (<em>strike, dip, rake</em>) do Tensor de Momento USGS, distinguindo quadrantes de compressão e dilatação.</li>
      <li><strong>Falha Mais Próxima e Filtragem Espacial:</strong> Calcula a distância geodésica à falha ativa mais próxima e permite isolar sismos contidos numa placa ou no corredor de <code>100 km</code> de uma falha.</li>
      <li><strong>Simulador de Tsunami (<code>c = √(g·H)</code> &amp; Lei de Green):</strong> Isócronas de chegada (<code>15m, 30m, 1h, 2h, 3h</code>) a partir da velocidade de onda longa em oceano profundo (<code>~713 km/h</code> para <code>H = 4 000 m</code>) e fator de amplificação costeira <code>(H₁/H₂)^(1/4)</code>. Modelo isotrópico didático; alertas oficiais: IPMA / NEAMTWS / PTWC.</li>
    </ul>
  </section>`,

  en: `
  <section class="method-section" data-section="sources">
    <h3>1. Data sources, credits &amp; spatial reference</h3>
    <p>The map uses <strong>Web Mercator (EPSG:3857)</strong> over datum <strong>WGS 84 (EPSG:4326)</strong>. All lengths and areas in detail cards are calculated <strong>geodesically on the sphere</strong> (<code>R = 6,371 km</code>) to eliminate projection distortion.</p>
    <ul class="method-list">
      <li><strong>Earthquakes (Combined USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS Earthquake Hazards Program</a> (global: <code>1h</code>, <code>24h</code>, <code>7d</code>),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal — <code>7.json</code> Mainland/Madeira &amp; <code>3.json</code> Azores; sentinel <code>-99.0</code> excluded),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Med + global FDSN GeoJSON, <em>CC BY 4.0</em>), and
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (New Zealand &amp; Kermadec arc, <code>MMI ≥ 2</code>).
        Cross-agency duplicates (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) are merged automatically with regional priority: <strong>IPMA</strong> in Iberia/Macaronesia, <strong>GeoNet</strong> in New Zealand, and <strong>USGS/EMSC</strong> elsewhere.</li>
      <li><strong>Active Faults:</strong> 2,000 fault traces from <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a> (<em>UCERF3</em>, <em>Andes</em>, <em>EMME</em>, <em>Macgregor Africa</em>, <em>AUS_FSD</em>).</li>
      <li><strong>Tectonic Plates:</strong> 17 polygons covering the 15 major lithospheric plates (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Earthquakes — Seismic energy & felt radius</h3>
    <div class="formula-card"><div class="formula-title">Seismic Energy Release (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E in Joules)</code><p class="formula-note">Each +1.0 magnitude step releases ~<strong>31.6× more energy</strong> (1 metric ton TNT = 4.184 × 10⁹ J).</p></div>
    <div class="formula-card"><div class="formula-title">Visual felt perception radius (empirical indicator)</div><code class="formula-eq">R(M) = round(2.5 × 2^max(0, M)) km</code><p class="formula-note">Didactic order-of-magnitude indicator; real shaking attenuation depends on focal depth and site geology.</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Active faults — Haversine & Wells &amp; Coppersmith</h3>
    <div class="formula-card"><div class="formula-title">Geodesic length (Haversine formula)</div><code class="formula-eq">d = 2R · arcsin(√[sin²(Δφ/2) + cos(φ₁)·cos(φ₂)·sin²(Δλ/2)])</code><p class="formula-note">Computes true surface length in km (unlike raw GeoJSON <code>Shape__Length</code> stored in unprojected degrees °).</p></div>
    <div class="formula-card"><div class="formula-title">Theoretical maximum magnitude (Wells &amp; Coppersmith, 1994)</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L in km)</code><p class="formula-note">Normal (<code>4.86, 1.32</code>), Reverse (<code>5.00, 1.22</code>), Strike-Slip (<code>5.16, 1.12</code>), All (<code>5.08, 1.16</code>). For megafaults &gt; 500 km, ruptures occur in segments (capped at 500 km).</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Tectonic plates — Spherical area & spatial analysis</h3>
    <div class="formula-card"><div class="formula-title">True spherical area (Spherical Excess — Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Eliminates high-latitude distortion in raw <code>Shape__Area</code> (°²), summing to Earth's ~510.1 M km² surface.</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Observatory &amp; spatial analysis tools</h3>
    <ul class="method-list">
      <li><strong>24h Pulsing Buffers:</strong> Expanding fade-out rings highlight recent activity (<code>≤ 1h</code> faster cycle; <code>≤ 24h</code> with <code>M ≥ 2.0</code>) while keeping epicenter symbols solid.</li>
      <li><strong>2D Depth Cross-Section (Wadati–Benioff):</strong> Orthogonally projects hypocenters within a <code>±100 km</code> corridor along transect <code>A → B</code> to visualize dipping subduction slabs and focal depth distribution.</li>
      <li><strong>Swarm Radar:</strong> Automatically flags spatial clusters of <code>≥ 5</code> events within <code>35 km</code> to spotlight active seismic swarms or aftershock sequences.</li>
      <li><strong>Focal Mechanisms (Beachballs):</strong> Lower-hemisphere equal-area (Schmidt net) stereographic projection from USGS Moment Tensor nodal planes (<em>strike, dip, rake</em>), separating compressional and dilatational quadrants.</li>
      <li><strong>Nearest Active Fault &amp; Spatial Filtering:</strong> Computes geodesic distance to the closest active fault and supports filtering earthquakes inside a plate or within a <code>100 km</code> fault buffer.</li>
      <li><strong>Tsunami Simulator (<code>c = √(g·H)</code> &amp; Green's Law):</strong> Arrival-time isochrones (<code>15m, 30m, 1h, 2h, 3h</code>) using deep-ocean shallow-water speed (<code>~713 km/h</code> at <code>H = 4,000 m</code>) and coastal shoaling factor <code>(H₁/H₂)^(1/4)</code>. Didactic isotropic model; official alerts: IPMA / NEAMTWS / PTWC.</li>
    </ul>
  </section>`,

  es: `
  <section class="method-section" data-section="sources">
    <h3>1. Fuentes de datos, créditos y referencia espacial</h3>
    <p>Proyección <strong>Web Mercator (EPSG:3857)</strong> sobre datum <strong>WGS 84</strong>. Todas las distancias y áreas se calculan <strong>geodésicamente sobre la esfera</strong> (<code>R = 6 371 km</code>).</p>
    <ul class="method-list">
      <li><strong>Sismos (Agregado USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a> (global),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal; centinela <code>-99.0</code> excluido),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Med + global, <em>CC BY 4.0</em>) y
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (Nueva Zelanda, <code>MMI ≥ 2</code>).
        Duplicados (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) se fusionan con prioridad regional: <strong>IPMA</strong> (Iberia), <strong>GeoNet</strong> (NZ) y <strong>USGS/EMSC</strong> en el resto.</li>
      <li><strong>Fallas:</strong> 2 000 trazas de <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a> (<em>UCERF3</em>, <em>Andes</em>, <em>EMME</em>, <em>Macgregor Africa</em>, <em>AUS_FSD</em>).</li>
      <li><strong>Placas:</strong> 17 polígonos de las 15 principales placas (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Sismos — Energía y percepción</h3>
    <div class="formula-card"><div class="formula-title">Energía sísmica (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E en Julios)</code><p class="formula-note">Cada +1,0 de magnitud libera ~<strong>31,6× más energía</strong> (1 t TNT ≈ 4,184 × 10⁹ J).</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Fallas — Haversine y Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">Longitud geodésica</div><code class="formula-eq">d = 2R · arcsin(√[sin²(Δφ/2) + cos(φ₁)·cos(φ₂)·sin²(Δλ/2)])</code></div>
    <div class="formula-card"><div class="formula-title">Magnitud potencial máxima</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L en km)</code><p class="formula-note">Normal (<code>4.86, 1.32</code>), Inversa (<code>5.00, 1.22</code>), Desgarre (<code>5.16, 1.12</code>). Megafallas &gt; 500 km limitadas por segmento.</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Placas — Área esférica real</h3>
    <div class="formula-card"><div class="formula-title">Exceso esférico (Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Corrige la distorsión de <code>Shape__Area</code> (°²) con suma global ≈ 510,1 M km².</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Herramientas de observatorio y análisis espacial</h3>
    <ul class="method-list">
      <li><strong>Buffers pulsantes (24h):</strong> Anillos en expansión para destacar sismos recientes (<code>≤ 1h</code> y <code>≤ 24h</code> con <code>M ≥ 2.0</code>) sin ocultar el símbolo central.</li>
      <li><strong>Corte en Profundidad 2D (Wadati–Benioff):</strong> Proyección ortogonal de hipocentros en un corredor de <code>±100 km</code> a lo largo del perfil <code>A → B</code> para observar zonas de subducción.</li>
      <li><strong>Detector de Enjambres:</strong> Agrupación espacial automática (<code>≥ 5</code> eventos en <code>35 km</code>) para localizar crisis o secuencias de réplicas.</li>
      <li><strong>Mecanismos Focales (Beachballs):</strong> Proyección estereográfica de igual área (hemisferio inferior) a partir de planos nodales (<em>strike, dip, rake</em>) del Tensor de Momento USGS.</li>
      <li><strong>Falla Más Cercana y Filtros Espaciales:</strong> Distancia geodésica a la falla activa más cercana y filtrado de sismos por placa o corredor de <code>100 km</code>.</li>
      <li><strong>Simulador de Tsunami (<code>c = √(g·H)</code> y Ley de Green):</strong> Isócronas de llegada (<code>15m, 30m, 1h, 2h, 3h</code>) con velocidad en océano profundo (<code>~713 km/h</code> para <code>H = 4 000 m</code>) y amplificación costera <code>(H₁/H₂)^(1/4)</code>. Modelo didáctico.</li>
    </ul>
  </section>`,

  de: `
  <section class="method-section" data-section="sources">
    <h3>1. Datenquellen, Nachweise &amp; Raumbezug</h3>
    <p>Projektion <strong>Web Mercator (EPSG:3857)</strong> auf <strong>WGS 84</strong>. Alle Längen und Flächen werden <strong>geodätisch auf der Kugel</strong> (<code>R = 6.371 km</code>) berechnet.</p>
    <ul class="method-list">
      <li><strong>Erdbeben (USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a> (global),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Med + global, <em>CC BY 4.0</em>) und
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (Neuseeland, <code>MMI ≥ 2</code>).
        Duplikate (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) werden mit regionaler Priorität (IPMA / GeoNet / USGS) zusammengeführt.</li>
      <li><strong>Verwerfungen:</strong> 2.000 Spuren aus <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a>.</li>
      <li><strong>Platten:</strong> 17 Polygone der 15 Hauptplatten (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Erdbeben — Seismische Energie</h3>
    <div class="formula-card"><div class="formula-title">Seismische Energie (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E in Joule)</code><p class="formula-note">+1,0 Magnitude entspricht ca. <strong>31,6× mehr Energie</strong> (1 t TNT ≈ 4,184 × 10⁹ J).</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Verwerfungen — Haversine &amp; Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">Geodätische Länge &amp; Max. Mw</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L in km, Haversine)</code><p class="formula-note">Abschiebung (<code>4.86, 1.32</code>), Aufschiebung (<code>5.00, 1.22</code>), Blattverschiebung (<code>5.16, 1.12</code>). Megaverwerfungen &gt; 500 km auf Einzelsegment begrenzt.</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Tektonische Platten — Sphärische Fläche</h3>
    <div class="formula-card"><div class="formula-title">Sphärischer Exzess (Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Ersetzt verzerrtes <code>Shape__Area</code> (°²); Summe ≈ 510,1 Mio. km².</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Observatoriums- &amp; Raumanalyse-Werkzeuge</h3>
    <ul class="method-list">
      <li><strong>24h-Pulsringe:</strong> Expandierende Ringe heben aktuelle Beben hervor (<code>≤ 1h</code> und <code>≤ 24h</code> ab <code>M ≥ 2.0</code>), ohne das Epizentrum zu verdecken.</li>
      <li><strong>2D-Tiefenprofil (Wadati–Benioff):</strong> Orthogonale Projektion der Hypozentren im <code>±100 km</code>-Korridor entlang <code>A → B</code> zur Darstellung von Subduktionszonen.</li>
      <li><strong>Schwarm-Radar:</strong> Erkennt Cluster mit <code>≥ 5</code> Beben im Radius von <code>35 km</code>.</li>
      <li><strong>Herdmechanismen (Beachballs):</strong> Flächentreue Projektion (untere Hemisphäre) der Knotenebenen (<em>Strike, Dip, Rake</em>) aus USGS-Momententensoren.</li>
      <li><strong>Nächste Verwerfung &amp; Raumfilter:</strong> Geodätischer Abstand zur nächsten aktiven Störung sowie Bebenfilter pro Platte oder <code>100 km</code>-Puffer.</li>
      <li><strong>Tsunami-Simulator (<code>c = √(g·H)</code> &amp; Green-Gesetz):</strong> Ankunfts-Isochronen (<code>15m, 30m, 1h, 2h, 3h</code>) mit Tiefseegeschwindigkeit (<code>~713 km/h</code> bei <code>4.000 m</code>) und Küstenverstärkung <code>(H₁/H₂)^(1/4)</code>.</li>
    </ul>
  </section>`,

  fr: `
  <section class="method-section" data-section="sources">
    <h3>1. Sources de données, crédits et référence spatiale</h3>
    <p>Projection <strong>Web Mercator (EPSG:3857)</strong> sur <strong>WGS 84</strong>. Toutes les longueurs et surfaces sont calculées <strong>géodésiquement sur la sphère</strong> (<code>R = 6 371 km</code>).</p>
    <ul class="method-list">
      <li><strong>Séismes (USGS + IPMA + EMSC + GeoNet) :</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a> (mondial),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Méd + mondial, <em>CC BY 4.0</em>) et
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (N.-Zélande, <code>MMI ≥ 2</code>).
        Les doublons (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) sont fusionnés avec priorité régionale (IPMA / GeoNet / USGS).</li>
      <li><strong>Failles :</strong> 2 000 tracés issus de <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a>.</li>
      <li><strong>Plaques :</strong> 17 polygones des 15 plaques majeures (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Séismes — Énergie sismique</h3>
    <div class="formula-card"><div class="formula-title">Énergie libérée (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E en Joules)</code><p class="formula-note">+1,0 de magnitude libère ~<strong>31,6× plus d'énergie</strong> (1 t TNT ≈ 4,184 × 10⁹ J).</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Failles — Haversine et Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">Longueur géodésique et Mw max.</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L en km, Haversine)</code><p class="formula-note">Normale (<code>4.86, 1.32</code>), Inverse (<code>5.00, 1.22</code>), Décrochement (<code>5.16, 1.12</code>). Plafonné à 500 km par segment pour les mégafailles.</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Plaques — Surface sphérique réelle</h3>
    <div class="formula-card"><div class="formula-title">Excès sphérique (Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Corrige la distorsion de <code>Shape__Area</code> (°²), total ≈ 510,1 M km².</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Outils d'observatoire et d'analyse spatiale</h3>
    <ul class="method-list">
      <li><strong>Halos pulsants (24h) :</strong> Anneaux en expansion signalant l'activité récente (<code>≤ 1h</code> et <code>≤ 24h</code> avec <code>M ≥ 2.0</code>) tout en gardant le symbole central lisible.</li>
      <li><strong>Coupe en profondeur 2D (Wadati–Benioff) :</strong> Projection orthogonale des hypocentres dans un corridor de <code>±100 km</code> le long de <code>A → B</code>.</li>
      <li><strong>Détecteur d'essaims :</strong> Repérage automatique des agrégats de <code>≥ 5</code> séismes dans un rayon de <code>35 km</code>.</li>
      <li><strong>Mécanismes au foyer (Beachballs) :</strong> Projection stéréographique équivalente (hémisphère inférieur) des plans nodaux (<em>strike, dip, rake</em>) du tenseur des moments USGS.</li>
      <li><strong>Faille la plus proche &amp; filtrage spatial :</strong> Distance géodésique à la faille active la plus proche et filtrage par plaque ou corridor de <code>100 km</code>.</li>
      <li><strong>Simulateur de Tsunami (<code>c = √(g·H)</code> &amp; Loi de Green) :</strong> Isochrones d'arrivée (<code>15m, 30m, 1h, 2h, 3h</code>) basées sur la vitesse en haute mer (<code>~713 km/h</code> à <code>4 000 m</code>) et l'amplification côtière <code>(H₁/H₂)^(1/4)</code>.</li>
    </ul>
  </section>`,

  it: `
  <section class="method-section" data-section="sources">
    <h3>1. Fonti dati, crediti e riferimento spaziale</h3>
    <p>Proiezione <strong>Web Mercator (EPSG:3857)</strong> su <strong>WGS 84</strong>. Tutte le distanze e aree sono calcolate <strong>geodeticamente sulla sfera</strong> (<code>R = 6.371 km</code>).</p>
    <ul class="method-list">
      <li><strong>Terremoti (USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a> (globale),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portogallo),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Med + globale, <em>CC BY 4.0</em>) e
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (Nuova Zelanda, <code>MMI ≥ 2</code>).
        I duplicati (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) sono uniti con priorità regionale (IPMA / GeoNet / USGS).</li>
      <li><strong>Faglie:</strong> 2.000 tracce da <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a>.</li>
      <li><strong>Placche:</strong> 17 poligoni delle 15 placche principali (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Terremoti — Energia sismica</h3>
    <div class="formula-card"><div class="formula-title">Energia liberata (Gutenberg &amp; Richter, 1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E in Joule)</code><p class="formula-note">+1,0 di magnitudo libera ~<strong>31,6× più energia</strong>.</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Faglie — Haversine e Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">Lunghezza geodetica e Mw max</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L in km, Haversine)</code><p class="formula-note">Normale (<code>4.86, 1.32</code>), Inversa (<code>5.00, 1.22</code>), Trascorrente (<code>5.16, 1.12</code>).</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Placche — Area sferica reale</h3>
    <div class="formula-card"><div class="formula-title">Eccesso sferico (Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Corregge la distorsione di <code>Shape__Area</code> (°²); somma globale ≈ 510,1 M km².</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Strumenti di osservatorio e analisi spaziale</h3>
    <ul class="method-list">
      <li><strong>Buffer pulsanti (24h):</strong> Anelli in espansione per evidenziare gli eventi recenti (<code>≤ 1h</code> e <code>≤ 24h</code> con <code>M ≥ 2.0</code>) mantenendo solido il simbolo centrale.</li>
      <li><strong>Sezione in profondità 2D (Wadati–Benioff):</strong> Proiezione ortogonale degli ipocentri in un corridoio di <code>±100 km</code> lungo il transetto <code>A → B</code>.</li>
      <li><strong>Radar Sciami:</strong> Rileva automaticamente cluster con <code>≥ 5</code> sismi entro <code>35 km</code>.</li>
      <li><strong>Meccanismi Focali (Beachballs):</strong> Proiezione stereografica equiareale (emisfero inferiore) dai piani nodali (<em>strike, dip, rake</em>) del Tensore Momento USGS.</li>
      <li><strong>Faglia più vicina e filtri spaziali:</strong> Distanza geodetica dalla faglia attiva più vicina e filtro per placca o corridoio di <code>100 km</code>.</li>
      <li><strong>Simulatore Tsunami (<code>c = √(g·H)</code> &amp; Legge di Green):</strong> Isocrone di arrivo (<code>15m, 30m, 1h, 2h, 3h</code>) con velocità oceanica (<code>~713 km/h</code> a <code>4.000 m</code>) e amplificazione costiera <code>(H₁/H₂)^(1/4)</code>.</li>
    </ul>
  </section>`,

  no: `
  <section class="method-section" data-section="sources">
    <h3>1. Datakilder, kreditering og romlig referanse</h3>
    <p>Projeksjon <strong>Web Mercator (EPSG:3857)</strong> på <strong>WGS 84</strong>. Alle avstander og arealer beregnes <strong>geodetisk på kulen</strong> (<code>R = 6 371 km</code>).</p>
    <ul class="method-list">
      <li><strong>Jordskjelv (USGS + IPMA + EMSC + GeoNet):</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a> (global),
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a> (Portugal),
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a> (Euro-Med + global, <em>CC BY 4.0</em>) og
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a> (New Zealand, <code>MMI ≥ 2</code>).
        Duplikater (<code>Δt ≤ 60 s</code>, <code>Δd ≤ 50 km</code>) slås sammen med regional prioritet (IPMA / GeoNet / USGS).</li>
      <li><strong>Forkastninger:</strong> 2 000 linjer fra <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a>.</li>
      <li><strong>Plater:</strong> 17 polygoner for de 15 hovedplatene (<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>).</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. Jordskjelv — Seismisk energi</h3>
    <div class="formula-card"><div class="formula-title">Gutenberg &amp; Richter (1956)</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E i Joule)</code><p class="formula-note">+1,0 i magnitude tilsvarer ~<strong>31,6× mer energi</strong>.</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. Forkastninger — Haversine &amp; Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">Geodetisk lengde og maks Mw</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L i km)</code><p class="formula-note">Normal (<code>4.86, 1.32</code>), Revers (<code>5.00, 1.22</code>), Horisontal (<code>5.16, 1.12</code>).</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. Plater — Sfærisk areal</h3>
    <div class="formula-card"><div class="formula-title">Sfærisk eksess (Chamberlain &amp; Duquette, 2007)</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">Korrigerer <code>Shape__Area</code> (°²); totalt ≈ 510,1 mill. km².</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. Observatorie- og romlige analyseverktøy</h3>
    <ul class="method-list">
      <li><strong>24t pulserende buffere:</strong> Ekspanderende ringer fremhever nylige skjelv (<code>≤ 1t</code> og <code>≤ 24t</code> med <code>M ≥ 2.0</code>) mens senterpunktet forblir solid.</li>
      <li><strong>2D dybdesnitt (Wadati–Benioff):</strong> Ortogonal projeksjon av hyposentre innenfor <code>±100 km</code> langs profilet <code>A → B</code>.</li>
      <li><strong>Svermradar:</strong> Oppdager automatisk klynger med <code>≥ 5</code> skjelv innenfor <code>35 km</code>.</li>
      <li><strong>Fokalmekanismer (Beachballs):</strong> Arealbevarende projeksjon (nedre halvkule) av nodalplan (<em>strike, dip, rake</em>) fra USGS momenttensorer.</li>
      <li><strong>Nærmeste forkastning og romfilter:</strong> Geodetisk avstand til nærmeste aktive forkastning samt filtrering per plate eller <code>100 km</code>-korridor.</li>
      <li><strong>Tsunami-simulator (<code>c = √(g·H)</code> &amp; Greens lov):</strong> Ankomst-isokroner (<code>15m, 30m, 1h, 2h, 3h</code>) med dyphavshastighet (<code>~713 km/t</code> ved <code>4 000 m</code>) og kystforsterkning <code>(H₁/H₂)^(1/4)</code>.</li>
    </ul>
  </section>`,

  zh: `
  <section class="method-section" data-section="sources">
    <h3>1. 数据源、致谢与空间参考</h3>
    <p>地图采用基于 <strong>WGS 84</strong> 的 <strong>Web Mercator (EPSG:3857)</strong> 投影，所有长度与面积均在地球球面上按<strong>测地线</strong>（<code>R = 6,371 km</code>）精确计算。</p>
    <ul class="method-list">
      <li><strong>地震目录（USGS + IPMA + EMSC + GeoNet）：</strong>
        <a href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">USGS</a>（全球）、
        <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a>（葡萄牙）、
        <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC-CSEM SeismicPortal</a>（欧地中海与全球，<em>CC BY 4.0</em>）及
        <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a>（新西兰，<code>MMI ≥ 2</code>）。
        跨机构重复事件（<code>Δt ≤ 60 s</code>、<code>Δd ≤ 50 km</code>）按区域优先级自动去重合并。</li>
      <li><strong>活动断层：</strong> 来自 <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Global Active Faults</a> 的 2,000 条断层迹线。</li>
      <li><strong>构造板块：</strong> 覆盖全球 15 个主要岩石圈板块的 17 个多边形（<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener noreferrer">PB2002 / Bird, 2003</a>）。</li>
    </ul>
  </section>
  <section class="method-section" data-section="earthquake">
    <h3>2. 地震 — 能量释放与影响半径</h3>
    <div class="formula-card"><div class="formula-title">地震波能量公式（Gutenberg &amp; Richter, 1956）</div><code class="formula-eq">log₁₀(E) = 4.8 + 1.5 · M &nbsp;&nbsp;(E 单位：焦耳 J)</code><p class="formula-note">震级每增加 <strong>1.0</strong>，释放能量约增加 <strong>31.6 倍</strong>（1 吨 TNT ≈ 4.184 × 10⁹ J）。</p></div>
  </section>
  <section class="method-section" data-section="fault">
    <h3>3. 断层 — Haversine 测地线长度与 Wells &amp; Coppersmith (1994)</h3>
    <div class="formula-card"><div class="formula-title">大地测量长度与理论最大震级</div><code class="formula-eq">Mw = a + b · log₁₀(L) &nbsp;&nbsp;(L 单位：km)</code><p class="formula-note">正断层 (<code>4.86, 1.32</code>)、逆断层 (<code>5.00, 1.22</code>)、走滑断层 (<code>5.16, 1.12</code>)、综合 (<code>5.08, 1.16</code>)。超过 500 km 的超长断层按单次分段上限（500 km）估算。</p></div>
  </section>
  <section class="method-section" data-section="plate">
    <h3>4. 构造板块 — 球面面积与实时空间叠加分析</h3>
    <div class="formula-card"><div class="formula-title">球面角盈面积公式（Chamberlain &amp; Duquette, 2007）</div><code class="formula-eq">A = (R² / 2) · | Σ (λᵢ₊₁ − λᵢ) · (2 + sin φᵢ + sin φᵢ₊₁) |</code><p class="formula-note">修正原始 GeoJSON 中以平方度（<code>°²</code>）存储的 <code>Shape__Area</code> 变形，全球板块总面积约 5.101 亿 km²。</p></div>
  </section>
  <section class="method-section" data-section="observatory">
    <h3>5. 观测台与空间分析工具</h3>
    <ul class="method-list">
      <li><strong>24 小时脉冲波纹：</strong> 扩散淡出环标示近期活动（<code>≤ 1h</code> 更快；<code>≤ 24h</code> 且 <code>M ≥ 2.0</code>），中心震中符号保持清晰。</li>
      <li><strong>二维深度剖面（和达-贝尼奥夫带）：</strong> 将剖面 <code>A → B</code> 两侧 <code>±100 km</code> 走廊内的震源正交投影，直观展示俯冲板片与震源深度分布。</li>
      <li><strong>震群雷达：</strong> 自动识别 <code>35 km</code> 半径内 <code>≥ 5</code> 次地震的时空聚集区。</li>
      <li><strong>震源机制解（震源球）：</strong> 基于 USGS 矩张量节面（<em>走向、倾角、滑动角</em>）的下半球等面积施密特网投影。</li>
      <li><strong>最近活动断层与空间筛选：</strong> 计算至最近活动断层的测地线距离，并支持按板块多边形或断层 <code>100 km</code> 缓冲区筛选地震。</li>
      <li><strong>海啸传播模拟（<code>c = √(g·H)</code> 与格林定律）：</strong> 基于深海长波波速（<code>H = 4,000 m</code> 时约 <code>713 km/h</code>）绘制 <code>15m–3h</code> 到达等时线及近岸浅化放大系数 <code>(H₁/H₂)^(1/4)</code>（教学模型）。</li>
    </ul>
  </section>`
};
