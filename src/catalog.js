export const categories = [
  { id:"computers", icon:"▣", sq:"Kompjuterë & laptopë", en:"Computers & laptops" },
  { id:"phones", icon:"▯", sq:"Telefona & tableta", en:"Phones & tablets" },
  { id:"office", icon:"▤", sq:"Pajisje zyre", en:"Office equipment" },
  { id:"retail", icon:"▦", sq:"POS & pajisje për shitje", en:"POS & retail equipment" },
  { id:"printing", icon:"▧", sq:"Printerë & skanerë", en:"Printers & scanners" },
  { id:"security", icon:"◉", sq:"Siguri & kamera", en:"Security & surveillance" },
  { id:"network", icon:"⌁", sq:"Rrjet & Wi-Fi", en:"Networking & Wi-Fi" },
  { id:"smart", icon:"⌂", sq:"Smart building", en:"Smart building" },
  { id:"gaming", icon:"⌘", sq:"Gaming", en:"Gaming" },
  { id:"audio", icon:"♫", sq:"Audio & video", en:"Audio & video" },
  { id:"power", icon:"ϟ", sq:"Energji & UPS", en:"Power & UPS" },
  { id:"safety", icon:"⬡", sq:"Siguri në punë", en:"Workplace safety" },
  { id:"accessories", icon:"⌗", sq:"Kabllo & aksesorë", en:"Cables & accessories" },
  { id:"home", icon:"⌂", sq:"Shtëpi & lifestyle", en:"Home & lifestyle" }
];

// Sector groupings help visitors shop by the job they need technology to do.
export const industrySolutions = [
  { id:"retail", icon:"▦", sq:"Dyqane & butikë", en:"Retail & fashion stores", sqText:"POS, skanerë barkodesh, printerë faturash, kamera dhe rrjet për dyqane.", enText:"POS terminals, barcode scanners, receipt printers, cameras and reliable store networking.", categories:["retail","printing","security","network","office"] },
  { id:"hospitality", icon:"✳", sq:"Hotele & restorante", en:"Hotels & restaurants", sqText:"Wi-Fi për mysafirë, POS, ekrane, audio dhe siguri për ambientet tuaja.", enText:"Guest Wi-Fi, POS, displays, audio and security for your venue.", categories:["retail","network","audio","security","smart"] },
  { id:"education", icon:"▤", sq:"Shkolla & trajnime", en:"Education & training", sqText:"Laptopë, projektorë, ekrane, audio dhe rrjete për klasa e laboratorë.", enText:"Laptops, projectors, displays, audio and networks for classrooms and labs.", categories:["computers","printing","audio","network","phones"] },
  { id:"healthcare", icon:"✚", sq:"Klinika & ordinanca", en:"Clinics & healthcare", sqText:"Pajisje pune, rrjet i qëndrueshëm, UPS, printim dhe kontroll i qasjes.", enText:"Workstations, dependable networking, UPS, printing and access control.", categories:["computers","printing","network","power","security"] },
  { id:"office", icon:"▥", sq:"Kompani & zyra", en:"Companies & offices", sqText:"Pajisje për ekipe, konferenca, printim, backup energjie dhe bashkëpunim.", enText:"Team devices, meeting-room technology, printing, backup power and collaboration.", categories:["computers","office","printing","network","audio","power"] },
  { id:"warehouse", icon:"▧", sq:"Depo & logjistikë", en:"Warehousing & logistics", sqText:"Skanerë, etiketa, pajisje mobile, mbulim Wi-Fi dhe kamera sigurie.", enText:"Scanners, label printing, mobile devices, Wi-Fi coverage and surveillance.", categories:["retail","printing","phones","network","security","safety"] },
  { id:"construction", icon:"⬡", sq:"Ndërtim & industri", en:"Construction & industry", sqText:"Pajisje mobile, rrjet, energji rezervë dhe pajisje për sigurinë në punë.", enText:"Rugged mobile devices, connectivity, backup power and workplace safety gear.", categories:["phones","network","power","safety","accessories"] },
  { id:"home", icon:"⌂", sq:"Shtëpi & apartamente", en:"Homes & apartments", sqText:"Kamera, smart home, rrjet Wi-Fi, argëtim dhe energji rezervë.", enText:"Cameras, smart home, Wi-Fi, entertainment and backup power.", categories:["security","smart","network","audio","power"] }
];

// Illustrative catalogue only. Supplier, exact model, stock, price and warranty must be verified before sale.
export const products = [
  { id:"nx-001", brand:"Lenovo", category:"computers", sq:"Laptop për punë dhe studime", en:"Laptop for work and study", price:549, oldPrice:629, image:"https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=720", label:"−13%", featured:true },
  { id:"nx-002", brand:"Logitech", category:"office", sq:"Mouse ergonomik wireless", en:"Wireless ergonomic mouse", price:89, oldPrice:109, image:"https://images.unsplash.com/photo-1527814050087-3793815479db?w=720", label:"POPULLOR", featured:true },
  { id:"nx-003", brand:"Hikvision", category:"security", sq:"Kamerë IP për siguri", en:"IP security camera", price:69, oldPrice:null, image:"https://images.unsplash.com/photo-1557324232-b8917d3c3dcb?w=720", label:"", featured:true },
  { id:"nx-004", brand:"TP-Link", category:"network", sq:"Router Wi-Fi për shtëpi dhe zyrë", en:"Home and office Wi-Fi router", price:59, oldPrice:null, image:"https://images.unsplash.com/photo-1647427060118-4911c9821b82?w=720", label:"", featured:true },
  { id:"nx-005", brand:"Anker", category:"accessories", sq:"Powerbank portativ 20,000mAh", en:"20,000mAh portable power bank", price:39, oldPrice:49, image:"https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=720", label:"−20%", featured:true },
  { id:"nx-006", brand:"Dell", category:"computers", sq:"Monitor 24 inch Full HD", en:"24-inch Full HD monitor", price:139, oldPrice:null, image:"https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=720", label:"", featured:true },
  { id:"nx-007", brand:"HP", category:"printing", sq:"Printer multifunksional", en:"Multifunction printer", price:119, oldPrice:null, image:"https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=720", label:"", featured:false },
  { id:"nx-008", brand:"Reolink", category:"security", sq:"Kamerë për mbikëqyrje të jashtme", en:"Outdoor security camera", price:189, oldPrice:null, image:"https://images.unsplash.com/photo-1558002038-1055907df827?w=720", label:"", featured:false },
  { id:"nx-009", brand:"JBL", category:"audio", sq:"Kufje wireless Bluetooth", en:"Wireless Bluetooth headphones", price:79, oldPrice:99, image:"https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=720", label:"−20%", featured:true },
  { id:"nx-010", brand:"Ubiquiti", category:"network", sq:"Access Point për biznes", en:"Business Wi-Fi access point", price:149, oldPrice:null, image:"https://images.unsplash.com/photo-1551703599-6b3e8379aa8f?w=720", label:"", featured:false },
  { id:"nx-011", brand:"Samsung", category:"phones", sq:"Tablet për punë dhe argëtim", en:"Tablet for work and entertainment", price:229, oldPrice:null, image:"https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=720", label:"", featured:false },
  { id:"nx-012", brand:"APC", category:"power", sq:"UPS për pajisje zyre", en:"UPS for office equipment", price:99, oldPrice:null, image:"https://images.unsplash.com/photo-1621905251918-48416bd8575a?w=720", label:"", featured:false },
  { id:"nx-013", brand:"Zebra", category:"retail", sq:"Skaner barkodesh për shitje", en:"Retail barcode scanner", price:129, oldPrice:null, image:"https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-014", brand:"Epson", category:"printing", sq:"Printer termik për fatura", en:"Thermal receipt printer", price:159, oldPrice:null, image:"https://images.unsplash.com/photo-1612198188060-c7c2a3b66eae?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-015", brand:"Sunmi", category:"retail", sq:"Terminal POS për shitje", en:"Point-of-sale terminal", price:299, oldPrice:null, image:"https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-016", brand:"Epson", category:"printing", sq:"Skaner dokumentesh për zyrë", en:"Office document scanner", price:179, oldPrice:null, image:"https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-017", brand:"BenQ", category:"audio", sq:"Projektor për prezantime", en:"Business presentation projector", price:399, oldPrice:null, image:"https://images.unsplash.com/photo-1535016120720-40c646be5580?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-018", brand:"Ubiquiti", category:"network", sq:"Sistem rrjeti për kompani", en:"Business network system", price:249, oldPrice:null, image:"https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-019", brand:"Ajax", category:"smart", sq:"Sistem alarmi për hapësira", en:"Premises alarm system", price:219, oldPrice:null, image:"https://images.unsplash.com/photo-1558002038-1055907df827?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-020", brand:"Samsung", category:"phones", sq:"Tablet për inventar dhe terren", en:"Tablet for inventory and field work", price:279, oldPrice:null, image:"https://images.unsplash.com/photo-1561152637-4e6b7c3f7b6d?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-021", brand:"Brother", category:"printing", sq:"Printer etiketash për depo", en:"Warehouse label printer", price:199, oldPrice:null, image:"https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-022", brand:"3M", category:"safety", sq:"Pajisje mbrojtëse për punë", en:"Workplace protective equipment", price:45, oldPrice:null, image:"https://images.unsplash.com/photo-1581092921461-eab62e97a780?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-023", brand:"EcoFlow", category:"power", sq:"Energji rezervë portative", en:"Portable backup power station", price:499, oldPrice:null, image:"https://images.unsplash.com/photo-1594818379496-da1e345b0ded?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-024", brand:"Logitech", category:"audio", sq:"Kamerë për video-konferenca", en:"Business video conferencing camera", price:139, oldPrice:null, image:"https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-025", brand:"Razer", category:"gaming", sq:"Kontrollues wireless për gaming", en:"Wireless gaming controller", price:69, oldPrice:null, image:"https://images.unsplash.com/photo-1592840496694-26d035b52b48?w=720", label:"", featured:false, newArrival:true },
  { id:"nx-026", brand:"Philips Hue", category:"home", sq:"Ndriçim smart për ambiente", en:"Smart ambient lighting", price:89, oldPrice:null, image:"https://images.unsplash.com/photo-1558002038-1055907df827?w=720", label:"", featured:false, newArrival:true }
];
