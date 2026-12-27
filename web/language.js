"use strict";
/* Indonesian and English. The English text is the key; what has no translation stays English.
   {0}, {1}... stand for values. Changing the language reloads the page. */
let language = "id";
try { if (localStorage.getItem("language") === "en") language = "en"; } catch { /* storage is off: Indonesian */ }
const LOCALE = language === "id" ? "id-ID" : "en";

const ID = {
  // the list
  "Search battles": "Cari pertempuran", "Map, faction or date": "Peta, faksi, atau tanggal", Result: "Hasil", "All results": "Semua hasil", Won: "Menang", Lost: "Kalah", "No result": "Tanpa hasil",
  "With a replay": "Punya replay", "Replays you watched": "Replay yang ditonton", "Open a report": "Buka laporan", "How to use": "Cara pakai", "Rescan folder": "Pindai", About: "Tentang", "Join our Discord": "Gabung Discord kami",
  "The Yapplay!, about this site": "The Yapplay!, tentang situs ini", Language: "Bahasa",
  "{0} battles in {1} reports: {2} won, {3} lost": "{0} pertempuran dari {1} laporan: {2} menang, {3} kalah",
  "No battles yet. Defilade saves report zips to a folder named “Defilade reports” on your desktop. Add one here, or drop it on the page.": "Belum ada pertempuran. Defilade menyimpan zip laporan di folder “Defilade reports” di desktop. Tambahkan di sini, atau seret ke halaman ini.",
  "{0} files could not be read. First: {1}": "{0} file tidak bisa dibaca. Yang pertama: {1}", "No battle matches.": "Tidak ada pertempuran yang cocok.",
  "No battles yet. Drop a report zip anywhere on this page.": "Belum ada pertempuran. Seret zip laporan ke mana saja di halaman ini.", "Reading {0}": "Membaca {0}",
  "Remove all": "Hapus semua", Examples: "Contoh pertempuran", "Loading the examples": "Memuat contoh pertempuran", Sections: "Bagian", Battles: "Pertempuran", Details: "Rincian",
  "Pick a battle below to watch it, or open your own report.": "Pilih pertempuran di bawah untuk menontonnya, atau buka laporanmu sendiri.",
  "This example is not on this device yet. Check your internet connection and try again.": "Contoh ini belum ada di perangkatmu. Periksa koneksi internet, lalu coba lagi.",
  "The examples could not be loaded. Check your internet connection and reload the page.": "Contoh tidak bisa dimuat. Periksa koneksi internet, lalu muat ulang halaman.",
  // the first steps
  "Watch your Defilade battles again": "Tonton ulang pertempuran Defilade-mu", "Free, nothing to install and no account needed.": "Gratis, tanpa memasang apa pun dan tanpa akun.", "Watch an example": "Tonton contoh", "Open my report": "Buka laporan saya",
  "Where is my report?": "Di mana file laporan saya?", "On the PC you play on, open the folder “Defilade reports” on the desktop.": "Di PC tempat kamu bermain, buka folder “Defilade reports” di desktop.",
  "Pick a file named “Defilade report” with the date you played. It ends in .zip and does not need unzipping.": "Pilih file bernama “Defilade report” dengan tanggal kamu bermain. File ini berakhiran .zip dan tidak perlu diekstrak.",
  "On a phone, send that file to the phone first, through WhatsApp, Discord or Google Drive.": "Di HP, kirim dulu file itu ke HP lewat WhatsApp, Discord, atau Google Drive.",
  "While watching": "Saat menonton", "Press Play. The battle runs 10 times faster than it was; change that under Speed.": "Tekan Putar. Pertempuran berjalan 10 kali lebih cepat dari aslinya; ubah lewat pilihan 10×.",
  "Short of time? The arrows ◀ ▶ below the map jump between the key moments.": "Tidak punya banyak waktu? Panah ◀ ▶ di bawah peta melompat antar momen penting.", "Slide along the chart below the map to jump to any other time.": "Geser pada grafik di bawah peta untuk melompat ke waktu lain.", "Pick a unit on the map to follow it, or press 3D to see it from the side.": "Pilih satu unit di peta untuk mengikutinya, atau tekan 3D untuk melihatnya dari samping.",
  "Easy to find next time": "Supaya mudah dibuka lagi", "Put it on this device": "Pasang di perangkat ini", "Press Share in Safari, then Add to Home Screen.": "Tekan Bagikan di Safari, lalu Tambah ke Layar Utama.",
  "Open the browser's menu and choose “Add to Home screen” or “Install”. It then opens like an app, without the address.": "Buka menu browser, lalu pilih “Tambahkan ke layar utama” atau “Instal”. Setelah itu halaman ini terbuka seperti aplikasi, tanpa mengetik alamat.",
  "Add an icon, so it opens like an app without the address.": "Tambahkan ikon supaya terbuka seperti aplikasi, tanpa mengetik alamat.",
  "Press ▶ to jump to the next big moment, or slide along the chart below.": "Tekan ▶ untuk melompat ke momen besar berikutnya, atau geser grafik di bawah.", "Got it": "Mengerti",
  "The report is open, but this browser has no room to keep it. Add it again next time.": "Laporan terbuka, tetapi browser ini tidak bisa menyimpannya. Tambahkan lagi lain kali.",
  "Remove every report kept in this browser? The files themselves stay where they are.": "Hapus semua laporan yang tersimpan di browser ini? File zip aslinya tidak terhapus.",
  "This report is too large or damaged to open here.": "Laporan ini terlalu besar atau rusak, jadi tidak bisa dibuka di sini.", "The report reader did not start. Reload the page.": "Pembaca laporan gagal dimulai. Muat ulang halaman.",
  "One finger moves, two fingers zoom, turn and tilt": "Satu jari menggeser, dua jari memperbesar dan memutar",
  // a battle
  "Pick a battle": "Pilih pertempuran", "Battle map": "Peta pertempuran", "Opening the battle": "Membuka pertempuran",
  "This match ended before the battle began, so there is nothing to replay.": "Pertandingan ini berakhir sebelum pertempuran dimulai, jadi tidak ada yang bisa diputar.",
  "{0} won: {1}": "{0} menang: {1}", "No result in the report": "Hasilnya tidak ada di laporan", "{0} km across": "lebar {0} km", " v ": " vs ",
  "single player": "pemain tunggal", spectating: "menonton", "joined VERSUS": "bergabung VERSUS", "hosting VERSUS": "tuan rumah VERSUS", "joined CO-OP": "bergabung CO-OP", "hosting CO-OP": "tuan rumah CO-OP", "this is the battle's own process": "proses pertempuran terpisah", "the battle in its own process": "proses pertempuran terpisah",
  Show: "Tampilkan", Soldiers: "Prajurit", Vehicles: "Kendaraan", "Bases and buildings": "Markas dan bangunan", "Map symbols": "Simbol peta", "Map picture": "Gambar peta", "Place names and flats": "Nama tempat dan apartemen",
  "Vehicle tracks": "Jejak kendaraan", "Losses so far": "Korban sejauh ini", "AI orders": "Perintah AI", "Where the AI thinks you are": "Posisimu menurut AI",
  "Killing shots": "Tembakan penghancur", "Other hits (guessed)": "Tembakan lain (perkiraan)", "Symbols ": "Simbol ", Russian: "Rusia",
  "Zoom in": "Perbesar", "Zoom out": "Perkecil", "Fit the whole map": "Tampilkan seluruh peta", All: "Semua", "Drag to move, right-drag to turn and tilt": "Seret untuk menggeser, seret klik kanan untuk memutar",
  "The graphics card dropped the 3D view. Reload the page to use it again.": "Kartu grafis menghentikan tampilan 3D. Muat ulang halaman untuk memakainya lagi.", "This browser cannot show 3D. It needs WebGL 2.": "Browser ini tidak bisa menampilkan 3D. Dibutuhkan WebGL 2.",
  Play: "Putar", Pause: "Jeda", "Speed ": "Kecepatan ", "Record video": "Rekam video", "Stop and save {0}": "Stop dan simpan {0}", Chart: "Grafik", "Match time": "Waktu pertempuran",
  "This browser cannot record video. Chrome and Edge can.": "Browser ini tidak bisa merekam video. Chrome dan Edge bisa.", "unknown reason": "alasan tidak diketahui", "Storage is off in this browser, so the language cannot be kept.": "Penyimpanan browser ini dimatikan, jadi bahasa tidak bisa disimpan.", "The recording failed: {0}": "Rekaman gagal: {0}",
  "In the game's replay: ": "Di replay game: ", "Make a clip from here": "Buat klip dari sini", "Recorded in {0}. A newer game may refuse it.": "Direkam di {0}. Versi game yang lebih baru mungkin menolaknya.", "Writing {0} MB": "Menulis {0} MB",
  "Saved. In the game, open REPLAYS and pick the one from {0}. It should rush to {1} in about {2} s.": "Tersimpan. Di game, buka REPLAYS dan pilih yang dari pukul {0}. Replay akan dipercepat ke {1} dalam sekitar {2} detik.",
  // key moments and sharing
  Moments: "Momen", "Key moments": "Momen penting", "Previous moment": "Momen sebelumnya", "Next moment": "Momen berikutnya", "Moment {0} of {1}": "Momen {0} dari {1}", "{0} key moments": "{0} momen penting", "Press ▶ to see the first": "Tekan ▶ untuk melihat yang pertama",
  "The biggest moments of this battle. Pick one to watch it.": "Kejadian terbesar di pertempuran ini. Pilih satu untuk menontonnya.",
  "{0} vehicles destroyed within a minute: {1}": "{0} kendaraan hancur dalam satu menit: {1}", "Heaviest minute, {0} soldiers died: {1}": "Menit paling berdarah, {0} prajurit tewas: {1}", "{0} takes the lead in tickets": "{0} memimpin tiket", "The end. {0} won: {1}": "Selesai. {0} menang: {1}", "The end of the recording": "Akhir rekaman",
  Share: "Bagikan", "Copy this link:": "Salin tautan ini:", "Link copied. It opens this battle at {0}.": "Tautan disalin. Pertempuran ini akan terbuka di {0}.",
  "This report is only on your device, so a link would not open it for others. Send them the zip file, or use Record video.": "Laporan ini hanya ada di perangkatmu, jadi tautannya tidak bisa dibuka orang lain. Kirim file zip-nya, atau pakai Rekam video.",
  // chart and score
  "Colour by player": "Warna per pemain", "Army {0}": "Pasukan {0}", "Change the colour": "Ganti warna", "Player colours": "Warna pemain",
  "Estimated, about 9 in 10 units right. Press a colour to change it.": "Perkiraan, sekitar 9 dari 10 unit benar. Tekan warna untuk menggantinya.",
  "A number means the report does not say whose army it was.": "Yang bernomor: laporan tidak mencatat siapa pemainnya.",
  "+{0} unnamed": "+{0} tanpa nama", "host: {0}": "tuan rumah: {0}",
  Tickets: "Tiket", Deaths: "Tewas", Supply: "Suplai", Manpower: "Personel", "Points held": "Titik dikuasai", " (you)": " (kamu)", none: "tidak ada", "The report has no tickets for this battle.": "Laporan tidak mencatat tiket untuk pertempuran ini.",
  // panels
  Events: "Kejadian", Losses: "Korban", Map: "Peta", Key: "Simbol", Points: "Titik", Built: "Dibangun", "Bases lost": "Markas hilang", Wrecks: "Kendaraan hancur", Strikes: "Serangan udara", "Units made": "Unit dibuat", "Supply drops": "Pasokan udara", Chat: "Chat",
  "The report has no log for this battle, so only wrecks are listed.": "Laporan tidak punya log untuk pertempuran ini, jadi hanya kendaraan hancur yang ditampilkan.",
  "{0} of {1} soldiers died. {2} went down and {3} got back up.": "{0} dari {1} prajurit tewas. {2} kali tumbang dan {3} kali bangkit lagi.", "{0} wrecked.": "{0} hancur.",
  vehicle: "kendaraan", "enemy soldier": "prajurit musuh", base: "markas", "{0}, general {1}": "{0}, jenderal {1}", "Knows of {0}, {1} and {2}.": "Mengetahui {0}, {1}, dan {2}.", "Force {0}: {1}": "Pasukan {0}: {1}",
  "{0} men and {1}, going for {2}": "{0} prajurit dan {1}, menuju {2}", "{0}: {1} men, {2}": "{0}: {1} prajurit, {2}", "No attack force formed right now.": "Saat ini tidak ada pasukan penyerang.", "Nothing recorded at this moment.": "Tidak ada catatan pada saat ini.",
  "no target yet": "sasaran yang belum ditentukan", "point {0}": "titik {0}", "an enemy building": "bangunan musuh", "a place": "suatu tempat", "{0} at {1}": "{0} di {1}", point: "titik", Down: "Tumbang", Wrecked: "Hancur", "Being built": "Sedang dibangun", "{0}% health": "Kesehatan {0}%",
  // the map tab
  Seed: "Seed", Ground: "Medan", Across: "Lebar", Heights: "Ketinggian", "{0} to {1} m": "{0} sampai {1} m", Rivers: "Sungai", "{0} ({1} long)": "{0} (panjang {1})", None: "Tidak ada", Bridges: "Jembatan", Buildings: "Bangunan", "Apartment blocks": "Blok apartemen", Trees: "Pohon",
  "This map": "Peta ini", "The report's log does not describe this map.": "Log laporan tidak menjelaskan peta ini.", "Real terrain": "Medan asli",
  "The report does not say where rivers, roads, bridges and houses are. A screenshot of the game does:": "Laporan tidak mencatat letak sungai, jalan, jembatan, dan rumah. Tangkapan layar dari game bisa menunjukkannya:",
  "In Defilade, open this map in a match or a replay.": "Di Defilade, buka peta ini dalam pertandingan atau replay.", "Zoom out until you see all of it, looking as straight down as you can.": "Perkecil sampai seluruh peta terlihat, sebisa mungkin tegak lurus dari atas.",
  "Take a screenshot, then add it here or paste it with Ctrl+V.": "Ambil tangkapan layar, lalu tambahkan di sini atau tempel dengan Ctrl+V.", "Click where the capture points are.": "Klik letak titik-titik rebut.",
  "Add a map picture": "Tambah gambar peta", "Replace the picture": "Ganti gambar", "Remove it": "Hapus", "It is kept in this browser and used for every battle on the same map.": "Gambar disimpan di browser ini dan dipakai untuk setiap pertempuran di peta yang sama.",
  "The picture could not be removed: {0}": "Gambar tidak bisa dihapus: {0}", "This battle has too few capture points to line a picture up with.": "Titik rebut di pertempuran ini terlalu sedikit untuk mencocokkan gambar.", "That file is not a picture this browser can open.": "File itu bukan gambar yang bisa dibuka browser ini.",
  "Line up the picture": "Cocokkan gambar", Places: "Tempat", "Click the foot of the flag at {0}.": "Klik kaki bendera di {0}.", "Use this picture": "Pakai gambar ini", Cancel: "Batal",
  "Two places are the least; four or more also correct for a tilted camera.": "Minimal dua tempat; empat atau lebih juga mengoreksi kamera yang miring.", "These places are too close to a line. Mark another.": "Tempat-tempat ini hampir segaris. Tandai satu lagi.",
  "Dashed circles show where the other points should be. If they are off, mark them too.": "Lingkaran putus-putus menunjukkan perkiraan letak titik lain. Jika meleset, tandai juga.", "Every place is marked.": "Semua tempat sudah ditandai.",
  "The picture is shown but could not be kept: {0}": "Gambar ditampilkan tetapi tidak bisa disimpan: {0}",
  // the key
  Frames: "Bingkai", Sides: "Pihak", Signs: "Simbol", "Hostile: points right": "Lawan: menghadap kanan", "Friendly: points left": "Kawan: menghadap kiri", "Hostile: diamond": "Lawan: belah ketupat", "Friendly: rectangle": "Kawan: persegi panjang",
  "Dashed lines": "Garis putus-putus", "Dashed frame. A bar on top marks a building.": "Bingkai putus-putus. Garis tebal di atas menandai bangunan.", "Wrecked vehicle": "Kendaraan hancur",
  "Signs follow the Soviet Army table, still the base of Russian maps, with letters where it has no match. Real maps use red for their own side and blue for the enemy; here each side keeps its own colour.": "Simbol mengikuti tabel Angkatan Darat Soviet, yang masih menjadi dasar peta Rusia, dengan huruf jika tidak ada padanannya. Peta asli memakai merah untuk pihak sendiri dan biru untuk musuh; di sini warna tiap pihak tetap sama.",
  "Signs follow NATO APP-6, with the nearest one where it has no match.": "Simbol mengikuti NATO APP-6, dengan simbol terdekat jika tidak ada padanannya.",
  " Change the set under Show, on the map. Zoom in to see soldiers and supply trucks as full symbols.": " Ganti jenis simbol di bagian Tampilkan pada peta. Perbesar untuk melihat simbol lengkap prajurit dan truk suplai.",
  Shots: "Tembakan", "The report often names the kind of weapon that destroyed a vehicle, but not which unit fired. The nearest one of that kind is shown firing.": "Laporan sering mencatat jenis senjata yang menghancurkan kendaraan, tetapi bukan unit mana yang menembak. Yang ditampilkan adalah unit terdekat dari jenis itu.",
  "It never says who hit a soldier, or a vehicle that survived, and sometimes not who destroyed one. There the nearest armed enemy is a guess, marked with a dashed line. Misses are not recorded, so they are not shown. Both can be switched off under Show.": "Laporan tidak mencatat siapa yang mengenai prajurit, atau kendaraan yang masih selamat, dan kadang juga siapa yang menghancurkannya. Penembaknya hanya perkiraan, yaitu musuh bersenjata terdekat, ditandai garis putus-putus. Tembakan yang meleset tidak tercatat, jadi tidak ditampilkan. Keduanya bisa dimatikan di bagian Tampilkan.",
  Infantry: "Infanteri", "Machine gun": "Senapan mesin", Sniper: "Penembak runduk", Reconnaissance: "Pengintaian", Medical: "Medis", "Anti-tank": "Antitank", Unmanned: "Nirawak", Mortar: "Mortir", Engineers: "Zeni", Armour: "Lapis baja",
  "Air defence": "Pertahanan udara", "Mechanised infantry": "Infanteri mekanis", "Motorised infantry": "Infanteri bermotor", "Command post": "Pos komando", "Ammunition supply": "Pasokan amunisi", Radar: "Radar", "Rocket artillery": "Artileri roket", Artillery: "Artileri", Missile: "Rudal",
  Helicopter: "Helikopter", Bridging: "Jembatan", Headquarters: "Markas", Maintenance: "Perbaikan", Research: "Riset", Naval: "Laut", Unknown: "Tidak dikenal",
  Soldier: "Prajurit", "Sniper (letter С)": "Penembak runduk (huruf С)", "Observation post": "Pos pengamatan", Medic: "Medis", "Anti-tank rocket launcher": "Peluncur roket antitank", "Anti-tank missile": "Rudal antitank", "Drone operator (БЛА, drone)": "Operator drone (БЛА, drone)",
  "Engineer (letter И)": "Zeni (huruf И)", "Tank crew (letter Т)": "Awak tank (huruf Т)", "Ammunition bearer (letter П)": "Pembawa amunisi (huruf П)", "Portable anti-air missile": "Rudal antiudara panggul", Tank: "Tank", "Infantry fighting vehicle (БМП)": "Kendaraan tempur infanteri (БМП)",
  "Armoured carrier (БТР)": "Pengangkut lapis baja (БТР)", "Commander's carrier": "Kendaraan komandan", "Car or truck": "Mobil atau truk", "Ammunition truck (letter б)": "Truk amunisi (huruf б)", "Radar truck": "Truk radar", "Anti-air missile vehicle": "Kendaraan rudal antiudara",
  "Flamethrower tank": "Tank penyembur api", Howitzer: "Howitzer", "Missile launcher (letter Р)": "Peluncur rudal (huruf Р)", "Attack helicopter": "Helikopter serang", "Transport helicopter": "Helikopter angkut", "Bridge-laying tank": "Tank jembatan", "Engineer vehicle, tracked": "Kendaraan zeni beroda rantai",
  "Ground robot (letters РТК)": "Robot darat (huruf РТК)", "Command post (КП)": "Pos komando (КП)", "Barracks (МС, motor rifles)": "Barak (МС, infanteri bermotor)", "Repair point": "Tempat perbaikan", "Research (letters НИ)": "Riset (huruf НИ)", "Medical point": "Pos medis",
  "Docks (letters ПР)": "Dermaga (huruf ПР)", "Missile silo (letter Р)": "Silo rudal (huruf Р)",
  // about
  "About this site": "Tentang situs ini", "Defilade battle reports is a project by": "Defilade battle reports adalah proyek dari",
  "for the Defilade community. Add the report zip the game saves, and watch the battle again on a 2D or 3D map, follow any unit, see where it was won or lost, and save it as a video.": "untuk komunitas Defilade. Tambahkan zip laporan yang disimpan game, lalu tonton ulang pertempurannya di peta 2D atau 3D, ikuti unit mana pun, lihat di mana pertempuran dimenangkan, dan simpan sebagai video.",
  "Your reports are opened and kept in this browser only. They are not uploaded anywhere.": "Laporanmu hanya dibuka dan disimpan di browser ini. Tidak ada yang diunggah ke mana pun.", "Your reports are opened on this computer and are not uploaded anywhere.": "Laporanmu dibuka di komputer ini dan tidak diunggah ke mana pun.", "Questions, ideas or a report that will not open?": "Ada pertanyaan, ide, atau laporan yang tidak bisa dibuka?", "Join The YapHub! on Discord": "Gabung The YapHub! di Discord",
  "Map symbols follow NATO APP-6 or, if you choose them, Russian Army signs. The 3D models are this site's own, not the game's.": "Simbol peta mengikuti NATO APP-6 atau, jika kamu pilih, simbol militer Rusia. Model 3D dibuat khusus untuk situs ini, bukan dari game.",
  "This is an unofficial fan project. Defilade and its name belong to their owners.": "Ini proyek penggemar yang tidak resmi. Defilade dan namanya adalah hak pemiliknya.", Close: "Tutup",
  // from the server
  "{0} is not a zip file": "{0} bukan file zip", "no such battle": "pertempuran tidak ditemukan", "this battle has no replay": "pertempuran ini tidak punya replay", "The viewer answered {0}": "Aplikasi menjawab {0}", "Failed to fetch": "Aplikasi tidak merespons. Pastikan jendela hitamnya masih terbuka.",
};

/** The game's own words, by its capitals. Weapon names such as T-90 stay as they are. */
const GAME_WORDS = {
  BLUE: "Biru", RED: "Merah", REBELS: "Pemberontak", MILITIA: "Milisi", GRASSLAND: "Padang rumput", WINTER: "Musim dingin", "DESERT RUINS": "Reruntuhan gurun", FORM: "Menyusun", MOVE: "Bergerak", ATTACK: "Menyerang",
  RIFLEMAN: "Prajurit senapan", RIFLE: "senapan", SUPPORT: "Prajurit pendukung", GUNNER: "Penembak mesin", MARKSMAN: "Penembak jitu", SNIPER: "Penembak runduk", SPOTTER: "Pengintai", MEDIC: "Medis", MEDEVAC: "Evakuasi medis", ROCKET: "Penembak roket",
  "ATGM GUNNER": "Penembak ATGM", "ATGM NO.2": "Asisten ATGM", "DRONE OP": "Operator drone", "MORTAR NO.1": "Penembak mortir", "MORTAR NO.2": "Asisten mortir", MORTAR: "mortir", ENGINEER: "Zeni", ENGINEERS: "Regu zeni", "TANK CREW": "Awak tank", PORTER: "Pembawa logistik", RECON: "pengintai",
  "UTILITY VEHICLE": "Kendaraan serbaguna", TRUCK: "Truk", "AMMO TRUCK": "Truk amunisi", "RADAR TRUCK": "Truk radar", "AIR DEFENCE": "Pertahanan udara", "M119 HOWITZER": "Howitzer M119", "BRIDGE TANK": "Tank jembatan", DIGGER: "Ekskavator", "LAND DRONE": "Drone darat", "SUPPLY LORRY": "Truk suplai",
  BUILDING: "Bangunan", UNKNOWN: "Tidak dikenal", BASE: "Markas", "FORWARD BASE": "Markas depan", OUTPOST: "Pos", BARRACKS: "Barak", FACTORY: "Pabrik", RESEARCH: "Pusat riset", HELIPAD: "Helipad", "MEDIC TENT": "Tenda medis", DOCKS: "Dermaga", "MISSILE SILO": "Silo rudal", "AIR STRIKE": "Serangan udara", "MINE DROP": "Penyebaran ranjau",
  BOMBER: "pesawat pengebom", STRIKEJET: "jet tempur",
};

const fill = (text, values) => text.replace(/\{(\d)\}/g, (_, i) => values[i]);
const T = (text, ...values) => fill((language === "id" && ID[text]) || text, values);
const wordOf = (s) => (language === "id" && GAME_WORDS[s?.toUpperCase()]) || null;
/** A soldier, vehicle or building as it is called on the map. */
const unitName = (name) => wordOf(name) || name;

/* What the game's log says, told in Indonesian. */
const S = "(BLUE|RED|REBELS|MILITIA)", GROUPS = { SQUAD: "Regu", TEAM: "Tim", PAIR: "Pasangan", SECTION: "Seksi" };
function thing(text) {
  text = text.trim().replace(/ knocked out$/, "").replace(/ \(a squad\)$/, "").replace(/ \(in stock\)$/, "");
  let m = text.match(new RegExp(`^${S}(?:'s)? (.+)$`));
  if (m) return `${thing(m[2])} ${wordOf(m[1])}`;
  m = text.match(/^(.+) (SQUAD|TEAM|PAIR|SECTION)$/);
  if (m) return `${GROUPS[m[2]]} ${wordOf(m[1])?.toLowerCase() || m[1]}`;
  return wordOf(text) || text;
}
const REASONS = [
  ["has run out of tickets", "kehabisan tiket"], ["forfeited the match", "menyerah"], ["has lost its last base", "kehilangan markas terakhirnya"],
  ["surrendered: nothing left to fight with", "menyerah karena tidak punya kekuatan lagi"], ["has no base and nobody left", "tidak punya markas dan pasukan lagi"], ["left the match", "meninggalkan pertandingan"], ["the enemy's army is broken", "pasukan musuh hancur"],
];
function tellReason(text) {
  if (language === "id") for (const [en, id] of REASONS) text = text.replace(en, id);
  return text.replace(/\b(BLUE|RED|REBELS|MILITIA)\b/g, (s) => wordOf(s) || s[0] + s.slice(1).toLowerCase());
}
const TARGETS = { "the ground": "darat", "a tank": "tank", "a building": "bangunan", "a man": "prajurit" };
const RULES = [
  ["^over S wins: (.+?)(?: \\(you (?:won|lost)\\))?(?: after .*)?$", (s, why) => `Selesai: ${thing(s)} menang. ${tellReason(why)}`],
  ["^S is out: (.+)$", (s, why) => `${thing(s)} tersingkir: ${tellReason(why)}`],
  ["^S built (.+)$", (s, x) => `${thing(s)} membangun ${thing(x)}`],
  ["^S lost (.+)$", (s, x) => `${thing(s)} kehilangan ${thing(x)}`],
  ["^S took (?:capture )?point (\\w+) from nobody$", (s, p) => `${thing(s)} merebut titik ${p}`],
  ["^S took (?:capture )?point (\\w+) from S$", (s, p, from) => `${thing(s)} merebut titik ${p} dari ${thing(from)}`],
  ["^S took S's (.+?)(?: (\\d+) crates in it)?$", (s, from, x, n) => `${thing(s)} merebut ${thing(x)} milik ${thing(from)}${+n ? ` berisi ${n} peti` : ""}`],
  ["^(S .+?) (?:knocked out|\\(shot down\\))(?: by (.+))?$", (x, _, by, all) => `${thing(x)} ${/shot down/.test(all) ? "tertembak jatuh" : "hancur"}${by ? ` oleh ${thing(by)}` : ""}`],
  ["^(S) supply lorry, free, out of the main base$", (s) => `Truk suplai gratis ${thing(s)} keluar dari markas utama`],
  ["^(S .+) out of the (.+)$", (x, _, from) => `${thing(x)} keluar dari ${thing(from)}`],
  ["^(S .+) at the base$", (x) => `${thing(x)} muncul di markas`],
  ["^a supply drop coming down(?: for the lesson)?: (\\d+) supply, (\\d+) s to hold$", (n, t) => `Pasokan udara turun: ${n} suplai, pertahankan ${t} detik`],
  ["^a supply drop taken by S: \\+(\\d+) supply$", (s, n) => `Pasokan udara diambil ${thing(s)}: +${n} suplai`],
  ["^S's special forces are down", (s) => `Pasukan khusus ${thing(s)} mendarat`],
  ["^S's special forces called on (\\S+)", (s, at) => `Pasukan khusus ${thing(s)} dipanggil ke ${at}`],
  ["^S's general: special forces called down by (their base|the point (\\w+))", (s, _, p) => `Jenderal ${thing(s)} memanggil pasukan khusus di dekat ${p ? `titik ${p}` : "markas mereka"}`],
  ["^S's Shahed sent(?: \\((.+)\\))?", (s, x) => `Shahed ${thing(s)} diluncurkan${x ? `, sasaran: ${TARGETS[x] || x}` : ""}`],
  ["^S's strike on S", (s, x) => `Serangan udara ${thing(s)} terhadap ${thing(x)}`],
  ["^S's (.+?) called on (\\S+)", (s, x, at) => `${thing(x)} ${thing(s)} dipanggil ke ${at}`],
  ["^(?:S's )?canister \\d+ of strike \\d+ went up", (s) => `Napalm${s ? ` ${thing(s)}` : ""} menyala`],
  ["^canister \\d+ of strike \\d+ burnt out: (\\d+) caught", (n) => `Napalm padam, ${n} terkena`],
  ["^canister \\d+ of strike \\d+ shot down", () => "Napalm tertembak jatuh"],
  ["^went off", () => "Bom JDAM meledak"], ["^exp_\\w*jdam", () => "Bom JDAM dijatuhkan"],
].map(([re, say]) => [new RegExp(re.replace(/(?<!\\)\bS\b/g, S)), say]);
/** Falls back to the game's English for a line it does not know. English only loses the game's file names. */
function tellEvent(text) {
  if (language === "en") return text.replace(/^exp_\w*jdam.*/, "JDAM dropped").replace(/^went off.*jdam.*/, "JDAM went off").replace(/\(exp_\w+, /, "(");
  for (const [re, say] of RULES) { const m = text.match(re); if (m) { const out = say(...m.slice(1), text); return out[0].toUpperCase() + out.slice(1); } }
  return text;
}
const GATES = [
  [/^waiting for its (\d+) sec$/, "menunggu $1 seksi"], [/^waiting for its (\d+) sec (\d+) armour$/, "menunggu $1 seksi dan $2 kendaraan lapis baja"], [/^too few \((\d+) of (\d+)\)$/, "terlalu sedikit ($1 dari $2)"], [/^odds (\S+) of (\S+)$/, "peluang $1 dari $2"],
  [/^gathering (\d+%)$/, "berkumpul $1"], [/^a look$/, "mengintai"], [/^GAMBIT the fist gathers: (\d+) of (\d+) squads, (\d+) men of (\d+), (\d+) of (\d+) hulls$/, "GAMBIT, pasukan utama berkumpul: $1 dari $2 regu, $3 dari $4 prajurit, $5 dari $6 kendaraan"],
  [/^GAMBIT the fist waits for its next squads$/, "GAMBIT, pasukan utama menunggu regu berikutnya"], [/^ECHELON gathering a pair$/, "ECHELON, mengumpulkan sepasang regu"], [/^ECHELON second pair approaching$/, "ECHELON, pasangan kedua mendekat"],
];
const tellGate = (text) => { if (language === "id") for (const [re, to] of GATES) if (re.test(text)) return text.replace(re, to); return text; };
/** How the match was played, such as "single player, spectating". */
const tellKind = (text) => (text || "").split(", ").map((part) => T(part)).join(", ");
function tellError(text) {
  const m = text.match(/^(.*) is not a zip file$/);
  return m ? T("{0} is not a zip file", m[1]) : T(text);
}

/** Puts the page's own fixed text into the language. */
function translatePage() {
  document.documentElement.lang = language;
  if (language === "en") return;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, text = n.data.trim();
    if (ID[text] || ID[text + " "]) n.data = n.data.replace(text, (ID[text] || ID[text + " "]).trim());
  }
  for (const e of document.querySelectorAll("[aria-label], [placeholder]")) for (const a of ["aria-label", "placeholder"]) if (ID[e.getAttribute(a)]) e.setAttribute(a, ID[e.getAttribute(a)]);
}
