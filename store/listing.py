# Store listing text for the App Store and Google Play, in every language the app speaks.
# Run `python3 store/listing.py` to (re)write store.config.json (App Store, via `eas metadata:push`)
# and store/google-play/<lang>/*.txt (Google Play Console). Nothing here submits anything.
import json, pathlib, re

L = {}
L["en"] = dict(
 title="StayOdds: Hotel Score Compare",
 subtitle="Real guests vs the critics",
 promo="Compare 3,900+ luxury hotels by real guest scores, critics & our stays — now with a multi-hotel Trip Builder, live multi-night room pricing & route map share cards.",
 short="Compare 3,900+ luxury hotels by real guests, critics, live prices & trip maps.",
 keywords="luxury hotel,hotel reviews,trip planner,compare,maldives,michelin,resort,villa,live prices,travel",
 notes="""What's new in StayOdds 1.0.1:
• New Trip Builder: string together multi-hotel itineraries, check live multi-night room pricing in GBP, EUR, USD and 6 more currencies, log flights & transfers, export to Apple/Google Calendar (.ics), and share a branded Trip Card with an embedded route map.
• Expanded to 3,900+ luxury hotels including 2026 MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure World's Best 100 & LA LISTE Top 1000.
• Upgraded 3D Apple Maps globe with StayOdds score-pill pins and a synced swipeable hotel carousel.
• Redesigned ShareCard comparisons, full Dark Mode across Insights and Deals, and refined iPhone Duo, foldable and iPad layouts.""",
 description="""StayOdds helps you choose a luxury hotel the honest way: by what real guests say, what the critics think and what we found when we stayed there ourselves.

Every hotel gets a StayOdds %, your odds of a great stay, worked out from verified guest reviews, the leading critics' lists (MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure & LA LISTE) and, for the hotels we've filmed, our own stay.

WHAT YOU CAN DO
• Plan multi-hotel trips: build custom itineraries, fetch live multi-night room prices in GBP, EUR, USD and 6 more currencies, log flights or transfers between stops, export straight to Calendar (.ics), and share a Trip Card with your route map
• Describe your trip in plain English, like "sunny Caribbean in January", and see hotels that fit
• Compare two or three hotels side by side with an instant winner spotlight and shareable comparison cards
• Explore 3,900+ luxury hotels on an interactive 3D satellite globe and map with StayOdds score pins
• See where critics and guests disagree, which luxury brands beat their price level, and where the best value is
• Watch full hotel reviews and travel shorts from The Uncharted Itinerary
• Check Christmas, Easter and peak holiday dates alongside the best dry-weather months to go

MADE FOR BIG SCREENS & DARK MODE
Built natively for phones, foldables and tablets: side-by-side comparisons and dual-column Guest Insights on open foldables, native system rail and hinge-aware layouts on iPhone Duo and Pixel Fold, full split-pane views on iPad, and adaptive Dark Mode across every screen.

HONEST BY DESIGN
No sign-up and no ads in the app. Nothing is invented: ratings come only from real published sources. If you book through one of our links we may earn a small commission at no extra cost to you — it never changes a score.

From The Uncharted Itinerary, a UK luxury travel channel.""")

L["es"] = dict(
 title="StayOdds: Compara hoteles",
 subtitle="Huéspedes reales vs críticos",
 promo="Compara más de 3.900 hoteles de lujo por huéspedes reales, críticos y nuestras estancias: ahora con planificador de viajes, precios en vivo y mapas de ruta.",
 short="Compara 3.900+ hoteles de lujo, planifica viajes y consulta precios en vivo.",
 keywords="hotel de lujo,opiniones,planificador,comparar,maldivas,michelin,resort,villa,viajes,precios",
 notes="""Novedades en StayOdds 1.0.1:
• Nuevo Planificador de Viajes: crea itinerarios con varios hoteles, consulta precios en vivo por noches en GBP, EUR, USD y más divisas, añade vuelos o traslados, exporta al calendario (.ics) y comparte tarjetas con mapa de ruta.
• Más de 3.900 hoteles de lujo con Llaves MICHELIN 2026, World's 50 Best, Forbes, T+L Top 100 y LA LISTE.
• Globo 3D interactivo, nuevas tarjetas de comparación, modo oscuro completo y diseño optimizado para iPhone Duo, plegables y iPad.""",
 description="""StayOdds te ayuda a elegir un hotel de lujo con honestidad: por lo que dicen los huéspedes reales, lo que opinan los críticos y lo que encontramos cuando nos alojamos allí.

Cada hotel tiene una puntuación StayOdds %, tus probabilidades de una gran estancia, calculada con opiniones verificadas de huéspedes, las listas de los principales críticos (Llaves MICHELIN, World's 50 Best, Forbes, T+L y LA LISTE) y, en los hoteles que hemos grabado, nuestra propia estancia.

QUÉ PUEDES HACER
• Planifica viajes con varios hoteles: consulta precios en vivo según tus noches en GBP, EUR, USD y más divisas, añade vuelos o traslados, exporta al calendario (.ics) y comparte tu itinerario con mapa de ruta
• Describe tu viaje con tus palabras, como «Caribe soleado en enero», y mira los hoteles que encajan
• Compara dos o tres hoteles lado a lado con ganador destacado y tarjetas compartibles
• Explora más de 3.900 hoteles de lujo en un globo y mapa 3D con puntuaciones StayOdds
• Descubre dónde discrepan críticos y huéspedes, qué marcas valoran más y dónde está el mejor valor
• Mira nuestras reseñas completas de hoteles y shorts de The Uncharted Itinerary
• Consulta festivos y los mejores meses para viajar

HECHA PARA PANTALLAS GRANDES Y MODO OSCURO
Pensada para plegables y tabletas además de móviles: comparaciones lado a lado e Insights en dos columnas en plegables abiertos, barra lateral en iPhone Duo y Pixel Fold, diseño completo en iPad y modo oscuro en toda la app.

HONESTA POR DISEÑO
Sin registro y sin anuncios en la app. Si reservas con uno de nuestros enlaces podemos ganar una pequeña comisión sin coste extra para ti. Nunca cambia una puntuación.

De The Uncharted Itinerary, un canal británico de viajes de lujo.""")

L["pt-BR"] = dict(
 title="StayOdds: Compare hotéis",
 subtitle="Hóspedes reais vs críticos",
 promo="Compare mais de 3.900 hotéis de luxo por hóspedes reais, críticos e nossas estadias — agora com planejador de viagens, preços ao vivo e cartões com mapa.",
 short="Compare 3.900+ hotéis de luxo, planeje roteiros e veja preços ao vivo.",
 keywords="hotel de luxo,avaliações,roteiro,comparar,maldivas,michelin,resort,villa,viagem,preços",
 notes="""Novidades no StayOdds 1.0.1:
• Novo Planejador de Viagens: monte roteiros com vários hotéis, consulte preços ao vivo por noites em GBP, EUR, USD e mais moedas, registre voos e traslados, exporte para o Calendário (.ics) e compartilhe cartões com mapa da rota.
• Expandido para mais de 3.900 hotéis de luxo (Chaves MICHELIN 2026, World's 50 Best, Forbes, T+L Top 100 e LA LISTE).
• Globo 3D interativo, novos cartões de comparação, Modo Escuro completo e layouts aprimorados para iPhone Duo, dobráveis e iPad.""",
 description="""O StayOdds ajuda você a escolher um hotel de luxo com honestidade: pelo que dizem os hóspedes reais, pelo que pensam os críticos e pelo que encontramos quando nos hospedamos lá.

Cada hotel recebe uma nota StayOdds %, suas chances de uma ótima estadia, calculada a partir de avaliações verificadas, das listas dos principais críticos e, nos hotéis que filmamos, da nossa própria estadia.

O QUE VOCÊ PODE FAZER
• Planeje viagens com vários hotéis: veja preços ao vivo pelas noites escolhidas em GBP, EUR, USD e mais moedas, registre voos ou traslados, exporte para o Calendário (.ics) e compartilhe um cartão com o mapa da rota
• Descreva sua viagem com suas palavras, como "Caribe ensolarado em janeiro", e veja hotéis que combinam
• Compare dois ou três hotéis lado a lado com destaque para o vencedor e cartões compartilháveis
• Explore mais de 3.900 hotéis de luxo no globo e mapa 3D com notas StayOdds
• Veja onde críticos e hóspedes discordam, quais marcas os hóspedes avaliam melhor e onde está o melhor custo-benefício
• Assista às nossas análises completas de hotéis e shorts do The Uncharted Itinerary
• Confira feriados e os melhores meses para ir

FEITO PARA TELAS GRANDES E MODO ESCURO
Pensado para dobráveis e tablets, além de celulares: comparações lado a lado e Insights em duas colunas em dobráveis abertos, barra lateral no iPhone Duo e Pixel Fold, layout completo no iPad e Modo Escuro completo.

HONESTO POR PRINCÍPIO
Sem cadastro e sem anúncios no app. Se você reservar por um dos nossos links, podemos receber uma pequena comissão sem custo extra para você. Isso nunca muda uma nota.

Do The Uncharted Itinerary, um canal britânico de viagens de luxo.""")

L["fr"] = dict(
 title="StayOdds : comparer les hôtels",
 subtitle="Vrais clients vs critiques",
 promo="Comparez plus de 3 900 hôtels de luxe par vrais clients, critiques et nos séjours — avec planificateur d'itinéraire, tarifs en direct et cartes de route.",
 short="Comparez 3 900+ hôtels de luxe, planifiez vos séjours et tarifs en direct.",
 keywords="hôtel de luxe,avis,itinéraire,comparer,maldives,michelin,resort,villa,voyage,tarifs",
 notes="""Nouveautés de StayOdds 1.0.1 :
• Nouveau Planificateur de Voyage : créez des itinéraires multi-hôtels, consultez les tarifs en direct selon vos nuits en GBP, EUR, USD et plus, ajoutez vols et transferts, exportez vers le Calendrier (.ics) et partagez une carte avec itinéraire.
• Plus de 3 900 hôtels de luxe dont les Clefs MICHELIN 2026, World's 50 Best, Forbes, T+L Top 100 et LA LISTE.
• Globe 3D interactif, mode sombre complet et mise en page affinée sur iPhone Duo, pliables et iPad.""",
 description="""StayOdds vous aide à choisir un hôtel de luxe en toute honnêteté : d'après ce que disent les vrais clients, ce que pensent les critiques et ce que nous avons vécu en y séjournant nous-mêmes.

Chaque hôtel reçoit une note StayOdds %, vos chances de passer un excellent séjour, calculée à partir d'avis clients vérifiés, des classements des grands critiques et, pour les hôtels que nous avons filmés, de notre propre séjour.

CE QUE VOUS POUVEZ FAIRE
• Planifiez des voyages multi-hôtels : obtenez les tarifs en direct pour vos nuits en GBP, EUR, USD et 6 autres devises, ajoutez vols ou transferts, exportez vers le Calendrier (.ics) et partagez une carte avec votre trajet
• Décrivez votre voyage avec vos mots, comme « Caraïbes au soleil en janvier », et voyez les hôtels qui correspondent
• Comparez deux ou trois hôtels côte à côte avec gagnant mis en avant et cartes partageables
• Explorez plus de 3 900 hôtels de luxe sur un globe et une carte 3D avec notes StayOdds
• Voyez où critiques et clients ne sont pas d'accord, les marques les mieux notées et les meilleurs rapports qualité-prix
• Regardez nos tests complets d'hôtels et nos shorts de The Uncharted Itinerary
• Consultez les dates de vacances et les meilleurs mois pour partir

PENSÉE POUR LES GRANDS ÉCRANS ET LE MODE SOMBRE
Conçue pour les pliables et les tablettes comme pour les téléphones : comparaisons côte à côte et Insights sur deux colonnes sur pliable ouvert, barre latérale sur iPhone Duo et Pixel Fold, mise en page complète sur iPad et mode sombre intégral.

HONNÊTE PAR PRINCIPE
Sans inscription ni publicité dans l'app. Si vous réservez via l'un de nos liens, nous pouvons toucher une petite commission sans surcoût pour vous. Elle ne change jamais une note.

Par The Uncharted Itinerary, une chaîne britannique de voyages de luxe.""")

L["de"] = dict(
 title="StayOdds: Hotels vergleichen",
 subtitle="Echte Gäste vs. Kritiker",
 promo="Vergleichen Sie 3.900+ Luxushotels nach echten Gästen, Kritikern & unseren Aufenthalten — neu mit Reiseplaner, Live-Preisen & Routenkarten zum Teilen.",
 short="3.900+ Luxushotels vergleichen, Reisen planen & Live-Preise prüfen.",
 keywords="luxushotel,hotelbewertung,reiseplaner,vergleichen,malediven,michelin,resort,villa,reise",
 notes="""Neu in StayOdds 1.0.1:
• Neuer Reiseplaner: Multi-Hotel-Routen planen, Live-Preise für gewählte Nächte in GBP, EUR, USD und weiteren Währungen abrufen, Flüge & Transfers erfassen, als Kalender (.ics) exportieren und Reisekarten mit Karte teilen.
• Jetzt über 3.900 Luxushotels inkl. MICHELIN Keys 2026, World's 50 Best, Forbes, T+L Top 100 & LA LISTE.
• Interaktiver 3D-Globus, vollständiger Dark Mode und optimierte Layouts für iPhone Duo, Foldables & iPad.""",
 description="""StayOdds hilft Ihnen, ein Luxushotel ehrlich auszuwählen: nach dem, was echte Gäste sagen, was Kritiker denken und was wir bei unserem eigenen Aufenthalt erlebt haben.

Jedes Hotel erhält einen StayOdds-Wert %, Ihre Chance auf einen großartigen Aufenthalt, berechnet aus verifizierten Gästebewertungen, den Listen führender Kritiker und, bei den Hotels, die wir gefilmt haben, unserem eigenen Aufenthalt.

WAS SIE TUN KÖNNEN
• Planen Sie Multi-Hotel-Reisen: Live-Zimmerpreise für Ihre Nächte in GBP, EUR, USD und 6 weiteren Währungen abrufen, Flüge & Transfers eintragen, als Kalender (.ics) exportieren und Reisekarten mit Route teilen
• Beschreiben Sie Ihre Reise in eigenen Worten, etwa „sonnige Karibik im Januar“, und sehen Sie passende Hotels
• Vergleichen Sie zwei oder drei Hotels nebeneinander mit Gewinner-Spotlight und teilbaren Karten
• Entdecken Sie über 3.900 Luxushotels auf dem interaktiven 3D-Globus mit StayOdds-Pins
• Sehen Sie, wo Kritiker und Gäste uneins sind, welche Marken Gäste am besten bewerten und wo das beste Preis-Leistungs-Verhältnis liegt
• Schauen Sie unsere ausführlichen Hoteltests und Shorts von The Uncharted Itinerary
• Prüfen Sie Feiertage und die besten Reisemonate

FÜR GROSSE BILDSCHIRME & DARK MODE
Gemacht für Foldables und Tablets ebenso wie für Smartphones: Vergleiche nebeneinander und zweispaltige Insights auf dem geöffneten Foldable, Seitenleiste auf iPhone Duo und Pixel Fold, volles iPad-Layout und durchgehender Dark Mode.

EHRLICH AUS PRINZIP
Keine Anmeldung und keine Werbung in der App. Wenn Sie über einen unserer Links buchen, erhalten wir eventuell eine kleine Provision, ohne Mehrkosten für Sie. Sie ändert nie eine Bewertung.

Von The Uncharted Itinerary, einem britischen Kanal für Luxusreisen.""")

L["it"] = dict(
 title="StayOdds: confronta hotel",
 subtitle="Ospiti veri vs critici",
 promo="Confronta oltre 3.900 hotel di lusso tra ospiti veri, critici e i nostri soggiorni — ora con Trip Builder, prezzi live per notti e mappe condivisibili.",
 short="Confronta 3.900+ hotel di lusso, pianifica itinerari e prezzi live.",
 keywords="hotel di lusso,recensioni,itinerario,confronta,maldive,michelin,resort,villa,viaggi,prezzi",
 notes="""Novità in StayOdds 1.0.1:
• Nuovo Trip Builder: crea itinerari con più hotel, controlla prezzi live per le notti scelte in GBP, EUR, USD e altre valute, aggiungi voli e transfer, esporta nel Calendario (.ics) e condividi una scheda con mappa del percorso.
• Oltre 3.900 hotel di lusso con Chiavi MICHELIN 2026, World's 50 Best, Forbes, T+L Top 100 e LA LISTE.
• Globo 3D interattivo, Modalità Scura completa e layout perfezionati per iPhone Duo, pieghevoli e iPad.""",
 description="""StayOdds ti aiuta a scegliere un hotel di lusso in modo onesto: in base a ciò che dicono gli ospiti reali, a ciò che pensano i critici e a ciò che abbiamo trovato soggiornandoci noi stessi.

Ogni hotel ha un punteggio StayOdds %, le tue probabilità di un ottimo soggiorno, calcolato da recensioni verificate degli ospiti, dalle classifiche dei principali critici e, per gli hotel che abbiamo filmato, dal nostro soggiorno.

COSA PUOI FARE
• Pianifica viaggi con più hotel: ottieni prezzi live per le notti selezionate in GBP, EUR, USD e altre 6 valute, registra voli o transfer, esporta nel Calendario (.ics) e condividi una scheda con la mappa
• Descrivi il tuo viaggio a parole tue, come «Caraibi al sole a gennaio», e vedi gli hotel adatti
• Confronta due o tre hotel fianco a fianco con vincitore in evidenza e schede condivisibili
• Esplora oltre 3.900 hotel di lusso sul globo e mappa 3D con punteggi StayOdds
• Scopri dove critici e ospiti non sono d'accordo, quali marchi gli ospiti preferiscono e dov'è il miglior rapporto qualità-prezzo
• Guarda le nostre recensioni complete e gli short di The Uncharted Itinerary
• Controlla le date delle vacanze e i mesi migliori per partire

PENSATA PER GLI SCHERMI GRANDI E MODALITÀ SCURA
Creata per pieghevoli e tablet oltre che per smartphone: confronti fianco a fianco e Insights a due colonne su pieghevole aperto, barra laterale su iPhone Duo e Pixel Fold, layout completo su iPad e Modalità Scura integrale.

ONESTA PER PRINCIPIO
Nessuna registrazione e nessuna pubblicità nell'app. Se prenoti tramite uno dei nostri link potremmo ricevere una piccola commissione, senza costi aggiuntivi per te. Non cambia mai un punteggio.

Da The Uncharted Itinerary, un canale britannico di viaggi di lusso.""")

L["ar"] = dict(
 title="StayOdds: قارن الفنادق",
 subtitle="آراء النزلاء الحقيقيين والنقاد",
 promo="قارن أكثر من 3900 فندق فاخر بتقييمات النزلاء والنقاد وإقاماتنا — الآن مع مخطط الرحلات والأسعار المباشرة وبطاقات خرائط المسار.",
 short="قارن 3900+ فندق فاخر، خطط رحلتك وتحقق من الأسعار المباشرة.",
 keywords="فندق فاخر,منتجع,تقييمات,مقارنة,المالديف,بالي,مخطط رحلات,فيلا,سفر",
 notes="""الجديد في StayOdds 1.0.1:
• مخطط الرحلات الجديد: أنشئ مسارات لعدة فنادق، اعرف الأسعار المباشرة لليالي المختارة بعملات GBP وEUR وUSD وغيرها، سجّل الرحلات والتنقلات، صدّر إلى التقويم (.ics) وشارك بطاقة رحلة مع الخريطة.
• أكثر من 3900 فندق فاخر تشمل مفاتيح ميشلان 2026 وWorld's 50 Best وفوربس وT+L وLA LISTE.
• خريطة وكرة أرضية ثلاثية الأبعاد، وضع داكن كامل، وتصميم محسّن لأجهزة iPhone Duo والأجهزة القابلة للطي وiPad.""",
 description="""يساعدك StayOdds على اختيار فندق فاخر بصدق: بحسب ما يقوله النزلاء الحقيقيون، وما يراه النقاد، وما وجدناه عندما أقمنا فيه بأنفسنا.

يحصل كل فندق على تقييم StayOdds %، أي فرصك في إقامة رائعة، محسوبًا من تقييمات نزلاء موثّقة وقوائم كبار النقاد، ومن إقامتنا نحن في الفنادق التي صوّرناها.

ما يمكنك فعله
• خطط رحلات متعددة الفنادق: تحقق من الأسعار المباشرة لليالي المختارة بعملات متعددة، سجّل الرحلات والتنقلات، صدّر إلى التقويم (.ics) وشارك بطاقة رحلتك مع خريطة المسار
• صف رحلتك بكلماتك، مثل «الكاريبي المشمس في يناير»، وشاهد الفنادق المناسبة
• قارن بين فندقين أو ثلاثة جنبًا إلى جنب مع إبراز الفائز وبطاقات قابلة للمشاركة
• استكشف أكثر من 3900 فندق فاخر على خريطة وكرة أرضية ثلاثية الأبعاد
• اعرف أين يختلف النقاد والنزلاء، وأي العلامات يفضّلها النزلاء، وأين أفضل قيمة
• شاهد مراجعاتنا الكاملة للفنادق ومقاطع The Uncharted Itinerary القصيرة
• اطّلع على مواعيد العطلات وأفضل أشهر السفر

مصمّم للشاشات الكبيرة والوضع الداكن
مصمّم للأجهزة القابلة للطي والأجهزة اللوحية وكذلك الهواتف: مقارنات جنبًا إلى جنب وإحصاءات بعمودين على الجهاز المفتوح، وشريط جانبي على iPhone Duo وPixel Fold، وتصميم كامل على iPad، مع وضع داكن متكامل.

صادق بطبيعته
لا تسجيل ولا إعلانات داخل التطبيق. إذا حجزت عبر أحد روابطنا فقد نحصل على عمولة صغيرة دون أي تكلفة إضافية عليك، ولا تغيّر أبدًا أي تقييم.

من The Uncharted Itinerary، قناة بريطانية للسفر الفاخر.""")

L["ja"] = dict(
 title="StayOdds：ホテル比較",
 subtitle="本物の宿泊者 vs 評論家",
 promo="3,900以上の高級ホテルを本物の宿泊者・評論家・実泊で比較。複数ホテルの旅程作成、宿泊数に応じたライブ料金、ルート地図シェアカード新登場。",
 short="3,900+の高級ホテルを比較、旅程作成とライブ料金チェックに対応。",
 keywords="高級ホテル,リゾート,口コミ,比較,旅行計画,モルディブ,バリ,ミシュラン,旅行",
 notes="""StayOdds 1.0.1 の新機能：
• 新しい旅プランナー：複数ホテルの旅程を作成し、宿泊数に応じたライブ料金を GBP・EUR・USD・JPY など主要通貨で確認。フライト・送迎の記録、カレンダー (.ics) 出力、ルート地図付きシェアカードに対応。
• 2026年ミシュランキー、World's 50 Best、Forbes、T+L Top 100、LA LISTE を含む3,900軒以上の高級ホテルを収録。
• 3D地球儀マップ、全面ダークモード、iPhone Duo・折りたたみ端末・iPad向けレイアウトを強化。""",
 description="""StayOdds は、高級ホテルを正直に選ぶためのアプリです。実際の宿泊者の声、評論家の評価、そして私たちが実際に泊まって感じたことをもとにしています。

各ホテルには StayOdds スコア %（すばらしい滞在になる確率）があり、確認済みの宿泊者レビュー、主要な評論家のリスト、私たちが撮影したホテルでは自分たちの滞在から算出しています。

できること
• 複数ホテルの旅を計画：宿泊数に応じたライブ料金を GBP・EUR・USD・JPY など9通貨で確認し、移動手段を記録、カレンダー (.ics) 出力やルート地図付きカードで共有
• 「1月の晴れたカリブ海」のように旅の希望を書くだけで、合うホテルを表示
• 2〜3軒のホテルを並べて比較し、おすすめと違いを一目で確認
• 3,900以上の高級ホテルを3D地球儀とマップで探す
• 評論家と宿泊者の評価が分かれるホテル、宿泊者に人気のブランド、コスパの良いホテルがわかる
• The Uncharted Itinerary のホテルレビュー動画とショートを視聴
• 祝日や旅行に最適な月をチェック

大画面＆ダークモード対応
スマートフォンはもちろん、折りたたみ端末やタブレットにも最適化。開いた折りたたみ端末での横並び比較・2列インサイト、iPhone Duo と Pixel Fold のサイドレール、iPad のフルレイアウト、全画面ダークモードに対応。

正直さを大切に
登録不要、アプリ内広告なし。私たちのリンクから予約すると、追加費用なしで少額の手数料を受け取ることがありますが、スコアが変わることはありません。

英国の高級旅行チャンネル The Uncharted Itinerary より。""")

L["id"] = dict(
 title="StayOdds: Bandingkan Hotel",
 subtitle="Tamu asli vs para kritikus",
 promo="Bandingkan 3.900+ hotel mewah lewat skor tamu asli, kritikus & inap kami — kini dengan Perencana Perjalanan, harga live per malam & kartu peta rute.",
 short="Bandingkan 3.900+ hotel mewah, susun rute perjalanan & cek harga live.",
 keywords="hotel mewah,resor,ulasan,bandingkan,rencana perjalanan,maladewa,bali,michelin,liburan",
 notes="""Yang baru di StayOdds 1.0.1:
• Perencana Perjalanan baru: susun rute multi-hotel, cek harga kamar live sesuai jumlah malam dalam GBP, EUR, USD & mata uang lainnya, catat penerbangan/transfer, ekspor ke Kalender (.ics), dan bagikan Kartu Rute + Peta.
• Kini mencakup 3.900+ hotel mewah termasuk MICHELIN Keys 2026, World's 50 Best, Forbes, T+L Top 100 & LA LISTE.
• Peta bola dunia 3D, Mode Gelap penuh, serta tata letak khusus untuk iPhone Duo, ponsel lipat & iPad.""",
 description="""StayOdds membantumu memilih hotel mewah dengan jujur: berdasarkan kata tamu asli, pendapat para kritikus, dan pengalaman kami sendiri saat menginap di sana.

Setiap hotel punya skor StayOdds %, peluangmu mendapat pengalaman menginap yang luar biasa, dihitung dari ulasan tamu yang terverifikasi, daftar para kritikus terkemuka, dan, untuk hotel yang kami rekam, pengalaman menginap kami sendiri.

YANG BISA KAMU LAKUKAN
• Rencanakan perjalanan multi-hotel: cek harga kamar live untuk jumlah malam pilihanmu dalam GBP, EUR, USD & 6 mata uang lainnya, catat transfer, ekspor ke Kalender (.ics), dan bagikan kartu rute dengan peta
• Ceritakan rencana perjalananmu dengan kata-katamu sendiri, misalnya "Karibia cerah di bulan Januari", lalu lihat hotel yang cocok
• Bandingkan dua atau tiga hotel berdampingan dengan sorotan pemenang dan kartu gambar siap bagikan
• Jelajahi 3.900+ hotel mewah di peta & bola dunia 3D dengan pin skor StayOdds
• Lihat di mana kritikus dan tamu berbeda pendapat, merek mana yang paling disukai tamu, dan mana yang paling sepadan
• Tonton ulasan hotel lengkap dan shorts dari The Uncharted Itinerary
• Cek tanggal libur dan bulan terbaik untuk berangkat

DIBUAT UNTUK LAYAR BESAR & MODE GELAP
Dirancang untuk ponsel lipat dan tablet, juga ponsel biasa: perbandingan berdampingan & Insights dua kolom di ponsel lipat terbuka, rel samping di iPhone Duo dan Pixel Fold, tata letak penuh di iPad, dan Mode Gelap menyeluruh.

JUJUR SEJAK AWAL
Tanpa daftar akun dan tanpa iklan di aplikasi. Jika kamu memesan lewat salah satu tautan kami, kami mungkin mendapat komisi kecil tanpa biaya tambahan untukmu. Itu tidak pernah mengubah skor.

Dari The Uncharted Itinerary, kanal perjalanan mewah asal Inggris.""")

L["fa"] = dict(
 title="StayOdds: مقایسه هتل‌ها",
 subtitle="مهمانان واقعی در برابر منتقدان",
 promo="بیش از ۳۹۰۰ هتل لوکس را با امتیاز مهمانان واقعی، منتقدان و اقامت‌های ما مقایسه کنید — اکنون با برنامه‌ریز سفر، قیمت زنده و کارت نقشه مسیر.",
 short="مقایسه ۳۹۰۰+ هتل لوکس، برنامه‌ریزی سفر چند‌هتله و بررسی قیمت زنده.",
 keywords="هتل لوکس,ریزورت,نظرات,مقایسه,برنامه سفر,مالدیو,بالی,ویلا,سفر",
 notes="""تازه‌های StayOdds 1.0.1:
• برنامه‌ریز سفر جدید: مسیر چند‌هتله بسازید، قیمت زنده اتاق‌ها را برای تعداد شب انتخابی به ارزهای اصلی ببینید، پرواز و ترانسفر ثبت کنید، خروجی تقویم (.ics) بگیرید و کارت مسیر با نقشه به اشتراک بگذارید.
• گسترش به بیش از ۳۹۰۰ هتل لوکس شامل کلیدهای میشلن ۲۰۲۶، ۵۰ هتل برتر جهان، فوربز و T+L.
• نقشه سه‌بعدی، حالت تیره کامل و چیدمان بهینه برای گوشی‌های تاشو، iPhone Duo و iPad.""",
 description="""StayOdds به شما کمک می‌کند هتل لوکس را صادقانه انتخاب کنید: بر اساس آنچه مهمانان واقعی می‌گویند، آنچه منتقدان فکر می‌کنند و آنچه خودمان هنگام اقامت در آنجا دیدیم.

هر هتل یک امتیاز StayOdds % دارد، یعنی شانس شما برای یک اقامت عالی، که از نظرات تأییدشده مهمانان، فهرست‌های منتقدان برجسته و در هتل‌هایی که فیلم گرفته‌ایم، از اقامت خودمان محاسبه می‌شود.

چه کارهایی می‌توانید بکنید
• سفرهای چند‌هتله برنامه‌ریزی کنید: قیمت زنده شب‌های انتخابی را به ارزهای مختلف ببینید، پروازها و ترانسفرها را ثبت کنید، در تقویم (.ics) ذخیره کنید و کارت مسیر با نقشه به اشتراک بگذارید
• سفرتان را با زبان خودتان توصیف کنید، مثلاً «کارائیب آفتابی در ژانویه»، و هتل‌های مناسب را ببینید
• دو یا سه هتل را کنار هم مقایسه کنید و برنده و تفاوت‌هایشان را ببینید
• بیش از ۳۹۰۰ هتل لوکس را روی نقشه سه‌بعدی با امتیاز StayOdds کاوش کنید
• ببینید کجا منتقدان و مهمانان هم‌نظر نیستند، مهمانان کدام برندها را بیشتر دوست دارند و بهترین ارزش کجاست
• نقدهای کامل هتل‌ها و ویدیوهای کوتاه The Uncharted Itinerary را تماشا کنید
• تاریخ تعطیلات و بهترین ماه‌های سفر را ببینید

ساخته‌شده برای صفحه‌های بزرگ و حالت تیره
برای گوشی‌های تاشو و تبلت‌ها و همچنین گوشی‌ها طراحی شده است: مقایسه کنار هم و دو ستون Insights روی گوشی تاشوی باز، نوار کناری در iPhone Duo و Pixel Fold، چیدمان کامل در iPad و حالت تیره سراسری.

صادق از پایه
بدون ثبت‌نام و بدون تبلیغ در برنامه. اگر از طریق یکی از لینک‌های ما رزرو کنید، ممکن است کمیسیون کوچکی دریافت کنیم که هزینه‌ای برای شما ندارد و هرگز امتیازی را تغییر نمی‌دهد.

از The Uncharted Itinerary، یک کانال بریتانیایی سفرهای لوکس.""")

L["zh-Hans"] = dict(
 title="StayOdds：酒店评分对比",
 subtitle="真实住客与评论家的评价",
 promo="按真实住客评分、评论家与亲身入住对比 3,900+ 奢华酒店——全新多酒店行程规划器、实时多晚房价、多币种换算与路线地图分享卡。",
 short="对比 3,900+ 奢华酒店、规划多酒店行程并查询实时多晚房价。",
 keywords="奢华酒店,度假村,酒店点评,对比,行程规划,马尔代夫,米其林,实时房价,旅行",
 notes="""StayOdds 1.0.1 更新内容：
• 全新行程规划器：串联多家酒店行程，按所选晚数查询 GBP、EUR、USD 等 9 种货币的实时房价，记录航班与接驳，导出日历 (.ics) 并生成带路线地图的分享卡片。
• 扩展至 3,900+ 奢华酒店，涵盖 2026 米其林星钥、世界 50 佳、福布斯、T+L 百佳与 LA LISTE。
• 升级 3D 地球地图、全面深色模式，以及针对 iPhone Duo、折叠屏与 iPad 的双栏布局优化。""",
 description="""StayOdds 帮你用诚实的方式挑选奢华酒店：看真实住客怎么说、评论家怎么评，以及我们亲自入住时的发现。

每家酒店都有一个 StayOdds % 评分，即你获得一次美好入住的几率，综合了经过验证的住客评价、主要评论家榜单，以及我们拍摄过的酒店的亲身入住体验。

你可以
• 规划多酒店行程：按所选晚数查询 9 种货币的实时房价，记录航班或接驳，一键导出至日历 (.ics) 并分享带路线地图的行程卡
• 用自己的话描述行程，例如"一月阳光明媚的加勒比"，查看合适的酒店
• 并排对比两三家酒店，一目了然看到胜出酒店与差异，并分享图片卡片
• 在交互式 3D 地球与地图上探索 3,900+ 奢华酒店
• 了解评论家与住客意见不同的地方、住客最喜欢的品牌以及最划算的选择
• 观看 The Uncharted Itinerary 的完整酒店评测和短片
• 查看假期日期和最佳出行月份

为大屏幕与深色模式打造
不仅适配手机，也适配折叠屏和平板：折叠屏展开时并排对比与双栏洞察，iPhone Duo 和 Pixel Fold 的侧边栏，iPad 的完整布局，以及全应用深色模式。

坦诚是我们的原则
无需注册，应用内没有广告。如果你通过我们的链接预订，我们可能获得少量佣金，你无需多付费用。这绝不会改变任何评分。

来自英国奢华旅行频道 The Uncharted Itinerary。""")

L["ko"] = dict(
 title="StayOdds: 호텔 점수 비교",
 subtitle="실제 투숙객 vs 평론가",
 promo="3,900+ 럭셔리 호텔을 실제 투숙객·평론가·직접 숙박으로 비교하세요. 멀티 호텔 일정 플래너, 실시간 숙박 요금, 경로 지도 공유 카드 신규 추가.",
 short="3,900+ 럭셔리 호텔 비교, 여행 일정 설계 및 실시간 요금 확인.",
 keywords="럭셔리 호텔,리조트,호텔 리뷰,비교,여행 플래너,몰디브,미쉐린,실시간 요금,여행",
 notes="""StayOdds 1.0.1 새로운 기능:
• 새로운 여행 플래너: 여러 호텔 일정을 연결하고, 선택한 숙박일 기준 GBP·EUR·USD 등 9개 통화의 실시간 객실 요금을 확인하세요. 항공·이동 기록, 캘린더(.ics) 내보내기 및 경로 지도 공유 카드 지원.
• 2026 미쉐린 키, World's 50 Best, 포브스, T+L Top 100 및 LA LISTE 포함 3,900+ 럭셔리 호텔 수록.
• 3D 지구본 지도, 전체 다크 모드 및 iPhone Duo·폴더블·iPad 전용 2단 레이아웃 개선.""",
 description="""StayOdds는 정직한 방법으로 럭셔리 호텔을 고르도록 도와줍니다. 실제 투숙객의 이야기, 평론가의 평가, 그리고 저희가 직접 묵으며 확인한 내용을 바탕으로요.

모든 호텔에는 멋진 숙박이 될 확률인 StayOdds % 점수가 있으며, 검증된 투숙객 리뷰와 주요 평론가 목록, 그리고 저희가 촬영한 호텔의 경우 직접 묵은 경험을 반영해 계산합니다.

이런 걸 할 수 있어요
• 멀티 호텔 여행 계획: 선택한 숙박일 수에 맞는 실시간 요금을 9개 통화로 조회하고, 이동편을 기록한 뒤 캘린더(.ics) 내보내기 및 경로 지도 카드로 공유
• "1월의 화창한 카리브해"처럼 원하는 여행을 자연스럽게 입력하고 맞는 호텔 보기
• 호텔 두세 곳을 나란히 비교하고 우승 호텔과 차이점을 이미지 카드로 공유
• 3D 지구본과 지도에서 3,900곳 이상의 럭셔리 호텔 탐색
• 평론가와 투숙객의 의견이 다른 곳, 투숙객이 가장 좋아하는 브랜드, 가성비 좋은 곳 알아보기
• The Uncharted Itinerary의 호텔 리뷰 영상과 쇼츠 보기
• 연휴 날짜와 여행하기 좋은 달 확인하기

큰 화면과 다크 모드를 위해 만들었어요
휴대폰은 물론 폴더블과 태블릿에도 맞춰 설계했습니다. 펼친 폴더블의 나란히 비교 및 2열 인사이트, iPhone Duo 및 Pixel Fold의 사이드 레일, iPad 전체 레이아웃, 전 화면 다크 모드를 지원합니다.

정직함이 원칙입니다
가입이 필요 없고 앱 안에 광고가 없습니다. 저희 링크로 예약하시면 추가 비용 없이 소액의 수수료를 받을 수 있지만, 점수에는 절대 영향을 주지 않습니다.

영국의 럭셔리 여행 채널 The Uncharted Itinerary가 만들었습니다.""")

APPLE = {"en-GB": "en", "en-US": "en", "es-ES": "es", "es-MX": "es", "pt-BR": "pt-BR", "fr-FR": "fr",
         "de-DE": "de", "it": "it", "ar-SA": "ar", "ja": "ja", "id": "id", "zh-Hans": "zh-Hans", "ko": "ko"}
GOOGLE = {"en-GB": "en", "en-US": "en", "es-ES": "es", "es-419": "es", "pt-BR": "pt-BR", "fr-FR": "fr",
          "de-DE": "de", "it-IT": "it", "ar": "ar", "ja-JP": "ja", "id": "id", "fa": "fa", "zh-CN": "zh-Hans", "ko-KR": "ko"}


def for_apple(text):
    # Apple doesn't allow other platforms' device names in the listing (guideline 2.3.10)
    return re.sub(r"\s*(?:and|y|e|et|und|و|と|dan|和|및)\s*Pixel Fold", "", text)


def for_google(text):
    return re.sub(r"iPhone Duo\s*(?:\S+\s*)?Pixel Fold", "Pixel Fold", text)


def check():
    for k, v in L.items():
        assert len(v["title"]) <= 30, (k, "title", len(v["title"]))
        assert len(v["subtitle"]) <= 30, (k, "subtitle", len(v["subtitle"]))
        assert len(v["promo"]) <= 170, (k, "promo", len(v["promo"]))
        assert len(v["short"]) <= 80, (k, "short", len(v["short"]))
        assert len(v["keywords"]) <= 100, (k, "keywords", len(v["keywords"]))
        assert len(v["description"]) <= 4000, (k, "description")


if __name__ == "__main__":
    check()
    root = pathlib.Path(__file__).resolve().parent.parent
    info = {}
    for loc, k in APPLE.items():
        v = L[k]
        info[loc] = {
            "title": v["title"], "subtitle": v["subtitle"], "description": for_apple(v["description"]),
            "keywords": [x.strip() for x in v["keywords"].split(",")], "releaseNotes": v["notes"],
            "promoText": v["promo"], "marketingUrl": "https://stayodds.com/",
            "supportUrl": "https://uncharteditinerary.com/contact/",
            "privacyPolicyUrl": "https://uncharteditinerary.com/privacy/",
        }
    cfg = {"configVersion": 0, "apple": {
        "copyright": "2026 The Uncharted Itinerary",
        "categories": ["TRAVEL", "LIFESTYLE"],
        "advisory": {k2: "NONE" for k2 in ["alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated",
            "horrorOrFearThemes", "matureOrSuggestiveThemes", "medicalOrTreatmentInformation", "profanityOrCrudeHumor",
            "sexualContentGraphicAndNudity", "sexualContentOrNudity", "violenceCartoonOrFantasy", "violenceRealistic",
            "violenceRealisticProlongedGraphicOrSadistic"]} | {"gambling": False, "kidsAgeBand": None,
            "unrestrictedWebAccess": False, "ageRatingOverride": "NONE", "koreaAgeRatingOverride": "NONE"},
        "info": info,
        "release": {"automaticRelease": False, "phasedRelease": False},
        "review": {"firstName": "Oliver", "lastName": "Khademi", "email": "hello@uncharteditinerary.com",
                   "phone": "+44 0000 000000", "demoRequired": False,
                   "notes": "StayOdds needs no account or login. Open Home to search 3,900+ luxury hotels or tap Plan Trip to test the Trip Builder with live multi-night room pricing, currency conversion, route maps, and Calendar (.ics) export. Explore, 3D Map, Compare, and Insights all work immediately without sign-in. Hotel scores come from verified guest reviews, published critics, and our filmed stays. Booking links open partner sites in the browser and may be affiliate links."},
    }}
    (root / "store.config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")
    for loc, k in GOOGLE.items():
        d = root / "store" / "google-play" / loc
        d.mkdir(parents=True, exist_ok=True)
        v = L[k]
        (d / "title.txt").write_text(v["title"] + "\n")
        (d / "short_description.txt").write_text(v["short"] + "\n")
        (d / "full_description.txt").write_text(for_google(v["description"]) + "\n")
        (d / "release_notes.txt").write_text(v["notes"] + "\n")
    print("ok", len(info), "App Store locales,", len(GOOGLE), "Google Play locales")
