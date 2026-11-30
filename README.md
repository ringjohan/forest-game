# Skogsvandrare

Ett fristående 3D-äventyr i webbläsaren, byggt med Three.js och TypeScript.
Utforska Grönveds skogar och besök fyra byar, med möblerade hus att gå in i.
Följ den skyltade stigen söderut från Björkby till Norrhamn City, utanför
skogen. Alla fyra byar och deras hus finns kvar.
Skogen, byggnaderna, rollfigurerna och naturljuden genereras lokalt.
Staden använder också fritt licensierade material och modeller som följer med
spelet i `public/assets/city/`. Inga externa tjänster eller konton behövs vid spel.

## Starta

Kräver Node.js 20.9+ och en modern webbläsare med WebGL 2.

```sh
npm install
npm run dev
```

Öppna adressen som Vite visar, normalt `http://127.0.0.1:5173`.

```sh
npm run build
npm run preview
```

Byggkommandot typkontrollerar koden och skapar en produktionsversion i `dist/`.

### Grafik

Grafiken har en dämpad, filmisk färgsättning med svala skuggor och varma
högdagrar. På marken och inomhus renderas varje bildruta med 4× kantutjämning,
och därefter räknas
ambient ocklusion fram från djupbufferten. Den ger kontaktskuggor under fötter
och möbler, i klädveck och där föremål möter marken. Solens skuggkarta är
4096 × 4096 bildpunkter, cirka 2 cm per skuggtexel nära spelaren. Den följer
kameran och tonar ut mjukt i kanten i stället för att klippas av.

Människorna har vuxna proportioner och skinnade skelett med armbågar, knän och
huvud. De har modellerade ansikten med ögonlock, näsa, läppar och öron, händer
med fingrar, sömmar, knappar, fickor, bälten och snörade kängor. Utstyrslarna
varierar: vandrarjacka, vardagskläder, polisuniform med skärmmössa,
kockrock och huvjacka med halsduk för tjuvarna. Hår, skägg och hudton varierar
mellan personerna. På avstånd byter de till en lättare modell, och åkarna på
tivolit är förposerade kopior av samma modell. Varulven är en sammanhängande,
skulpterad kropp med skiktad päls, klor och glödande ögon.

Huvudpersonen är en egen äventyrare, byggd i lager med verklig tjocklek. Längst
in sitter en oblekt linneskjorta med snörd krage, och ovanpå den en vävd grön
tunika med fransad fåll. Ytterst bär han en punsad läderväst med axelskydd,
handledsskydd över fingerlösa handskar, ylleleggings och höga stövlar med
pälskant. Ansiktet är skulpterat i en tät yta med käklinje, haka, näsa, läppar,
ögonlock och skäggstubb. Det sidbenade håret består av hundratals hårslingor med
lugg och lockar vid tinningarna. På ryggen hänger en målad sköld med en gyllene
gran, och svärdet sitter i en läderskida vid vänster höft. När svärdet
utrustas syns det i handen och skidan blir tom.

### Regressionstester

Med utvecklingsservern igång, öppna
`http://127.0.0.1:5173/tests/world.html`. Testerna kontrollerar den
sammanhängande gångvägen, koordinatövergången i båda riktningar,
flygplatsens tillgänglighet, befintliga hus, start, vybyte, flyggränser,
landning vid olika bildfrekvenser, kollisionshantering, piltangenternas
flygstyrning och faktisk stigning till 10 000 meter. De verifierar också
flygplanets gångkollision, bilarnas verkliga bredd, BMW:ns uppmätta toppfart,
rödljusbrott, hastighetsgränsen, polisjakt, omedelbart gripande vid kontakt,
krascheffekter, bestående brandskador och möjligheten att komma undan.
Rymdcentret testas också: gångvägen till hissen, raketens kollision mot
flygplan, nedräkningen som väntar på rymdens grafik, uppskjutningen,
asteroidkollision mot den verkliga kraterytan och jordens orientering mot solen.
Tivolit testas med: Draken simuleras vid olika bildfrekvenser och ska klara
varvet med verkliga G-krafter, en hel åktur i förstaperson ska kännas i fallet,
alla andra åk ska gå att kliva på och av, radiobilarna ska krocka utan att
klämma fast en stillastående bil, alla grindar, stånd och dörrar ska
nås till fots och Spökhuset ska gå att gå igenom från ingång till utgång.
Villa Granås testas genom att gå uppför björkallén och sedan söka sig fram
till varje rum på båda våningarna, med trappan upp och ner. Testet
kontrollerar också att väggar, glas och tomrummet över hallen stoppar dig, att
huset och poolen är stängda för varulvar och att sängarna går att använda.
De använder spelets riktiga världs- och flygkod
i webbläsaren utan extra testberoenden.

```sh
npx tsc --noEmit -p tests/tsconfig.json
```

## Kontroller

| Kontroll | Funktion |
| --- | --- |
| Piltangenter / WASD | Gå relativt kamerans riktning |
| Shift | Spring |
| Dra med vänster musknapp | Rotera kameran |
| Scrollhjul | Zooma kameran |
| Mellanslag | Hoppa (även medan du går eller springer) |
| E | Prata med en bybo / gå in eller ut vid husets dörr / sova vid sängen / stäng dialogen |
| B | Öppna / stäng ryggsäcken och se ditt svärd |
| 1 | Utrusta / stoppa undan svärdet |
| 2 / 3 | Välj pilbåge / fiskespö efter att du hittat skattkistan |
| Q | Växla pilbågens sikte |
| Dra höger musknapp (med sikte) | Vrid siktet åt alla håll |
| Scrollhjul (med sikte) | Zooma siktet |
| Vänsterklick / F (med pilbåge) | Skjut en synlig pil; obegränsat med pilar |
| F (med svärd) | Hugg i den riktning du är vänd |
| M | Öppna / stäng kartan |
| C | Valfri snabbresa mellan skogen och staden |
| V (i flygplanet) | Växla mellan cockpit och följkamera bakom planet |
| W / S (i flygplanet) | Gas / broms |
| Vänster pil / höger pil (i flygplanet) | Sväng vänster / höger |
| Pil ned / pil upp (i flygplanet) | Höj nosen och stig / sänk nosen och sjunk |
| Escape | Paus / stäng en öppen panel |

Ljud aktiveras med högtalarknappen. Besök alla fyra byar för att slutföra
den första vandringen; världen förblir öppen efteråt. Framsteg gäller den
aktuella spelomgången och återställs när sidan laddas om.

## Äppelkojan

Sydost om startplatsen står ett högt äppelträd, markerat med en gul ruta och
**Äppelkojan** på kartan. Följ stigen söderut och ta av österut vid förgreningen.
Kojan är byggd av separata plankor cirka 19 meter upp i trädet.

- Tryck **E** vid plankstegen på stammen för att klättra upp automatiskt.
  Paneler pausar klättringen. E vid samma stege uppe på verandan tar dig ner igen.
- Gå runt hörnet till öppningen på kojans framsida. **E** vid skattkistan
  öppnar locket och ger en pilbåge, ett extra svärd och ett fiskespö.
  Ditt ursprungliga vandrarsvärd finns kvar; du kan alltid försvara dig med det.
- En andra plankstege på verandans högra sida leder till det gångbara taket.
  **E** vid den klättrar upp eller ner. Räcken hindrar dig från att gå över kanten.
- **2** utrustar pilbågen och visar ett förstapersonssikte. Dra med höger musknapp
  för att sikta, scrolla för att zooma och skjut med vänsterklick eller **F**.
  **Q** växlar tillbaka till följkameran. Gå nära takräcket för fri sikt ner mot
  skogen. Pilar färdas genom världen och stoppas av terräng, träd och byggnader.
- Efter att skatten öppnats finns maskerade tjuvar i skogen kring kojan.
  På natten kommer även varulvar. En pilträff får fienden att snurra, krympa
  och försvinna i ett färgat partikelmoln, utan blod. Fienderna når inte taket.
- **3** låter dig hålla fiskespöet. Själva fiskandet är inte implementerat.

Pilarna tar aldrig slut, men det finns en kort paus mellan skotten. Utrustning
och den öppnade kistan finns kvar under spelomgången, även efter snabbresa eller
räddning. Klättra ner till marken innan du snabbreser. Siktesläge och strider
är avstängda i staden, inomhus och under flygning.

## Norrhamn City

Du behöver inte snabbresa: promenera söderut på stigen från Björkby,
förbi startplatsen och skyltarna mot Norrhamn. Träden glesnar, terrängen
planar ut och stadens byggnader och skyskrapor blir synliga mellan träden.
Skogen och staden ritas samtidigt i en sammanhängande värld: ingen
teleportering, scenladdning eller kameraklipp sker vid skogsbrynet.
Fortsätt genom infarten till terminalen, eller följ den gröna skylten och
stigen tillbaka till skogen. Övergången kan göras till fots i båda riktningarna.
Världskartan visar skogen, staden, flygplatsen och deras förbindelser.
Upptäckta byar, hälsa, tid och utrustning följer med;
husen går fortfarande att besöka. C finns kvar som valfri snabbresa.

Staden har olika stadsdelar med egen arkitektur, skyltade caféer,
restauranger och butiker, uteserveringar, fotgängare och trafik.
Alla skyltade verksamheter har en spelbar interiör.
Asfalt, trottoarer och tegelfasader har 2K PBR-material med ytstruktur och
varierad strävhet. Ett fotograferat HDR-ljus ger utomhusreflektioner.
Uteserveringar och gatlyktor använder modellerade detaljer; sportbilen har
en detaljerad glTF-modell med interiör, lack och glas när du är nära.
På längre avstånd används den enklare bilmodellen. Övriga fordon är
fortfarande procedurgenererade.

Fyra stadsdelar har olika arkitektur och egna platsnamn:

- **Gamla stan**, i nordost: låga sten- och tegelfasader, tak och gesimser.
- **Centrum**, i sydost: höga glastorn med metallramar och takinstallationer.
- **Magasinskvarteren**, i nordväst: lägre tegelmagasin, stora portar och matställen.
- **Lindkvarteren**, i sydväst: bostadshus med balkonger.

Över hundra fotgängare rör sig i staden, med fler kring terminalen och
matkvarteren. Några korsar gatorna vid övergångsställen och väntar på trafiken.
Tryck E nära en stadsbo för att prata. Små sällskap står vid skyltfönstren.
Uteserveringarna har bord, stolar, koppar, planteringar och randiga markiser.
Bilarna har rundade karosser, lack med reflektioner, lutande bilrutor, fälgar,
backspeglar, dörrhandtag, grill och fram-/bakljus. Buss och skåpbil har egna
karosser. Fönster lyser på natten. Avlägsna personer och fordon döljs och
statiska detaljer ritas i grupper för att begränsa renderingskostnaden.
Träd kantar infarten, Centralparken har en animerad fontän, och närliggande
gatlyktor och serveringar belyser omgivningen på natten.

### Gå in i stadens lokaler

Gå till dörren under verksamhetens skylt och tryck **E** när "Gå in i …"
visas. Dörrarna är markerade med "ÖPPET · E". På kartan är caféer gula,
restauranger rosa och butiker turkosa.

- **Caféer:** kaffebar, espressomaskin, bakverksmonter, diskho, kyl,
  menytavla, dukade bord, sittande gäster och barista.
- **Restauranger:** kök med spis, grytor, fläkt, kyl och arbetsbänkar,
  serveringsdisk, matsal, kock, serveringspersonal och gäster.
- **Butiker:** bokhandel, saluhall eller klädbutik med fyllda hyllor,
  varuexponering, kassa, personal och kunder som går omkring.

Utforska med vanliga rörelsekontroller och tryck E nära en person för att
prata. Tryck **E vid utgångsmattan** för att gå tillbaka till samma dörr
på gatan. Om utgången är blockerad av människor eller fordon får du
vänta i lokalen tills det finns plats. Kartan visar lokalens läge i staden,
inte rummets interna koordinater. Snabbresa görs först efter att du gått ut.

Lokalerna är trygga även på natten. Tid och återhämtning fortsätter inomhus;
paneler och dialoger pausar även människorna i lokalen. Butiker och menyer
är till för utforskning och samtal, inte ett köp- eller beställningssystem.
Interiörerna återanvänder befintliga modeller; inga nya nedladdningar behövs.

### Fria spelresurser

- PBR-material: [ambientCG](https://ambientcg.com/), CC0.
- Utemöbler, gatlyktor och HDR: [Poly Haven](https://polyhaven.com/), CC0.
- Car Concept: Eric Chadwick / Darmstadt Graphics Group GmbH,
  [glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept),
  CC BY 4.0. Modellens logotyper tillhör Khronos Group.

Fullständiga källor, licenslänkar och ändringar finns i
[CREDITS.txt](public/assets/city/CREDITS.txt). De lokala bild- och modellfilerna
ökar spelets nedladdningsstorlek. Första laddningen kan därför ta längre tid.

Gå nära ett stillastående fordon och tryck E för att köra. WASD eller
piltangenterna ger gas, backar och styr; Space bromsar. Stanna och tryck E
för att kliva ur på en ledig plats. Trafiken följer trafikljus och bromsar
för människor och andra fordon. Staden är trygg även på natten.

### Bilar och polisjakt

Bilarnas kollisionsytor följer karossens längd, bredd och riktning.
Den röda sportbilens när- och avståndsmodeller har samma mått; den har inte
längre en bred osynlig cirkel som fastnar vid föremål bredvid bilen.
Snabba bilar kontrolleras i små rörelsesteg så att de inte passerar genom hinder.

**BMW Sport** står vid bussterminalen tillsammans med de andra parkerade
fordonen. Den har BMW-märkning, en egen sportkaross, toppfart **400 km/h**,
kraftigare acceleration och bromsar samt fartberoende styrning för bättre
stabilitet. Det är en egen procedurgenererad, inofficiell spelmodell, inte
en licensierad modell av en viss serieproducerad BMW. Toppfarten är spelprestanda.

För biltrafiken i hela staden gäller **70 km/h**:

- Fortkörning eller att passera stopplinjen vid **rött ljus** gör dig efterlyst.
  Grönt ljus, väntan vid rött och att redan befinna sig i korsningen när
  ljuset slår om startar inte en jakt.
- Polisbilar följer gatunätet och jagar dig med blåljus. Sirener hörs om
  spelets ljud är aktiverat. Patruller i tjänst kan inte lånas.
- När du är efterlyst räcker minsta kontakt med en polispatrulls bil
  för att du omedelbart ska hamna i fängelse. Det gäller både till fots och
  i bil, oavsett hastighet. Enbart närhet räcker inte, och polisen kan inte
  fånga dig genom husväggar.
- Håll dig på säkert avstånd från alla patruller i **20 sammanhängande
  sekunder** för att skaka av dig dem. HUD visar jakt och nedräkning.
- Om du blir fångad får du tillbringa **60 sekunder i häktet**. Därefter
  släpps du automatiskt ut vid terminalens polisstation. Upptäckter,
  hälsa och utrustning behålls; bilen står kvar där du blev stoppad.
- Snabbresa är avstängd under jakt och fängelsevistelse. Öppna paneler
  och tappat fönsterfokus pausar både jakten och fängelsetiden, precis som resten av spelet.

## Flygplats och flygning

Norrhamns flygplats ligger öster om staden. Öppna **M** för världskartan:
flygplatsen och planet är markerade. En anslutningsväg går från stadens
östra ytterkant till terminalen och startbanan. Bilar kan köras till
stadsgränsen; fortsätt till fots till planet och tryck **E** nära flygplanet.
Flygkropp, vingar och hjul är solida när planet står på marken. Gå runt
planet till ombordstigningsplatsen; det går inte att gå genom flygplanet.

- Håll **W** för att accelerera längs banan och lyfta.
- **Vänster / höger pil** svänger åt vänster / höger.
- **Pil ned (↓)** höjer nosen och stiger. **Pil upp (↑)** sänker nosen och sjunker.
- **S** minskar farten och bromsar på marken. Piltangenterna ändrar inte gasen.
- **V** växlar mellan en cockpit med instrument och en följkamera bakom planet.
- Flyg fritt över både staden och skogen utan områdesbyten. HUD visar fart,
  höjd över mark och vald vy.
- Återvänd till startbanan, sänk farten och sjunk försiktigt för att landa.
  Håll **S + pil upp (↑)** på rak inflygning: planet hjälper till att plana ut
  nära banan. Stanna helt innan du trycker **E** för att kliva ur.
  Planet står kvar.

Flygningen är lättillgänglig arkadflygning, inte en flygsimulator.
Världen har en yttre flyggräns och ett höjdtak på **10 000 meter** över
världens nollnivå; HUD visar i stället höjd över marken under planet.
Du kan stiga långt över skyskraporna och skogen. Siktavståndet och diset
anpassas för flygning på hög höjd, och följkameran höjer sig bakom planet
för att visa landskapet nedanför. Space, Shift och A/D styr inte planet;
gång- och bilkontrollerna är oförändrade.
Kollisioner med hinder och alltför snabba eller sneda landningar ger en
krasch med eldklot, ljussken och stigande rök. Planet försvinner i eldklotet,
och kameran stannar vid kraschen i fyra sekunder innan planet återställs
säkert vid flygplatsen. Upptäckter och utrustning behålls.
Byggnader får synliga brandskador, sprickor och spillror vid träffen,
men står kvar och kan fortfarande besökas. Vid markkrasch lämnas sot på
marken, även utanför flygplatsen. De senaste 16 nedslagsplatsernas märken
finns kvar under spelomgången. Hus, träd och stadsbyggnader går inte att
flyga igenom. Öppna paneler pausar även kraschsekvensen och röken.
Snabbresa och svärd är avstängda ombord. Karta, hjälp, dialoger,
ryggsäck och tappat fönsterfokus pausar även flygningen.
Flygplats, flygplan och cockpit genereras lokalt utan nya resursnedladdningar.

## Rymdcenter och rymdfärd

Grönved Rymdcenter (startplatta LC-1) ligger inne på flygplatsen, väster om
landningsbanan. Följ den gula gångvägen från flygplatsens förplats. Där står
den tvåstegs bärraketen **Nordstjärnan** (77 m) i sitt servicetorn, med
flamränna, tankfarm för LOX och RP-1, vattentorn, åskmaster och strålkastare.
Gå till hissen vid tornets fot och tryck **E** för att gå ombord.

- **Nedräkning:** åtkomstarmen svänger bort, syre ventileras och motorerna
  tänds vid T−3. Kameran klipper mellan fasta vinklar som i en tv-sändning.
- **Uppskjutning:** raketen lyfter genom ånga och rök, gör en
  gravitationsvändning och himlen mörknar med höjden.
- **I omloppsbana:** MECO, stegseparation, andra stegets vakuummotor,
  räddningstornet och nyttolastkåpan släpps, och rymdfarkosten separerar och
  fäller ut solpanelerna. **Enter** hoppar direkt till rymden.

I rymden styr du farkosten själv:

| Tangent | Funktion |
| --- | --- |
| **W / S** | Gas / back · W lämnar omloppsbanan och du flyger själv |
| **Q / E** | Fartväxel: 100 m/s, 1, 10, 100, 1 000, 10 000, 100 000 km/s, ljusfart och 10–1 000 × ljusfart |
| **↑ ↓** | Tippa nosen |
| **← →** | Gira |
| **A / D** | Rolla |
| **Shift** | Boost ×10 |
| **Space / F** | Laser mot asteroider, meteoroider och satelliter |
| **B** | Gå in i omloppsbana där du är |
| **J** | Autopilot till valt mål |
| **X** | Broms |
| **T** | Tidsacceleration i omloppsbana (×1, ×10, ×50, ×250) |
| **1–9, 0** | Välj mål: Jorden, Månen, Mars, Venus, Merkurius, asteroidbältet, Jupiter, Saturnus, Uranus eller Neptunus. Samma siffra igen startar autopiloten |
| **H** | Återinträde och hem till Grönved |
| **V** | Växla mellan yttre vy och förarplatsen inne i kapseln |
| **R / U** | Återställ kameran / dölj panelerna |
| Dra / scrolla | Kamera runt farkosten / zoom; i kapseln vrider du huvudet |

Solsystemet har verkliga radier och avstånd, och farkosten följer en verklig
cirkulär omloppsbana (7,67 km/s runt jorden). Den börjar ovanför Skandinavien.
Jorden har 8K-texturer för dag, natt med stadsljus, moln med skuggor,
höjdkarta och havsreflex. Atmosfären är strålspårad med Rayleigh- och
Mie-spridning, och samma spridning används för Mars och Venus. Månen,
Merkurius och Mars får procedurella kratrar och regolit på nära håll.
Saturnus ringar kastar skugga på planeten och vice versa. Himlen är ett
8K-panorama av Vintergatan med 9 000 extra stjärnor, och solen ger linsreflex
när den syns.

Du kan köra själv till varje planet. Välj mål med en siffra: en markör visar
riktning, avstånd och beräknad ankomsttid, och varnar om en planet är i vägen.
Sikta, välj växel och håll W. När du är framme går farkosten själv in i
omloppsbana. En gravitationsbroms håller nere farten nära planeter och månar,
så du aldrig flyger förbi eller in i dem i hög fart. Mellan planeterna öppnas de
högsta växlarna: Månen–Jorden tar omkring tio sekunder och Jorden–Mars knappt
tjugo. Autopiloten följer en böjd rutt som aldrig går genom en himlakropp.

Lasern (Space eller F) skjuter tändstickstunna skott mot det hårkors som visar
var skotten möts. Asteroider tar flera träffar och stora stenar spricker i
tumlande bitar som kan skjutas igen. Meteoroider dyker upp ibland och korsar
kursen; skjut dem eller väj undan. Satelliter med blinkande fyrar driver kring
varje stopp och sprängs efter några träffar. Panelen räknar dina träffar.

Asteroidfälten kring jorden och i asteroidbältet har detaljerade, procedurellt
kratererade asteroider med triplanar PBR-sten och nivåer av detaljrikedom.
Kollisioner följer asteroidens verkliga yta. En krock spränger farkosten i ett
vakuumeldklot med gnistor och vrakdelar, och du börjar om vid rymdcentret.
Samma sak händer om du dyker ned i en planet. Återinträdet visar
servicemodulen som kopplas loss och en plasmamantel runt värmeskölden innan
kapseln landar hemma. Därefter står en ny raket redo.

Rymdens grafik (cirka 76 MB) laddas först när du närmar dig rymdcentret.
Nedräkningen väntar vid T−10 om något fortfarande laddas. Snabbresa är
avstängd under rymdfärden, och du kan inte gå ombord under en polisjakt.
Planet- och stjärntexturer kommer från Solar System Scope (CC BY 4.0, baserade
på NASA-data) och stentexturer från ambientCG (CC0); se
`public/assets/space/CREDITS.txt`. Raketen, rymdcentret, farkosten, asteroiderna
och alla effekter genereras av spelet.

## Grönveds Tivoli

I skogens sydöstra hörn ligger ett stort tivoli med karusellmusik, ljusslingor,
stånd och besökare. Följ den röda skylten **Grönveds Tivoli** österut från
stigen mellan Björkby och Norrhamn. Tivolit syns som en röd slinga på kartan.
Gå fram till en ingång och tryck **E** för att åka.

| Åk | Vad händer |
| --- | --- |
| **Draken** | Berg- och dalbana med kedjelift till 38 meter. Tåget stannar vid kanten innan ett 84° fritt fall, sedan airtime-backe, loop, spiral och en tunnel. Upp till 93 km/h och knappt 5 G. Varvet tar ungefär 50 sekunder. |
| **Himlahjulet** | Pariserhjul med 16 gungande gondoler och utsikt över hela skogen. |
| **Karusellen** | Klassisk karusell med hästar som går upp och ner. |
| **Stjärnflygaren** | Kedjekarusell som hissas 55 meter upp och svänger ut när den snurrar. |
| **Fritt fall** | 64 meter högt torn. Sätena tippar framåt innan de släpper. |
| **Radiobilarna** | Du kör själv i 60 sekunder bland andra bilar som studsar mot varandra. |

Åkattraktionerna är fysiksimulerade. Berg- och dalbanan följer en mjuk
spline med lutning efter farten, och du känner krafterna i förstaperson:
huvudet trycks bakåt i fallet, synfältet vidgas i farten, kameran skakar och
kanterna suddas ut. I Draken sitter du i första vagnen med drakhuvudet framför dig.

| Kontroll | Funktion |
| --- | --- |
| Dra med musen / piltangenter | Se dig omkring på åket |
| V | Växla mellan förstaperson och vy utifrån |
| E | Kliv av när åket står still |
| W / S, A / D eller piltangenter (radiobil) | Gas / back, sväng · mellanslag bromsar |

**Spökhuset** har sju rum: Entréhallen, Den knackande korridoren, Biblioteket,
Virveltunneln, Spökmiddagen, Spindelgången och Kryptan. Du går igenom själv i
förstaperson med en ficklampa. Dörrar slår igen, det knackar, böcker viskar
"schhh", ett skelett skramlar och fladdermöss flyger förbi. Spöket Sigge är
snällt och vill gärna prata (**E**). Skrämslen är på låtsas och passar barn.

| Kontroll (i Spökhuset) | Funktion |
| --- | --- |
| ← → / dra med musen | Vänd dig |
| ↑ ↓ / W S | Gå framåt / bakåt |
| A / D | Kliv åt sidan |
| E | Prata med Sigge / gå ut genom en dörr |

Längs promenaden står stånd med sockervadd, popcorn, korv med bröd, glass och
godis, som ger hälsa. Du kan också snurra Lyckohjulet, kasta boll på burkar
eller ta en ballong som följer med dig. Tivolit är tryggt och upplyst även på
natten, och varulvar kommer inte in. All musik och alla ljud skapas i
webbläsaren.

## Villa Granås

På höjden norr om Björkby ligger Villa Granås, en modern lyxvilla i två våningar
på en egen tomt med mur, grindar och trädgård. Ta björkallén norrut från stigen
mot Sjögläntan vid skylten **VILLA GRANÅS ↑**. Uppfarten går runt en
reflekterande damm med en bronsskulptur fram till entrédörren under taket.
Förvaltaren Greta väntar vid uppfarten och berättar gärna om huset (**E**).

Villan har sexton rum, och du går in och ut genom samma dörrar som syns utifrån:

| Våning | Rum |
| --- | --- |
| **Bottenvåningen** | Entréhallen med svävande trappa och kristallkrona, konstgalleriet, balsalen med speglar och flygel, biblioteket i två plan, köket, vinkällaren i glas, matsalen, salongen, biljard- och cigarrummet med bar, arbetsrummet, poolen och spat med bastu och bubbelpool samt orangeriet med citrusträd |
| **Övervåningen** | Övre hallen, biblioteksgalleriet, biografen, mastersviten med balkong och öppen spis, marmorbadrummet och gästrummen Tallen och Björken |

Utomhus finns pooldäck med solstolar och parasoller, eldstad, långbord för tio,
utekök, en parterr med fontän och lavendel samt björkdungar och häckar.

Inne i villan går du i förstaperson. Golv, väggar, trä, sten och tyger har
fotograferade CC0-texturer. Dagsljuset faller in genom glasfasaderna med
skuggor och mjuknar längre in i rummen. Lamporna lyser upp rummen kvällstid,
och speglarna speglar rummen de hänger i. Dörrarna öppnar sig när du närmar dig.

| Kontroll (i villan) | Funktion |
| --- | --- |
| ← → / dra med musen | Vänd dig |
| ↑ ↓ / W S | Gå framåt / bakåt |
| A / D | Kliv åt sidan |
| Shift | Gå fortare |
| E | Sov i en säng på övervåningen |

Villan räknas som inomhus: du är trygg från varulvar och hälsan återhämtas.
Sängarna i mastersviten och de två gästrummen fungerar som i de andra husen.
Texturerna finns lokalt med källor och licens i
`public/assets/mansion/CREDITS.txt`. Allt annat i villan genereras av spelet,
även möbler, växter, mattor och tavlor.

## Dag, natt och skydd

Dagen varar i tre minuter och natten i 90 sekunder, med gradvis skymning
och gryning. På natten dyker upp till fyra varulvar upp i närheten. Spring
undan, sök skydd eller utrusta svärdet i ryggsäcken. Två träffar driver bort
en varulv; huggen har 0,28 sekunders återhämtningstid och en svepande
svärdseffekt. Träffar ger en kort rekyl och gnistor; besegrade varulvar
krymper bort i ett mjukt partikelmoln utan blod eller skärmblinkningar.
Varulvar blockerar vägen även när du hoppar. De försvinner på dagen.

Hoppet har ett kort avstamp med böjda knän, en luftpose och en mjuk
knäböjning vid landning.

Alla hus har en ingång: gå fram till dörren och tryck E. Interiörerna har
säng, kök, matplats, förvaring och belysning. Där är du trygg från varulvar,
men tiden fortsätter gå. Gå nära sängen och tryck E för att lägga dig i sängen.
Efter en kort sovanimation kliver du automatiskt upp på samma plats bredvid
sängen nästa morgon med full hälsa. Under animationen kan du inte gå, hoppa
eller hugga; öppna paneler pausar även sömnen. Det fungerar både på dagen och på natten;
varulvarna försvinner och du stannar i huset, med utrustning och upptäckter
kvar. Gå tillbaka till dörren och tryck E för att gå ut.
Hälsan återhämtas inomhus och i dagsljus. Om hälsan tar slut hjälper en bybo
dig till ett hus utan att du förlorar svärdet eller upptäckta byar.

Kartan, ryggsäcken, dialoger och hjälpmenyn pausar dag/natt, rörelse och
strider. Spelet pausas också när fönstret tappar fokus.

Spelet är utformat för dator med tangentbord och mus. Simning ingår inte.
