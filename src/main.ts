import * as THREE from "three";
import { loadCityAssets } from "./city-assets";
import { Character, PLAYER_COAT, PLAYER_LOOK } from "./character";
import type { CharacterLook } from "./character";
import { ForestAudio } from "./audio";
import { World, PATHS } from "./world";
import type { House } from "./world";
import { Interior } from "./interior";
import { VenueInterior } from "./venue-interior";
import { Survival, Werewolves } from "./survival";
import { PLAYER_RADIUS } from "./combat";
import { City, CITY_SPAWN } from "./city";
import type { CityVenue, Vehicle, VehicleCrash } from "./city";
import { FOREST_CITY_EXIT, LANDMARKS, LAKE, SPAWN, WORLD_SIZE } from "./world-types";
import { CITY_ORIGIN, CITY_ROTATION, FOREST_JOIN, cityToWorld, worldToCity, onAirportApproach } from "./geography";
import { Aviation, AIRPORT_BOUNDS, FLIGHT_VIEW_DISTANCE, flightFogDensity } from "./aviation";
import { CrashEffects } from "./crash-effects";
import { Spaceport, ASCENT_SECONDS, PAD } from "./spaceport";
import { Space } from "./space";
import { loadSpaceAssets } from "./space-assets";
import { GEARS as GEAR_LIST } from "./space-nav";
import { TrafficPolice, SPEED_LIMIT_KMH, JAIL_SECONDS, ESCAPE_SECONDS } from "./police";
import { Jail } from "./jail";
import { Archery, makeBow } from "./archery";
import { TREEHOUSE } from "./treehouse";
import type { TreehouseAction } from "./treehouse";
import { PARK } from "./tivoli-layout";
import { VILLA } from "./mansion-layout";
import type { ParkRide, TivoliAction } from "./tivoli";
import { PostProcessing, softenShadowEdges } from "./post";
import "./style.css";

const SHADOW_MAP_SIZE = 4096;
const SHADOW_HALF = 40;

const icons = {
  tree: '<path d="m12 2-6 9h4l-6 8h6v3h4v-3h6l-6-8h4L12 2Z"/><path d="M12 8v11"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  sound: '<path d="m11 4-5 4H3v8h3l5 4V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="m11 4-5 4H3v8h3l5 4V4Zm5 5 5 6m0-6-5 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
};
function icon(name: keyof typeof icons): string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
}
function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (!result) throw new Error(`Gränssnittselement saknas: ${id}`);
  return result as T;
}

element("app").innerHTML = `
  <canvas id="scene" tabindex="0" aria-label="3D-världen Grönved. Använd piltangenterna för att gå."></canvas>
  <div class="vignette"></div><div class="grain"></div><div id="ride-fx" class="ride-fx"></div>
  <header class="topbar">
    <div class="brand">${icon("tree")}<span>Skogsvandrare</span></div>
    <div class="top-actions">
      <div id="day-status" class="status-chip">En värld att upptäcka</div>
      <button id="audio" class="icon-button" title="Slå på naturljud" aria-label="Slå på naturljud" aria-pressed="false">${icon("muted")}</button>
      <button id="fullscreen" class="icon-button" title="Helskärm" aria-label="Växla helskärm">${icon("expand")}</button>
      <button id="help" class="icon-button" title="Kontroller och paus" aria-label="Kontroller och paus">${icon("help")}</button>
    </div>
  </header>
  <section id="intro" class="intro" aria-labelledby="intro-title">
    <div class="intro-content">
      <div class="eyebrow">Ett äventyr i Grönved</div>
      <h1 id="intro-title">Gå vilse.<br>Hitta <em>hem.</em></h1>
      <p class="intro-copy">Från stilla skogar till levande stadskvarter.<br>Upptäck fyra byar och följ stigen söderut<br>till Norrhamn City utanför skogen.</p>
      <button id="start" class="primary" disabled><span>Världen vaknar ...</span>${icon("arrow")}</button>
      <div class="intro-controls"><span class="keys"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></span><span>Piltangenterna tar dig framåt</span></div>
      <p id="loading" class="loading-note" role="status">Planterar skogen och tänder morgonljuset ...</p>
    </div>
  </section>
  <div id="intro-bottom" class="intro-bottom">
    <div class="coordinates"><span>Fri utforskning</span><span>Fyra byar. En megastad. Din egen väg.</span></div>
    <div class="scene-caption"><strong>Grönved</strong>En stilla morgon · Sensommar</div>
  </div>
  <div id="hud" class="hud" hidden>
    <div class="compass"><div id="compass-line" class="compass-line"></div><div class="compass-marker"></div></div>
    <div class="location"><div class="small-label">Du befinner dig i</div><h2 id="location">Grönvedsskogen</h2><p id="location-detail">Mellan träden finns nya vägar.</p></div>
    <button id="travel" class="travel-button"><kbd>C</kbd><span id="travel-label">Snabbresa till Norrhamn City</span></button>
    <div id="vehicle-hud" class="vehicle-hud" hidden><span id="vehicle-name"></span><strong id="vehicle-speed">0 <small>km/h</small></strong><p>Hastighetsgräns ${SPEED_LIMIT_KMH} km/h · Stanna vid rött<br>↑ / W Gas · ↓ / S Bromsa / backa<br>← → / A D Styr · Space Handbroms · E Kliv ur</p></div>
    <div id="police-hud" class="police-hud" role="status" hidden><strong id="police-title"></strong><p id="police-detail"></p></div>
    <div id="flight-hud" class="vehicle-hud" hidden><span id="flight-name">Grönved Air</span><strong id="flight-speed"></strong><p id="flight-altitude"></p><p>W Gas · S Bromsa · ← → Sväng<br>↓ Stig · ↑ Sjunk · Flygtak 10 000 m<br>V Cockpit / följkamera · E Kliv ur när du parkerat</p></div>
    <div id="ride-hud" class="ride-hud" hidden><span id="ride-name"></span><strong id="ride-status"></strong><div class="ride-stats"><span id="ride-speed"></span><span id="ride-height"></span><span id="ride-g"></span></div><p id="ride-help"></p></div>
    <div id="launch-hud" class="launch-hud" hidden><div id="launch-timer" class="launch-timer"></div><div id="launch-status" class="launch-status"></div><div class="launch-telemetry"><span id="launch-altitude"></span><span id="launch-speed"></span></div><p class="launch-hint">Enter · Hoppa direkt till rymden</p></div>
    <div id="space-hud" class="space-hud" hidden>
      <div class="space-panel"><div class="small-label">Nordstjärnan · telemetri</div><h2 id="space-title"></h2><p id="space-detail"></p><dl id="space-stats"></dl></div>
      <div class="space-nav"><div class="small-label">Mål · siffra väljer kurs, samma siffra igen = autopilot</div><ol id="space-destinations"></ol><p class="space-home"><kbd>J</kbd> Autopilot till valt mål · <kbd>B</kbd> Omloppsbana här<br><kbd>H</kbd> Återinträde och hem till Grönved</p></div>
      <div id="space-crosshair" class="space-crosshair" hidden><i></i></div>
      <div id="space-gear" class="space-gear" hidden><div class="small-label">Fartväxel <kbd>Q</kbd> / <kbd>E</kbd></div><ol id="space-gears"></ol><strong id="space-gear-name"></strong><span id="space-score"></span></div>
      <div id="space-target" class="space-target" hidden><b></b><span id="space-target-label"></span><small id="space-target-eta"></small></div>
      <div id="space-caption" class="space-caption"></div>
      <div id="space-warning" class="space-warning" hidden></div>
      <div id="space-marker" class="space-marker" hidden><i></i><span id="space-marker-label"></span></div>
      <div class="space-controls"><span><kbd>W</kbd> / <kbd>S</kbd> Motor fram / bak</span><span><kbd>↑</kbd><kbd>↓</kbd> Tippa</span><span><kbd>←</kbd><kbd>→</kbd> Gira</span><span><kbd>A</kbd> / <kbd>D</kbd> Rolla</span><span><kbd>Shift</kbd> Boost ×10</span><span><kbd>X</kbd> Broms</span><span><kbd>Space</kbd> / <kbd>F</kbd> Laser</span><span><kbd>V</kbd> Kapsel / yttre vy</span><span><kbd>T</kbd> Tid</span><span><kbd>U</kbd> Dölj panel</span><span>Dra / scrolla · Kamera</span></div>
    </div>
    <div class="quest"><div class="small-label">Din första vandring</div><div id="quest-title" class="quest-title">Lär känna Grönved</div><p id="quest-text">Besök skogens ${LANDMARKS.length} byar <span id="visited-count">0 / ${LANDMARKS.length}</span></p><div id="quest-progress" class="quest-progress">${LANDMARKS.map(() => "<span></span>").join("")}</div></div>
    <div class="minimap-wrap"><button id="open-map" class="minimap-button" title="Öppna kartan (M)" aria-label="Öppna kartan"><canvas id="minimap" width="300" height="300"></canvas><span class="map-n">N</span></button><div class="map-hint"><kbd>M</kbd> Visa kartan</div></div>
    <div class="survival-hud"><div><span id="health-label">Hälsa 100 / 100</span><progress id="health" max="100" value="100" aria-label="Hälsa"></progress></div><p id="safety-status">Utforska i dagsljuset.</p><button id="open-inventory"><kbd>B</kbd> Ryggsäck</button><span id="weapon-status">Svärdet vilar i skidan</span></div>
    <div id="bottom-controls" class="bottom-controls"><span><kbd>Space</kbd> Hoppa</span><span><kbd>Shift</kbd> Spring</span><span><kbd>F</kbd> Svärdshugg</span></div>
    <div id="bow-sight" class="bow-sight" hidden><div class="reticle"></div><p id="bow-hint">Vänsterklick / F · Skjut<br>Dra höger musknapp · Sikta · Scrolla · Zooma<br>Q · Lämna siktet · Obegränsat med pilar</p><strong id="arrow-feedback" role="status"></strong></div>
    <div id="interaction" class="interaction" hidden><kbd>E</kbd><span id="interaction-text"></span></div>
    <div id="discovery" class="discovery" role="status"><div class="small-label">Ny plats upptäckt</div><h2 id="discovery-name"></h2><div class="discovery-line"></div><p id="discovery-description"></p></div>
  </div>
  <section id="help-overlay" class="overlay" role="dialog" aria-modal="true" aria-labelledby="help-title" hidden>
    <div class="panel">
      <button id="close-help" class="icon-button close" aria-label="Stäng">${icon("close")}</button>
      <div class="small-label">Ta det i din egen takt</div><h2 id="help-title">Skog och storstad.</h2>
      <p>Följ stigen söderut från Björkby. Träden glesnar och Norrhamns silhuett växer fram: skog och stad är samma sammanhängande landskap. Följ stigen tillbaka när du vill. Alla fyra byar finns kvar. C är valfri snabbresa. Utforska stadsdelar, caféer och restauranger. Vid bussterminalen finns taxi, sportbil, buss, polisbil, skåpbil och BMW Sport. BMW:n är snabbast: 400 km/h, kraftiga bromsar, skarp styrning och greppstark väghållning. Gå nära ett stillastående fordon och tryck E. Kör med WASD eller pilarna, bromsa med Space och stanna innan du kliver ur med E. Kör du in i något i 70 km/h eller mer exploderar fordonet och du börjar om vid bussterminalen; fordonet ställs tillbaka på sin vanliga plats. I lägre fart stannar fordonet bara.</p>
      <p>I staden gäller ${SPEED_LIMIT_KMH} km/h. Fortkörning och att köra över stopplinjen vid rött startar en polisjakt. Patrullerna följer gatorna och kan fånga dig när de kommer nära och du står stilla eller kör långsamt. Håll avstånd från alla patruller i ${ESCAPE_SECONDS} sekunder för att komma undan. Om du blir fångad hamnar du i häktet i ${JAIL_SECONDS} sekunder och släpps sedan automatiskt ut vid terminalens polisstation. Snabbresa är avstängd under jakten och i häktet; öppna paneler pausar även jakten och fängelsetiden. Polisbilar i tjänst går inte att låna.</p>
      <p>Flygplatsen ligger på stadens östra sida och är markerad på världskartan (M). Gå till planet och tryck E. W ger gas, S bromsar, vänster / höger pil svänger. Dra upp nosen med pil ned (↓) för att stiga, och sänk nosen med pil upp (↑) för att sjunka. Accelerera längs banan för att lyfta. Du kan flyga upp till 10 000 meters höjd över både staden och skogen. V växlar cockpit / följkamera. Återvänd längs banan och håll S + ↑ för att landa. E låter dig kliva ur först när planet står stilla på marken. Paneler och paus stoppar även flygningen.</p>
      <p>Grönved Rymdcenter (startplatta LC-1) ligger inne på flygplatsen, väster om landningsbanan. Följ den gula gångvägen från flygplatsens förplats till hissen vid tornets fot och tryck E för att gå ombord på bärraketen Nordstjärnan. Enter hoppar över uppskjutningen. Efter nedräkning, tändning och lyftning tar raketen dig upp i omloppsbana. I rymden kör du själv: W ger gas och lämnar omloppsbanan, S backar, pilarna tippar och girar, A / D rollar, X bromsar. Q / E byter fartväxel, från 100 m/s upp till 1 000 gånger ljusets hastighet, och Shift ger tio gånger mer. Siffertangenterna 1–0 väljer mål (Jorden, Månen, Mars, Venus, Merkurius, asteroidbältet, Jupiter, Saturnus, Uranus, Neptunus): en markör visar riktning, avstånd och beräknad ankomsttid. Sikta på markören och håll W; när du är framme går farkosten själv in i omloppsbana. Samma siffra igen eller J kör autopilot dit. Nära planeter och månar begränsar en gravitationsbroms farten, så att du aldrig flyger förbi eller in i dem i hög fart; långt ute mellan planeterna öppnas de högsta växlarna. B lägger dig i omloppsbana där du är. Space eller F skjuter laser mot asteroider, meteoroider och satelliter. Stora stenar spricker i mindre bitar. T växlar tidsacceleration i omloppsbana. V tar dig in i kapseln: du sitter på förarplatsen bredvid två besättningsmedlemmar, ser ut genom vindrutan och har flygdatorn framför dig. Dra med musen för att vrida på huvudet; V igen ger yttre vy. Undvik asteroiderna: en kollision förstör farkosten och du börjar om vid rymdcentret. H (eller att dyka ner mot jordens atmosfär) startar återinträdet hem.</p>
      <p>Utforska skogens fyra byar. Dagen varar i tre minuter och natten i en och en halv. När varulvarna kommer kan du springa undan, försvara dig eller gå in i ett hus. Inomhus är du trygg och återhämtar hälsa. Tryck E vid sängen för att lägga dig och sova till nästa morgon. Efter en kort sovanimation kliver du upp automatiskt med full hälsa. Spelet pausas när en panel är öppen.</p>
      <p>Följ stigen söderut från starten och sväng vänster mot äppelträdet (markerat på kartan). E vid plankstegen klättrar upp till trädkojan. Öppna skattkistan med E: där finns ett svärd, en pilbåge och ett fiskespö. Stegen på verandans högra sida leder till taket. Välj pilbågen med 2, sikta genom att dra höger musknapp, zooma med scrollhjulet och skjut med vänsterklick eller F. Q växlar siktet. Pilarna är obegränsade. Tjuvar stryker runt kojan efter att skatten hittats; varulvar kommer på natten. En pilträff får dem att försvinna i ett magiskt skimmer. 3 håller fiskespöet; fiske är ännu inte spelbart.</p>
      <p>Grönveds Tivoli ligger i skogens sydöstra hörn. Följ den röda skylten österut från stigen mellan Björkby och Norrhamn. Gå fram till en ingång och tryck E för att åka: berg- och dalbanan Draken (38 meter fall, loop och spiral), pariserhjulet Himlahjulet, Karusellen, Stjärnflygaren som snurrar 55 meter upp, frittfallstornet Fritt fall och Radiobilarna som du kör själv. På åkattraktionerna sitter du i förstaperson: dra med musen eller använd piltangenterna för att se dig omkring, V byter till en vy utifrån och E kliver av när åket står still. Spökhuset går du igenom själv med ficklampa: ← → vänder dig, ↑ ↓ går och A / D kliver åt sidan. Vid stånden köper du sockervadd, korv och glass (ger hälsa), snurrar Lyckohjulet eller tar en ballong. Tivolit är tryggt även på natten.</p>
      <p>Villa Granås ligger på höjden norr om Björkby. Ta björkallén norrut där stigen mot Sjögläntan svänger av. Herrgården har två våningar och sexton rum: balsal, bibliotek i två plan, konstgalleri, kök med vinkällare, matsal, salong, biljardrum, arbetsrum, spa med inomhuspool, orangeri, biograf, mastersvit, två gästrum och marmorbadrum. Inne går du i förstaperson: ← → vänder dig, ↑ ↓ går, A / D kliver åt sidan och musen ser dig omkring. Trappan i entréhallen leder upp. E vid en säng på övervåningen låter dig sova till morgonen. Inne i huset är du trygg även på natten.</p>
      <div class="control-list">
        <div class="control-row"><span>Gå i kamerans riktning</span><span class="keys"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></span></div>
        <div class="control-row"><span>Spring</span><kbd>Shift</kbd></div>
        <div class="control-row"><span>Se dig omkring / zooma</span><span>Dra musen / scrolla</span></div>
        <div class="control-row"><span>Hoppa</span><kbd>Space</kbd></div>
        <div class="control-row"><span>Prata / gå in eller ut / sova vid sängen</span><kbd>E</kbd></div>
        <div class="control-row"><span>Valfri snabbresa till staden / skogen</span><kbd>C</kbd></div>
        <div class="control-row"><span>Kliv i / ur stillastående fordon</span><kbd>E</kbd></div>
        <div class="control-row"><span>Kör / styr · handbroms</span><span>WASD / pilar · Space</span></div>
        <div class="control-row"><span>Flyg: gas / broms · sväng</span><span>W / S · ← / →</span></div>
        <div class="control-row"><span>Flyg: stig / sjunk · byt vy</span><span>↓ / ↑ · V</span></div>
        <div class="control-row"><span>Rymd: motor · tippa / gira · rolla</span><span>W / S · pilar · A / D</span></div>
        <div class="control-row"><span>Rymd: mål · autopilot · omloppsbana · hem</span><span>1–0 · J · B · H</span></div>
        <div class="control-row"><span>Rymd: fartväxel · laser · tid · kapselvy</span><span>Q / E · Space · T · V</span></div>
        <div class="control-row"><span>Ryggsäck / utrusta svärdet</span><span class="keys"><kbd>B</kbd><kbd>1</kbd></span></div>
        <div class="control-row"><span>Hugg med utrustat svärd</span><kbd>F</kbd></div>
        <div class="control-row"><span>Tivoli: åk · stånd · prata</span><kbd>E</kbd></div>
        <div class="control-row"><span>På åket: se dig om · byt vy · kliv av</span><span>Mus / pilar · V · E</span></div>
        <div class="control-row"><span>Spökhuset: vänd · gå · kliv åt sidan</span><span>← → · ↑ ↓ · A / D</span></div>
        <div class="control-row"><span>Karta / paus</span><span class="keys"><kbd>M</kbd><kbd>Esc</kbd></span></div>
      </div>
      <p>Vid den gröna skogsporten intill terminalen: fortsätt gå norrut längs stigen för att återvända till skogen. E låter dig prata med stadsbor. Stadens caféer, restauranger och butiker har öppna dörrar: tryck E vid skylten ÖPPET för att gå in. Utforska inredningen och prata med personal och gäster. E vid utgångsmattan tar dig tillbaka till samma gata. Gå ut innan du snabbreser.</p>
      <p>Spelresurser: ambientCG och Poly Haven (CC0), Car Concept av Eric Chadwick / DGG (CC BY 4.0), planet- och stjärntexturer från Solar System Scope (CC BY 4.0, baserade på NASA-data). <a href="./assets/city/CREDITS.txt" target="_blank" rel="noopener">Källor och licenser</a> · <a href="./assets/space/CREDITS.txt" target="_blank" rel="noopener">Rymdens källor</a>.</p>
      <button id="resume" class="primary"><span>Tillbaka till äventyret</span>${icon("arrow")}</button>
    </div>
  </section>
  <section id="map-overlay" class="overlay" role="dialog" aria-modal="true" aria-labelledby="map-title" hidden>
    <div class="panel map-panel">
      <button id="close-map" class="icon-button close" aria-label="Stäng kartan">${icon("close")}</button>
      <div class="small-label">Din värld att upptäcka</div><h2 id="map-title">Grönved</h2>
      <canvas id="large-map" width="720" height="610" aria-label="Karta över Grönved med din position och alla byar"></canvas>
      <div id="map-legend" class="map-legend"><span><i class="map-dot player"></i> Du är här</span><span><i class="map-dot filled"></i> Besökt by</span><span><i class="map-dot"></i> Outforskad by</span></div>
    </div>
  </section>
  <section id="inventory-overlay" class="overlay" role="dialog" aria-modal="true" aria-labelledby="inventory-title" hidden>
    <div class="panel">
      <button id="close-inventory" class="icon-button close" aria-label="Stäng ryggsäcken">${icon("close")}</button>
      <div class="small-label">Din utrustning · Spelet är pausat</div><h2 id="inventory-title">Ryggsäcken</h2>
      <div class="inventory-item"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M47 5 56 8 32 42 24 35Z" fill="#c8d8dc"/><path d="m18 32 19 13M25 41 15 55" stroke="#d4c49a" stroke-width="6"/></svg><div><h3>Vandrarsvärd <span id="sword-count">× 1</span></h3><p>Två träffar driver bort en varulv. Vänd dig mot den och tryck F.</p></div></div>
      <button id="equip-sword" class="primary" aria-pressed="false">Utrusta svärdet</button>
      <div class="inventory-item"><div><h3>Skatten i äppelträdet</h3><p id="treasure-status">Hitta plankstegen vid det höga äppelträdet sydost om starten. Kistan innehåller ett extra svärd, en pilbåge och ett fiskespö.</p></div></div>
      <div class="equipment-actions"><button id="equip-bow" class="primary" disabled aria-pressed="false">2 · Pilbåge</button><button id="equip-rod" class="primary" disabled aria-pressed="false">3 · Fiskespö</button></div>
      <p>Snabbval: <kbd>1</kbd> utrustar eller stoppar undan svärdet. Hälsan återhämtas i dagsljus och inomhus.</p>
    </div>
  </section>
  <section id="dialogue" class="dialogue-panel" role="dialog" aria-modal="true" aria-labelledby="speaker" hidden>
    <div class="small-label" id="speaker-role"></div><h3 id="speaker"></h3><p id="dialogue-text"></p>
    <button id="close-dialogue">Fortsätt vandra <kbd>E</kbd></button>
  </section>
  <div id="toast" class="toast" role="status" hidden></div>
  <div id="fade" class="fade-overlay"></div>
`;

const canvas = element<HTMLCanvasElement>("scene");
const keys = new Set<string>();
const visited = new Set<string>();
const audio = new ForestAudio();
let started = false;
let overlay: "help" | "map" | "dialogue" | "inventory" | null = null;
let focusBeforeOverlay: HTMLElement | null = null;
let toastTimer = 0;
let discoveryTimer = 0;

function toast(message: string): void {
  element("toast").textContent = message;
  element("toast").hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { element("toast").hidden = true; }, 4500);
}

function showOverlay(next: typeof overlay): void {
  if (!overlay && next) {
    focusBeforeOverlay = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  overlay = next;
  keys.clear();
  element("help-overlay").hidden = next !== "help";
  element("map-overlay").hidden = next !== "map";
  element("dialogue").hidden = next !== "dialogue";
  element("inventory-overlay").hidden = next !== "inventory";
  if (next) {
    element(`close-${next}`).focus();
  } else {
    (started ? canvas : focusBeforeOverlay)?.focus();
  }
}

element("help").addEventListener("click", () => showOverlay("help"));
element("close-help").addEventListener("click", () => showOverlay(null));
element("resume").addEventListener("click", () => showOverlay(null));
element("close-map").addEventListener("click", () => showOverlay(null));
element("close-dialogue").addEventListener("click", () => showOverlay(null));
element("close-inventory").addEventListener("click", () => showOverlay(null));
element("audio").addEventListener("click", async () => {
  try {
    const enabled = await audio.toggle();
    const button = element("audio");
    button.innerHTML = icon(enabled ? "sound" : "muted");
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? "Stäng av naturljud" : "Slå på naturljud");
    button.title = enabled ? "Stäng av naturljud" : "Slå på naturljud";
  } catch (error) {
    console.error("Kunde inte starta naturljud:", error);
    toast("Webbläsaren kunde inte starta ljudet. Prova igen.");
  }
});
element("fullscreen").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.error("Kunde inte växla helskärm:", error);
    toast("Helskärm stöds inte i den här vyn. Öppna spelet i en egen webbläsarflik.");
  }
});

async function init(): Promise<void> {
  // Let the loading screen paint before generating the world.
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  softenShadowEdges();
  // Antialiasing happens in the multisampled HDR target of the post-processing pipeline.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  const post = new PostProcessing(renderer);
  post.setSize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb5c6ba);
  const outdoorFog = new THREE.FogExp2(0xb5c6ba, 0.0013);
  scene.fog = outdoorFog;
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.15, FLIGHT_VIEW_DISTANCE);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(FLIGHT_VIEW_DISTANCE * 0.8, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new THREE.Color(0x6b99b3) },
        horizon: { value: new THREE.Color(0xd0d4b9) },
        daylight: { value: 1 },
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vPosition;
        void main() {
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        uniform vec3 zenith; uniform vec3 horizon; uniform float daylight; varying vec3 vPosition;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 direction = normalize(vPosition);
          float h = pow(max(direction.y, 0.), .55);
          vec3 color = mix(horizon, zenith, h);
          float sun = pow(max(dot(direction, normalize(vec3(-60.,90.,35.))),0.), 420.);
          color += vec3(1.,.75,.35) * sun * 2. * daylight;
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(sky);
  const ambient = new THREE.HemisphereLight(0xc3d5df, 0x566341, 2.4);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe0a5, 3.3);
  sun.position.set(-60, 90, 35);
  sun.castShadow = true;
  // ~2 cm shadow texels near the player keep fingers, straps and chair legs in the shadows.
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.left = -SHADOW_HALF;
  sun.shadow.camera.right = SHADOW_HALF;
  sun.shadow.camera.top = SHADOW_HALF;
  sun.shadow.camera.bottom = -SHADOW_HALF;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 260;
  sun.shadow.normalBias = 0.022;
  sun.shadow.bias = -0.00006;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  element("loading").textContent = "Laddar stadens material, bilmodell och uteserveringar ...";
  const cityAssets = await loadCityAssets();
  const world = new World(scene);
  const city = new City(cityAssets);
  const police = new TrafficPolice(city);
  const jail = new Jail();
  let jailed = false;
  let jailRemaining = 0;
  let releaseWaiting = false;
  const CAR_CRASH_SECONDS = 4;
  let carCrash: { vehicle: Vehicle; remaining: number; waiting: boolean } | null = null;
  const environmentGenerator = new THREE.PMREMGenerator(renderer);
  city.scene.environment = environmentGenerator.fromEquirectangular(cityAssets.environment).texture;
  cityAssets.environment.dispose();
  environmentGenerator.dispose();
  scene.environment = city.scene.environment;
  city.scene.position.copy(CITY_ORIGIN);
  city.scene.rotation.y = CITY_ROTATION;
  scene.add(city.scene);
  city.scene.updateMatrixWorld(true);
  const aviation = new Aviation();
  const spaceport = new Spaceport();
  scene.add(spaceport.group);
  let space: Space | null = null;
  let spaceLoading: Promise<void> | null = null;
  let spaceActive = false;
  const launching = (): boolean => spaceport.phase === "countdown" || spaceport.phase === "ascent";
  const crashEffects = new CrashEffects();
  scene.add(crashEffects.group);
  scene.add(aviation.group);
  const landscape = new THREE.Mesh(
    new THREE.PlaneGeometry(FLIGHT_VIEW_DISTANCE * 2, FLIGHT_VIEW_DISTANCE * 2),
    new THREE.MeshStandardMaterial({ color: 0x547044, roughness: 1 }),
  );
  landscape.rotation.x = -Math.PI / 2;
  landscape.position.set(335, -0.13, 370);
  landscape.receiveShadow = true;
  scene.add(landscape);
  const airportRoad = new THREE.InstancedMesh(new THREE.BoxGeometry(52, 0.06, 34), cityAssets.asphalt, 1);
  airportRoad.setMatrixAt(0, new THREE.Matrix4());
  airportRoad.position.set(674, -0.01, 655);
  airportRoad.receiveShadow = true;
  scene.add(airportRoad);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  city.scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const textures = material instanceof THREE.MeshStandardMaterial
        ? [material.map, material.normalMap, material.roughnessMap, material.bumpMap, material.emissiveMap]
        : material instanceof THREE.MeshBasicMaterial ? [material.map] : [];
      for (const texture of textures) {
        if (texture) texture.anisotropy = anisotropy;
      }
    }
  });
  let inCity = false;
  const forestPosition = new THREE.Vector3();
  let forestHeading = 0;
  let forestYaw = 0;
  const interior = new Interior();
  const venueInterior = new VenueInterior(cityAssets.furniture, city.scene.environment);
  const survival = new Survival();
  const werewolves = new Werewolves(scene, world);
  const treehouse = world.treehouse;
  const mansion = world.mansion;
  mansion.parkCar(cityAssets.car);
  const tivoli = world.tivoli;
  let currentGhost = false;
  let ghostPitch = 0;
  let ghostShake = 0;
  let parkDiscovered = false;
  let villaDiscovered = false;
  let wasInVilla = false;
  const riding = (): boolean => tivoli.current !== null;
  const archery = new Archery(scene);
  let tool: "bow" | "rod" | null = null;
  let aiming = false;
  let aimZoom = 42;
  let arrowFeedback = 0;
  const viewBow = makeBow();
  viewBow.position.set(0.34, -0.3, -0.85);
  viewBow.rotation.y = Math.PI;
  viewBow.scale.setScalar(0.65);
  camera.add(viewBow);
  scene.add(camera);
  viewBow.visible = false;
  const treehouseLabels: Record<TreehouseAction, string> = {
    ascend: "Klättra upp till trädkojan", descend: "Klättra ner till skogen",
    roof: "Klättra upp på taket", cabin: "Klättra ner till kojan",
    chest: "Öppna skattkistan · Pilbåge, svärd och fiskespö",
  };
  let currentHouse: House | null = null;
  let currentVenue: CityVenue | null = null;
  let outsideVenueHeading = 0;
  let nearHouse: House | undefined;
  const outsidePosition = new THREE.Vector3();
  let outsideYaw = 0;
  let verticalVelocity = 0;
  let grounded = true;
  let jumpPreparation = 0;
  let sleep: { time: number; position: THREE.Vector3; rotation: THREE.Quaternion; heading: number; bed: THREE.Vector3; lying: THREE.Quaternion } | null = null;
  const sleepTransition = 0.65;
  const wakeTime = sleepTransition + 1.8;
  const sleepDuration = wakeTime + sleepTransition;
  const player = new Character(PLAYER_COAT, true, PLAYER_LOOK);
  player.group.position.set(SPAWN.x, world.heightAt(SPAWN.x, SPAWN.z), SPAWN.z);
  player.group.rotation.y = Math.PI;
  scene.add(player.group);

  const npcData = [
    { name: "Alva", role: "Björkbys trädgårdsmästare", color: 0x7d6a4c, look: { build: "female", outfit: "traveller", hairStyle: "bun", hair: 0x9a9289, trousers: 0x4a4434, accent: 0x7a5d46 } as CharacterLook, line: "Välkommen till Björkby, vandrare. Stigen åt höger leder mot Sjögläntan och det stilla vattnet. Åt vänster, uppe bland tallarna, hittar du Tallvik. Men glöm inte att stanna och lyssna på skogen ibland." },
    { name: "Nils", role: "Fiskare i Sjögläntan", color: 0x4f6170, look: { build: "male", outfit: "traveller", hairStyle: "crop", beard: "full", hair: 0x6e5a4a, trousers: 0x3a3a34, accent: 0x8a7b62 } as CharacterLook, line: "God morgon! Det är något särskilt med ljuset över sjön i dag. Här i Sjögläntan låter vi dagarna ta sin tid. Följ stranden en stund om du vill ha en fin utsikt — men vattnet är för djupt för att vada i." },
    { name: "Edda", role: "Tallviks skogsvaktare", color: 0x5c4a38, look: { build: "female", outfit: "traveller", hairStyle: "long", hair: 0x6a3a22, trousers: 0x3e4234, accent: 0x4b5a44 } as CharacterLook, line: "Du hittade hela vägen hit! De äldsta träden står bortom byn. Där finns ingen stig, men du kan vandra fritt mellan stammarna. Grönved är som vackrast när man inte har bråttom någonstans." },
    { name: "Greta", role: "Förvaltare på Villa Granås", at: { x: VILLA.x - 3.6, z: VILLA.z + 22.5, heading: 0.4 }, color: 0x3d4a52, look: { build: "female", outfit: "casual", hairStyle: "bun", hair: 0x3a2a1e, variant: 2 } as CharacterLook, line: "Välkommen till Villa Granås! Huset står öppet för vandrare, gå bara in genom den stora ekdörren. På bottenvåningen finns balsalen, biblioteket, konstgalleriet, köket med vinkällaren, matsalen, salongen, biljardrummet och arbetsrummet. Spat med inomhuspoolen ligger i östra flygeln och orangeriet i västra. Trappan i entréhallen leder upp till sovrummen, biografen och marmorbadrummet. Är du trött får du gärna sova i mastersviten." },
    { name: "Liv", role: "Värd i den södra byn", color: 0x6b5f78, look: { build: "female", outfit: "casual", hairStyle: "short", hair: 0x2b2119, variant: 0 } as CharacterLook, line: "Här finns alltid ett hus att vila i. När mörkret faller stryker varulvar mellan träden. Gå fram till en dörr och tryck E för att söka skydd. Ditt svärd hänger i skidan vid höften — dra det med 1 eller via ryggsäcken, B." },
  ];
  let village = 0;
  const npcs = npcData.map((data) => {
    const landmark = LANDMARKS[data.at ? 0 : village++];
    const character = new Character(data.color, false, data.look);
    const spot = data.at ?? { x: landmark.x + 2.4, z: landmark.z + 2, heading: 0.3 };
    const y = mansion.onEstate(spot.x, spot.z) ? mansion.heightAt(spot.x, spot.z) : world.heightAt(spot.x, spot.z);
    character.group.position.set(spot.x, y, spot.z);
    character.group.rotation.y = spot.heading;
    scene.add(character.group);
    return { ...data, character };
  });
  let nearNpc: (typeof npcs)[number] | undefined;
  let yaw = 0;
  let pitch = 0.43;
  let distance = 10;
  let dragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const velocity = new THREE.Vector3();
  const moveDirection = new THREE.Vector3();
  const target = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3();
  const npcDirection = new THREE.Vector3();
  const shadowCenter = new THREE.Vector3();
  const sunOffset = new THREE.Vector3(-60, 90, 35);
  const shadowTexel = SHADOW_HALF * 2 / SHADOW_MAP_SIZE;
  const sunAxisX = new THREE.Vector3();
  const sunAxisY = new THREE.Vector3();
  new THREE.Matrix4().lookAt(sunOffset, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).extractBasis(sunAxisX, sunAxisY, new THREE.Vector3());
  const viewForward = new THREE.Vector3();
  let elapsed = 0;
  let lastTime = performance.now();
  let lastMapUpdate = 0;
  let locationId = "";
  let cinematicTransition = 0;
  const indoors = () => jailed || currentHouse !== null || currentVenue !== null || currentGhost;
  /** Inside Villa Granås the view is first person, as in the haunted house. */
  const inVilla = (): boolean => !inCity && !indoors() && !aviation.active
    && mansion.inside(player.group.position.x, player.group.position.z, player.group.position.y);
  const firstPerson = (): boolean => currentGhost || inVilla();
  const inPark = (): boolean => !inCity && !indoors() && tivoli.contains(player.group.position.x, player.group.position.z);
  const inAirport = (x: number, z: number) => x >= AIRPORT_BOUNDS.minX && x <= AIRPORT_BOUNDS.maxX
    && z >= AIRPORT_BOUNDS.minZ && z <= AIRPORT_BOUNDS.maxZ;
  const globalPosition = () => inCity ? cityToWorld(mapPosition()) : mapPosition().clone();
  const globalHeight = (x: number, z: number) =>
    Math.abs(x) <= WORLD_SIZE / 2 && Math.abs(z) <= WORLD_SIZE / 2 ? world.heightAt(x, z) : 0;
  const globalBlocked = (x: number, z: number, radius = PLAYER_RADIUS): boolean => {
    if (inAirport(x, z)) return aviation.blocked(x, z, radius) || spaceport.blocked(x, z, radius);
    if (onAirportApproach(x, z, radius)) return false;
    if (z < FOREST_JOIN) return world.blocked(x, z, radius);
    const p = worldToCity(new THREE.Vector3(x, 0, z));
    return city.blocked(p.x, p.z, radius) || city.vehicleBlocked(p.x, p.z, radius)
      || city.pedestrianBlocked(p.x, p.z, radius);
  };
  const globalFlightBlocked = (x: number, y: number, z: number, radius: number): boolean => {
    if (aviation.flightBlocked(x, y, z, radius) || world.flightBlocked(x, y, z, radius) || spaceport.flightBlocked(x, y, z, radius)) return true;
    const p = worldToCity(new THREE.Vector3(x, y, z));
    return city.flightBlocked(p.x, p.y, p.z, radius);
  };
  const outdoorTerrain = {
    heightAt(x: number, z: number): number {
      const p = inCity ? cityToWorld(new THREE.Vector3(x, 0, z)) : new THREE.Vector3(x, 0, z);
      // The villa's floors, stair and level garden; the forest's height field everywhere else.
      if (!inCity && mansion.onEstate(p.x, p.z, -0.4)) return mansion.heightAt(p.x, p.z);
      return globalHeight(p.x, p.z);
    },
    blocked(x: number, z: number, radius = PLAYER_RADIUS): boolean {
      const p = inCity ? cityToWorld(new THREE.Vector3(x, 0, z)) : new THREE.Vector3(x, 0, z);
      if (!inCity && mansion.covers(p.x, p.z, radius)) return mansion.blocked(p.x, p.z, radius);
      return globalBlocked(p.x, p.z, radius);
    },
  };
  const terrain = () => jailed ? jail : currentVenue ? venueInterior : currentGhost ? tivoli.ghost : currentHouse ? interior
    : !inCity && treehouse.elevated ? treehouse : outdoorTerrain;
  const outsideScene = () => scene;
  const mapPosition = () => indoors() ? outsidePosition : player.group.position;
  const daySky = new THREE.Color(0x6b99b3);
  const nightSky = new THREE.Color(0x071125);
  const dayHorizon = new THREE.Color(0xd0d4b9);
  const nightHorizon = new THREE.Color(0x1b2948);
  const dayFog = new THREE.Color(0xb5c6ba);
  const nightFog = new THREE.Color(0x111d33);
  const spaceZenith = new THREE.Color(0x01030a);
  const spaceHorizon = new THREE.Color(0x3d6fb3);

  function equipSword(): void {
    if (inCity || aviation.active) { toast("Svärdet vilar i staden och under flygningen."); return; }
    if (treehouse.climbing) { toast("Klättra färdigt innan du byter utrustning."); return; }
    tool = null;
    aiming = false;
    player.equipTool(null);
    survival.equipped = !survival.equipped;
    player.equipSword(survival.equipped);
    element("equip-sword").textContent = survival.equipped ? "Stoppa undan svärdet" : "Utrusta svärdet";
    element("equip-sword").setAttribute("aria-pressed", String(survival.equipped));
    element("weapon-status").textContent = survival.equipped ? "Svärd utrustat · F för att hugga" : "Svärdet vilar i skidan";
  }
  element("equip-sword").addEventListener("click", equipSword);
  function equipTool(next: "bow" | "rod"): void {
    if (!treehouse.opened) { toast("Öppna skattkistan i trädkojan först. Äppelträdet är markerat på kartan."); return; }
    if (inCity || indoors() || inVilla() || aviation.active || treehouse.climbing) { toast("Använd utrustningen utomhus i skogen, när du klättrat färdigt."); return; }
    tool = tool === next ? null : next;
    survival.equipped = false;
    player.equipSword(false);
    player.equipTool(tool);
    aiming = tool === "bow";
    if (aiming) pitch = 0.05;
    element("equip-sword").textContent = "Utrusta svärdet";
    element("equip-sword").setAttribute("aria-pressed", "false");
    element("weapon-status").textContent = tool === "bow" ? "Pilbåge · Q sikte · F skjut · Obegränsade pilar"
      : tool === "rod" ? "Fiskespö utrustat · Fiske kommer senare" : "Utrustningen ligger i ryggsäcken";
  }
  element("equip-bow").addEventListener("click", () => equipTool("bow"));
  element("equip-rod").addEventListener("click", () => equipTool("rod"));
  function shoot(): void {
    if (!started || overlay || tool !== "bow" || inCity || indoors() || inVilla() || aviation.active || treehouse.climbing) return;
    aiming = true;
    updateCamera(0);
    const direction = camera.getWorldDirection(new THREE.Vector3());
    if (archery.shoot(camera.position.clone().addScaledVector(direction, 0.3), direction)) {
      arrowFeedback = 0.45;
      element("arrow-feedback").textContent = "Pilen flyger!";
      viewBow.rotation.z = -0.18;
    }
  }
  const openInventory = () => { if (started) showOverlay(overlay === "inventory" ? null : "inventory"); };
  element("open-inventory").addEventListener("click", openInventory);

  function resetMovement(): void {
    aiming = false;
    tool = null;
    player.equipTool(null);
    archery.clear();
    velocity.set(0, 0, 0);
    verticalVelocity = 0;
    grounded = true;
    jumpPreparation = 0;
    keys.clear();
    dragging = false;
    nearNpc = undefined;
    nearHouse = undefined;
    cinematicTransition = 0;
  }

  function enterHouse(house: House): void {
    outsidePosition.copy(house.entrance);
    outsideYaw = yaw;
    currentHouse = house;
    interior.enter(house);
    interior.scene.add(player.group);
    player.group.position.copy(interior.spawn);
    player.group.rotation.y = Math.PI;
    yaw = 0;
    resetMovement();
    updateCamera(1);
    toast("Du är trygg här. Tryck E vid sängen för att sova till morgonen, eller vid dörren för att gå ut.");
  }

  function leaveHouse(): void {
    currentHouse = null;
    scene.add(player.group);
    player.group.position.copy(outsidePosition);
    yaw = outsideYaw;
    resetMovement();
    locationId = "";
    updateCamera(1);
  }

  function enterVenue(venue: CityVenue): void {
    venueInterior.enter(venue);
    outsidePosition.copy(venue.entrance);
    outsideYaw = yaw;
    outsideVenueHeading = player.group.rotation.y;
    currentVenue = venue;
    venueInterior.scene.add(player.group);
    player.group.position.copy(venueInterior.spawn);
    player.group.rotation.y = Math.PI;
    yaw = 0;
    resetMovement();
    updateCamera(1);
    toast(`Välkommen till ${venue.name}! Utforska lokalen och prata med människor med E. E vid dörren tar dig ut igen.`);
  }

  function leaveVenue(): void {
    if (!currentVenue) throw new Error("Ingen stadslokal är öppen.");
    const exit = city.venueExit(currentVenue);
    if (!exit) {
      toast("Det är trångt framför dörren. Vänta en stund och försök gå ut igen.");
      return;
    }
    currentVenue = null;
    city.scene.add(player.group);
    player.group.position.copy(exit);
    player.group.rotation.y = outsideVenueHeading;
    yaw = outsideYaw;
    resetMovement();
    locationId = "";
    updateCamera(1);
  }

  function useTivoli(action: TivoliAction): void {
    if (!grounded || jumpPreparation > 0) { toast("Landa först."); return; }
    if (action.kind === "ride") {
      if (police.wanted) { toast("Polisen jagar dig. Skaka av dig dem innan du åker."); return; }
      boardRide(action.ride);
    } else if (action.kind === "ghost") enterGhost();
    else if (action.kind === "stand") {
      const result = tivoli.useStand(action.stand, player.group);
      if (result.heal > 0) survival.health = Math.min(100, survival.health + result.heal);
      toast(result.heal > 0 ? `${result.message} (+${result.heal} hälsa)` : result.message);
    } else {
      element("speaker").textContent = action.visitor.name;
      element("speaker-role").textContent = action.visitor.role;
      element("dialogue-text").textContent = action.visitor.line;
      showOverlay("dialogue");
    }
  }

  /** Puts the player's seated character exactly on the ride's seat. */
  function seatPlayer(): void {
    const ride = tivoli.current;
    if (!ride) return;
    ride.seat(player.group.position, player.group.quaternion);
    player.group.visible = tivoli.view === "chase";
  }

  function boardRide(ride: ParkRide): void {
    resetMovement();
    worldFade = 1;
    worldFadeColor = "#000000";
    tivoli.board(ride);
    player.equipSword(false);
    player.setSeated(true);
    tivoli.setBalloonVisible(false);
    document.body.classList.add("riding");
    seatPlayer();
    updateCamera(0);
    toast(ride.driven ? `${ride.name}! W / S gasar och backar, A / D styr. V byter vy och E kliver ur.`
      : `Välkommen ombord på ${ride.name}! Dra med musen eller använd piltangenterna för att se dig omkring. V byter vy.`);
  }

  function exitRide(): void {
    const exit = tivoli.leaveRide();
    document.body.classList.remove("riding");
    player.setSeated(false);
    tivoli.setBalloonVisible(true);
    if (!exit) return;
    const { x, z } = exit.position;
    player.group.position.set(x, world.heightAt(x, z), z);
    player.group.rotation.set(0, exit.heading, 0);
    player.group.visible = true;
    player.equipSword(survival.equipped);
    yaw = exit.heading + Math.PI;
    pitch = 0.3;
    resetMovement();
    worldFade = 0.7;
    worldFadeColor = "#000000";
    locationId = "";
    updateCamera(1);
    toast("Vilken åktur! Tryck E vid ingången om du vill åka igen.");
  }

  function enterGhost(): void {
    outsidePosition.copy(tivoli.ghostEntrance);
    outsideYaw = yaw;
    currentGhost = true;
    tivoli.ghost.reset();
    tivoli.ghost.scene.add(player.group);
    player.group.position.copy(tivoli.ghost.spawn);
    player.group.rotation.set(0, Math.PI, 0);
    player.group.visible = false;
    yaw = 0;
    ghostPitch = 0;
    resetMovement();
    worldFade = 1;
    worldFadeColor = "#000000";
    updateCamera(1);
    element("bottom-controls").innerHTML = "<span><kbd>←</kbd><kbd>→</kbd> Vänd dig</span><span><kbd>↑</kbd><kbd>↓</kbd> Gå</span><span><kbd>A</kbd> / <kbd>D</kbd> I sidled</span><span><kbd>E</kbd> Dörr</span>";
    toast("Spökhuset! ← → vänder dig, ↑ ↓ går och A / D kliver åt sidan. Ficklampan lyser dit du tittar. Hitta utgången …");
  }

  function leaveGhost(door: "entrance" | "exit"): void {
    currentGhost = false;
    scene.add(player.group);
    const spot = door === "exit" ? tivoli.ghostExit : tivoli.ghostEntrance;
    player.group.position.set(spot.x, world.heightAt(spot.x, spot.z), spot.z);
    player.group.rotation.set(0, Math.PI, 0);
    player.group.visible = true;
    yaw = 0;
    pitch = 0.3;
    resetMovement();
    locationId = "";
    worldFade = 0.8;
    worldFadeColor = "#000000";
    updateCamera(1);
    element("bottom-controls").innerHTML = "<span><kbd>Space</kbd> Hoppa</span><span><kbd>Shift</kbd> Spring</span><span><kbd>F</kbd> Svärdshugg</span>";
    toast(door === "exit" ? "Du klarade dig igenom hela Spökhuset! Modigt gjort!" : "Du smög ut genom ingången. Spökena vinkar hej då!");
  }

  function updateTivoli(dt: number): void {
    const input = tivoli.current?.driven ? {
      throttle: Number(keys.has("ArrowUp") || keys.has("KeyW")) - Number(keys.has("ArrowDown") || keys.has("KeyS")),
      steer: Number(keys.has("ArrowRight") || keys.has("KeyD")) - Number(keys.has("ArrowLeft") || keys.has("KeyA")),
      brake: keys.has("Space"),
    } : null;
    tivoli.update(dt, elapsed, survival.daylight, globalPosition(), input);
    seatPlayer();
    for (const message of tivoli.messages.splice(0)) toast(message);
    if (currentGhost) {
      const eye = camera.getWorldPosition(new THREE.Vector3());
      const look = camera.getWorldDirection(new THREE.Vector3());
      for (const event of tivoli.ghost.update(dt, elapsed, player.group.position, eye, look)) {
        audio.fair.cue(event.cue);
        if (event.shake) ghostShake = Math.max(ghostShake, event.shake);
        if (event.message && event.cue !== "creak") toast(event.message);
      }
    }
    ghostShake = Math.max(0, ghostShake - dt * 1.5);
  }

  function updateRegion(next: boolean): void {
    if (next === inCity) return;
    // Fast travel can leave straight from the villa; the region sets its own controls.
    wasInVilla = false;
    aiming = false;
    tool = null;
    player.equipTool(null);
    archery.clear();
    const position = globalPosition();
    const rotation = next ? -CITY_ROTATION : CITY_ROTATION;
    inCity = next;
    (inCity ? city.scene : scene).add(player.group);
    player.group.position.copy(inCity ? worldToCity(position) : position);
    player.group.rotation.y += rotation;
    yaw += rotation;
    velocity.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation);
    nearHouse = undefined;
    nearNpc = undefined;
    if (inCity) werewolves.clear();
    player.equipSword(!inCity && !aviation.active && survival.equipped);
    document.body.classList.toggle("in-city", inCity);
    element("travel-label").textContent = inCity ? "Snabbresa till Grönved" : "Snabbresa till Norrhamn City";
    element("weapon-status").textContent = inCity ? "Trygg stad · Svärdet vilar" : survival.equipped ? "Svärd utrustat · F för att hugga" : "Svärdet vilar i skidan";
    element("bottom-controls").innerHTML = inCity
      ? "<span><kbd>E</kbd> Fordon / prata</span><span><kbd>M</kbd> Världskarta / flygplats</span>"
      : "<span><kbd>Space</kbd> Hoppa</span><span><kbd>Shift</kbd> Spring</span><span><kbd>F</kbd> Svärdshugg</span>";
    element<HTMLButtonElement>("equip-sword").disabled = inCity || aviation.active;
    locationId = "";
  }

  function travel(): void {
    if (!started || overlay) return;
    if (treehouse.elevated || treehouse.climbing) { toast("Klättra ner från äppelträdet innan du snabbreser."); return; }
    if (riding()) { toast("Kliv av åkattraktionen innan du reser."); return; }
    if (jailed) { toast("Du kan resa igen när fängelsetiden är slut."); return; }
    if (carCrash) { toast("Vänta tills du är tillbaka vid bussterminalen."); return; }
    if (launching() || spaceActive) { toast("Snabbresa fungerar inte under rymdfärden."); return; }
    if (police.wanted) { toast("Snabbresa är avstängd under polisjakten. Kom undan polisen först."); return; }
    if (indoors() || sleep) { toast("Gå ut ur byggnaden innan du reser."); return; }
    if (city.activeVehicle || aviation.active) { toast("Stanna och kliv ur fordonet med E innan du reser."); return; }
    if (!grounded || jumpPreparation > 0) { toast("Landa innan du reser."); return; }
    if (!inCity) {
      forestPosition.copy(player.group.position);
      forestHeading = player.group.rotation.y;
      forestYaw = yaw;
      updateRegion(true);
      player.group.position.copy(CITY_SPAWN);
      player.group.rotation.y = Math.PI / 2;
      yaw = -Math.PI / 2;
      werewolves.clear();
      player.equipSword(false);
    } else {
      updateRegion(false);
      player.group.position.copy(forestPosition.lengthSq() > 0 ? forestPosition : new THREE.Vector3(SPAWN.x, world.heightAt(SPAWN.x, SPAWN.z), SPAWN.z));
      player.group.rotation.y = forestHeading;
      yaw = forestYaw;
      player.equipSword(survival.equipped);
    }
    locationId = "";
    resetMovement();
    updateCamera(1);
    toast(inCity ? "Välkommen till Norrhamn City! Fortsätt till terminalen och stadens kvarter. Stigen norrut leder tillbaka till skogen. M visar flygplatsen." : "Välkommen tillbaka till skogen! Alla fyra byar, dina upptäckter och din utrustning finns kvar.");
  }
  element("travel").addEventListener("click", () => travel());

  function ensureSpace(): Promise<void> {
    spaceLoading ??= loadSpaceAssets(anisotropy).then(async assets => {
      const created = new Space(renderer, assets);
      await created.prepare(renderer);
      space = created;
    }).catch(error => {
      spaceLoading = null;
      console.error("Kunde inte ladda rymden:", error);
      throw error;
    });
    return spaceLoading;
  }

  function boardRocket(): void {
    spaceport.board();
    spaceport.holdForAssets = !space;
    resetMovement();
    player.group.visible = false;
    document.body.classList.add("launching");
    toast("Hissen tar dig upp till besättningskapseln. Spänn fast dig – nedräkningen har börjat!");
    ensureSpace().then(() => { spaceport.holdForAssets = false; }).catch(() => {
      spaceport.resetPad();
      document.body.classList.remove("launching");
      player.group.visible = true;
      toast("Rymdens grafik kunde inte laddas. Uppskjutningen avbröts. Kontrollera anslutningen och försök igen.");
    });
  }

  function beginSpace(): void {
    if (!space) return;
    spaceActive = true;
    keys.clear();
    document.body.classList.remove("launching");
    document.body.classList.add("in-space");
    space.begin(false);
  }

  function skipLaunch(): void {
    if (!space) { toast("Rymdens grafik laddas fortfarande ..."); return; }
    spaceport.finish();
    beginSpace();
  }

  function returnFromSpace(reason: "reentry" | "crash"): void {
    spaceActive = false;
    document.body.classList.remove("in-space");
    spaceport.resetPad();
    const exit = new THREE.Vector3(PAD.x + 14, 0, PAD.z - 44);
    player.group.position.copy(inCity ? worldToCity(exit) : exit);
    updateRegion(exit.z >= FOREST_JOIN);
    // Face the fresh rocket on the pad, with the camera behind the player.
    const toPad = new THREE.Vector3(PAD.x - exit.x, 0, PAD.z - exit.z);
    const local = inCity ? new THREE.Vector3(toPad.z, 0, -toPad.x) : toPad;
    const heading = Math.atan2(local.x, local.z);
    player.group.rotation.set(0, heading, 0);
    yaw = heading + Math.PI;
    pitch = 0.16;
    distance = 9;
    player.group.visible = true;
    resetMovement();
    locationId = "";
    worldFade = 1;
    worldFadeColor = reason === "crash" ? "#000000" : "#ffffff";
    updateCamera(1);
    toast(reason === "crash"
      ? "Farkosten förstördes i en kollision. Du är tillbaka vid Grönved Rymdcenter, där en ny raket står redo på startplattan."
      : "Kapseln landade mjukt under fallskärmarna. Välkommen hem till Grönved Rymdcenter! En ny raket står redo.");
  }

  let worldFade = 0;
  let worldFadeColor = "#000000";
  const setText = (id: string, text: string): void => {
    const node = element(id);
    if (node.textContent !== text) node.textContent = text;
  };
  const setHtml = (id: string, html: string): void => {
    const node = element(id);
    if (node.innerHTML !== html) node.innerHTML = html;
  };

  function updateLaunchHud(dt: number): void {
    element("launch-hud").hidden = !launching();
    element("space-hud").hidden = !spaceActive;
    document.body.classList.toggle("hud-hidden", spaceActive && !!space?.hudHidden);
    document.body.classList.toggle("in-cockpit", spaceActive && !!space?.cockpit);
    const fade = element("fade");
    if (spaceActive && space) {
      const hud = space.hud;
      setText("space-title", hud.title);
      setText("space-detail", hud.detail);
      setHtml("space-stats", hud.stats.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join(""));
      setHtml("space-destinations", hud.destinations.map(d =>
        `<li class="${d.active ? "active" : ""}${d.selected ? " selected" : ""}"><kbd>${d.key}</kbd><span>${d.name}</span><small>${d.active ? "här" : d.distance}</small></li>`).join(""));
      const crosshair = element("space-crosshair");
      crosshair.hidden = !hud.crosshair.visible;
      crosshair.style.left = `${hud.crosshair.x * 100}%`;
      crosshair.style.top = `${hud.crosshair.y * 100}%`;
      element("space-gear").hidden = hud.mode !== "flight";
      setHtml("space-gears", GEAR_LIST.map((_, i) => `<li class="${i <= hud.gear.index ? "on" : ""}${i === hud.gear.index ? " current" : ""}"></li>`).join(""));
      setText("space-gear-name", `${hud.gear.index + 1} · ${hud.gear.name} · ${hud.gear.speed}${hud.gear.limited ? " · gravitationsbroms" : ""}`);
      setText("space-score", hud.score);
      const target = element("space-target");
      target.hidden = !hud.target.visible;
      if (hud.target.visible) {
        target.style.left = `${hud.target.x * 100}%`;
        target.style.top = `${hud.target.y * 100}%`;
        target.classList.toggle("edge", hud.target.edge);
        target.style.setProperty("--angle", `${hud.target.angle}rad`);
        setText("space-target-label", hud.target.label);
        setText("space-target-eta", hud.target.eta);
      }
      setText("space-caption", hud.caption);
      element("space-warning").hidden = !hud.warning;
      setText("space-warning", hud.warning);
      const marker = element("space-marker");
      marker.hidden = !hud.marker.visible;
      if (hud.marker.visible) {
        marker.style.left = `${hud.marker.x * 100}%`;
        marker.style.top = `${hud.marker.y * 100}%`;
        setText("space-marker-label", hud.marker.label);
      }
      fade.style.background = hud.fadeColor;
      fade.style.opacity = String(hud.fade);
      return;
    }
    if (launching()) {
      setText("launch-timer", spaceport.timerText);
      setText("launch-status", spaceport.status);
      setText("launch-altitude", spaceport.phase === "ascent" ? `Höjd ${Math.round(spaceport.altitude).toLocaleString("sv-SE")} m` : "Bärraket Nordstjärnan · LC-1");
      setText("launch-speed", spaceport.phase === "ascent" ? `Fart ${Math.round(spaceport.speed * 3.6).toLocaleString("sv-SE")} km/h` : "Väder: godkänt för start");
      worldFadeColor = "#ffffff";
      worldFade = spaceport.phase === "ascent" ? THREE.MathUtils.smoothstep(spaceport.time, ASCENT_SECONDS - 1.1, ASCENT_SECONDS) : 0;
    } else {
      worldFade = Math.max(0, worldFade - dt * 0.7);
    }
    fade.style.background = worldFadeColor;
    fade.style.opacity = String(worldFade);
  }

  function arrestPlayer(reason: string): void {
    if (city.activeVehicle) {
      city.activeVehicle.speed = 0;
      city.activeVehicle.automatic = false;
      city.activeVehicle = null;
    }
    updateRegion(true);
    outsidePosition.copy(CITY_SPAWN);
    jailed = true;
    jailRemaining = JAIL_SECONDS;
    releaseWaiting = false;
    police.clear();
    jail.scene.add(player.group);
    player.group.position.copy(jail.spawn);
    player.group.rotation.set(0, Math.PI, 0);
    player.group.visible = true;
    player.equipSword(false);
    yaw = 0;
    resetMovement();
    updateCamera(1);
    toast(`Polisen fångade dig: ${reason}. Fängelse i ${JAIL_SECONDS} sekunder. Du behåller dina upptäckter och din utrustning.`);
  }

  function freeSpotNearStation(): THREE.Vector3 | null {
    for (let radius = 0; radius <= 24; radius += 2) {
      const samples = radius === 0 ? 1 : 16;
      for (let i = 0; i < samples; i++) {
        const x = CITY_SPAWN.x + Math.cos(i / samples * Math.PI * 2) * radius;
        const z = CITY_SPAWN.z + Math.sin(i / samples * Math.PI * 2) * radius;
        if (city.blocked(x, z) || city.vehicleBlocked(x, z, PLAYER_RADIUS) || city.pedestrianBlocked(x, z, PLAYER_RADIUS)) continue;
        return new THREE.Vector3(x, 0, z);
      }
    }
    return null;
  }

  function releasePlayer(): void {
    const spot = freeSpotNearStation();
    if (spot) {
      jailed = false;
      city.scene.add(player.group);
      player.group.position.copy(spot);
      yaw = -Math.PI / 2;
      resetMovement();
      locationId = "";
      updateCamera(1);
      toast("Du är fri igen. Kör högst 70 km/h och stanna vid rött. Din bil står kvar där du blev stoppad.");
      return;
    }
    if (!releaseWaiting) {
      releaseWaiting = true;
      toast("Fängelsetiden är slut. Polisen väntar på en ledig, säker plats utanför stationen för att släppa ut dig.");
    }
  }

  function crashVehicle(vehicle: Vehicle, crash: VehicleCrash): void {
    const wasWanted = police.wanted;
    city.wreck(vehicle);
    police.clear();
    carCrash = { vehicle, remaining: CAR_CRASH_SECONDS, waiting: false };
    player.group.position.set(crash.center.x, 0, crash.center.z);
    player.group.visible = false;
    resetMovement();
    crashEffects.impact({
      position: cityToWorld(crash.center),
      contact: cityToWorld(crash.contact),
      // Moving targets drive away, so they get a road scorch instead of a decal on their body.
      ground: crash.obstacle !== "static",
      scale: 0.75,
    }, scene, [vehicle.group, player.group], globalHeight);
    const reason = crash.obstacle === "static" ? "Du körde in i ett föremål"
      : crash.obstacle === "moving" ? "Du krockade på gatan" : "Du körde av vägen vid stadsgränsen";
    toast(`Krasch i ${Math.round(crash.speed * 3.6)} km/h! ${reason} och bilen exploderade. Ingen skadades.${wasWanted ? " Polisjakten avbryts." : ""} Du börjar om vid bussterminalen om fyra sekunder.`);
  }

  function updateCarCrash(dt: number): void {
    if (!carCrash) return;
    carCrash.remaining = Math.max(0, carCrash.remaining - dt);
    if (carCrash.remaining > 0) return;
    // The wreck reappears at its original parking spot as soon as that spot is clear.
    if (!carCrash.waiting) city.repair(carCrash.vehicle);
    const spot = freeSpotNearStation();
    if (!spot) {
      if (!carCrash.waiting) toast("Väntar på en ledig plats vid bussterminalen ...");
      carCrash.waiting = true;
      return;
    }
    carCrash = null;
    player.group.position.copy(spot);
    player.group.rotation.set(0, Math.PI / 2, 0);
    player.group.visible = true;
    yaw = -Math.PI / 2;
    resetMovement();
    locationId = "";
    updateCamera(1);
    toast("Du är tillbaka vid bussterminalen. Fordonet står på sin vanliga plats igen.");
  }

  function updatePolice(dt: number): void {
    if (jailed) {
      jailRemaining = Math.max(0, jailRemaining - dt);
      if (jailRemaining < 0.000001) { jailRemaining = 0; releasePlayer(); }
      return;
    }
    const reason = police.reason;
    const event = police.update(dt, {
      position: worldToCity(globalPosition()),
      vehicle: city.activeVehicle,
      available: !indoors() && !aviation.active && !carCrash && !launching() && !spaceActive && !riding(),
    });
    if (event === "arrest") arrestPlayer(reason);
    else if (event === "escaped") toast("Du skakade av dig polisen. Efterlysningen är avskriven.");
  }

  function updateSurvival(dt: number): void {
    const wasNight = survival.night;
    const safeInPark = riding() || currentGhost || inPark();
    survival.update(dt, currentHouse !== null || inVilla() || inCity || aviation.active || launching() || spaceActive || safeInPark);
    if (survival.night !== wasNight) {
      toast(survival.night && safeInPark ? "Kvällen faller över tivolit och tusentals lampor tänds! Här inne är du trygg." : survival.night ? aviation.active ? "Nattflygning · Du är trygg ombord. Följ banljusen tillbaka till flygplatsen." : inCity ? "Natt över Norrhamn. Fönstren lyser och staden är trygg." : "Natten är här! Sök skydd i ett hus eller utrusta svärdet med 1." : safeInPark ? "Solen går upp över tivolit." : "Solen går upp. Varulvarna drar sig tillbaka.");
    }
    // Light, music and crowds keep werewolves and bandits out of the amusement park.
    if (safeInPark && werewolves.count) werewolves.clear();
    const hit = !inCity && !aviation.active && !spaceActive && !launching() && werewolves.update(dt, elapsed, mapPosition(), currentHouse !== null || inVilla() || safeInPark, survival);
    if (hit) toast("En fiende träffade dig! Sök skydd eller försvara dig med F.");
    if (survival.health <= 0) {
      treehouse.level = "ground";
      werewolves.clear();
      survival.recover();
      const refuge = world.houses.reduce<House | undefined>((nearest, house) =>
        !nearest || house.entrance.distanceToSquared(player.group.position) < nearest.entrance.distanceToSquared(player.group.position) ? house : nearest, undefined);
      if (refuge) enterHouse(refuge);
      else throw new Error("Världen saknar ett hus att återhämta sig i.");
      toast("En bybo hjälpte dig till ett tryggt hus. Du behåller svärdet och dina upptäckter.");
    }
    const daylight = survival.daylight;
    const urbanBlend = THREE.MathUtils.smoothstep(globalPosition().z, 125, 310);
    ambient.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.55, 0.2, urbanBlend), THREE.MathUtils.lerp(2.4, 1.3, urbanBlend), daylight);
    sun.intensity = THREE.MathUtils.lerp(0.38, 3.3, daylight);
    sun.color.set(daylight > 0.3 ? 0xffe0a5 : 0x9abaff);
    sky.material.uniforms.daylight.value = daylight;
    sky.material.uniforms.zenith.value.copy(nightSky).lerp(daySky, daylight);
    sky.material.uniforms.horizon.value.copy(nightHorizon).lerp(dayHorizon, daylight);
    if (launching()) {
      // The sky deepens to black as the rocket climbs out of the dense lower atmosphere.
      const darkness = spaceport.skyDarkness;
      sky.material.uniforms.zenith.value.lerp(spaceZenith, darkness);
      sky.material.uniforms.horizon.value.lerp(spaceHorizon, darkness * 0.75);
    }
    scene.fog!.color.copy(nightFog).lerp(dayFog, daylight);
    city.scene.fog!.color.copy(scene.fog!.color);
    outdoorFog.density = THREE.MathUtils.damp(outdoorFog.density,
      aviation.active ? flightFogDensity(aviation.plane.position.y)
        : launching() ? flightFogDensity(spaceport.altitude) * 0.8 : 0.0013, 2, dt);
    scene.environmentIntensity = THREE.MathUtils.lerp(0.12, 0.8, daylight);
    const minutes = Math.floor(survival.remaining / 60);
    const seconds = String(survival.remaining % 60).padStart(2, "0");
    element("day-status").textContent = `${survival.night ? "Natt" : "Dag"} · ${minutes}:${seconds} till ${survival.night ? "gryning" : "natt"}`;
    element<HTMLProgressElement>("health").value = survival.health;
    element("health-label").textContent = `Hälsa ${Math.ceil(survival.health)} / 100`;
    element("safety-status").textContent = spaceActive ? "Rymdfärd · Livsuppehållet fungerar" : launching() ? "Uppskjutning · Fastspänd i kapseln" : aviation.crashRemaining > 0 ? "Flygkrasch · Återvänder snart till flygplatsen" : carCrash ? "Bilkrasch · Börjar om vid bussterminalen" : aviation.active ? "Ombord · Trygg flygning" : riding() ? `${tivoli.current!.name} · Spänn fast dig och njut!` : currentGhost ? "Spökhuset · Spökena skrämmer bara på låtsas" : indoors() ? "Inomhus · Hälsan återhämtas" : inVilla() ? "Villa Granås · Inomhus · Hälsan återhämtas" : inCity ? "Trygg stad · Hälsan återhämtas" : inPark() ? "Grönveds Tivoli · Tryggt och upplyst, även på natten" : treehouse.elevated ? "Högt i äppelträdet · Fienderna når inte hit" : werewolves.count ? `${werewolves.count} fiender i närheten` : survival.night ? "Natt · Se upp för varulvar" : "Dagsljus · Hälsan återhämtas";
  }

  const mapBase = document.createElement("canvas");
  mapBase.width = 600;
  mapBase.height = 600;
  const baseContext = mapBase.getContext("2d");
  if (!baseContext) throw new Error("Kunde inte skapa kartan.");
  const toMap = (value: number) => (value / WORLD_SIZE + 0.5) * 600;
  for (let z = 0; z < 150; z++) {
    for (let x = 0; x < 150; x++) {
      const wx = (x / 150 - 0.5) * WORLD_SIZE;
      const wz = (z / 150 - 0.5) * WORLD_SIZE;
      const h = world.heightAt(wx, wz);
      const variation = Math.sin(wx * 1.7 + wz * 2.9) * 3;
      const lightness = THREE.MathUtils.clamp(23 + h * 0.65 + variation, 17, 39);
      baseContext.fillStyle = `hsl(111, 19%, ${lightness}%)`;
      baseContext.fillRect(x * 4, z * 4, 4, 4);
    }
  }
  baseContext.strokeStyle = "#bbc49413";
  baseContext.lineWidth = 1;
  for (let n = 30; n < 600; n += 60) {
    baseContext.beginPath();
    baseContext.moveTo(n, 0); baseContext.lineTo(n, 600);
    baseContext.moveTo(0, n); baseContext.lineTo(600, n);
    baseContext.stroke();
  }
  baseContext.fillStyle = "#688a8d";
  baseContext.strokeStyle = "#b2c1a877";
  baseContext.lineWidth = 2;
  baseContext.beginPath();
  baseContext.ellipse(toMap(LAKE.x), toMap(LAKE.z), LAKE.rx / WORLD_SIZE * 600, LAKE.rz / WORLD_SIZE * 600, 0, 0, Math.PI * 2);
  baseContext.fill();
  baseContext.stroke();
  baseContext.strokeStyle = "#d4c49a99";
  baseContext.lineWidth = 2;
  for (const path of PATHS) {
    baseContext.beginPath();
    path.forEach((point, index) => {
      if (index === 0) baseContext.moveTo(toMap(point.x), toMap(point.z));
      else baseContext.lineTo(toMap(point.x), toMap(point.z));
    });
    baseContext.stroke();
  }
  baseContext.fillStyle = "#ffe2a6";
  baseContext.beginPath();
  baseContext.arc(toMap(FOREST_CITY_EXIT.x), toMap(FOREST_CITY_EXIT.z), 5, 0, Math.PI * 2);
  baseContext.fill();

  const miniContext = element<HTMLCanvasElement>("minimap").getContext("2d");
  const largeContext = element<HTMLCanvasElement>("large-map").getContext("2d");
  if (!miniContext || !largeContext) throw new Error("Kunde inte rita kartan.");

  function drawWorldMap(ctx: CanvasRenderingContext2D, large: boolean): void {
    const { width, height } = ctx.canvas;
    const position = globalPosition();
    const scale = large ? Math.min(width, height) / 1280 : aviation.active ? 0.45 : 1.45;
    ctx.fillStyle = "#233c30";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2 - (large ? 330 : position.x) * scale, height / 2 - (large ? 370 : position.z) * scale);
    ctx.scale(scale, scale);
    ctx.drawImage(mapBase, -210, -210, 420, 420);
    tivoli.drawMap(ctx, large, scale);
    mansion.drawMap(ctx, large, scale);
    ctx.fillStyle = "#ffcb6b";
    ctx.fillRect(TREEHOUSE.x - 4 / scale, TREEHOUSE.z - 4 / scale, 8 / scale, 8 / scale);
    if (large) {
      ctx.font = `${10 / scale}px sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText("Äppelkojan", TREEHOUSE.x + 8 / scale, TREEHOUSE.z + 14 / scale);
    }
    city.drawWorldMap(ctx);
    ctx.fillStyle = "#86958d";
    ctx.fillRect(648, 638, 52, 34);
    ctx.fillRect(AIRPORT_BOUNDS.minX, AIRPORT_BOUNDS.minZ,
      AIRPORT_BOUNDS.maxX - AIRPORT_BOUNDS.minX, AIRPORT_BOUNDS.maxZ - AIRPORT_BOUNDS.minZ);
    ctx.fillStyle = "#263641";
    ctx.fillRect(775, 605, 30, 310);
    spaceport.drawMap(ctx, (x, z) => ({ x, y: z }), large, scale);
    ctx.strokeStyle = "#ffe2a6";
    ctx.lineWidth = 2 / scale;
    ctx.beginPath();
    ctx.moveTo(0, 190); ctx.lineTo(0, 240);
    ctx.stroke();
    if (large) {
      ctx.font = `${12 / scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff3ce";
      ctx.fillText("GRÖNVED", 0, -230);
      ctx.fillText("NORRHAMN CITY", 304, 550);
      ctx.fillText("FLYGPLATS · E VID PLANET", 735, 970);
      ctx.font = `${10 / scale}px sans-serif`;
      ctx.fillText("Gamla stan", 484, 400);
      ctx.fillText("Centrum", 484, 740);
      ctx.fillText("Magasinskvarteren", 144, 400);
      ctx.fillText("Lindkvarteren", 144, 740);
      ctx.fillText("Centralparken", 304, 610);
      ctx.fillText("Terminalen", 0, 275);
      for (const place of LANDMARKS) {
        ctx.fillStyle = visited.has(place.id) ? "#ffe2a6" : "#aec5b1";
        ctx.beginPath();
        ctx.arc(place.x, place.z, 4 / scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `${10 / scale}px sans-serif`;
        ctx.fillText(place.name, place.x, place.z - 16 / scale);
      }
    }
    ctx.fillStyle = "#ffd878";
    ctx.beginPath();
    ctx.arc(aviation.plane.position.x, aviation.plane.position.z, 4 / scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(position.x, position.z);
    ctx.rotate(-((currentVenue ? outsideVenueHeading : player.group.rotation.y) + (inCity ? CITY_ROTATION : 0)) + Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -8 / scale); ctx.lineTo(5 / scale, 5 / scale);
    ctx.lineTo(0, 2 / scale); ctx.lineTo(-5 / scale, 5 / scale); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawMap(ctx: CanvasRenderingContext2D, large: boolean): void {
    if (large || inCity || aviation.active) { drawWorldMap(ctx, large); return; }
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#233c30";
    ctx.fillRect(0, 0, width, height);
    const scale = large ? width / 600 : 1.45;
    const px = toMap(mapPosition().x);
    const pz = toMap(mapPosition().z);
    const ox = large ? 0 : width / 2 - px * scale;
    const oy = large ? (height - 600 * scale) / 2 : height / 2 - pz * scale;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.drawImage(mapBase, 0, 0);
    ctx.save();
    ctx.translate(300, 300);
    ctx.scale(600 / WORLD_SIZE, 600 / WORLD_SIZE);
    tivoli.drawMap(ctx, false, scale * 600 / WORLD_SIZE);
    mansion.drawMap(ctx, false, scale * 600 / WORLD_SIZE);
    ctx.restore();
    ctx.fillStyle = "#ffcb6b";
    ctx.fillRect(toMap(TREEHOUSE.x) - 4, toMap(TREEHOUSE.z) - 4, 8, 8);
    ctx.font = "10px sans-serif";
    ctx.fillText("Äppelkojan", toMap(TREEHOUSE.x) + 8, toMap(TREEHOUSE.z) + 3);
    for (const landmark of LANDMARKS) {
      const x = toMap(landmark.x);
      const z = toMap(landmark.z);
      ctx.fillStyle = "#dccc9e1c";
      ctx.beginPath();
      ctx.arc(x, z, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, z, 5, 0, Math.PI * 2);
      ctx.fillStyle = visited.has(landmark.id) ? "#e1d1a6" : "#304836";
      ctx.strokeStyle = "#e1d1a6";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      if (large) {
        ctx.font = "15px Georgia";
        ctx.textAlign = "center";
        ctx.fillStyle = "#f2e9cf";
        ctx.shadowColor = "#132d22";
        ctx.shadowBlur = 7;
        ctx.fillText(landmark.name, x, z - 14);
        ctx.shadowBlur = 0;
      }
    }
    if (large) {
      ctx.fillStyle = "#ffe2a6";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Till Norrhamn City · Följ stigen söderut", toMap(0), toMap(180));
      ctx.fillStyle = "#d1decd88";
      ctx.font = "italic 12px Georgia";
      ctx.textAlign = "center";
      ctx.fillText("Spegelvattnet", toMap(LAKE.x), toMap(LAKE.z));
      ctx.fillStyle = "#cad6b94a";
      ctx.font = "11px sans-serif";
      ctx.fillText("G R Ö N V E D S S K O G E N", toMap(-45), toMap(92));
    }
    ctx.translate(px, pz);
    ctx.rotate(-player.group.rotation.y + Math.PI);
    ctx.shadowColor = "#f7f4ce";
    ctx.shadowBlur = 7;
    ctx.fillStyle = "#fff9df";
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (large) {
      ctx.fillStyle = "#e1d1a6";
      ctx.font = "12px Georgia";
      ctx.textAlign = "center";
      ctx.fillText("N", width - 32, 26);
      ctx.beginPath();
      ctx.moveTo(width - 32, 34); ctx.lineTo(width - 36, 46); ctx.lineTo(width - 28, 46);
      ctx.closePath(); ctx.fill();
    }
  }

  function openMap(): void {
    if (!started) return;
    element("map-title").textContent = "Grönved · Norrhamn · Flygplatsen";
    element("large-map").setAttribute("aria-label", "Sammanhängande världskarta med skogens byar, staden, flygplatsen, planet och din position");
    element("map-legend").innerHTML = "<span>Vit pil: du / lokalens dörr</span><span>Gul punkt: planet</span><span>Vit punkt: raketen</span><span>Gult: café / fordon</span><span>Rosa: restaurang</span><span>Turkos: butik</span><span>Röd slinga: Draken på Grönveds Tivoli</span>";
    drawMap(largeContext!, true);
    showOverlay(overlay === "map" ? null : "map");
  }
  element("open-map").addEventListener("click", openMap);
  element("start").addEventListener("click", () => {
    started = true;
    cinematicTransition = 1;
    element("intro").classList.add("leaving");
    element("intro-bottom").hidden = true;
    element("hud").hidden = false;
    canvas.focus();
  });

  function interiorInteraction(): "sleep" | "exit" | null {
    if (sleep) return null;
    if (grounded && jumpPreparation === 0 && interior.nearBed(player.group.position.x, player.group.position.z)) return "sleep";
    if (player.group.position.distanceTo(interior.exit) < 3) return "exit";
    return null;
  }

  function talk(): void {
    if (overlay === "dialogue") { showOverlay(null); return; }
    if (overlay || !started) return;
    if (sleep) return;
    if (launching() || spaceActive) return;
    if (carCrash) { toast("Bilen har exploderat. Du börjar snart om vid bussterminalen."); return; }
    if (riding()) {
      const ride = tivoli.current!;
      if (ride.canLeave) exitRide();
      else toast(`${ride.name} är igång! Du kan kliva av när åket står still.`);
      return;
    }
    if (currentGhost) {
      const door = tivoli.ghost.nearDoor(player.group.position);
      if (door) { leaveGhost(door); return; }
      if (tivoli.ghost.nearSigge(player.group.position)) {
        element("speaker").textContent = "Spöket Sigge";
        element("speaker-role").textContent = "Spökhusets snällaste spöke";
        element("dialogue-text").textContent = "Bu! Haha, blev du rädd? Jag bor här med mina spökvänner, och vi skrämmer bara på låtsas. Utgången är precis bakom mig. Hälsa på igen om du vågar!";
        audio.fair.cue("boo");
        showOverlay("dialogue");
        return;
      }
      toast("Hitta utgången längst bort i huset. Ingångsdörren tar dig ut om det blir för läskigt.");
      return;
    }
    if (!inCity && !indoors() && !aviation.active) {
      if (treehouse.climbing) return;
      const action = treehouse.interaction(player.group.position);
      if (action) {
        if (!grounded || jumpPreparation > 0) { toast("Landa innan du använder stegen eller kistan."); return; }
        resetMovement();
        if (treehouse.interact(action, player.group.position)) {
          if (action === "chest") {
            werewolves.banditsEnabled = true;
            element("sword-count").textContent = "× 2";
            element("treasure-status").textContent = "Hittat: pilbåge, extra svärd och fiskespö! Pilarna tar aldrig slut. Fiskespöet kan hållas, men fiske är ännu inte spelbart.";
            element<HTMLButtonElement>("equip-bow").disabled = false;
            element<HTMLButtonElement>("equip-rod").disabled = false;
            toast("Skatten är din! 2 väljer pilbågen, 1 svärdet och 3 fiskespöet. Stegen till höger leder till taket.");
          } else {
            player.equipSword(false);
            toast(`${treehouseLabels[action]} · Du klättrar automatiskt längs plankorna.`);
          }
        }
        return;
      }
      const fair = tivoli.interaction(player.group.position);
      if (fair) { useTivoli(fair); return; }
    }
    if (jailed) { toast(`Du blir frigiven om ${Math.ceil(jailRemaining)} sekunder. Öppna paneler pausar tiden.`); return; }
    if (aviation.active) {
      if (aviation.crashRemaining > 0) { toast("Planet har kraschat. Du återvänder snart till flygplatsen."); return; }
      const exit = aviation.exit(globalBlocked);
      if (!exit) { toast("Landa på banan och bromsa till stillastående innan du kliver ur."); return; }
      player.group.position.copy(inCity ? worldToCity(exit) : exit);
      updateRegion(exit.z >= FOREST_JOIN);
      player.group.visible = true;
      player.equipSword(!inCity && survival.equipped);
      element<HTMLButtonElement>("equip-sword").disabled = inCity;
      resetMovement();
      updateCamera(1);
      toast("Planet är parkerat. Tryck E vid planet för att flyga igen.");
      return;
    }
    if (!indoors() && !city.activeVehicle && !aviation.active && spaceport.nearElevator(globalPosition())) {
      if (!grounded || jumpPreparation > 0) { toast("Landa innan du kliver in i hissen."); return; }
      if (police.wanted) { toast("Polisen jagar dig. Kom undan innan du går ombord på raketen."); return; }
      boardRocket();
      return;
    }
    if (!indoors() && !city.activeVehicle && aviation.nearPlane(globalPosition())) {
      if (!grounded || jumpPreparation > 0) { toast("Landa innan du kliver ombord."); return; }
      aviation.enter();
      werewolves.clear();
      resetMovement();
      player.equipSword(false);
      element<HTMLButtonElement>("equip-sword").disabled = true;
      element("weapon-status").textContent = "Ombord · Svärdet vilar";
      player.group.visible = false;
      player.group.position.copy(inCity ? worldToCity(aviation.plane.position) : aviation.plane.position);
      toast("Välkommen ombord! W ger gas, S bromsar, ← → svänger, ↓ stiger och ↑ sjunker. V byter vy.");
      return;
    }
    if (currentVenue) {
      if (venueInterior.nearExit(player.group.position)) {
        if (!grounded || jumpPreparation > 0) { toast("Landa innan du går ut."); return; }
        leaveVenue();
        return;
      }
      const resident = venueInterior.nearResident(player.group.position);
      if (resident) {
        element("speaker").textContent = resident.name;
        element("speaker-role").textContent = resident.role;
        element("dialogue-text").textContent = resident.line;
        showOverlay("dialogue");
      } else toast("Gå närmare en person för att prata, eller till dörren för att gå ut.");
      return;
    }
    if (inCity) {
      if (city.activeVehicle) {
        const exit = city.exit();
        if (!exit) { toast("Stanna helt med Space och lämna plats bredvid fordonet för att kliva ur."); return; }
        player.group.position.copy(exit);
        player.group.visible = true;
        resetMovement();
        toast("Du har parkerat. Fordonet står kvar tills du vill köra igen.");
        return;
      }
      const venue = city.nearVenue(player.group.position);
      if (venue) {
        if (!grounded || jumpPreparation > 0) { toast("Landa innan du går in."); return; }
        enterVenue(venue);
        return;
      }
      const vehicle = city.nearVehicle(player.group.position);
      if (vehicle) {
        if (!grounded || jumpPreparation > 0) { toast("Landa innan du kliver in i fordonet."); return; }
        city.enter(vehicle);
        resetMovement();
        player.group.visible = false;
        player.group.position.copy(vehicle.group.position);
        player.group.rotation.y = vehicle.group.rotation.y;
        yaw = vehicle.group.rotation.y + Math.PI;
        updateCamera(1);
        toast(`${city.vehicleName(vehicle)} · Kör med WASD eller pilarna. Space bromsar, E kliver ur när du står still.`);
        return;
      }
      const officer = city.nearOfficer(player.group.position);
      const citizen = city.nearCitizen(player.group.position);
      if (officer) {
        element("speaker").textContent = `Polis ${officer.name}`;
        element("speaker-role").textContent = "Norrhamns vänliga trafikpolis";
        element("dialogue-text").textContent = "Välkommen! Du kan låna parkerade fordon, men inte polispatruller i tjänst. Kör högst 70 km/h och stanna vid rött. Bryter du mot reglerna jagar patrullerna dig; blir du fångad får du sitta en minut i häktet. Vid terminalen finns också en BMW Sport med 400 km/h i toppfart, så var försiktig med gasen. Krockar du sprängs bilen och du får börja om här vid terminalen. Följ stigen norrut tillbaka till skogen, eller besök flygplatsen öster om staden.";
        showOverlay("dialogue");
      } else if (citizen) {
        element("speaker").textContent = citizen.name;
        element("speaker-role").textContent = city.districtAt(player.group.position.x, player.group.position.z);
        element("dialogue-text").textContent = citizen.line;
        citizen.character.group.lookAt(globalPosition());
        showOverlay("dialogue");
      } else toast("Gå närmare en dörr, stadsbo eller ett stillastående fordon och tryck E. Följ stigen till fots för att gå till skogen.");
      return;
    }
    if (currentHouse) {
      const interaction = interiorInteraction();
      if (interaction === "sleep") {
        sleep = { time: 0, position: player.group.position.clone(), rotation: player.group.quaternion.clone(), heading: player.group.rotation.y, bed: interior.sleepingPosition, lying: interior.sleepingRotation };
        resetMovement();
        player.setSleeping(true);
        toast("Du lägger dig i sängen och somnar ...");
      } else if (interaction === "exit") leaveHouse();
      else toast("Gå närmare sängen för att sova eller dörren för att gå ut.");
      return;
    }
    if (nearHouse) { enterHouse(nearHouse); return; }
    if (inVilla()) {
      const bed = mansion.bedNear(player.group.position);
      if (bed && grounded && jumpPreparation === 0) {
        sleep = { time: 0, position: player.group.position.clone(), rotation: player.group.quaternion.clone(), heading: player.group.rotation.y, bed: bed.position, lying: bed.rotation };
        resetMovement();
        player.setSleeping(true);
        toast(`Du lägger dig i sängen i ${bed.name} och somnar ...`);
      } else toast("Sängarna finns på övervåningen: mastersviten och de två gästrummen. Gå fram till en säng och tryck E.");
      return;
    }
    if (!nearNpc) return;
    element("speaker").textContent = nearNpc.name;
    element("speaker-role").textContent = nearNpc.role;
    element("dialogue-text").textContent = nearNpc.line;
    showOverlay("dialogue");
  }
  window.addEventListener("keydown", (event) => {
    if (event.code === "Tab" && overlay) {
      const container = element(overlay === "dialogue" ? "dialogue" : `${overlay}-overlay`);
      const focusable = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code) && started && !overlay) event.preventDefault();
    if (event.repeat) return;
    if (event.code === "Escape") { showOverlay(overlay ? null : "help"); return; }
    if (spaceActive || launching()) {
      if (!started || overlay) return;
      if (spaceActive && space?.keydown(event.code)) { event.preventDefault(); return; }
      if (launching() && event.code === "Enter") { skipLaunch(); return; }
      if (event.code === "KeyM") { toast("Kartan visar Grönved. I rymden använder du destinationspanelen till höger."); return; }
      keys.add(event.code);
      return;
    }
    if (event.code === "KeyM" && started && overlay !== "dialogue") { openMap(); return; }
    if (riding() && started && !overlay) {
      if (event.code === "KeyE") { talk(); return; }
      if (event.code === "KeyV") { tivoli.toggleView(); return; }
      if (event.code === "KeyB") { openInventory(); return; }
      if (event.code === "KeyC") { travel(); return; }
      keys.add(event.code);
      return;
    }
    if (event.code === "KeyE") { talk(); return; }
    if (event.code === "KeyC") { travel(); return; }
    if (event.code === "KeyB" && started && (!overlay || overlay === "inventory")) { openInventory(); return; }
    if (event.code === "KeyV" && started && !overlay && aviation.active) { aviation.toggleView(); return; }
    if (sleep) return;
    if (started && !overlay) {
      if (treehouse.climbing) return;
      if (event.code === "Space" && !city.activeVehicle && !carCrash && !aviation.active && grounded && jumpPreparation === 0) {
        jumpPreparation = 0.1;
        player.prepareJump();
        return;
      }
      if (currentGhost && ["KeyF", "Digit1", "Digit2", "Digit3"].includes(event.code)) { toast("Här behövs inga vapen – spökena skrämmer bara på låtsas!"); return; }
      if (event.code === "Digit1") { equipSword(); return; }
      if (event.code === "Digit2") { equipTool("bow"); return; }
      if (event.code === "Digit3") { equipTool("rod"); return; }
      if (event.code === "KeyQ" && tool === "bow") { aiming = !aiming; return; }
      if (event.code === "KeyF") {
        if (tool === "bow") { shoot(); return; }
        if (aviation.active) { toast("Svärdet vilar under flygningen."); return; }
        if (inCity) { toast("Staden är en trygg plats. Här kör vi och utforskar utan strider."); return; }
        if (!survival.equipped) toast("Utrusta svärdet med 1 eller öppna ryggsäcken med B.");
        else if (survival.attack()) {
          player.attack();
          if (!currentHouse) werewolves.strike(player.group.position, player.group.rotation.y);
        }
        return;
      }
    }
    if (started && !overlay) keys.add(event.code);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => {
    keys.clear();
    dragging = false;
    if (started && !overlay) showOverlay("help");
  });
  document.addEventListener("visibilitychange", () => {
    keys.clear();
    lastTime = performance.now();
    if (document.hidden && started && !overlay) showOverlay("help");
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (!started || overlay) return;
    if (aiming && event.button === 0) { shoot(); return; }
    if (event.button !== (aiming ? 2 : 0)) return;
    dragging = true;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging || overlay) return;
    if (riding()) {
      tivoli.look.yaw = THREE.MathUtils.clamp(tivoli.look.yaw - (event.clientX - lastPointerX) * 0.005, -2.4, 2.4);
      tivoli.look.pitch = THREE.MathUtils.clamp(tivoli.look.pitch - (event.clientY - lastPointerY) * 0.004, -1.35, 0.9);
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      return;
    }
    if (firstPerson()) {
      yaw -= (event.clientX - lastPointerX) * 0.005;
      ghostPitch = THREE.MathUtils.clamp(ghostPitch - (event.clientY - lastPointerY) * 0.004, -0.9, 0.8);
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      return;
    }
    if (spaceActive && space) {
      space.look(event.clientX - lastPointerX, event.clientY - lastPointerY);
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      return;
    }
    const sensitivity = aiming ? aimZoom / 52 : 1;
    yaw -= (event.clientX - lastPointerX) * 0.005 * sensitivity;
    pitch = THREE.MathUtils.clamp(pitch + (event.clientY - lastPointerY) * 0.004 * sensitivity, aiming ? -1.35 : 0.13, aiming ? 1.45 : 0.95);
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("lostpointercapture", () => { dragging = false; });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (started && !overlay) {
      if (spaceActive && space) space.zoomBy(event.deltaY);
      else if (aiming) aimZoom = THREE.MathUtils.clamp(aimZoom + event.deltaY * 0.035, 18, 52);
      else distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.01, 4, 18);
    }
  }, { passive: false });
  window.addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
    space?.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    showOverlay("help");
    toast("Grafiken avbröts. Ladda om sidan för att starta världen igen.");
  });

  function updateSleep(dt: number): void {
    if (!sleep) return;
    const previousTime = sleep.time;
    sleep.time += dt;
    if (previousTime < wakeTime && sleep.time >= wakeTime) {
      survival.sleepUntilMorning();
      werewolves.clear();
    }
    const progress = sleep.time < wakeTime
      ? THREE.MathUtils.smoothstep(sleep.time, 0, sleepTransition)
      : 1 - THREE.MathUtils.smoothstep(sleep.time, wakeTime, sleepDuration);
    player.group.position.lerpVectors(sleep.position, sleep.bed, progress);
    player.group.quaternion.slerpQuaternions(sleep.rotation, sleep.lying, progress);
    player.update(dt, 0, elapsed);
    if (sleep.time >= sleepDuration) {
      player.group.position.copy(sleep.position);
      // Quaternion interpolation can leave equivalent X/Z half-turns that invert yaw steering.
      player.group.rotation.set(0, sleep.heading, 0);
      player.setSleeping(false);
      sleep = null;
      resetMovement();
      toast("Du sov till nästa morgon och vaknar utvilad med full hälsa.");
    }
  }

  function updatePlayer(dt: number): void {
    if (spaceActive && space) {
      const event = space.update(dt, keys);
      if (event) returnFromSpace(event.reason);
      return;
    }
    if (launching()) return;
    if (riding()) {
      const ride = tivoli.current!;
      if (!ride.driven) {
        const turn = Number(keys.has("ArrowLeft") || keys.has("KeyA")) - Number(keys.has("ArrowRight") || keys.has("KeyD"));
        const tilt = Number(keys.has("ArrowUp") || keys.has("KeyW")) - Number(keys.has("ArrowDown") || keys.has("KeyS"));
        tivoli.look.yaw = THREE.MathUtils.clamp(tivoli.look.yaw + turn * 1.7 * dt, -2.4, 2.4);
        tivoli.look.pitch = THREE.MathUtils.clamp(tivoli.look.pitch + tilt * 1.1 * dt, -1.35, 0.9);
      }
      player.update(dt, 0, elapsed);
      if (ride.finished) exitRide();
      return;
    }
    if (treehouse.climbing) {
      treehouse.update(dt, player.group.position);
      player.group.rotation.y = treehouse.climbHeading;
      player.climb(elapsed);
      if (!treehouse.climbing) {
        player.equipSword(survival.equipped);
        grounded = true;
      }
      return;
    }
    if (aviation.active) {
      const message = aviation.update(dt, keys, globalHeight, globalFlightBlocked,
        impact => crashEffects.impact(impact, scene, [aviation.plane, player.group], globalHeight));
      if (message) toast(message);
      player.group.position.copy(inCity ? worldToCity(aviation.plane.position) : aviation.plane.position);
      updateRegion(aviation.plane.position.z >= FOREST_JOIN);
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(aviation.plane.quaternion);
      const heading = Math.atan2(direction.x, direction.z);
      player.group.rotation.y = heading - (inCity ? CITY_ROTATION : 0);
      yaw = player.group.rotation.y + Math.PI;
      return;
    }
    if (carCrash) {
      updateCarCrash(dt);
      return;
    }
    if (inCity && city.activeVehicle) {
      const vehicle = city.activeVehicle;
      const throttle = Number(keys.has("ArrowUp") || keys.has("KeyW")) - Number(keys.has("ArrowDown") || keys.has("KeyS"));
      const steering = Number(keys.has("ArrowRight") || keys.has("KeyD")) - Number(keys.has("ArrowLeft") || keys.has("KeyA"));
      const previous = vehicle.group.position.clone();
      const crash = city.drive(dt, throttle, steering, keys.has("Space"), shape => police.checkContact({
        position: player.group.position, vehicle, available: true,
      }, shape));
      if (crash) { crashVehicle(vehicle, crash); return; }
      const offence = police.observeDriving(previous, vehicle, dt);
      if (offence) toast(offence);
      player.group.position.copy(vehicle.group.position);
      player.group.rotation.y = vehicle.group.rotation.y;
      if (!dragging && Math.abs(vehicle.speed) > 1) {
        const heading = player.group.rotation.y + Math.PI;
        yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * (1 - Math.exp(-dt * 3));
      }
      return;
    }
    if (jumpPreparation > 0) {
      jumpPreparation = Math.max(0, jumpPreparation - dt);
      if (jumpPreparation === 0) {
        verticalVelocity = 8;
        grounded = false;
      }
    }
    // In the haunted house and the villa the arrows turn the head and A / D step sideways, like a first-person walk.
    const looking = firstPerson();
    if (looking) yaw += (Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"))) * 2.2 * dt;
    const forward = Number(keys.has("ArrowUp") || keys.has("KeyW")) - Number(keys.has("ArrowDown") || keys.has("KeyS"));
    const right = looking ? Number(keys.has("KeyD")) - Number(keys.has("KeyA"))
      : Number(keys.has("ArrowRight") || keys.has("KeyD")) - Number(keys.has("ArrowLeft") || keys.has("KeyA"));
    moveDirection.set(right * Math.cos(yaw) - forward * Math.sin(yaw), 0, -forward * Math.cos(yaw) - right * Math.sin(yaw));
    if (moveDirection.lengthSq() > 0) moveDirection.normalize();
    const running = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const speed = currentGhost ? running ? 5 : 3 : looking ? running ? 6.5 : 3.4 : running ? 10 : 5.5;
    velocity.lerp(moveDirection.multiplyScalar(speed), 1 - Math.exp(-dt * 12));
    const pos = player.group.position;
    const oldX = pos.x;
    const oldZ = pos.z;
    if (!inCity && !indoors()) mansion.track(pos.x, pos.z, pos.y);
    const ground = terrain();
    const canStep = (x: number, z: number) => !(inCity && !indoors() && police.checkContact({
      position: new THREE.Vector3(x, pos.y, z), vehicle: null, available: true,
    })) && !ground.blocked(x, z, PLAYER_RADIUS)
      && (indoors() || (inCity ? !city.vehicleBlocked(x, z, PLAYER_RADIUS) && !city.pedestrianBlocked(x, z, PLAYER_RADIUS)
        : treehouse.elevated || !werewolves.blocked(x, z)))
      && ground.heightAt(x, z) - ground.heightAt(pos.x, pos.z) < 0.7;
    // Resolve axes separately so the player slides along obstacles instead of sticking.
    const newX = pos.x + velocity.x * dt;
    if (canStep(newX, pos.z)) pos.x = newX;
    const newZ = pos.z + velocity.z * dt;
    if (canStep(pos.x, newZ)) pos.z = newZ;
    const floor = ground.heightAt(pos.x, pos.z);
    if (!grounded) {
      verticalVelocity -= 22 * dt;
      pos.y += verticalVelocity * dt;
      if (treehouse.level === "deck" && !inCity && !indoors() && pos.y > treehouse.roof - 2.2) {
        pos.y = treehouse.roof - 2.2;
        verticalVelocity = Math.min(0, verticalVelocity);
      }
      if (pos.y <= floor) {
        pos.y = floor;
        verticalVelocity = 0;
        grounded = true;
        player.land();
      }
    } else pos.y = floor;
    const actualSpeed = Math.hypot(pos.x - oldX, pos.z - oldZ) / Math.max(dt, 0.001);
    if (velocity.lengthSq() > 0.05) {
      const angle = Math.atan2(velocity.x, velocity.z);
      const delta = Math.atan2(Math.sin(angle - player.group.rotation.y), Math.cos(angle - player.group.rotation.y));
      player.group.rotation.y += delta * (1 - Math.exp(-dt * 14));
    }
    if (!inCity && !indoors()) mansion.track(pos.x, pos.z, pos.y);
    player.update(dt, actualSpeed, elapsed, !grounded, verticalVelocity);
    if (!indoors()) updateRegion(globalPosition().z >= FOREST_JOIN);
    const villa = inVilla();
    if (villa !== wasInVilla) {
      wasInVilla = villa;
      ghostPitch = 0;
      element("bottom-controls").innerHTML = villa
        ? "<span><kbd>←</kbd><kbd>→</kbd> Vänd dig</span><span><kbd>↑</kbd><kbd>↓</kbd> Gå</span><span><kbd>A</kbd> / <kbd>D</kbd> I sidled</span><span><kbd>E</kbd> Säng</span>"
        : "<span><kbd>Space</kbd> Hoppa</span><span><kbd>Shift</kbd> Spring</span><span><kbd>F</kbd> Svärdshugg</span>";
      if (villa && tool) {
        // The bow and rod stay in the backpack indoors.
        aiming = false;
        tool = null;
        player.equipTool(null);
        archery.clear();
      }
      if (villa) toast("Välkommen in i Villa Granås. ← → vänder dig, ↑ ↓ går och A / D kliver åt sidan. Dra med musen för att se dig omkring. Trappan i hallen leder upp.");
    }
  }

  function updateDiscovery(): void {
    element("bow-sight").hidden = !aiming || overlay !== null;
    element("equip-bow").setAttribute("aria-pressed", String(tool === "bow"));
    element("equip-rod").setAttribute("aria-pressed", String(tool === "rod"));
    if (!inCity && !aviation.active) {
      element("weapon-status").textContent = treehouse.climbing ? "Klättrar · Utrustningen vilar"
        : tool === "bow" ? "Pilbåge · Q sikte · F skjut · Obegränsade pilar"
        : tool === "rod" ? "Fiskespö utrustat · Fiske kommer senare"
        : survival.equipped ? "Svärd utrustat · F för att hugga" : "Svärdet vilar i skidan";
    }
    element("police-hud").hidden = !jailed && !police.wanted;
    const policeTitle = jailed ? `Fängelse · ${Math.ceil(jailRemaining)} s kvar` : `Efterlyst · ${police.reason}`;
    const policeDetail = jailed ? "Frigivning efter en minut · Paneler pausar tiden."
      : police.escapeRemaining < ESCAPE_SECONDS ? `Polisen tappar dig om ${Math.ceil(police.escapeRemaining)} s. Håll avstånd!`
      : `Polisen jagar dig · Minsta kontakt med en polisbil leder till fängelse. Håll avstånd i ${ESCAPE_SECONDS} s.`;
    if (element("police-title").textContent !== policeTitle) element("police-title").textContent = policeTitle;
    if (element("police-detail").textContent !== policeDetail) element("police-detail").textContent = policeDetail;
    element("flight-hud").hidden = !aviation.active || aviation.crashRemaining > 0;
    element("vehicle-hud").hidden = !city.activeVehicle;
    element("travel").hidden = indoors() || aviation.active || treehouse.elevated || treehouse.climbing;
    element("bottom-controls").hidden = jailed || city.activeVehicle !== null || aviation.active || aiming || riding();
    element("ride-hud").hidden = !riding();
    element("ride-fx").style.opacity = String(tivoli.rideBlur);
    if (riding()) {
      const ride = tivoli.current!;
      nearNpc = undefined;
      nearHouse = undefined;
      setText("location", ride.name);
      setText("location-detail", ride.hud.status);
      setText("ride-name", `${ride.name} · ${ride.tagline}`);
      setText("ride-status", ride.hud.status);
      setText("ride-speed", `${Math.round(ride.hud.speed * 3.6)} km/h`);
      setText("ride-height", `${Math.max(0, Math.round(ride.hud.height))} m upp`);
      setText("ride-g", tivoli.view === "first" ? `${tivoli.feel.g.y.toFixed(1)} G` : "Vy utifrån");
      setText("ride-help", ride.driven ? "W / S Gas och back · A / D Styr · V Byt vy · E Kliv ur"
        : `Dra med musen eller ← → ↑ ↓ för att se dig omkring · V ${tivoli.view === "first" ? "Vy utifrån" : "Förstaperson"}${ride.canLeave ? " · E Kliv av" : ""}`);
      element("interaction").hidden = overlay !== null || !ride.canLeave;
      element("interaction-text").textContent = "Kliv av";
      return;
    }
    if (currentGhost) {
      nearNpc = undefined;
      nearHouse = undefined;
      const here = player.group.position;
      setText("location", "Spökhuset");
      setText("location-detail", tivoli.ghost.roomAt(here.x, here.z));
      const door = tivoli.ghost.nearDoor(here);
      const sigge = tivoli.ghost.nearSigge(here);
      element("interaction").hidden = overlay !== null || (!door && !sigge);
      element("interaction-text").textContent = door === "exit" ? "Gå ut genom utgången" : door === "entrance" ? "Smit ut genom ingången" : "Prata med spöket Sigge";
      return;
    }
    if (jailed) {
      nearNpc = undefined;
      nearHouse = undefined;
      element("location").textContent = "Norrhamns häkte";
      element("location-detail").textContent = "Du blir automatiskt frigiven när tiden är slut.";
      element("interaction").hidden = true;
      return;
    }
    if (aviation.active) {
      nearNpc = undefined;
      nearHouse = undefined;
      element("location").textContent = "Grönved Air";
      element("location-detail").textContent = aviation.cockpit ? "Cockpit · V för följkamera" : "Följkamera · V för cockpit";
      element("flight-speed").textContent = `${Math.round(aviation.speed * 3.6)} km/h`;
      element("flight-altitude").textContent = `${Math.max(0, Math.round(aviation.plane.position.y - globalHeight(aviation.plane.position.x, aviation.plane.position.z)))} m över mark · ${aviation.grounded ? "På marken" : "I luften"}`;
      element("interaction").hidden = overlay !== null || !aviation.grounded || aviation.speed > 0.5;
      element("interaction-text").textContent = "Kliv ur planet";
      return;
    }
    const position = globalPosition();
    if (!spaceLoading && Math.hypot(position.x - spaceport.interactionPoint.x, position.z - spaceport.interactionPoint.z) < 260) {
      // Fetch and compile the space scene in the background while the player walks up to the pad.
      ensureSpace().catch(() => undefined);
    }
    if (!indoors() && !city.activeVehicle && spaceport.contains(position.x, position.z)) {
      nearNpc = undefined;
      nearHouse = undefined;
      const near = spaceport.nearElevator(position);
      element("location").textContent = "Grönved Rymdcenter";
      element("location-detail").textContent = near ? "Hissen till besättningskapseln" : "Startplatta LC-1 · Bärraketen Nordstjärnan står redo";
      element("interaction").hidden = overlay !== null || !near;
      element("interaction-text").textContent = space ? "Ta hissen upp · Gå ombord på Nordstjärnan" : "Ta hissen upp · Gå ombord (rymden laddas ...)";
      return;
    }
    if (!indoors() && !city.activeVehicle && (inAirport(position.x, position.z) || aviation.nearPlane(position))) {
      nearNpc = undefined;
      nearHouse = undefined;
      element("location").textContent = "Norrhamns flygplats";
      element("location-detail").textContent = "Grönved Air · Gå till planet på startbanan";
      element("interaction").hidden = overlay !== null || !aviation.nearPlane(position);
      element("interaction-text").textContent = "Kliv ombord · Flyg över Grönved och Norrhamn";
      return;
    }
    if (currentVenue) {
      nearNpc = undefined;
      nearHouse = undefined;
      element("location").textContent = currentVenue.name;
      element("location-detail").textContent = currentVenue.kind === "cafe" ? "Inomhus · Café och kaffebar"
        : currentVenue.kind === "restaurant" ? "Inomhus · Restaurang och kök" : "Inomhus · Butik";
      const exit = venueInterior.nearExit(player.group.position);
      const resident = venueInterior.nearResident(player.group.position);
      element("interaction").hidden = overlay !== null || (!exit && !resident);
      element("interaction-text").textContent = exit ? "Gå ut till gatan" : resident ? `Prata med ${resident.name} · ${resident.role}` : "";
      return;
    }
    if (inCity) {
      nearNpc = undefined;
      nearHouse = undefined;
      const vehicle = city.activeVehicle ?? city.nearVehicle(player.group.position);
      const officer = city.nearOfficer(player.group.position);
      const citizen = city.nearCitizen(player.group.position);
      const venue = !city.activeVehicle ? city.nearVenue(player.group.position) : undefined;
      element("location").textContent = "Norrhamn City";
      element("location-detail").textContent = city.districtAt(player.group.position.x, player.group.position.z);
      element("interaction").hidden = overlay !== null || carCrash !== null || (!venue && !vehicle && !officer && !citizen);
      element("interaction-text").textContent = city.activeVehicle ? "Stanna och kliv ur fordonet"
        : venue ? `Gå in i ${venue.name}` : vehicle ? `Kör ${city.vehicleName(vehicle).toLocaleLowerCase("sv")}`
        : officer ? `Prata med polis ${officer.name}` : citizen ? `Prata med ${citizen.name}` : "";
      if (city.activeVehicle) {
        element("vehicle-name").textContent = city.vehicleName(city.activeVehicle);
        element("vehicle-speed").innerHTML = `${Math.round(Math.abs(city.activeVehicle.speed) * 3.6)} <small>km/h${city.activeVehicle.speed < -0.1 ? " · R" : ""}</small>`;
      }
      return;
    }
    if (currentHouse) {
      element("location").textContent = currentHouse.name;
      element("location-detail").textContent = "Inomhus · Ett tryggt gömställe";
      nearNpc = undefined;
      nearHouse = undefined;
      const interaction = interiorInteraction();
      element("interaction").hidden = overlay !== null || interaction === null;
      element("interaction-text").textContent = interaction === "sleep" ? "Sov till nästa morgon · Full hälsa" : "Gå ut ur huset";
      return;
    }
    const pos = player.group.position;
    if (!treehouse.elevated && !treehouse.climbing && mansion.onEstate(pos.x, pos.z, 3)) {
      locationId = "villa";
      nearHouse = undefined;
      nearNpc = npcs.find((npc) => npc.character.group.position.distanceTo(pos) < 3.8);
      setText("location", "Villa Granås");
      setText("location-detail", mansion.roomName(pos.x, pos.z, pos.y) ?? "Trädgården · Allén, pooldäcket och orangeriet");
      const bed = inVilla() ? mansion.bedNear(pos) : null;
      element("interaction").hidden = overlay !== null || (!bed && !nearNpc);
      if (bed) element("interaction-text").textContent = `Sov i ${bed.name} · Full hälsa`;
      else if (nearNpc) element("interaction-text").textContent = `Prata med ${nearNpc.name}`;
      if (!villaDiscovered) {
        villaDiscovered = true;
        element("discovery-name").textContent = "Villa Granås";
        element("discovery-description").textContent = "En modern herrgård med balsal, bibliotek, spa och orangeri. Dörren står öppen för vandrare.";
        element("discovery").classList.add("visible");
        window.clearTimeout(discoveryTimer);
        discoveryTimer = window.setTimeout(() => element("discovery").classList.remove("visible"), 5200);
      }
      return;
    }
    if (!treehouse.elevated && !treehouse.climbing && tivoli.contains(pos.x, pos.z, 2)) {
      locationId = "tivoli";
      nearNpc = undefined;
      nearHouse = undefined;
      setText("location", "Grönveds Tivoli");
      setText("location-detail", tivoli.describe(pos.x, pos.z));
      const action = tivoli.interaction(pos);
      element("interaction").hidden = overlay !== null || !action;
      if (action) element("interaction-text").textContent = action.label;
      if (!parkDiscovered) {
        parkDiscovered = true;
        element("discovery-name").textContent = "Grönveds Tivoli";
        element("discovery-description").textContent = "Berg- och dalbanan Draken, spökhus, pariserhjul, karusell och sockervadd. Välkommen!";
        element("discovery").classList.add("visible");
        window.clearTimeout(discoveryTimer);
        discoveryTimer = window.setTimeout(() => element("discovery").classList.remove("visible"), 5200);
      }
      return;
    }
    if (treehouse.elevated || treehouse.climbing || Math.hypot(pos.x - TREEHOUSE.x, pos.z - TREEHOUSE.z) < 12) {
      locationId = "treehouse";
      nearNpc = undefined;
      nearHouse = undefined;
      element("location").textContent = treehouse.level === "roof" ? "Äppelkojans tak" : "Äppelkojan";
      element("location-detail").textContent = treehouse.climbing ? "På plankstegen · Upp bland äpplena"
        : treehouse.elevated ? "En koja av plankor högt över skogen" : "Skatten väntar högt i äppelträdet · E vid stegen";
      const action = treehouse.interaction(pos);
      element("interaction").hidden = !action || overlay !== null;
      if (action) element("interaction-text").textContent = treehouseLabels[action];
      return;
    }
    const landmark = LANDMARKS.find((place) => Math.hypot(pos.x - place.x, pos.z - place.z) < place.radius);
    const besideLake = ((pos.x - LAKE.x) / (LAKE.rx + 14)) ** 2 + ((pos.z - LAKE.z) / (LAKE.rz + 14)) ** 2 < 1;
    const onCityTrail = Math.abs(pos.x) < 12 && pos.z > 60;
    const id = landmark?.id ?? (besideLake ? "lake" : onCityTrail ? "city-trail" : "forest");
    if (id !== locationId) {
      locationId = id;
      element("location").textContent = landmark?.name ?? (besideLake ? "Spegelvattnet" : "Grönvedsskogen");
      element("location-detail").textContent = landmark?.subtitle.toLocaleLowerCase("sv-SE") ?? (besideLake ? "Där himlen möter skogen." : onCityTrail ? "Stigen till Norrhamn City · Fortsätt söderut" : "Mellan träden finns nya vägar.");
    }
    if (landmark && !visited.has(landmark.id)) {
      visited.add(landmark.id);
      element("visited-count").textContent = `${visited.size} / ${LANDMARKS.length}`;
      element("quest-progress").children[LANDMARKS.indexOf(landmark)].classList.add("done");
      element("discovery-name").textContent = landmark.name;
      element("discovery-description").textContent = landmark.description;
      element("discovery").classList.add("visible");
      window.clearTimeout(discoveryTimer);
      discoveryTimer = window.setTimeout(() => element("discovery").classList.remove("visible"), 5200);
      if (visited.size === LANDMARKS.length) {
        element("quest-title").textContent = "Nu känner du Grönved";
        element("quest-text").textContent = "Alla byar upptäckta. Äventyret fortsätter.";
      }
    }
    nearNpc = npcs.find((npc) => npc.character.group.position.distanceTo(pos) < 3.8);
    nearHouse = world.nearHouse(pos.x, pos.z);
    element("interaction").hidden = (!nearNpc && !nearHouse) || overlay !== null;
    if (nearHouse) element("interaction-text").textContent = `Gå in i ${nearHouse.name}`;
    else if (nearNpc) element("interaction-text").textContent = `Prata med ${nearNpc.name}`;
  }

  function updateCamera(dt: number): void {
    if (spaceActive) return;
    if (spaceport.updateCamera(camera, dt, elapsed)) {
      viewBow.visible = false;
      return;
    }
    if (riding()) {
      viewBow.visible = false;
      tivoli.rideCamera(camera, dt);
      return;
    }
    if (currentGhost) {
      // First person with a flashlight; a gentle step bob and a jolt when something jumps out.
      viewBow.visible = false;
      player.group.visible = false;
      if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
      const bob = Math.sin(elapsed * 9) * Math.min(1, velocity.length() / 3) * 0.035;
      camera.up.set(0, 1, 0);
      camera.position.copy(player.group.position).add(new THREE.Vector3(0, 1.62 + bob, 0));
      if (ghostShake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * ghostShake * 0.12, (Math.random() - 0.5) * ghostShake * 0.12, 0));
      cameraOffset.set(-Math.sin(yaw) * Math.cos(ghostPitch), Math.sin(ghostPitch), -Math.cos(yaw) * Math.cos(ghostPitch));
      camera.lookAt(target.copy(camera.position).add(cameraOffset));
      return;
    }
    if (inVilla()) {
      // First person through the villa, at eye height, with a soft step bob.
      viewBow.visible = false;
      player.group.visible = false;
      if (camera.fov !== 68) { camera.fov = 68; camera.updateProjectionMatrix(); }
      const bob = sleep ? 0 : Math.sin(elapsed * 8.5) * Math.min(1, velocity.length() / 3) * 0.025;
      camera.up.set(0, 1, 0);
      camera.position.copy(player.group.position).add(new THREE.Vector3(0, sleep ? 0.35 : 1.62 + bob, 0));
      cameraOffset.set(-Math.sin(yaw) * Math.cos(ghostPitch), Math.sin(ghostPitch), -Math.cos(yaw) * Math.cos(ghostPitch));
      camera.lookAt(target.copy(camera.position).add(cameraOffset));
      return;
    }
    const bowView = aiming && !inCity && !indoors() && !aviation.active && !treehouse.climbing;
    viewBow.visible = bowView && !overlay;
    if (!aviation.active) {
      const fov = bowView ? aimZoom : 52;
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      if (!city.activeVehicle && !carCrash) player.group.visible = !bowView;
    }
    if (bowView) {
      camera.up.set(0, 1, 0);
      camera.position.copy(player.group.position).add(new THREE.Vector3(0, 1.7, 0));
      cameraOffset.set(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(target.copy(camera.position).add(cameraOffset));
      camera.updateMatrixWorld(true);
      player.group.rotation.y = yaw + Math.PI;
      return;
    }
    pitch = THREE.MathUtils.clamp(pitch, 0.13, 0.95);
    if (aviation.active) {
      aviation.updateCamera(camera, overlay ? 0 : dt);
      if (!aviation.cockpit) {
        cameraOffset.copy(camera.position).sub(aviation.plane.position);
        const followDistance = cameraOffset.length();
        cameraOffset.normalize();
        for (let d = 1.5; d < followDistance; d += 0.5) {
          desiredCamera.copy(aviation.plane.position).addScaledVector(cameraOffset, d);
          if (desiredCamera.y < globalHeight(desiredCamera.x, desiredCamera.z) + 0.5
            || globalFlightBlocked(desiredCamera.x, desiredCamera.y, desiredCamera.z, 0.3)) {
            camera.position.copy(aviation.plane.position).addScaledVector(cameraOffset, Math.max(1, d - 0.5));
            camera.lookAt(aviation.plane.position);
            break;
          }
        }
      }
      return;
    }
    camera.up.set(0, 1, 0);
    if (!started) {
      camera.position.set(18 + Math.sin(elapsed * 0.035) * 3, world.heightAt(18, 40) + 10.5, 40);
      camera.lookAt(-1, world.heightAt(0, 0) + 3, -3);
      return;
    }
    target.copy(player.group.position);
    target.y += city.activeVehicle || carCrash ? 2 : 1.4;
    if (indoors()) {
      const roomPitch = Math.max(0.85, pitch);
      cameraOffset.set(Math.sin(yaw) * Math.cos(roomPitch), Math.sin(roomPitch), Math.cos(yaw) * Math.cos(roomPitch));
      desiredCamera.copy(target).addScaledVector(cameraOffset, THREE.MathUtils.clamp(distance, 8, 16));
      camera.position.lerp(desiredCamera, 1 - Math.exp(-dt * 9));
      camera.lookAt(target);
      return;
    }
    cameraOffset.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const followDistance = city.activeVehicle || carCrash ? Math.max(12, distance + 5) : distance;
    let safeDistance = followDistance;
    for (let d = 1.5; d <= followDistance; d += 0.45) {
      desiredCamera.copy(target).addScaledVector(cameraOffset, d);
      const ground = terrain().heightAt(desiredCamera.x, desiredCamera.z);
      const p = inCity ? cityToWorld(desiredCamera) : desiredCamera;
      const local = worldToCity(p);
      if (desiredCamera.y < ground + 0.6 || city.cameraBlocked(local.x, local.y, local.z)
        || treehouse.solidAt(p.x, p.y, p.z, 0.2)
        || tivoli.solidAt(p.x, p.y, p.z, 0.2)
        || (!inCity && mansion.solidAt(p.x, p.y, p.z, 0.2))
        || aviation.flightBlocked(p.x, p.y, p.z, 0.2)
        || spaceport.flightBlocked(p.x, p.y, p.z, 0.2)
        || (p.z < FOREST_JOIN && desiredCamera.y < ground + 5 && world.blocked(p.x, p.z, 0.15))) {
        safeDistance = Math.max(1.2, d - 0.5);
        break;
      }
    }
    desiredCamera.copy(target).addScaledVector(cameraOffset, safeDistance);
    desiredCamera.y = Math.max(desiredCamera.y, terrain().heightAt(desiredCamera.x, desiredCamera.z) + 0.7);
    if (inCity) {
      desiredCamera.copy(cityToWorld(desiredCamera));
      target.copy(cityToWorld(target));
    }
    cinematicTransition = Math.max(0, cinematicTransition - dt * 0.55);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-dt * (cinematicTransition > 0 ? 2.2 : 9)));
    camera.position.y = Math.max(camera.position.y, globalHeight(camera.position.x, camera.position.z) + 0.5);
    camera.lookAt(target);
  }

  function frame(time: number): void {
    const dt = Math.min((time - lastTime) / 1000, 0.04);
    lastTime = time;
    if (!document.hidden) {
      elapsed += dt;
      if (started && !overlay) {
        crashEffects.update(dt);
        if (sleep) {
          updateSleep(dt);
          updateSurvival(0);
        } else {
          updatePlayer(dt);
          if (spaceport.update(dt, survival.daylight)) beginSpace();
          if (!treehouse.climbing) treehouse.update(dt, player.group.position);
          updateSurvival(dt);
          const hits = archery.update(dt, () => werewolves.arrowTargets(), point => world.projectileBlocked(point));
          if (hits > 0) {
            arrowFeedback = 0.8;
            element("arrow-feedback").textContent = "Träff! Fienden försvann i ett skimmer.";
          }
          arrowFeedback = Math.max(0, arrowFeedback - dt);
          if (arrowFeedback === 0) element("arrow-feedback").textContent = "";
          viewBow.rotation.z = THREE.MathUtils.damp(viewBow.rotation.z, 0, 10, dt);
          city.update(dt, survival.daylight, worldToCity(globalPosition()));
          updatePolice(dt);
          if (currentVenue) venueInterior.update(dt, player.group.position);
          updateTivoli(dt);
        }
      }
      else {
        velocity.set(0, 0, 0);
        if (!started) player.update(dt, 0, elapsed);
      }
      world.update(elapsed, dt);
      if (!inCity) {
        mansion.update(dt, elapsed, survival.daylight, globalPosition(), camera.position);
        mansion.updateReflections(renderer, scene, survival.daylight, camera.position);
      }
      audio.update(elapsed, survival.night, inCity, aviation.active ? aviation.speed : launching() ? 3 + spaceport.speed * 0.02 : spaceActive ? undefined : city.activeVehicle?.speed,
        started && !overlay && !currentVenue && !jailed && !currentGhost, aviation.active || launching() || spaceActive, police.wanted && !indoors());
      const here = globalPosition();
      const playing = started && !overlay;
      const parkDistance = Math.hypot(Math.max(PARK.minX - here.x, 0, here.x - PARK.maxX), Math.max(PARK.minZ - here.z, 0, here.z - PARK.maxZ));
      const trainDistance = tivoli.coaster.trainPosition.distanceTo(here);
      audio.fair.update({
        park: playing && !spaceActive ? THREE.MathUtils.clamp(1 - parkDistance / 140, 0, 1) : 0,
        organ: playing && !spaceActive ? THREE.MathUtils.clamp(1 - Math.hypot(here.x - 70, here.z - 170) / 70, 0, 1) * (0.55 + Math.min(1, tivoli.carousel.spinning * 2) * 0.45) : 0,
        ride: playing ? tivoli.current?.sound ?? null : null,
        ghost: playing && currentGhost,
        train: playing && !riding() && !currentGhost ? THREE.MathUtils.clamp(tivoli.coaster.sim.speed / 26, 0, 1) * THREE.MathUtils.clamp(1 - trainDistance / 90, 0, 1) : 0,
      });
      // Riders on the coaster scream as it drops, heard across the park.
      if (playing && tivoli.current !== tivoli.coaster && !currentGhost && tivoli.coaster.sound.scream && trainDistance < 170) {
        audio.fair.cue("scream", THREE.MathUtils.clamp(1 - trainDistance / 170, 0.1, 1) * 0.8);
      }
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        npc.character.update(dt, 0, elapsed + i * 3);
        if (nearNpc === npc) {
          npcDirection.copy(player.group.position).sub(npc.character.group.position);
          npc.character.group.rotation.y = Math.atan2(npcDirection.x, npcDirection.z);
        }
      }
      updateCamera(dt);
      shadowCenter.copy(globalPosition());
      // Most of the shadow map goes where the camera looks, not behind it.
      camera.getWorldDirection(viewForward).setY(0);
      if (viewForward.lengthSq() > 1e-4) shadowCenter.addScaledVector(viewForward.normalize(), SHADOW_HALF * 0.4);
      // Snap to whole texels in light space so shadow edges stay still while walking or turning.
      const sunU = shadowCenter.dot(sunAxisX);
      const sunV = shadowCenter.dot(sunAxisY);
      shadowCenter.addScaledVector(sunAxisX, Math.round(sunU / shadowTexel) * shadowTexel - sunU)
        .addScaledVector(sunAxisY, Math.round(sunV / shadowTexel) * shadowTexel - sunV);
      sun.position.copy(shadowCenter).add(sunOffset);
      sun.target.position.copy(shadowCenter);
      sky.position.copy(camera.position);
      if (started) {
        updateDiscovery();
        updateLaunchHud(dt);
        if (elapsed - lastMapUpdate > 0.12) {
          lastMapUpdate = elapsed;
          drawMap(miniContext!, false);
          const directions = ["N", "NV", "V", "SV", "S", "SÖ", "Ö", "NÖ"];
          const index = ((Math.round((yaw + (inCity ? CITY_ROTATION : 0)) / (Math.PI / 4)) % 8) + 8) % 8;
          element("compass-line").innerHTML = `<span>${directions[(index + 1) % 8]}</span><i></i><i></i><b>${directions[index]}</b><i></i><i></i><span>${directions[(index + 7) % 8]}</span>`;
        }
      }
      if (spaceActive && space) space.render();
      else if (indoors()) post.render(jailed ? jail.scene : currentVenue ? venueInterior.scene : currentGhost ? tivoli.ghost.scene : interior.scene, camera);
      else post.render(outsideScene(), camera, aviation.active || launching());
    }
    requestAnimationFrame(frame);
  }
  updateCamera(0);
  city.update(0, survival.daylight, worldToCity(globalPosition()));
  post.render(scene, camera);
  element<HTMLButtonElement>("start").disabled = false;
  element("start").innerHTML = `<span>Börja din vandring</span>${icon("arrow")}`;
  element("loading").hidden = true;
  requestAnimationFrame(frame);
}

void init().catch((error: unknown) => {
  console.error("Kunde inte skapa Grönved:", error);
  element("loading").hidden = false;
  element("loading").textContent = "Världen eller dess spelresurser kunde inte laddas. Ladda om sidan och kontrollera att spelservern körs och WebGL 2 är aktiverat. Mer information finns i konsolen.";
  element("start").innerHTML = "<span>Kunde inte starta världen</span>";
});
